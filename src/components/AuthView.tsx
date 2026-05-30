import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Bike, Mail, Lock, User, Eye, EyeOff, Loader2,
  AlertCircle, FileText, KeyRound, ArrowLeft, CheckCircle2
} from 'lucide-react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  sendPasswordResetEmail,
  deleteUser,
} from 'firebase/auth';
import { doc, setDoc, getDoc, runTransaction } from 'firebase/firestore';
import { auth, db, signInWithGoogle, addPasswordToGoogleAccount } from '../lib/firebase';
import TermsView from './TermsView';
import { AVAILABLE_CITIES } from '../lib/cities';

interface AuthViewProps { onSuccess: () => void; }

// ── Validação de CPF ──────────────────────────────────────
function validarCPF(cpf: string): boolean {
  const nums = cpf.replace(/\D/g, '');
  if (nums.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(nums)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += parseInt(nums[i]) * (10 - i);
  let rest = (sum * 10) % 11;
  if (rest === 10 || rest === 11) rest = 0;
  if (rest !== parseInt(nums[9])) return false;
  sum = 0;
  for (let i = 0; i < 10; i++) sum += parseInt(nums[i]) * (11 - i);
  rest = (sum * 10) % 11;
  if (rest === 10 || rest === 11) rest = 0;
  return rest === parseInt(nums[10]);
}

function formatCPF(value: string): string {
  const nums = value.replace(/\D/g, '').slice(0, 11);
  return nums
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
}

async function reserveCPFForCurrentUser(
  cpfClean: string,
  profileUpdates: Record<string, any>
) {
  const user = auth.currentUser;
  if (!user) throw new Error('auth-required');

  await runTransaction(db, async (transaction) => {
    const cpfRef = doc(db, 'cpfs', cpfClean);
    const userRef = doc(db, 'users', user.uid);
    const cpfSnap = await transaction.get(cpfRef);

    if (cpfSnap.exists() && cpfSnap.data().ownerUid !== user.uid) {
      throw new Error('cpf-already-in-use');
    }

    if (!cpfSnap.exists()) {
      transaction.set(cpfRef, {
        cpf: cpfClean,
        ownerUid: user.uid,
        createdAt: new Date().toISOString(),
      });
    }

    transaction.set(userRef, profileUpdates, { merge: true });
  });
}

// ── Tela: completar cadastro após login com Google ───────
export function CompleteGoogleSignupScreen({
  email,
  onDone,
}: {
  email: string;
  onDone: (updates: { cpf: string; city: string; acceptedTerms: boolean; acceptedTermsAt: string }) => void;
}) {
  const [password,  setPassword]  = useState('');
  const [password2, setPassword2] = useState('');
  const [cpf,       setCpf]       = useState('');
  const [city,      setCity]      = useState('');
  const [showPass,  setShowPass]  = useState(false);
  const [loading,   setLoading]   = useState(false);
  const [error,     setError]     = useState('');
  const [done,      setDone]      = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showTerms, setShowTerms] = useState(false);

  const handle = async () => {
    setError('');
    if (password.length < 6)    { setError('Senha deve ter pelo menos 6 caracteres.'); return; }
    if (password !== password2) { setError('As senhas não coincidem.'); return; }
    const cpfClean = cpf.replace(/\D/g, '');
    if (!cpfClean) { setError('Digite seu CPF.'); return; }
    if (!validarCPF(cpfClean)) { setError('CPF inválido. Verifique os números.'); return; }
    if (!city) { setError('Selecione sua cidade.'); return; }
    if (!acceptedTerms) { setError('Aceite os Termos de Uso para continuar.'); return; }
    setLoading(true);
    try {
      if (!auth.currentUser) throw new Error('Usuário não autenticado.');
      const acceptedTermsAt = new Date().toISOString();
      await reserveCPFForCurrentUser(cpfClean, {
        cpf: cpfClean,
        city,
        acceptedTerms: true,
        acceptedTermsAt,
      });
      try {
        await addPasswordToGoogleAccount(password);
      } catch (e: any) {
        if (e.code !== 'auth/provider-already-linked') throw e;
      }
      setDone(true);
      setTimeout(() => onDone({ cpf: cpfClean, city, acceptedTerms: true, acceptedTermsAt }), 1200);
    } catch (e: any) {
      if (e.message === 'cpf-already-in-use') {
        setError('Este CPF já está cadastrado em outra conta.');
      } else {
        setError('Erro ao completar cadastro. Tente novamente.');
      }
    } finally { setLoading(false); }
  };

  if (showTerms) {
    return <TermsView onBack={() => setShowTerms(false)} onAccept={() => { setAcceptedTerms(true); setShowTerms(false); }} showAcceptButton />;
  }

  return (
    <div className="h-screen w-screen bg-zinc-950 text-zinc-100 flex flex-col items-center justify-center p-8 font-sans">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_-20%,#FACC1511,transparent_60%)]" />
      <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
        className="w-full max-w-sm relative z-10 space-y-6">
        <div className="text-center">
          <div className="w-20 h-20 bg-yellow-400 rounded-[2rem] flex items-center justify-center mx-auto mb-6 rotate-6 shadow-2xl shadow-yellow-400/20">
            <KeyRound className="w-10 h-10 text-zinc-950" />
          </div>
          <h1 className="text-3xl font-black tracking-tighter mb-1">Completar <span className="text-yellow-400 italic">cadastro</span></h1>
          <p className="text-zinc-500 text-sm leading-relaxed">
            Adicione CPF e senha para entrar com <strong className="text-zinc-300">{email}</strong> pelo Google ou por e-mail.
          </p>
        </div>
        {done ? (
          <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
            className="flex flex-col items-center gap-3 py-4">
            <div className="w-16 h-16 bg-green-500/20 rounded-[1.5rem] flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8 text-green-400" />
            </div>
            <p className="font-black text-green-400 text-lg">Cadastro completo!</p>
          </motion.div>
        ) : (
          <>
            <div className="space-y-3">
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-zinc-500" />
                <input type={showPass ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)}
                  placeholder="Nova senha" autoFocus
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-2xl pl-12 pr-12 py-4 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-yellow-400 transition-colors" />
                <button onClick={() => setShowPass(!showPass)} className="absolute right-4 top-1/2 -translate-y-1/2 text-zinc-500">
                  {showPass ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-zinc-500" />
                <input type={showPass ? 'text' : 'password'} value={password2} onChange={e => setPassword2(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handle()} placeholder="Confirmar senha"
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-2xl pl-12 pr-4 py-4 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-yellow-400 transition-colors" />
              </div>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500 text-xs font-black">CPF</span>
                <input
                  type="text"
                  value={cpf}
                  onChange={e => setCpf(formatCPF(e.target.value))}
                  onKeyDown={e => e.key === 'Enter' && handle()}
                  placeholder="000.000.000-00"
                  maxLength={14}
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-2xl pl-14 pr-10 py-4 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-yellow-400 transition-colors"
                />
                {cpf.replace(/\D/g, '').length === 11 && (
                  <span className={`absolute right-4 top-1/2 -translate-y-1/2 text-xs font-black ${validarCPF(cpf) ? 'text-green-400' : 'text-red-400'}`}>
                    {validarCPF(cpf) ? '✓' : '✗'}
                  </span>
                )}
              </div>
              <select
                value={city}
                onChange={e => setCity(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-700 rounded-2xl px-4 py-4 text-sm text-zinc-100 outline-none focus:border-yellow-400 transition-colors"
              >
                <option value="">Selecione sua cidade</option>
                {AVAILABLE_CITIES.map(item => <option key={item} value={item}>{item}</option>)}
              </select>
              <div className="flex items-start gap-3 pt-1">
                <button onClick={() => setAcceptedTerms(!acceptedTerms)}
                  className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 mt-0.5 transition-all ${acceptedTerms ? 'bg-yellow-400 border-yellow-400' : 'border-zinc-600 bg-transparent'}`}>
                  {acceptedTerms && <span className="text-zinc-950 text-xs font-black">✓</span>}
                </button>
                <p className="text-xs text-zinc-500 leading-relaxed">
                  Li e aceito os{' '}
                  <button onClick={() => setShowTerms(true)} className="text-yellow-400 font-black underline underline-offset-2">
                    Termos de Uso
                  </button>{' '}do MotoFlash.
                </p>
              </div>
              {error && (
                <div className="flex items-center gap-3 bg-red-500/10 border border-red-500/20 rounded-2xl px-4 py-3">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                  <p className="text-sm text-red-400 font-bold">{error}</p>
                </div>
              )}
            </div>
            <button onClick={handle} disabled={loading}
              className="w-full py-5 bg-yellow-400 text-zinc-950 font-black rounded-2xl uppercase tracking-widest text-sm active:scale-95 disabled:opacity-60 flex items-center justify-center gap-2">
              {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Salvar e continuar'}
            </button>
          </>
        )}
      </motion.div>
    </div>
  );
}

// ── Tela principal ────────────────────────────────────────
export default function AuthView({ onSuccess }: AuthViewProps) {
  const [mode,          setMode]          = useState<'login' | 'register' | 'forgot'>('login');
  const [name,          setName]          = useState('');
  const [email,         setEmail]         = useState('');
  const [password,      setPassword]      = useState('');
  const [cpf,           setCpf]           = useState('');
  const [city,          setCity]          = useState('');
  const [showPass,      setShowPass]      = useState(false);
  const [loading,       setLoading]       = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error,         setError]         = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showTerms,     setShowTerms]     = useState(false);
  const [resetSent,     setResetSent]     = useState(false);
  const [completeGoogleEmail, setCompleteGoogleEmail] = useState<string | null>(null);

  const translateError = (code: string) => {
    switch (code) {
      case 'auth/email-already-in-use':    return 'Este e-mail já está cadastrado.';
      case 'auth/invalid-email':           return 'E-mail inválido.';
      case 'auth/weak-password':           return 'Senha muito fraca. Use pelo menos 6 caracteres.';
      case 'auth/user-not-found':          return 'E-mail não encontrado.';
      case 'auth/wrong-password':          return 'Senha incorreta.';
      case 'auth/invalid-credential':      return 'E-mail ou senha incorretos.';
      case 'auth/too-many-requests':       return 'Muitas tentativas. Tente novamente mais tarde.';
      case 'auth/popup-closed-by-user':    return 'Login cancelado.';
      case 'auth/cancelled-popup-request': return 'Login cancelado.';
      default:                             return 'Erro ao autenticar. Tente novamente.';
    }
  };

  const ensureFirestoreProfile = async (uid: string, displayName: string, email: string, photoURL: string) => {
    const ref  = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        displayName, email: email.toLowerCase(), role: '',
        photoURL, city: '', acceptedTerms: false, createdAt: new Date().toISOString(),
      });
    }
  };

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true); setError('');
    try {
      const result = await signInWithGoogle();
      await ensureFirestoreProfile(result.uid, result.displayName, result.email, result.photoURL);
      if (result.isNewUser) {
        setCompleteGoogleEmail(result.email);
      } else {
        const snap = await getDoc(doc(db, 'users', result.uid));
        if (!snap.data()?.cpf) setCompleteGoogleEmail(result.email);
        else onSuccess();
      }
    } catch (e: any) {
      if (e.message !== 'Google Sign-In cancelado ou sem token.') {
        setError(translateError(e.code));
      }
    } finally { setGoogleLoading(false); }
  };

  const handleLogin = async () => {
    if (!email || !password) { setError('Preencha e-mail e senha.'); return; }
    setLoading(true); setError('');
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      onSuccess();
    } catch (e: any) { setError(translateError(e.code)); }
    finally { setLoading(false); }
  };

  const handleRegister = async () => {
    if (!name.trim())        { setError('Digite seu nome.'); return; }
    if (!email.trim())       { setError('Digite seu e-mail.'); return; }
    if (password.length < 6) { setError('Senha deve ter pelo menos 6 caracteres.'); return; }
    const cpfClean = cpf.replace(/\D/g, '');
    if (!cpfClean)           { setError('Digite seu CPF.'); return; }
    if (!validarCPF(cpfClean)) { setError('CPF inválido. Verifique os números.'); return; }
    if (!city)               { setError('Selecione sua cidade.'); return; }
    if (!acceptedTerms)      { setError('Aceite os Termos de Uso para continuar.'); return; }
    setLoading(true); setError('');
    let createdUser = null as Awaited<ReturnType<typeof createUserWithEmailAndPassword>>['user'] | null;
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      createdUser = cred.user;
      const createdAt = new Date().toISOString();
      await reserveCPFForCurrentUser(cpfClean, {
        displayName: name.trim(),
        email: email.trim().toLowerCase(),
        cpf: cpfClean,
        city,
        role: '',
        acceptedTerms: true,
        acceptedTermsAt: createdAt,
        createdAt,
      });
      await updateProfile(cred.user, { displayName: name.trim() });
      onSuccess();
    } catch (e: any) {
      if (createdUser && e.message === 'cpf-already-in-use') {
        try { await deleteUser(createdUser); } catch {}
      }
      setError(e.message === 'cpf-already-in-use'
        ? 'Este CPF já está cadastrado em outra conta.'
        : translateError(e.code)
      );
    }
    finally { setLoading(false); }
  };

  const handleForgotPassword = async () => {
    if (!email.trim()) { setError('Digite seu e-mail para continuar.'); return; }
    setLoading(true); setError('');
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setResetSent(true);
    } catch (e: any) { setError(translateError(e.code)); }
    finally { setLoading(false); }
  };

  if (completeGoogleEmail) {
    return <CompleteGoogleSignupScreen email={completeGoogleEmail} onDone={() => { setCompleteGoogleEmail(null); onSuccess(); }} />;
  }
  if (showTerms) {
    return <TermsView onBack={() => setShowTerms(false)} onAccept={() => { setAcceptedTerms(true); setShowTerms(false); }} showAcceptButton />;
  }

  return (
    <div className="h-screen w-screen bg-zinc-950 text-zinc-100 flex flex-col items-center justify-center p-8 font-sans relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_-20%,#FACC1511,transparent_60%)]" />

      <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="w-full max-w-sm relative z-10">

        {/* Logo */}
        <div className="text-center mb-10">
          <div className="w-20 h-20 bg-yellow-400 rounded-[2rem] flex items-center justify-center mx-auto mb-6 rotate-6 shadow-2xl shadow-yellow-400/20">
            <Bike className="w-10 h-10 text-zinc-950" fill="currentColor" />
          </div>
          <h1 className="text-5xl font-black tracking-tighter">Moto<span className="text-yellow-400">Flash</span></h1>
          <p className="text-zinc-500 text-sm mt-2 font-medium">Rápido. Seguro. Simples.</p>
        </div>

        <AnimatePresence mode="wait">

          {/* ESQUECI SENHA */}
          {mode === 'forgot' && (
            <motion.div key="forgot" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} className="space-y-4">
              <button onClick={() => { setMode('login'); setError(''); setResetSent(false); }}
                className="flex items-center gap-2 text-zinc-500 text-xs font-black uppercase tracking-widest mb-2">
                <ArrowLeft className="w-4 h-4" /> Voltar ao login
              </button>
              <div>
                <h2 className="text-2xl font-black tracking-tighter mb-1">Esqueci a <span className="text-yellow-400 italic">senha</span></h2>
                <p className="text-zinc-500 text-xs">Enviaremos um link para redefinir sua senha.</p>
              </div>
              {resetSent ? (
                <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                  className="flex flex-col items-center gap-4 py-6 text-center">
                  <div className="w-16 h-16 bg-green-500/20 rounded-[1.5rem] flex items-center justify-center">
                    <CheckCircle2 className="w-8 h-8 text-green-400" />
                  </div>
                  <div>
                    <p className="font-black text-lg">E-mail enviado!</p>
                    <p className="text-zinc-500 text-sm mt-1">Verifique sua caixa de entrada ou Spam.</p>
                  </div>
                  <button onClick={() => { setMode('login'); setResetSent(false); setEmail(''); }}
                    className="mt-2 w-full py-4 bg-yellow-400 text-zinc-950 rounded-2xl font-black uppercase tracking-widest text-sm">
                    Voltar ao login
                  </button>
                </motion.div>
              ) : (
                <>
                  <div className="relative">
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-zinc-500" />
                    <input type="email" value={email} onChange={e => setEmail(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && handleForgotPassword()}
                      placeholder="Seu e-mail cadastrado" autoFocus
                      className="w-full bg-zinc-900 border border-zinc-700 rounded-2xl pl-12 pr-4 py-4 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-yellow-400 transition-colors" />
                  </div>
                  {error && (
                    <div className="flex items-center gap-3 bg-red-500/10 border border-red-500/20 rounded-2xl px-4 py-3">
                      <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                      <p className="text-sm text-red-400 font-bold">{error}</p>
                    </div>
                  )}
                  <button onClick={handleForgotPassword} disabled={loading}
                    className="w-full py-5 bg-yellow-400 text-zinc-950 font-black rounded-2xl uppercase tracking-widest text-sm active:scale-95 disabled:opacity-60 flex items-center justify-center gap-2">
                    {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <><KeyRound className="w-4 h-4" /> Enviar link</>}
                  </button>
                </>
              )}
            </motion.div>
          )}

          {/* LOGIN / CADASTRO */}
          {mode !== 'forgot' && (
            <motion.div key="auth" initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 30 }}>

              {/* Tabs */}
              <div className="flex bg-zinc-900 rounded-2xl p-1 mb-6 border border-zinc-800">
                <button onClick={() => { setMode('login'); setError(''); }}
                  className={`flex-1 py-3 rounded-xl font-black text-sm uppercase tracking-widest transition-all ${mode === 'login' ? 'bg-yellow-400 text-zinc-950' : 'text-zinc-500'}`}>
                  Entrar
                </button>
                <button onClick={() => { setMode('register'); setError(''); }}
                  className={`flex-1 py-3 rounded-xl font-black text-sm uppercase tracking-widest transition-all ${mode === 'register' ? 'bg-yellow-400 text-zinc-950' : 'text-zinc-500'}`}>
                  Cadastrar
                </button>
              </div>

              {/* Botão Google */}
              <button onClick={handleGoogleSignIn} disabled={googleLoading}
                className="w-full py-4 bg-zinc-900 border border-zinc-700 rounded-2xl flex items-center justify-center gap-3 font-black text-sm text-zinc-200 active:bg-zinc-800 transition-all disabled:opacity-60 mb-4">
                {googleLoading ? <Loader2 className="w-5 h-5 animate-spin text-yellow-400" /> : (
                  <>
                    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                    </svg>
                    Continuar com Google
                  </>
                )}
              </button>

              {/* Divisor */}
              <div className="flex items-center gap-3 mb-4">
                <div className="flex-1 h-px bg-zinc-800" />
                <span className="text-zinc-600 text-xs font-black uppercase tracking-widest">ou</span>
                <div className="flex-1 h-px bg-zinc-800" />
              </div>

              <div className="space-y-4">
                {/* Nome — só cadastro */}
                <AnimatePresence mode="wait">
                  {mode === 'register' && (
                    <motion.div key="name" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                      <div className="relative">
                        <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-zinc-500" />
                        <input type="text" value={name} onChange={e => setName(e.target.value)}
                          placeholder="Seu nome completo"
                          className="w-full bg-zinc-900 border border-zinc-700 rounded-2xl pl-12 pr-4 py-4 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-yellow-400 transition-colors" />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Email */}
                <div className="relative">
                  <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-zinc-500" />
                  <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="Seu e-mail"
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-2xl pl-12 pr-4 py-4 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-yellow-400 transition-colors" />
                </div>

                {/* Senha */}
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-zinc-500" />
                  <input type={showPass ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && (mode === 'login' ? handleLogin() : handleRegister())}
                    placeholder="Senha"
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-2xl pl-12 pr-12 py-4 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-yellow-400 transition-colors" />
                  <button onClick={() => setShowPass(!showPass)} className="absolute right-4 top-1/2 -translate-y-1/2 text-zinc-500">
                    {showPass ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>

                {/* CPF — só cadastro */}
                <AnimatePresence>
                  {mode === 'register' && (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                      <div className="relative">
                        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500 text-xs font-black">CPF</span>
                        <input
                          type="text"
                          value={cpf}
                          onChange={e => setCpf(formatCPF(e.target.value))}
                          placeholder="000.000.000-00"
                          maxLength={14}
                          className="w-full bg-zinc-900 border border-zinc-700 rounded-2xl pl-14 pr-4 py-4 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-yellow-400 transition-colors"
                        />
                        {/* indicador de CPF válido */}
                        {cpf.replace(/\D/g, '').length === 11 && (
                          <span className={`absolute right-4 top-1/2 -translate-y-1/2 text-xs font-black ${validarCPF(cpf) ? 'text-green-400' : 'text-red-400'}`}>
                            {validarCPF(cpf) ? '✓' : '✗'}
                          </span>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Cidade — só cadastro */}
                <AnimatePresence>
                  {mode === 'register' && (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                      <select
                        value={city}
                        onChange={e => setCity(e.target.value)}
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-2xl px-4 py-4 text-sm text-zinc-100 outline-none focus:border-yellow-400 transition-colors"
                      >
                        <option value="">Selecione sua cidade</option>
                        {AVAILABLE_CITIES.map(item => <option key={item} value={item}>{item}</option>)}
                      </select>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Esqueci senha — só login */}
                <AnimatePresence>
                  {mode === 'login' && (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="flex justify-end">
                      <button onClick={() => { setMode('forgot'); setError(''); setResetSent(false); }}
                        className="text-xs text-zinc-500 font-black uppercase tracking-widest hover:text-yellow-400 transition-colors">
                        Esqueci minha senha
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Termos — só cadastro */}
                <AnimatePresence>
                  {mode === 'register' && (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="flex items-start gap-3 pt-1">
                      <button onClick={() => setAcceptedTerms(!acceptedTerms)}
                        className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 mt-0.5 transition-all ${acceptedTerms ? 'bg-yellow-400 border-yellow-400' : 'border-zinc-600 bg-transparent'}`}>
                        {acceptedTerms && <span className="text-zinc-950 text-xs font-black">✓</span>}
                      </button>
                      <p className="text-xs text-zinc-500 leading-relaxed">
                        Li e aceito os{' '}
                        <button onClick={() => setShowTerms(true)} className="text-yellow-400 font-black underline underline-offset-2">
                          Termos de Uso e Isenção de Responsabilidade
                        </button>{' '}do MotoFlash.
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Erro */}
                <AnimatePresence>
                  {error && (
                    <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                      className="flex items-center gap-3 bg-red-500/10 border border-red-500/20 rounded-2xl px-4 py-3">
                      <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                      <p className="text-sm text-red-400 font-bold">{error}</p>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Botão principal */}
                <button onClick={mode === 'login' ? handleLogin : handleRegister} disabled={loading}
                  className="w-full py-5 bg-yellow-400 text-zinc-950 font-black rounded-2xl uppercase tracking-widest text-sm active:scale-95 transition-transform disabled:opacity-60 flex items-center justify-center gap-2">
                  {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : mode === 'login' ? 'Entrar' : 'Criar conta'}
                </button>

                {mode === 'login' && (
                  <button onClick={() => setShowTerms(true)} className="w-full flex items-center justify-center gap-2 text-zinc-600 text-xs font-bold uppercase tracking-widest py-2">
                    <FileText className="w-3.5 h-3.5" /> Termos de Uso
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
