import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Send, MessageCircle, Bike, User, BellOff, Bell } from 'lucide-react';
import { db, getMessagingInstance, onMessage } from '../lib/firebase';
import {
  collection, doc, increment, onSnapshot,
  orderBy, query, serverTimestamp, updateDoc, writeBatch
} from 'firebase/firestore';
import { mockService } from '../lib/mockService';

interface Message {
  id: string;
  text: string;
  senderId: string;
  senderName: string;
  senderRole: 'passenger' | 'driver';
  createdAt: any;
}

interface ChatViewProps {
  rideId: string;
  isOpen: boolean;
  onClose: () => void;
  onUnreadChange?: (count: number) => void;
}

const QUICK_PASSENGER = [
  'Já estou te esperando 👍',
  'Pode vir, estou na frente',
  'Quanto tempo falta?',
  'Ok, obrigado!',
];

const QUICK_DRIVER = [
  'Estou a caminho! 🏍️',
  'Chego em 5 minutos',
  'Pode me aguardar na calçada',
  'Já estou chegando!',
];

export default function ChatView({ rideId, isOpen, onClose, onUnreadChange }: ChatViewProps) {
  const user = mockService.getUser();
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [notifStatus, setNotifStatus] = useState<'unknown' | 'granted' | 'denied'>('unknown');
  const bottomRef = useRef<HTMLDivElement>(null);
  const seenIds = useRef<Set<string>>(new Set());
  const unreadCount = useRef(0);
  const isOpenRef = useRef(isOpen);

  useEffect(() => { isOpenRef.current = isOpen; }, [isOpen]);

  const quickReplies = user?.role === 'driver' ? QUICK_DRIVER : QUICK_PASSENGER;

  // ── Status de notificação ────────────────────────────
  useEffect(() => {
    if (!('Notification' in window)) return;
    if (Notification.permission === 'granted') setNotifStatus('granted');
    if (Notification.permission === 'denied') setNotifStatus('denied');
  }, []);

  // ── Notificação quando app está em FOREGROUND ────────
  useEffect(() => {
    const unsub = onMessage(getMessagingInstance(), (payload) => {
      // App aberto: só mostra se o chat estiver fechado
      if (isOpenRef.current) return;

      const title = payload.notification?.title || 'MotoFlash';
      const body = payload.notification?.body || 'Nova mensagem';

      // Notificação nativa simples como fallback visual
      if (Notification.permission === 'granted') {
        new Notification(title, { body, icon: '/icon-192.png', tag: 'motoflash-chat' });
      }
    });
    return unsub;
  }, []);

  // ── Listener de mensagens (badge local) ─────────────
  useEffect(() => {
    if (!rideId) return;
    const q = query(
      collection(db, 'corridas', rideId, 'mensagens'),
      orderBy('createdAt', 'asc')
    );
    return onSnapshot(q, snap => {
      const msgs = snap.docs.map(d => ({ id: d.id, ...d.data() } as Message));
      setMessages(msgs);

      snap.docChanges().forEach(change => {
        if (change.type !== 'added') return;
        const msg = { id: change.doc.id, ...change.doc.data() } as Message;

        if (seenIds.current.has(msg.id)) return;
        seenIds.current.add(msg.id);

        if (msg.senderRole === user?.role) return;

        if (!isOpenRef.current) {
          unreadCount.current += 1;
          onUnreadChange?.(unreadCount.current);
        }
      });
    });
  }, [rideId]);

  // ── Zera badge quando abre ───────────────────────────
  useEffect(() => {
    if (isOpen) {
      unreadCount.current = 0;
      onUnreadChange?.(0);
      if (rideId && user?.role) {
        const unreadField = user.role === 'driver' ? 'unreadDriver' : 'unreadPassenger';
        updateDoc(doc(db, 'corridas', rideId), { [unreadField]: 0 }).catch(() => {});
      }
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
    }
  }, [isOpen, rideId, user?.role]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    }
  }, [messages]);

  const send = async (msg: string) => {
    const trimmed = msg.trim();
    if (!trimmed || !user || sending) return;
    setSending(true);
    setText('');
    try {
      const batch = writeBatch(db);
      const messageRef = doc(collection(db, 'corridas', rideId, 'mensagens'));
      const rideRef = doc(db, 'corridas', rideId);
      const targetUnreadField = user.role === 'driver' ? 'unreadPassenger' : 'unreadDriver';

      batch.set(messageRef, {
        text: trimmed,
        senderId: user.uid,
        senderName: user.displayName || 'Usuário',
        senderRole: user.role,
        createdAt: serverTimestamp(),
      });
      batch.update(rideRef, {
        lastMessage: trimmed,
        lastMessageAt: serverTimestamp(),
        lastMessageSenderId: user.uid,
        [targetUnreadField]: increment(1),
      });
      await batch.commit();
    } catch (e) {
      console.error(e);
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(text); }
  };

  const formatTime = (ts: any) => {
    if (!ts?.toDate) return '';
    return ts.toDate().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  };

  const isMe = (msg: Message) => msg.senderRole === user?.role;

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[300]"
          />
          <motion.div
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 260 }}
            className="fixed bottom-0 left-0 right-0 z-[310] flex flex-col bg-zinc-950 rounded-t-[2.5rem] border-t border-yellow-400/20 shadow-2xl shadow-black/60"
            style={{ maxHeight: '85dvh', maxWidth: 448, margin: '0 auto' }}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-5 border-b border-zinc-900 bg-zinc-950 flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-yellow-400/10 rounded-2xl">
                  <MessageCircle className="w-5 h-5 text-yellow-400" />
                </div>
                <div>
                  <h3 className="font-black text-base tracking-tight">Chat da Corrida</h3>
                  <p className="text-[10px] text-zinc-500 uppercase font-black tracking-widest">
                    {user?.role === 'driver' ? 'Fale com o passageiro' : 'Fale com o piloto'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {notifStatus === 'denied' && (
                  <div className="flex items-center gap-1.5 px-3 py-1.5 bg-red-500/10 border border-red-500/20 rounded-xl">
                    <BellOff className="w-3.5 h-3.5 text-red-400" />
                    <span className="text-[9px] text-red-400 font-black uppercase">Bloqueado</span>
                  </div>
                )}
                {notifStatus === 'granted' && (
                  <div className="flex items-center gap-1.5 px-3 py-1.5 bg-green-500/10 border border-green-500/20 rounded-xl">
                    <Bell className="w-3.5 h-3.5 text-green-400" />
                    <span className="text-[9px] text-green-400 font-black uppercase">Ativo</span>
                  </div>
                )}
                <button onClick={onClose} className="p-2.5 bg-zinc-900 rounded-2xl text-zinc-500 active:bg-zinc-800">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Aviso se notificação bloqueada */}
            {notifStatus === 'denied' && (
              <div className="mx-4 mt-3 p-3 bg-red-500/10 border border-red-500/20 rounded-2xl flex-shrink-0">
                <p className="text-xs text-red-400 font-bold text-center leading-snug">
                  Notificações bloqueadas. Ative nas configurações do navegador para receber alertas com a tela bloqueada.
                </p>
              </div>
            )}

            {/* Mensagens */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 min-h-[200px] bg-zinc-950">
              {messages.length === 0 && (
                <div className="flex flex-col items-center justify-center h-32 gap-2 text-center">
                  <MessageCircle className="w-8 h-8 text-zinc-800" />
                  <p className="text-xs text-zinc-600 font-bold uppercase tracking-widest">Nenhuma mensagem ainda</p>
                  <p className="text-[10px] text-zinc-700">Use as respostas rápidas abaixo 👇</p>
                </div>
              )}
              {messages.map((msg, i) => {
                const mine = isMe(msg);
                const showName = i === 0 || messages[i - 1].senderRole !== msg.senderRole;
                return (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                  >
                    {showName && !mine && (
                      <div className="flex items-center gap-1.5 mb-1 ml-1">
                        {msg.senderRole === 'driver'
                          ? <Bike className="w-3 h-3 text-yellow-400" />
                          : <User className="w-3 h-3 text-blue-400" />
                        }
                        <span className="text-[10px] font-black text-zinc-500 uppercase tracking-widest">
                          {msg.senderName}
                        </span>
                      </div>
                    )}
                    <div className={`max-w-[78%] px-4 py-3 rounded-2xl text-sm font-medium leading-snug border ${
                      mine
                        ? 'bg-yellow-400/10 border-yellow-400/35 text-yellow-100 rounded-br-sm'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-100 rounded-bl-sm'
                    }`}>
                      {msg.text}
                    </div>
                    <span className="text-[9px] text-zinc-700 mt-1 mx-1 font-bold">
                      {formatTime(msg.createdAt)}
                    </span>
                  </motion.div>
                );
              })}
              <div ref={bottomRef} />
            </div>

            {/* Respostas rápidas */}
            <div className="px-4 py-2 flex gap-2 overflow-x-auto flex-shrink-0 border-t border-zinc-900 bg-zinc-950">
              {quickReplies.map(q => (
                <button
                  key={q}
                  onClick={() => send(q)}
                  className="shrink-0 px-4 py-2 bg-zinc-900 border border-zinc-800 rounded-full text-xs font-bold text-zinc-300 active:bg-zinc-800 active:border-yellow-400/30 whitespace-nowrap"
                >
                  {q}
                </button>
              ))}
            </div>

            {/* Input */}
            <div className="px-4 pb-8 pt-3 flex gap-3 items-end flex-shrink-0 bg-zinc-950">
              <textarea
                value={text}
                onChange={e => setText(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Digite uma mensagem..."
                rows={1}
                className="flex-1 bg-zinc-900 border border-zinc-800 rounded-2xl px-4 py-3 text-sm text-zinc-100 placeholder-zinc-600 outline-none resize-none focus:border-yellow-400/70 transition-colors leading-snug"
                style={{ maxHeight: 96 }}
              />
              <button
                onClick={() => send(text)}
                disabled={!text.trim() || sending}
                className="p-3.5 bg-yellow-400 rounded-2xl text-zinc-950 disabled:opacity-30 active:scale-95 transition-all shrink-0"
              >
                <Send className="w-5 h-5" />
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
