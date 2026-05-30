import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { AlertTriangle, ChevronLeft, Clock } from 'lucide-react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../lib/firebase';

interface AdminReportsViewProps {
  onBack: () => void;
}

function formatDate(value: any): string {
  try {
    const date = value?.toDate ? value.toDate() : new Date(value);
    return date.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Data não informada';
  }
}

export default function AdminReportsView({ onBack }: AdminReportsViewProps) {
  const [reports, setReports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(collection(db, 'reports'), orderBy('timestamp', 'desc'));
    const unsub = onSnapshot(
      q,
      snap => {
        setReports(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      err => {
        console.error('reports error:', err);
        setLoading(false);
      }
    );
    return unsub;
  }, []);

  return (
    <div className="h-full bg-zinc-950 text-zinc-100 flex flex-col font-sans">
      <div className="p-6 pt-16 flex items-center gap-4 flex-shrink-0 border-b border-zinc-900">
        <button onClick={onBack} className="p-3 bg-zinc-900 rounded-2xl text-zinc-400 active:bg-zinc-800">
          <ChevronLeft className="w-6 h-6" />
        </button>
        <div>
          <h1 className="text-2xl font-black tracking-tighter">
            Reports <span className="text-red-400 italic">Admin</span>
          </h1>
          <p className="text-[10px] text-zinc-500 uppercase font-black tracking-widest">
            {reports.length} denúncia{reports.length !== 1 ? 's' : ''}
          </p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-3">
        {loading && (
          <div className="text-center py-16">
            <p className="text-zinc-700 font-black uppercase text-xs tracking-widest">Carregando denúncias</p>
          </div>
        )}

        {!loading && reports.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
            <AlertTriangle className="w-12 h-12 text-zinc-800" />
            <p className="font-black text-zinc-600 uppercase tracking-widest text-sm">Nenhum report aberto</p>
          </div>
        )}

        {!loading && reports.map(report => (
          <motion.div
            key={report.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-zinc-900 border border-red-500/20 rounded-[2rem] p-5 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="p-2 bg-red-500/10 rounded-xl shrink-0">
                <AlertTriangle className="w-4 h-4 text-red-400" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-black text-red-300">{report.reason || 'Motivo não informado'}</p>
                <p className="text-[10px] text-zinc-600 font-bold flex items-center gap-1 mt-1">
                  <Clock className="w-3 h-3" /> {formatDate(report.timestamp)}
                </p>
              </div>
              <span className="text-[9px] bg-zinc-800 text-zinc-400 px-2 py-1 rounded-full font-black uppercase">
                {report.status || 'open'}
              </span>
            </div>

            {report.description && (
              <p className="text-sm text-zinc-300 leading-relaxed bg-zinc-950 border border-zinc-800 rounded-2xl p-4">
                {report.description}
              </p>
            )}

            <div className="grid grid-cols-1 gap-2 text-[10px] font-bold text-zinc-500">
              <p><span className="text-zinc-700 uppercase font-black">Reporter:</span> {report.reporter_id}</p>
              <p><span className="text-zinc-700 uppercase font-black">Reportado:</span> {report.reported_user_id}</p>
              <p><span className="text-zinc-700 uppercase font-black">Corrida:</span> {report.ride_id}</p>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
