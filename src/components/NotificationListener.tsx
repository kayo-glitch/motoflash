import React, { useState, useEffect } from 'react';
import { db } from '../lib/firebase';
import { collection, query, where, onSnapshot, doc, updateDoc, orderBy, limit } from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import { AlertTriangle, Info } from 'lucide-react';

export default function NotificationListener({ userId }: { userId: string }) {
  const [notification, setNotification] = useState<any>(null);

  useEffect(() => {
    if (!userId) return;

// Consulta REALMENTE simplificada para funcionar agora
const q = query(
  collection(db, 'users', userId, 'user_notifications'),
  where('read', '==', false)
);

    const unsubscribe = onSnapshot(q, (snapshot) => {
      if (!snapshot.empty) {
        const data = { id: snapshot.docs[0].id, ...snapshot.docs[0].data() };
        setNotification(data);
      }
    });

    return () => unsubscribe();
  }, [userId]);

  const markAsRead = async () => {
    if (!notification) return;
    try {
      const docRef = doc(db, 'users', userId, 'user_notifications', notification.id);
      await updateDoc(docRef, { read: true });
      setNotification(null);
    } catch (e) {
      console.error("Erro ao marcar como lida:", e);
    }
  };

  return (
    <AnimatePresence>
      {notification && (
        <div className="fixed inset-0 z-[999] flex items-end justify-center p-6 bg-black/60 backdrop-blur-sm">
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            className={`w-full max-w-md p-8 rounded-[3rem] shadow-2xl border-2 ${
              notification.type === 'advertencia' 
                ? 'bg-zinc-900 border-red-500/50' 
                : 'bg-zinc-900 border-blue-500/50'
            }`}
          >
            <div className="flex flex-col items-center text-center gap-4">
              <div className={`w-16 h-16 rounded-2xl flex items-center justify-center ${
                notification.type === 'advertencia' ? 'bg-red-500/20' : 'bg-blue-500/20'
              }`}>
                {notification.type === 'advertencia' ? (
                  <AlertTriangle className="w-8 h-8 text-red-500" />
                ) : (
                  <Info className="w-8 h-8 text-blue-500" />
                )}
              </div>

              <div className="space-y-2">
                <h2 className={`text-2xl font-black italic uppercase tracking-tighter ${
                  notification.type === 'advertencia' ? 'text-red-500' : 'text-blue-500'
                }`}>
                  {notification.title}
                </h2>
                <p className="text-zinc-400 text-sm leading-relaxed font-medium">
                  {notification.message}
                </p>
              </div>

              <button
                onClick={markAsRead}
                className={`w-full py-5 mt-4 rounded-2xl font-black uppercase text-sm tracking-widest transition-all active:scale-95 ${
                  notification.type === 'advertencia' 
                    ? 'bg-red-500 text-white' 
                    : 'bg-blue-500 text-white'
                }`}
              >
                Entendi
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}