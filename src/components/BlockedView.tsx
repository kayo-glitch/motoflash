import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronLeft, UserX, Unlock, Loader2 } from 'lucide-react';
import { db, auth } from '../lib/firebase';
import { collection, query, where, onSnapshot, deleteDoc, doc, getDoc } from 'firebase/firestore';
import { mockService } from '../lib/mockService';

interface BlockedViewProps { onBack: () => void; }

interface BlockedUser {
  id: string;
  blockedUid: string;
  blockedName: string;
  blockedRole: string;
  createdAt: string;
}

export default function BlockedView({ onBack }: BlockedViewProps) {
  const user = mockService.getUser();
  const [blocked, setBlocked]     = useState<BlockedUser[]>([]);
  const [loading, setLoading]     = useState(true);
  const [unlocking, setUnlocking] = useState<string | null>(null);

  useEffect(() => {
    if (!user) { setLoading(false); return; }
    const q = query(
      collection(db, 'blacklist'),
      where('blockerUid', '==', user.uid)
    );

    // Timeout de segurança: se o Firestore demorar mais de 5s, para o loading
    const timeout = setTimeout(() => setLoading(false), 5000);

    const unsub = onSnapshot(
      q,
      (snap) => {
        clearTimeout(timeout);
        setBlocked(snap.docs.map(d => ({ id: d.id, ...d.data() } as BlockedUser)));
        setLoading(false);
      },
      (error) => {
        // Erro (ex: falta de índice) — para o loading e mostra vazio
        clearTimeout(timeout);
        console.error('BlackList snapshot error:', error);
        setLoading(false);
      }
    );
    return () => { clearTimeout(timeout); unsub(); };
  }, [user?.uid]);

  const handleUnblock = async (docId: string, name: string) => {
    setUnlocking(docId);
    try {
      await deleteDoc(doc(db, 'blacklist', docId));
    } catch (e) {
      console.error(e);
    } finally {
      setUnlocking(null);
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
            Usuários <span className="text-red-400 italic">Bloqueados</span>
          </h1>
          <p className="text-[10px] text-zinc-500 uppercase font-black tracking-widest">
            {blocked.length} bloqueado{blocked.length !== 1 ? 's' : ''}
          </p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-4">
        {loading && (
          <div className="flex justify-center py-12">
            <Loader2 className="w-8 h-8 text-zinc-600 animate-spin" />
          </div>
        )}

        {!loading && blocked.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 gap-4 text-center">
            <div className="w-16 h-16 bg-zinc-900 rounded-[2rem] flex items-center justify-center">
              <UserX className="w-8 h-8 text-zinc-600" />
            </div>
            <div>
              <p className="font-black text-zinc-500 uppercase tracking-widest text-sm">Nenhum bloqueio</p>
              <p className="text-zinc-700 text-xs mt-1">Você não bloqueou ninguém ainda.</p>
            </div>
          </div>
        )}

        <AnimatePresence>
          {blocked.map(b => (
            <motion.div
              key={b.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="bg-zinc-900 border border-zinc-800 rounded-[2rem] p-5 flex items-center gap-4"
            >
              <div className="w-12 h-12 bg-red-500/10 rounded-2xl flex items-center justify-center shrink-0">
                <UserX className="w-6 h-6 text-red-400" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-black text-zinc-100 truncate">Usuário anônimo</p>
                <p className="text-[10px] text-zinc-600 uppercase font-black tracking-widest">
                  {b.blockedRole === 'driver' ? 'Motorista' : 'Passageiro'} • bloqueado anonimamente
                </p>
              </div>
              <button
                onClick={() => handleUnblock(b.id, b.blockedName)}
                disabled={unlocking === b.id}
                className="flex items-center gap-2 px-4 py-2.5 bg-zinc-800 border border-zinc-700 rounded-2xl text-zinc-300 font-black text-xs uppercase tracking-widest active:bg-zinc-700 disabled:opacity-50"
              >
                {unlocking === b.id
                  ? <Loader2 className="w-4 h-4 animate-spin" />
                  : <><Unlock className="w-3.5 h-3.5" /> Desbloquear</>
                }
              </button>
            </motion.div>
          ))}
        </AnimatePresence>

        {!loading && blocked.length > 0 && (
          <p className="text-center text-xs text-zinc-700 font-bold pt-2">
            Os bloqueios são anônimos — a outra parte não sabe que foi bloqueada.
          </p>
        )}
      </div>
    </div>
  );
}