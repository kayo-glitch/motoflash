import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, ChevronLeft, Headset, Loader2, Lock, MapPin, Trash2, X } from 'lucide-react';
import { EmailAuthProvider, deleteUser, reauthenticateWithCredential, updatePassword } from 'firebase/auth';
import { collection, doc, getDocs, query, updateDoc, where, writeBatch } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { mockService } from '../lib/mockService';
import { UserProfile } from '../types';
import { AVAILABLE_CITIES } from '../lib/cities';

interface SettingsViewProps {
  onBack: () => void;
  onAccountDeleted: () => void;
}

const SUPPORT_PHONE = '+543412832033';

export default function SettingsView({ onBack, onAccountDeleted }: SettingsViewProps) {
  const user = mockService.getUser() as UserProfile | null;

  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [passError, setPassError] = useState('');
  const [passSaved, setPassSaved] = useState(false);
  const [city, setCity] = useState((user as any)?.city || '');
  const [citySaving, setCitySaving] = useState(false);
  const [citySaved, setCitySaved] = useState(false);

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletePass, setDeletePass] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  if (!user) return null;

  const openSupport = () => {
    const text = `Suporte MotoFlash - Usuário: ${user.displayName || 'Usuário'}`;
    window.open(`https://wa.me/${SUPPORT_PHONE}?text=${encodeURIComponent(text)}`, '_blank');
  };

  const handleSaveCity = async () => {
    if (!city || city === (user as any).city || citySaving) return;
    setCitySaving(true);
    try {
      await updateDoc(doc(db, 'users', user.uid), { city });
      const updated = { ...user, city };
      mockService.setUser(updated);
      setCitySaved(true);
      setTimeout(() => setCitySaved(false), 2000);
    } catch (e) {
      console.error('Erro ao alterar cidade:', e);
    } finally {
      setCitySaving(false);
    }
  };

  const handleChangePassword = async () => {
    setPassError('');
    if (!currentPass || newPass.length < 6) {
      setPassError('Senha atual obrigatória e nova senha com mínimo 6 caracteres.');
      return;
    }

    try {
      const credential = EmailAuthProvider.credential(user.email!, currentPass);
      await reauthenticateWithCredential(auth.currentUser!, credential);
      await updatePassword(auth.currentUser!, newPass);
      setPassSaved(true);
      setCurrentPass('');
      setNewPass('');
      setTimeout(() => setPassSaved(false), 2000);
    } catch (e: any) {
      if (e.code === 'auth/wrong-password' || e.code === 'auth/invalid-credential') {
        setPassError('Senha atual incorreta.');
      } else {
        setPassError('Erro ao alterar senha. Tente novamente.');
      }
    }
  };

  const handleDeleteAccount = async () => {
    if (!auth.currentUser || !user) return;
    setDeleting(true);
    setDeleteError('');
    try {
      const providers = auth.currentUser.providerData.map(p => p.providerId);
      if (providers.includes('password')) {
        if (!deletePass) {
          setDeleteError('Digite sua senha para confirmar.');
          setDeleting(false);
          return;
        }
        const credential = EmailAuthProvider.credential(user.email!, deletePass);
        await reauthenticateWithCredential(auth.currentUser, credential);
      }

      const batch = writeBatch(db);
      batch.delete(doc(db, 'users', user.uid));
      if ((user as any).cpf) batch.delete(doc(db, 'cpfs', (user as any).cpf));

      const passengerRidesSnap = await getDocs(
        query(collection(db, 'corridas'), where('clienteId', '==', user.uid), where('status', 'in', ['pending', 'accepted']))
      );
      passengerRidesSnap.forEach(d => batch.update(d.ref, {
        status: 'cancelled',
        cancelledBy: user.role || 'user',
        updatedAt: new Date().toISOString(),
      }));

      if (user.role === 'driver') {
        const driverRidesSnap = await getDocs(
          query(collection(db, 'corridas'), where('driverId', '==', user.uid), where('status', '==', 'accepted'))
        );
        driverRidesSnap.forEach(d => batch.update(d.ref, {
          status: 'cancelled',
          cancelledBy: 'driver',
          updatedAt: new Date().toISOString(),
        }));
      }

      await batch.commit();
      await deleteUser(auth.currentUser);
      mockService.logout();
      onAccountDeleted();
    } catch (e: any) {
      if (e.code === 'auth/wrong-password' || e.code === 'auth/invalid-credential') {
        setDeleteError('Senha incorreta.');
      } else {
        setDeleteError('Erro ao excluir. Tente novamente.');
      }
      setDeleting(false);
    }
  };

  return (
    <div className="h-full bg-zinc-950 text-zinc-100 flex flex-col font-sans">
      <div className="p-6 pt-16 flex items-center gap-4 flex-shrink-0 border-b border-zinc-900">
        <button onClick={onBack} className="p-3 bg-zinc-900 rounded-2xl text-zinc-400 active:bg-zinc-800">
          <ChevronLeft className="w-6 h-6" />
        </button>
        <div>
          <h1 className="text-2xl font-black tracking-tighter">
            Configurações
          </h1>
          <p className="text-[10px] text-zinc-500 uppercase font-black tracking-widest">Conta e suporte</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-4">
        <div className="bg-zinc-900/50 border border-zinc-800 rounded-3xl p-5 space-y-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-zinc-800 rounded-2xl text-yellow-400">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-black uppercase tracking-widest text-zinc-300">Cidade</p>
              <p className="text-[10px] text-zinc-600 font-bold">Você só verá corridas desta localidade</p>
            </div>
          </div>
          <select
            value={city}
            onChange={e => setCity(e.target.value)}
            className="w-full bg-zinc-950 border border-zinc-700 rounded-2xl px-4 py-3 text-sm text-zinc-100 outline-none focus:border-yellow-400 transition-colors"
          >
            <option value="">Selecione sua cidade</option>
            {AVAILABLE_CITIES.map(item => <option key={item} value={item}>{item}</option>)}
          </select>
          <div className="bg-yellow-400/10 border border-yellow-400/20 rounded-2xl p-3">
            <p className="text-xs text-yellow-300 font-bold leading-snug">
              Atenção: ao mudar sua cidade, você passa a ver e receber corridas apenas dessa localidade.
            </p>
          </div>
          <button
            onClick={handleSaveCity}
            disabled={!city || city === (user as any).city || citySaving}
            className="w-full py-4 bg-yellow-400 text-zinc-950 rounded-2xl font-black uppercase tracking-widest text-xs disabled:opacity-50 flex items-center justify-center"
          >
            {citySaving ? <Loader2 className="w-4 h-4 animate-spin" /> : citySaved ? 'Cidade salva' : 'Salvar cidade'}
          </button>
        </div>

        <div className="bg-zinc-900/50 border border-zinc-800 rounded-3xl p-5 space-y-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-zinc-800 rounded-2xl text-yellow-400">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-black uppercase tracking-widest text-zinc-300">Alterar senha</p>
              <p className="text-[10px] text-zinc-600 font-bold">Use pelo menos 6 caracteres</p>
            </div>
          </div>
          <input
            type="password"
            value={currentPass}
            onChange={e => setCurrentPass(e.target.value)}
            placeholder="Senha atual"
            className="w-full bg-zinc-950 border border-zinc-700 rounded-2xl px-4 py-3 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-yellow-400 transition-colors"
          />
          <input
            type="password"
            value={newPass}
            onChange={e => setNewPass(e.target.value)}
            placeholder="Nova senha"
            className="w-full bg-zinc-950 border border-zinc-700 rounded-2xl px-4 py-3 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-yellow-400 transition-colors"
          />
          {passError && <p className="text-xs text-red-400 font-bold">{passError}</p>}
          {passSaved && <p className="text-xs text-green-400 font-bold">Senha alterada!</p>}
          <button
            onClick={handleChangePassword}
            className="w-full py-4 bg-yellow-400 text-zinc-950 rounded-2xl font-black uppercase tracking-widest text-sm active:scale-95"
          >
            Confirmar alteração
          </button>
        </div>

        <button
          onClick={openSupport}
          className="w-full bg-zinc-900/50 border border-zinc-800 rounded-3xl p-5 flex items-center gap-3 text-left active:bg-zinc-900"
        >
          <div className="p-3 bg-green-500/10 rounded-2xl text-green-400">
            <Headset className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-black uppercase tracking-widest text-zinc-300">Suporte</p>
            <p className="text-[10px] text-zinc-600 font-bold">Falar com o MotoFlash pelo WhatsApp</p>
          </div>
        </button>

        <button
          onClick={() => setShowDeleteModal(true)}
          className="w-full bg-zinc-900/50 border border-red-500/20 rounded-3xl p-5 flex items-center justify-between text-left active:bg-red-500/5"
        >
          <div className="flex items-center gap-3">
            <div className="p-3 bg-red-500/10 rounded-2xl text-red-400">
              <Trash2 className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-black uppercase tracking-widest text-red-400">Excluir conta</p>
              <p className="text-[10px] text-red-500/50 font-bold">Ação permanente</p>
            </div>
          </div>
          <AlertTriangle className="w-4 h-4 text-red-500/50" />
        </button>
      </div>

      <AnimatePresence>
        {showDeleteModal && (
          <div className="fixed inset-0 z-[400] flex items-end justify-center p-6 bg-black/90 backdrop-blur-md">
            <motion.div
              initial={{ y: '100%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0 }}
              className="w-full max-w-md bg-zinc-900 p-7 rounded-[3rem] space-y-5 border border-red-500/20"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-xl font-black text-zinc-100">Excluir conta?</h2>
                  <p className="text-zinc-500 text-xs leading-relaxed mt-2">
                    Essa ação é permanente e não pode ser desfeita. Suas corridas ativas serão canceladas.
                  </p>
                </div>
                <button onClick={() => setShowDeleteModal(false)} className="p-2 text-zinc-500">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {auth.currentUser?.providerData.some(p => p.providerId === 'password') && (
                <input
                  type="password"
                  value={deletePass}
                  onChange={e => setDeletePass(e.target.value)}
                  placeholder="Digite sua senha"
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-2xl px-4 py-3 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-red-500 transition-colors"
                />
              )}

              {deleteError && <p className="text-xs text-red-400 font-bold text-center">{deleteError}</p>}

              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => {
                    setShowDeleteModal(false);
                    setDeletePass('');
                    setDeleteError('');
                  }}
                  className="py-4 bg-zinc-800 text-zinc-400 font-bold rounded-2xl active:bg-zinc-700"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleDeleteAccount}
                  disabled={deleting}
                  className="py-4 bg-red-500 text-white font-black rounded-2xl uppercase text-xs tracking-widest active:scale-95 disabled:opacity-60 flex items-center justify-center"
                >
                  {deleting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Excluir'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
