// src/lib/useBlacklist.ts
// Hook que carrega a blacklist do usuário atual e expõe função de bloquear

import { useState, useEffect } from 'react';
import { db } from './firebase';
import {
  collection, query, where, onSnapshot,
  addDoc
} from 'firebase/firestore';
import { mockService } from './mockService';

export function useBlacklist() {
  const user = mockService.getUser();
  const [blockedUids, setBlockedUids] = useState<Set<string>>(new Set());
  const [blockedByUids, setBlockedByUids] = useState<Set<string>>(new Set());

  // Carrega quem EU bloqueei (query simples — sem índice composto)
  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'blacklist'), where('blockerUid', '==', user.uid));
    const unsub = onSnapshot(q,
      snap => setBlockedUids(new Set(snap.docs.map(d => d.data().blockedUid as string))),
      err  => console.error('blacklist[blocker] error:', err)
    );
    return unsub;
  }, [user?.uid]);

  // Carrega quem me bloqueou (query simples — sem índice composto)
  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'blacklist'), where('blockedUid', '==', user.uid));
    const unsub = onSnapshot(q,
      snap => setBlockedByUids(new Set(snap.docs.map(d => d.data().blockerUid as string))),
      err  => console.error('blacklist[blocked] error:', err)
    );
    return unsub;
  }, [user?.uid]);

  // Verifica se há bloqueio em qualquer direção
  const isBlocked = (uid: string) => blockedUids.has(uid) || blockedByUids.has(uid);

  // Bloqueia — tenta salvar direto, ignora duplicata via try/catch
  const blockUser = async (targetUid: string, targetRole: string): Promise<'ok' | 'already' | 'error'> => {
    if (!user || !targetUid) return 'error';
    try {
      await addDoc(collection(db, 'blacklist'), {
        blockerUid:  user.uid,
        blockerRole: user.role ?? '',
        blockedUid:  targetUid,
        blockedRole: targetRole,
        createdAt:   new Date().toISOString(),
      });
      return 'ok';
    } catch (e: any) {
      console.error('blockUser error:', e?.code, e?.message);
      return 'error';
    }
  };

  return { blockedUids, blockedByUids, isBlocked, blockUser };
}