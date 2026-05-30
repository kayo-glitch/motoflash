import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Camera, Image, Loader2, ShieldCheck, Upload, XCircle, LogOut, ArrowLeft } from 'lucide-react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, storage } from '../lib/firebase';
import { mockService } from '../lib/mockService';
import { useFCMToken } from '../lib/useFCMToken';
import { UserProfile } from '../types';

interface DriverVerificationViewProps {
  user: UserProfile;
  onSubmitted: (updates: Partial<UserProfile> & Record<string, any>) => void;
  onApproved: (updates: Partial<UserProfile> & Record<string, any>) => void;
  onBackToPassenger: () => void;
  onLogout: () => void;
}

export default function DriverVerificationView({ user, onSubmitted, onApproved, onBackToPassenger, onLogout }: DriverVerificationViewProps) {
  useFCMToken(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const approvalHandledRef = useRef(false);
  const [captureMode, setCaptureMode] = useState<'camera' | 'gallery'>('camera');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>((user as any).verification_selfie_url || '');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const status = (user as any).verification_status || 'not_submitted';
  const isPending = status === 'pending_approval';
  const isRejected = status === 'rejected';

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'users', user.uid), snap => {
      const data = snap.data();
      if (!data || approvalHandledRef.current) return;
      if (data.is_approved === true || data.verification_status === 'approved') {
        approvalHandledRef.current = true;
        onApproved({
          ...data,
          is_approved: true,
          verification_status: 'approved',
        });
      }
    });
    return unsub;
  }, [user.uid, onApproved]);

  const openPicker = (mode: 'camera' | 'gallery') => {
    setCaptureMode(mode);
    setTimeout(() => fileInputRef.current?.click(), 0);
  };

  const handleFileSelected = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Envie uma imagem valida.');
      return;
    }

    setError('');
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const submitPhoto = async () => {
    if (!selectedFile || uploading) return;
    setUploading(true);
    setError('');

    try {
      const selfieRef = ref(storage, `users/${user.uid}/verification_selfie.jpg`);
      await uploadBytes(selfieRef, selectedFile, { contentType: selectedFile.type || 'image/jpeg' });
      const downloadUrl = await getDownloadURL(selfieRef);
      const updates = {
        verification_selfie_url: downloadUrl,
        verification_selfie_path: `users/${user.uid}/verification_selfie.jpg`,
        verification_status: 'pending_approval',
        verification_submitted_at: new Date().toISOString(),
        is_approved: false,
      };

      await setDoc(doc(db, 'users', user.uid), updates, { merge: true });
      const updatedUser = { ...user, ...updates } as UserProfile & Record<string, any>;
      mockService.setUser(updatedUser);
      onSubmitted(updates);
      setSelectedFile(null);
    } catch (e) {
      console.error('Erro ao enviar verificação:', e);
      setError('Não foi possível enviar agora. Tente novamente.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="h-screen w-screen bg-zinc-950 text-zinc-100 flex flex-col max-w-md mx-auto font-sans">
      <div className="p-6 pt-16 border-b border-zinc-900 flex items-center justify-between">
        <div>
          <p className="text-[10px] text-yellow-400 font-black uppercase tracking-[0.28em]">Verificação</p>
          <h1 className="text-2xl font-black tracking-tight">Cadastro de Mototaxista</h1>
        </div>
        <button onClick={onLogout} className="p-3 rounded-2xl bg-zinc-900 text-zinc-500 hover:text-red-400">
          <LogOut className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        <div className="bg-zinc-900 border border-zinc-800 rounded-[2rem] p-5">
          <div className="w-12 h-12 rounded-2xl bg-yellow-400 text-zinc-950 flex items-center justify-center mb-4">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-black mb-2">Tire uma selfie segurando sua CNH ao lado do rosto</h2>
          <p className="text-sm text-zinc-400 leading-relaxed">
            A foto precisa mostrar seu rosto e a CNH nítidos. Seu acesso como motorista fica liberado depois da aprovação manual.
          </p>
        </div>

        {isPending && !selectedFile && (
          <div className="bg-yellow-400/10 border border-yellow-400/25 rounded-[2rem] p-5">
            <p className="text-sm font-black text-yellow-300">Sua verificação está em análise.</p>
            <p className="text-xs text-zinc-400 mt-1">Quando for aprovada, você receberá uma notificação e poderá ficar online.</p>
          </div>
        )}

        {isRejected && (
          <div className="bg-red-500/10 border border-red-500/25 rounded-[2rem] p-5 flex gap-3">
            <XCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-black text-red-300">Foto rejeitada</p>
              <p className="text-xs text-zinc-400 mt-1">Envie novamente com rosto e CNH bem visíveis.</p>
            </div>
          </div>
        )}

        <input
          key={captureMode}
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture={captureMode === 'camera' ? 'user' : undefined}
          onChange={handleFileSelected}
          className="hidden"
        />

        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={() => openPicker('camera')}
            className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 text-left hover:border-yellow-400 transition-colors"
          >
            <Camera className="w-6 h-6 text-yellow-400 mb-3" />
            <span className="text-sm font-black">Abrir câmera</span>
          </button>
          <button
            onClick={() => openPicker('gallery')}
            className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 text-left hover:border-yellow-400 transition-colors"
          >
            <Image className="w-6 h-6 text-yellow-400 mb-3" />
            <span className="text-sm font-black">Enviar da galeria</span>
          </button>
        </div>

        {previewUrl && (
          <div className="space-y-4">
            <div className="aspect-[3/4] overflow-hidden rounded-[2rem] bg-zinc-900 border border-zinc-800">
              <img src={previewUrl} alt="Prévia da selfie com documento" className="w-full h-full object-cover" />
            </div>
            {selectedFile && (
              <motion.button
                whileTap={{ scale: 0.98 }}
                onClick={submitPhoto}
                disabled={uploading}
                className="w-full py-5 rounded-[1.7rem] bg-yellow-400 text-zinc-950 font-black flex items-center justify-center gap-3 disabled:opacity-60"
              >
                {uploading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Upload className="w-5 h-5" />}
                Confirmar e enviar
              </motion.button>
            )}
          </div>
        )}

        {error && <p className="text-sm font-bold text-red-400">{error}</p>}

        <button
          onClick={onBackToPassenger}
          className="w-full py-4 rounded-2xl bg-zinc-900 border border-zinc-800 text-zinc-400 font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 hover:text-yellow-400 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Voltar para passageiro
        </button>
      </div>
    </div>
  );
}
