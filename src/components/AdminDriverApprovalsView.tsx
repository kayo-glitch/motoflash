import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ChevronLeft, Check, Loader2, ShieldCheck, X } from 'lucide-react';
import { collection, deleteField, doc, onSnapshot, query, updateDoc, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { UserProfile } from '../types';

interface AdminDriverApprovalsViewProps {
  onBack: () => void;
}

export default function AdminDriverApprovalsView({ onBack }: AdminDriverApprovalsViewProps) {
  const [drivers, setDrivers] = useState<(UserProfile & Record<string, any>)[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingUid, setSavingUid] = useState<string | null>(null);

  useEffect(() => {
    const q = query(collection(db, 'users'), where('role', '==', 'driver'), where('verification_status', '==', 'pending_approval'));
    const unsub = onSnapshot(
      q,
      snap => {
        setDrivers(snap.docs.map(d => ({ uid: d.id, ...d.data() } as UserProfile & Record<string, any>)));
        setLoading(false);
      },
      err => {
        console.error('Erro ao carregar aprovações:', err);
        setLoading(false);
      }
    );
    return unsub;
  }, []);

  const approveDriver = async (uid: string) => {
    setSavingUid(uid);
    try {
      await updateDoc(doc(db, 'users', uid), {
        is_approved: true,
        verification_status: 'approved',
        verification_approved_at: new Date().toISOString(),
        verification_rejected_at: deleteField(),
      });
    } finally {
      setSavingUid(null);
    }
  };

  const rejectDriver = async (uid: string) => {
    setSavingUid(uid);
    try {
      await updateDoc(doc(db, 'users', uid), {
        is_approved: false,
        verification_status: 'rejected',
        verification_rejected_at: new Date().toISOString(),
      });
    } finally {
      setSavingUid(null);
    }
  };

  return (
    <div className="h-full bg-zinc-950 text-zinc-100 flex flex-col font-sans">
      <div className="p-6 pt-16 border-b border-zinc-900 flex items-center gap-4">
        <button onClick={onBack} className="p-3 bg-zinc-900 rounded-2xl text-zinc-400">
          <ChevronLeft className="w-6 h-6" />
        </button>
        <div>
          <p className="text-[10px] text-yellow-400 font-black uppercase tracking-[0.28em]">Admin</p>
          <h1 className="text-2xl font-black tracking-tight">Mototaxistas pendentes</h1>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-4">
        {loading ? (
          <div className="h-full flex items-center justify-center">
            <Loader2 className="w-8 h-8 text-yellow-400 animate-spin" />
          </div>
        ) : drivers.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-zinc-600">
            <ShieldCheck className="w-10 h-10 mb-3" />
            <p className="font-black uppercase tracking-widest text-sm">Nenhum motorista pendente</p>
          </div>
        ) : (
          drivers.map(driver => (
            <motion.div
              key={driver.uid}
              layout
              className="bg-zinc-900 border border-zinc-800 rounded-[2rem] overflow-hidden"
            >
              <div className="aspect-[3/4] bg-zinc-950">
                {driver.verification_selfie_url ? (
                  <img
                    src={driver.verification_selfie_url}
                    alt={`Selfie com documento de ${driver.displayName}`}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-zinc-700 font-black">
                    Sem imagem
                  </div>
                )}
              </div>
              <div className="p-5 space-y-4">
                <div>
                  <h2 className="text-lg font-black">{driver.displayName || 'Motorista'}</h2>
                  <p className="text-xs text-zinc-500">{driver.email || driver.uid}</p>
                  <p className="text-[10px] text-zinc-600 mt-1 uppercase font-black tracking-widest">
                    Enviado em {driver.verification_submitted_at ? new Date(driver.verification_submitted_at).toLocaleString('pt-BR') : 'data não informada'}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => rejectDriver(driver.uid)}
                    disabled={savingUid === driver.uid}
                    className="py-4 rounded-2xl bg-red-500/10 border border-red-500/25 text-red-300 font-black flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    <X className="w-4 h-4" />
                    Rejeitar
                  </button>
                  <button
                    onClick={() => approveDriver(driver.uid)}
                    disabled={savingUid === driver.uid}
                    className="py-4 rounded-2xl bg-green-500 text-zinc-950 font-black flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {savingUid === driver.uid ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                    Permitir
                  </button>
                </div>
              </div>
            </motion.div>
          ))
        )}
      </div>
    </div>
  );
}
