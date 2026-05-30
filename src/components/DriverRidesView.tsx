import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ChevronLeft, History, MapPin, Navigation, Star, User } from 'lucide-react';
import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { mockService } from '../lib/mockService';
import ReportModal from './ReportModal';

interface DriverRidesViewProps {
  onBack: () => void;
}

function formatDate(value?: string): string {
  if (!value) return 'Data não informada';
  try {
    return new Date(value).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return value;
  }
}

function buildAddress(ride: any, prefix: 'origem' | 'destino'): string {
  if (prefix === 'origem') {
    const parts = [
      ride.origemRua && ride.origemNumero ? `${ride.origemRua}, ${ride.origemNumero}` : ride.origemRua,
      ride.origemBairro,
      ride.origemCidade,
    ].filter(Boolean);
    return parts.length ? parts.join(' - ') : ride.origemFormatado || 'Origem não informada';
  }

  const parts = [
    ride.destinoRua && ride.destinoNumero ? `${ride.destinoRua}, ${ride.destinoNumero}` : ride.destinoRua,
    ride.destinoBairro,
    ride.destinoCidade,
  ].filter(Boolean);
  return parts.length ? parts.join(' - ') : ride.destino || 'Destino não informado';
}

export default function DriverRidesView({ onBack }: DriverRidesViewProps) {
  const user = mockService.getUser();
  const [rides, setRides] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [reportRide, setReportRide] = useState<any | null>(null);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }

    const q = query(
      collection(db, 'corridas'),
      where('driverId', '==', user.uid),
      where('status', 'in', ['completed', 'archived']),
      orderBy('updatedAt', 'desc')
    );

    const unsub = onSnapshot(
      q,
      snap => {
        setRides(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      err => {
        console.error('driver rides history error:', err);
        setLoading(false);
      }
    );

    return unsub;
  }, [user?.uid]);

  return (
    <div className="h-full bg-zinc-950 text-zinc-100 flex flex-col font-sans">
      <div className="p-6 pt-16 flex items-center gap-4 flex-shrink-0 border-b border-zinc-900">
        <button onClick={onBack} className="p-3 bg-zinc-900 rounded-2xl text-zinc-400 active:bg-zinc-800">
          <ChevronLeft className="w-6 h-6" />
        </button>
        <div>
          <h1 className="text-2xl font-black tracking-tighter">
            Minhas <span className="text-yellow-400 italic">Corridas</span>
          </h1>
          <p className="text-[10px] text-zinc-500 uppercase font-black tracking-widest">
            {rides.length} corrida{rides.length !== 1 ? 's' : ''}
          </p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-3">
        {loading && (
          <div className="text-center py-16">
            <p className="text-zinc-700 font-black uppercase text-xs tracking-widest">Carregando corridas</p>
          </div>
        )}

        {!loading && rides.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
            <div className="w-16 h-16 bg-zinc-900 rounded-[2rem] flex items-center justify-center">
              <History className="w-8 h-8 text-zinc-700" />
            </div>
            <div>
              <p className="font-black text-zinc-500 uppercase tracking-widest text-sm">Nenhuma corrida ainda</p>
              <p className="text-zinc-700 text-xs mt-1">As corridas finalizadas aparecerão aqui.</p>
            </div>
          </div>
        )}

        {!loading && rides.map((ride) => {
          const origem = buildAddress(ride, 'origem');
          const destino = buildAddress(ride, 'destino');

          return (
            <motion.div
              key={ride.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-zinc-900 border border-zinc-800 rounded-[2rem] overflow-hidden"
            >
              <div className="flex items-center justify-between px-5 pt-5 pb-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 bg-yellow-400/10 rounded-xl shrink-0">
                    <User className="w-4 h-4 text-yellow-400" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-black text-zinc-100 tracking-tight truncate">
                      {ride.clienteNome || 'Passageiro MotoFlash'}
                    </p>
                    <p className="text-[10px] text-zinc-600 font-bold">{formatDate(ride.updatedAt)}</p>
                  </div>
                </div>
                {ride.ratingDriver && (
                  <div className="flex items-center gap-1 bg-zinc-800 px-2 py-1 rounded-xl shrink-0">
                    <Star className="w-3 h-3 text-yellow-400 fill-yellow-400" />
                    <span className="text-[10px] font-black text-yellow-400">{ride.ratingDriver}.0</span>
                  </div>
                )}
              </div>

              <div className="mx-4 mb-4 bg-zinc-950 rounded-[1.5rem] p-4 space-y-3">
                <div className="flex gap-3">
                  <div className="p-2 bg-blue-500/15 rounded-xl h-fit shrink-0">
                    <Navigation className="w-3.5 h-3.5 text-blue-400" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9px] text-zinc-600 uppercase font-black tracking-widest">Origem</p>
                    <p className="text-xs font-bold text-zinc-300 leading-snug">{origem}</p>
                  </div>
                </div>
                <div className="flex gap-3">
                  <div className="p-2 bg-yellow-400/15 rounded-xl h-fit shrink-0">
                    <MapPin className="w-3.5 h-3.5 text-yellow-400" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9px] text-zinc-600 uppercase font-black tracking-widest">Destino</p>
                    <p className="text-xs font-bold text-zinc-300 leading-snug">{destino}</p>
                  </div>
                </div>
              </div>

              {ride.clienteId && (
                <div className="px-4 pb-4">
                  <button
                    onClick={() => setReportRide(ride)}
                    className="w-full py-3 border border-red-500/20 text-red-400 rounded-2xl font-black uppercase text-[10px] tracking-widest active:bg-red-500/10"
                  >
                    Reportar problema
                  </button>
                </div>
              )}
            </motion.div>
          );
        })}
      </div>

      {reportRide && (
        <ReportModal
          isOpen={Boolean(reportRide)}
          onClose={() => setReportRide(null)}
          rideId={reportRide.id}
          reportedUserId={reportRide.clienteId}
          reportedLabel="o passageiro"
        />
      )}
    </div>
  );
}
