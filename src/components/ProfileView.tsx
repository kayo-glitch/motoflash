import React, { useRef, useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ChevronLeft, Star, Check, X, Pencil,
  Phone, Mail, CreditCard, Bike, User, Loader2,
  Navigation, RefreshCw, AlertTriangle, Camera
} from 'lucide-react';
import { mockService } from '../lib/mockService';
import { db, auth, storage } from '../lib/firebase';
import { 
  doc, updateDoc, setDoc, collection,
  query, where, getDocs
} from 'firebase/firestore';
import { updateProfile } from 'firebase/auth';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { UserProfile, UserRole } from '../types';

interface ProfileViewProps {
  onBack: () => void;
  onRoleChange?: (newRole: UserRole) => void;
  onProfileUpdated?: (updates: Partial<UserProfile> & Record<string, any>) => void;
}

interface FieldProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  icon: React.ReactNode;
  hint?: string;
}

// ── Validação CPF ─────────────────────────────────────────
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

function Field({ label, value, onChange, placeholder, icon, hint }: FieldProps) {
  return (
    <div className="bg-zinc-900/50 border border-zinc-800 rounded-3xl p-5 space-y-3">
      <div className="flex items-center gap-3">
        <div className="p-3 bg-zinc-800 rounded-2xl text-yellow-400 shrink-0">{icon}</div>
        <div className="flex-1">
          <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-black mb-1">{label}</p>
          <input type="text" value={value} onChange={e => onChange(e.target.value)}
            placeholder={placeholder || label}
            className="w-full bg-transparent text-zinc-100 font-bold outline-none placeholder-zinc-600 text-sm border-b border-zinc-700 pb-1 focus:border-yellow-400 transition-colors" />
        </div>
      </div>
      {hint && <p className="text-[9px] text-zinc-600 font-bold uppercase tracking-widest leading-tight">{hint}</p>}
    </div>
  );
}

export default function ProfileView({ onBack, onRoleChange, onProfileUpdated }: ProfileViewProps) {
  const [user, setUser]     = useState<UserProfile | null>(mockService.getUser());
  const [saving, setSaving] = useState(false);
  const [saved, setSaved]   = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [displayName,  setDisplayName]  = useState(user?.displayName || '');
  const [phone,        setPhone]        = useState(user?.phone || '');
  const [photoURL,     setPhotoURL]     = useState(user?.photoURL || '');
  const [photoUploading, setPhotoUploading] = useState(false);
  const [cropSource, setCropSource] = useState<string | null>(null);
  const [cropZoom, setCropZoom] = useState(1);
  const [cropX, setCropX] = useState(0);
  const [cropY, setCropY] = useState(0);
  const [pixKey,       setPixKey]       = useState(user?.pixKey || '');
  const [vehicleModel, setVehicleModel] = useState(user?.vehicle?.model || '');
  const [vehicleColor, setVehicleColor] = useState(user?.vehicle?.color || '');
  const [vehiclePlate, setVehiclePlate] = useState(user?.vehicle?.plate || '');
  const [cpf,          setCpf]          = useState(() => {
    const raw = (user as any)?.cpf || '';
    return raw ? formatCPF(raw) : '';
  });

  // Troca de perfil
  const [showRoleConfirm, setShowRoleConfirm] = useState(false);
  const [roleLoading,     setRoleLoading]     = useState(false);
  const [roleSaved,       setRoleSaved]       = useState(false);
  const trustMessages = [
    'Sua segurança em primeiro lugar: mantenha sua foto atualizada.',
    'Perfil com foto gera 50% mais confiança nas corridas.',
  ];
  const [trustMessageIndex, setTrustMessageIndex] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setTrustMessageIndex(prev => (prev + 1) % trustMessages.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, []);

  // ── BUSCA DE ESTATÍSTICAS REAIS ──
  useEffect(() => {
    const fetchStats = async () => {
      if (!user?.uid) return;
      
      const fieldToQuery = user.role === 'driver' ? 'driverId' : 'clienteId';
      const q = query(
        collection(db, 'corridas'),
        where(fieldToQuery, '==', user.uid),
        where('status', 'in', ['completed', 'archived'])
      );
      
      try {
        const snap = await getDocs(q);
        setUser(prev => prev ? { ...prev, totalRides: snap.size } as any : null);
      } catch (e) {
        console.error("Erro ao buscar stats:", e);
      }
    };

    fetchStats();
  }, [user?.uid, user?.role]);

  if (!user) return null;

  const targetRole: UserRole = user.role === 'passenger' ? 'driver' : 'passenger';
  const targetLabel  = targetRole === 'driver' ? 'Mototaxista' : 'Passageiro';
  const currentLabel = user.role  === 'driver' ? 'Mototaxista' : 'Passageiro';

  const uploadProfilePhoto = async (blob: Blob) => {
    if (!user) return;
    setPhotoUploading(true);
    try {
      const photoRef = ref(storage, `profile_photos/${user.uid}/avatar-${Date.now()}.jpg`);
      await uploadBytes(photoRef, blob, { contentType: 'image/jpeg' });
      const downloadURL = await getDownloadURL(photoRef);
      await updateDoc(doc(db, 'users', user.uid), { photoURL: downloadURL });
      if (auth.currentUser) await updateProfile(auth.currentUser, { photoURL: downloadURL });

      const updated = { ...user, photoURL: downloadURL };
      setPhotoURL(downloadURL);
      mockService.setUser(updated);
      setUser(updated);
      onProfileUpdated?.({ photoURL: downloadURL });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      console.error('Erro ao enviar foto:', e);
      alert('Erro ao enviar foto. Tente novamente.');
    } finally {
      setPhotoUploading(false);
      setCropSource(null);
      setCropZoom(1);
      setCropX(0);
      setCropY(0);
    }
  };

  const cropImageToBlob = (src: string, zoom: number, offsetX: number, offsetY: number): Promise<Blob> => {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        const size = 512;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) { reject(new Error('Canvas indisponível')); return; }

        const baseScale = Math.max(size / image.width, size / image.height);
        const scale = baseScale * zoom;
        const width = image.width * scale;
        const height = image.height * scale;
        const x = (size - width) / 2 + (offsetX / 100) * (size / 2);
        const y = (size - height) / 2 + (offsetY / 100) * (size / 2);

        ctx.fillStyle = '#09090b';
        ctx.fillRect(0, 0, size, size);
        ctx.drawImage(image, x, y, width, height);
        canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Falha ao recortar')), 'image/jpeg', 0.9);
      };
      image.onerror = reject;
      image.src = src;
    });
  };

  const confirmCrop = async () => {
    if (!cropSource) return;
    try {
      const blob = await cropImageToBlob(cropSource, cropZoom, cropX, cropY);
      await uploadProfilePhoto(blob);
    } catch (e) {
      console.error('Erro ao recortar foto:', e);
      alert('Erro ao recortar foto. Tente novamente.');
    }
  };

  const handlePhotoSelected = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !user) return;

    if (!file.type.startsWith('image/')) {
      alert('Escolha uma imagem da galeria.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      alert('A foto deve ter no máximo 5 MB.');
      return;
    }

    if (cropSource) URL.revokeObjectURL(cropSource);
    setCropSource(URL.createObjectURL(file));
    setCropZoom(1);
    setCropX(0);
    setCropY(0);
  };

  // ── Salvar perfil ──
  const handleSave = async () => {
    setSaving(true);
    try {
      const updates: any = { displayName, phone, pixKey, photoURL: photoURL.trim() };
      if (user.role === 'driver') {
        updates.vehicle = { model: vehicleModel, color: vehicleColor, plate: vehiclePlate };
      }
      await updateDoc(doc(db, 'users', user.uid), updates);
      if (auth.currentUser && (displayName !== user.displayName || photoURL !== user.photoURL)) {
        await updateProfile(auth.currentUser, { displayName, photoURL: photoURL.trim() || null });
      }
      const updated = { ...user, ...updates };
      mockService.setUser(updated);
      setUser(updated);
      onProfileUpdated?.(updates);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) { console.error(e); }
    finally { setSaving(false); }
  };

  // ── Trocar perfil ──
  const handleRoleSwitch = async () => {
    setRoleLoading(true);
    try {
      const updates: Record<string, any> = { role: targetRole };
      if (targetRole === 'driver' && (user as any).isAdmin) {
        updates.is_approved = true;
        updates.verification_status = 'approved';
      } else if (targetRole === 'driver' && (user as any).is_approved !== true) {
        updates.is_approved = false;
        updates.verification_status = (user as any).verification_status || 'not_submitted';
      }
      await setDoc(doc(db, 'users', user.uid), updates, { merge: true });
      const updated = { ...user, ...updates };
      mockService.setUser(updated);
      setUser(updated);
      onRoleChange?.(targetRole);
      setRoleSaved(true);
      setShowRoleConfirm(false);
      setTimeout(() => setRoleSaved(false), 2000);
    } catch (e) { console.error(e); }
    finally { setRoleLoading(false); }
  };

  return (
    <div className="h-full bg-zinc-950 text-zinc-100 flex flex-col font-sans">
      {/* Header */}
      <div className="p-6 pt-16 flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-4">
          <button onClick={onBack} className="p-3 bg-zinc-900 rounded-2xl text-zinc-400">
            <ChevronLeft className="w-6 h-6" />
          </button>
          <h1 className="text-2xl font-black tracking-tighter">
            Meu <span className="text-yellow-400 italic">Perfil</span>
          </h1>
        </div>
        <button onClick={handleSave} disabled={saving}
          className={`flex items-center gap-2 px-5 py-3 rounded-2xl font-black text-sm uppercase tracking-widest transition-all active:scale-95 ${
            saved ? 'bg-green-500 text-zinc-950' : 'bg-yellow-400 text-zinc-950'
          } disabled:opacity-60`}>
          {saving ? <Loader2 className="w-4 h-4 animate-spin" />
            : saved ? <><Check className="w-4 h-4" /> Salvo!</>
            : <><Pencil className="w-4 h-4" /> Salvar</>}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-6 pb-12 space-y-4">

        {/* Avatar */}
        <div className="flex flex-col items-center text-center py-4">
          <div className="relative mb-4">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={photoUploading}
              className="relative active:scale-95 transition-transform disabled:opacity-70"
              aria-label="Alterar foto do perfil"
            >
              {photoURL ? (
                <img
                  src={photoURL}
                  alt="Foto do perfil"
                  className="w-28 h-28 rounded-[2.5rem] object-cover bg-zinc-900 border-2 border-yellow-400 shadow-lg shadow-yellow-400/20"
                />
              ) : (
                <div className="w-28 h-28 rounded-[2.5rem] bg-yellow-400 flex items-center justify-center text-zinc-950 font-black text-4xl shadow-lg shadow-yellow-400/20">
                  {displayName?.[0]?.toUpperCase() || '?'}
                </div>
              )}
              <div className="absolute inset-0 rounded-[2.5rem] bg-black/0 hover:bg-black/20 transition-colors" />
              <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 bg-yellow-400 text-zinc-950 px-3 py-1 rounded-full font-black text-[10px] uppercase tracking-widest flex items-center gap-1 shadow-lg">
                {photoUploading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Camera className="w-3 h-3" />}
                {photoUploading ? 'Enviando' : 'Tirar Foto'}
              </div>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoSelected}
              className="hidden"
            />
            <div className="absolute -bottom-2 -right-2 bg-zinc-900 border border-zinc-700 text-yellow-400 px-3 py-1 rounded-full font-black text-xs flex items-center gap-1">
              <Star className="w-3 h-3 fill-yellow-400" /> {user.rating?.toFixed(1) || '5.0'}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <p className="text-zinc-500 text-xs uppercase tracking-widest font-black">{currentLabel}</p>
            {roleSaved && (
              <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="text-green-400 text-xs font-black">
                ✅ Perfil atualizado!
              </motion.span>
            )}
          </div>
          <motion.p
            key={trustMessageIndex}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-3 max-w-xs text-xs text-zinc-500 font-bold leading-relaxed"
          >
            {trustMessages[trustMessageIndex]}
          </motion.p>
        </div>

        {/* Campos básicos */}
        <Field label="Nome" value={displayName} onChange={setDisplayName}
          placeholder="Seu nome completo" icon={<User className="w-5 h-5" />} />

        <Field label="Telefone" value={phone} onChange={setPhone}
          placeholder="(00) 00000-0000" icon={<Phone className="w-5 h-5" />} />

        {/* CPF */}
        <div className="bg-zinc-900/50 border border-zinc-800 rounded-3xl p-5 space-y-3">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-zinc-800 rounded-2xl text-yellow-400 shrink-0">
              <span className="text-xs font-black">CPF</span>
            </div>
            <div className="flex-1">
              <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-black mb-1">CPF</p>
              <div className="relative">
                <input
                  type="text"
                  value={cpf}
                  readOnly
                  placeholder="Não informado"
                  className="w-full bg-transparent text-zinc-400 font-bold outline-none placeholder-zinc-600 text-sm border-b border-zinc-800 pb-1 pr-6 cursor-default"
                />
                {cpf.replace(/\D/g, '').length === 11 && (
                  <span className="absolute right-0 bottom-2 text-xs font-black text-green-400">
                    ✓
                  </span>
                )}
              </div>
            </div>
          </div>
          <p className="text-[9px] text-zinc-600 font-bold uppercase tracking-widest leading-tight">CPF bloqueado para alteração após cadastro</p>
        </div>

        {/* Email (só leitura) */}
        <div className="bg-zinc-900/50 border border-zinc-800 rounded-3xl p-5">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-zinc-800 rounded-2xl text-zinc-500 shrink-0"><Mail className="w-5 h-5" /></div>
            <div>
              <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-black mb-1">E-mail</p>
              <p className="font-bold text-zinc-400 text-sm">{user.email || 'Não informado'}</p>
            </div>
          </div>
        </div>

        {/* Dados do motorista */}
        {user.role === 'driver' && (
          <>
            <Field label="Chave Pix" value={pixKey} onChange={setPixKey}
              placeholder="Telefone, e-mail ou CPF"
              icon={<CreditCard className="w-5 h-5 text-green-500" />}
              hint="Mostrada aos passageiros para recebimento via Pix" />

            <div className="bg-zinc-900/50 border border-zinc-800 rounded-3xl p-5 space-y-4">
              <div className="flex items-center gap-3 mb-2">
                <div className="p-3 bg-zinc-800 rounded-2xl text-yellow-400 shrink-0"><Bike className="w-5 h-5" /></div>
                <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-black">Dados da Moto</p>
              </div>
              <div className="space-y-3 pl-2">
                {[
                  { label: 'Modelo', value: vehicleModel, onChange: setVehicleModel, placeholder: 'Ex: Honda Titan 160' },
                  { label: 'Cor',    value: vehicleColor, onChange: setVehicleColor, placeholder: 'Ex: Vermelha' },
                  { label: 'Placa',  value: vehiclePlate, onChange: setVehiclePlate, placeholder: 'Ex: ABC-1234' },
                ].map(f => (
                  <div key={f.label}>
                    <p className="text-[9px] text-zinc-600 uppercase font-black tracking-widest mb-1">{f.label}</p>
                    <input type="text" value={f.value} onChange={e => f.onChange(e.target.value)}
                      placeholder={f.placeholder}
                      className="w-full bg-transparent text-zinc-100 font-bold outline-none placeholder-zinc-600 text-sm border-b border-zinc-800 pb-1 focus:border-yellow-400 transition-colors" />
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {/* Trocar perfil */}
        <div className="bg-zinc-900/50 border border-zinc-800 rounded-3xl overflow-hidden">
          <button onClick={() => setShowRoleConfirm(!showRoleConfirm)} className="w-full p-5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <RefreshCw className="w-4 h-4 text-yellow-400" />
              <p className="text-sm font-black uppercase tracking-widest text-zinc-400">
                Mudar para <span className="text-yellow-400">{targetLabel}</span>
              </p>
            </div>
            {showRoleConfirm ? <X className="w-4 h-4 text-zinc-500" /> : <Pencil className="w-4 h-4 text-zinc-500" />}
          </button>
          <AnimatePresence>
            {showRoleConfirm && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                className="px-5 pb-5 space-y-4 overflow-hidden">
                <div className="grid grid-cols-2 gap-3">
                  <div className={`p-4 rounded-2xl border-2 flex flex-col items-center gap-2 transition-all ${user.role === 'passenger' ? 'border-yellow-400 bg-yellow-400/10' : 'border-zinc-700 bg-zinc-950/50 opacity-40'}`}>
                    <Navigation className={`w-6 h-6 ${user.role === 'passenger' ? 'text-yellow-400' : 'text-zinc-600'}`} />
                    <p className="text-xs font-black uppercase tracking-widest text-zinc-300">Passageiro</p>
                    {user.role === 'passenger' && <span className="text-[9px] bg-yellow-400 text-zinc-950 px-2 py-0.5 rounded-full font-black uppercase">Atual</span>}
                  </div>
                  <div className={`p-4 rounded-2xl border-2 flex flex-col items-center gap-2 transition-all ${user.role === 'driver' ? 'border-yellow-400 bg-yellow-400/10' : 'border-zinc-700 bg-zinc-950/50 opacity-40'}`}>
                    <Bike className={`w-6 h-6 ${user.role === 'driver' ? 'text-yellow-400' : 'text-zinc-600'}`} />
                    <p className="text-xs font-black uppercase tracking-widest text-zinc-300">Mototaxista</p>
                    {user.role === 'driver' && <span className="text-[9px] bg-yellow-400 text-zinc-950 px-2 py-0.5 rounded-full font-black uppercase">Atual</span>}
                  </div>
                </div>
                <div className="flex items-start gap-3 bg-yellow-400/5 border border-yellow-400/20 rounded-2xl p-4">
                  <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    Ao trocar para <strong className="text-zinc-200">{targetLabel}</strong>, sua tela vai mudar imediatamente. Você pode trocar de volta quando quiser.
                  </p>
                </div>
                <button onClick={handleRoleSwitch} disabled={roleLoading}
                  className="w-full py-4 bg-yellow-400 text-zinc-950 rounded-2xl font-black uppercase tracking-widest text-sm active:scale-95 transition-transform disabled:opacity-60 flex items-center justify-center gap-2">
                  {roleLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <><RefreshCw className="w-4 h-4" /> Confirmar: virar {targetLabel}</>}
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Stats Dinâmicos */}
        <div className="grid grid-cols-2 gap-4 pt-2">
          <div className="bg-zinc-900 p-6 rounded-[2.5rem] text-center border border-zinc-800">
            <p className="text-zinc-500 text-[10px] uppercase tracking-widest font-black mb-1">Viagens</p>
            <p className="text-2xl font-black text-yellow-400">
              {(user as any).totalRides || '0'}
            </p>
          </div>
          <div className="bg-zinc-900 p-6 rounded-[2.5rem] text-center border border-zinc-800">
            <p className="text-zinc-500 text-[10px] uppercase tracking-widest font-black mb-1">Avaliação</p>
            <p className="text-2xl font-black text-yellow-400">
              {user.rating ? user.rating.toFixed(1) : '5.0'}
            </p>
          </div>
        </div>
      </div>

      <AnimatePresence>
        {cropSource && (
          <div className="fixed inset-0 z-[420] flex items-end justify-center p-6 bg-black/90 backdrop-blur-md">
            <motion.div
              initial={{ y: '100%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0 }}
              className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-[3rem] p-6 space-y-5"
            >
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-black tracking-tighter">Ajustar foto</h2>
                  <p className="text-xs text-zinc-500 font-bold">Centralize seu rosto no quadro.</p>
                </div>
                <button
                  onClick={() => {
                    URL.revokeObjectURL(cropSource);
                    setCropSource(null);
                    setCropZoom(1);
                    setCropX(0);
                    setCropY(0);
                  }}
                  className="p-2 text-zinc-500 active:text-zinc-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="mx-auto w-64 h-64 rounded-[2rem] overflow-hidden bg-zinc-950 border-2 border-yellow-400/40">
                <img
                  src={cropSource}
                  alt="Prévia do corte"
                  className="w-full h-full object-cover"
                  style={{ transform: `translate(${cropX}%, ${cropY}%) scale(${cropZoom})` }}
                />
              </div>

              <div className="space-y-3">
                <p className="text-[10px] text-zinc-500 uppercase font-black tracking-widest">Ajuste o corte</p>
                <input
                  type="range"
                  min="1"
                  max="2"
                  step="0.05"
                  value={cropZoom}
                  onChange={e => setCropZoom(Number(e.target.value))}
                  className="w-full accent-yellow-400"
                />
                <input
                  type="range"
                  min="-40"
                  max="40"
                  step="1"
                  value={cropX}
                  onChange={e => setCropX(Number(e.target.value))}
                  className="w-full accent-yellow-400"
                />
                <input
                  type="range"
                  min="-40"
                  max="40"
                  step="1"
                  value={cropY}
                  onChange={e => setCropY(Number(e.target.value))}
                  className="w-full accent-yellow-400"
                />
              </div>

              <button
                onClick={confirmCrop}
                disabled={photoUploading}
                className="w-full py-5 bg-yellow-400 text-zinc-950 rounded-2xl font-black uppercase tracking-widest text-sm active:scale-95 disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {photoUploading ? <Loader2 className="w-5 h-5 animate-spin" /> : <><Camera className="w-4 h-4" /> Salvar Foto</>}
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
