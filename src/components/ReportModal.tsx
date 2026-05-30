import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AlertTriangle, CheckCircle2, Loader2, X } from 'lucide-react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { mockService } from '../lib/mockService';

interface ReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  rideId: string;
  reportedUserId?: string | null;
  reportedLabel: string;
}

const REASONS = [
  'Direção perigosa',
  'Assédio',
  'Comportamento agressivo',
  'Cancelamento indevido',
  'Outro problema',
];

export default function ReportModal({
  isOpen,
  onClose,
  rideId,
  reportedUserId,
  reportedLabel,
}: ReportModalProps) {
  const user = mockService.getUser();
  const [reason, setReason] = useState(REASONS[0]);
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const resetAndClose = () => {
    setReason(REASONS[0]);
    setDescription('');
    setLoading(false);
    setSent(false);
    setError('');
    onClose();
  };

  const submitReport = async () => {
    if (!user || !rideId || !reportedUserId) {
      setError('Não foi possível identificar a corrida ou o usuário.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      await addDoc(collection(db, 'reports'), {
        reporter_id: user.uid,
        reported_user_id: reportedUserId,
        ride_id: rideId,
        reason,
        description: description.trim(),
        timestamp: serverTimestamp(),
        reporter_role: user.role || '',
        status: 'open',
      });
      setSent(true);
      setTimeout(resetAndClose, 1200);
    } catch (e) {
      console.error('report error:', e);
      setError('Erro ao enviar denúncia. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[420] flex items-center justify-center p-6 bg-black/85 backdrop-blur-sm">
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            className="w-full max-w-sm bg-zinc-900 border border-red-500/20 rounded-[3rem] p-6 space-y-5 text-zinc-100"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-red-500/10 rounded-2xl flex items-center justify-center">
                  <AlertTriangle className="w-6 h-6 text-red-400" />
                </div>
                <div>
                  <h2 className="text-xl font-black tracking-tighter">Reportar problema</h2>
                  <p className="text-xs text-zinc-500 font-bold">Sobre {reportedLabel}</p>
                </div>
              </div>
              <button onClick={resetAndClose} className="p-2 text-zinc-500 active:text-zinc-200">
                <X className="w-5 h-5" />
              </button>
            </div>

            {sent ? (
              <div className="py-8 flex flex-col items-center gap-3 text-center">
                <CheckCircle2 className="w-12 h-12 text-green-400" />
                <p className="font-black text-green-400">Reporte anônimo enviado</p>
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <p className="text-[10px] text-zinc-500 uppercase font-black tracking-widest">Motivo</p>
                  <div className="grid grid-cols-1 gap-2">
                    {REASONS.map(item => (
                      <button
                        key={item}
                        onClick={() => setReason(item)}
                        className={`w-full text-left px-4 py-3 rounded-2xl border font-bold text-sm transition-colors ${
                          reason === item
                            ? 'bg-red-500/10 border-red-500/40 text-red-300'
                            : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                        }`}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-[10px] text-zinc-500 uppercase font-black tracking-widest mb-2">Descrição opcional</p>
                  <textarea
                    value={description}
                    onChange={e => setDescription(e.target.value)}
                    placeholder="Conte o que aconteceu..."
                    rows={4}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl p-4 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-red-500/50 resize-none"
                  />
                </div>

                {error && <p className="text-sm text-red-400 font-bold">{error}</p>}

                <button
                  onClick={submitReport}
                  disabled={loading}
                  className="w-full py-5 bg-red-500 text-white rounded-2xl font-black uppercase tracking-widest text-sm active:scale-95 disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Enviar reporte anônimo'}
                </button>
              </>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
