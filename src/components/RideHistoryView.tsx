import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { AlertTriangle, ChevronLeft, Clock, CreditCard, MapPin, Navigation, Star, User } from 'lucide-react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { mockService } from '../lib/mockService';
import ReportModal from './ReportModal';

interface RideHistoryViewProps {
  onBack: () => void;
}

const FINAL_STATUSES = ['completed', 'archived', 'cancelled'];

function getRideDate(ride: any): Date {
  const raw = ride.updatedAt || ride.timestamp || ride.createdAt;
  if (raw?.toDate) return raw.toDate();
  const date = raw ? new Date(raw) : new Date(0);
  return Number.isNaN(date.getTime()) ? new Date(0) : date;
}

function formatDate(ride: any): string {
  const date = getRideDate(ride);
  if (date.getTime() === 0) return 'Data não informada';
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDay(date: Date): string {
  if (date.getTime() === 0) return 'Data não informada';
  return date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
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
  return parts.length ? parts.join(' - ') : ride.destino || ride.destination || 'Destino não informado';
}

function statusLabel(status: string): string {
  if (status === 'cancelled') return 'Cancelada';
  if (status === 'archived') return 'Finalizada';
  if (status === 'completed') return 'Finalizada';
  return status || 'Finalizada';
}

export default function RideHistoryView({ onBack }: RideHistoryViewProps) {
  const user = mockService.getUser();
  const [rides, setRides] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [reportRide, setReportRide] = useState<any | null>(null);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }

    const ownerField = user.role === 'driver' ? 'driverId' : 'clienteId';
    const q = query(
      collection(db, 'corridas'),
      where(ownerField, '==', user.uid),
      where('status', 'in', FINAL_STATUSES)
    );

    const unsub = onSnapshot(
      q,
      snap => {
        const items = snap.docs
          .map(d => ({ id: d.id, ...d.data() }))
          .sort((a, b) => getRideDate(b).getTime() - getRideDate(a).getTime());
        setRides(items);
        setLoading(false);
      },
      err => {
        console.error('ride history error:', err);
        setLoading(false);
      }
    );

    return unsub;
  }, [user?.uid, user?.role]);

  const isDriver = user?.role === 'driver';
  const groupedRides = rides.reduce((groups, ride) => {
    const day = formatDay(getRideDate(ride));
    const existing = groups.find(group => group.day === day);
    if (existing) {
      existing.rides.push(ride);
    } else {
      groups.push({ day, rides: [ride] });
    }
    return groups;
  }, [] as { day: string; rides: any[] }[]);

  return (
    <div className="h-full bg-zinc-950 text-zinc-100 flex flex-col font-sans">
      <div className="p-6 pt-16 flex items-center gap-4 flex-shrink-0 border-b border-zinc-900">
        <button onClick={onBack} className="p-3 bg-zinc-900 rounded-2xl text-zinc-400 active:bg-zinc-800">
          <ChevronLeft className="w-6 h-6" />
        </button>
        <div>
          <h1 className="text-2xl font-black tracking-tighter">
            Histórico <span className="text-yellow-400 italic">de Corridas</span>
          </h1>
          <p className="text-[10px] text-zinc-500 uppercase font-black tracking-widest">
            {rides.length} corrida{rides.length !== 1 ? 's' : ''}
          </p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-3">
        {loading && (
          <div className="text-center py-16">
            <p className="text-zinc-700 font-black uppercase text-xs tracking-widest">Carregando histórico</p>
          </div>
        )}

        {!loading && rides.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
            <Clock className="w-12 h-12 text-zinc-800" />
            <p className="font-black text-zinc-600 uppercase tracking-widest text-sm">Nenhuma corrida finalizada</p>
          </div>
        )}

        {!loading && groupedRides.map((group) => (
          <div key={group.day} className="space-y-3">
            <div className="py-2 flex items-center justify-between border-b border-zinc-900">
              <p className="text-sm font-black text-zinc-100">{group.day}</p>
              <span className="text-[10px] text-yellow-400 bg-yellow-400/10 border border-yellow-400/20 px-3 py-1 rounded-full font-black uppercase tracking-widest">
                {group.rides.length} corrida{group.rides.length !== 1 ? 's' : ''}
              </span>
            </div>

            {group.rides.map((ride) => {
          const reportedUserId = isDriver ? ride.clienteId : ride.driverId;
          const reportedLabel = isDriver ? 'o passageiro' : 'o motorista';
          const status = statusLabel(ride.status);
          const isCancelled = ride.status === 'cancelled';

          return (
            <motion.div
              key={ride.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className={`bg-zinc-900 border rounded-[2rem] overflow-hidden ${
                isCancelled ? 'border-red-500/20' : 'border-zinc-800'
              }`}
            >
              <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`p-2 rounded-xl shrink-0 ${isCancelled ? 'bg-red-500/10' : 'bg-yellow-400/10'}`}>
                    {isCancelled
                      ? <AlertTriangle className="w-4 h-4 text-red-400" />
                      : <MapPin className="w-4 h-4 text-yellow-400" />}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-black text-zinc-100 tracking-tight truncate">
                      {isDriver ? (ride.clienteNome || 'Passageiro') : (ride.driverName || 'Motorista não informado')}
                    </p>
                    <p className="text-[10px] text-zinc-600 font-bold">{formatDate(ride)}</p>
                  </div>
                </div>
                <span className={`text-[9px] px-2 py-1 rounded-full font-black uppercase shrink-0 ${
                  isCancelled ? 'bg-red-500/10 text-red-400' : 'bg-green-500/10 text-green-400'
                }`}>
                  {status}
                </span>
              </div>

              <div className="mx-4 mb-4 bg-zinc-950 rounded-[1.5rem] p-4 space-y-3">
                <div className="flex gap-3">
                  <div className="p-2 bg-blue-500/15 rounded-xl h-fit shrink-0">
                    <Navigation className="w-3.5 h-3.5 text-blue-400" />
                  </div>
                  <div>
                    <p className="text-[9px] text-zinc-600 uppercase font-black tracking-widest">Origem</p>
                    <p className="text-xs font-bold text-zinc-300 leading-snug">{buildAddress(ride, 'origem')}</p>
                  </div>
                </div>
                <div className="flex gap-3">
                  <div className="p-2 bg-yellow-400/15 rounded-xl h-fit shrink-0">
                    <MapPin className="w-3.5 h-3.5 text-yellow-400" />
                  </div>
                  <div>
                    <p className="text-[9px] text-zinc-600 uppercase font-black tracking-widest">Destino</p>
                    <p className="text-xs font-bold text-zinc-300 leading-snug">{buildAddress(ride, 'destino')}</p>
                  </div>
                </div>
              </div>

              <div className="mx-4 mb-4 grid grid-cols-2 gap-2">
                {ride.cancelledBy && (
                  <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-3">
                    <p className="text-[9px] text-zinc-600 uppercase font-black">Cancelada por</p>
                    <p className="text-xs font-black text-red-400">{ride.cancelledBy === 'passenger' ? 'Passageiro' : 'Motorista'}</p>
                  </div>
                )}
                {!isDriver && ride.driverVehicle && (
                  <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-3 col-span-2">
                    <p className="text-[9px] text-zinc-600 uppercase font-black">Moto</p>
                    <p className="text-xs font-bold text-zinc-300">
                      {ride.driverVehicle}
                      {ride.driverVehicleColor ? ` · ${ride.driverVehicleColor}` : ''}
                      {ride.driverPlate ? ` · ${ride.driverPlate}` : ''}
                    </p>
                  </div>
                )}
                {isDriver && (
                  <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-3 col-span-2">
                    <p className="text-[9px] text-zinc-600 uppercase font-black">Passageiro</p>
                    <p className="text-xs font-bold text-zinc-300 flex items-center gap-2">
                      <User className="w-3 h-3 text-zinc-500" /> {ride.clienteNome || 'Passageiro'}
                    </p>
                  </div>
                )}
                {ride.driverPixKey && !isDriver && (
                  <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-3 col-span-2">
                    <p className="text-[9px] text-zinc-600 uppercase font-black">Pix do motorista</p>
                    <p className="text-xs font-bold font-mono text-yellow-400 flex items-center gap-2">
                      <CreditCard className="w-3 h-3" /> {ride.driverPixKey}
                    </p>
                  </div>
                )}
                {(ride.rating || ride.ratingDriver) && (
                  <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-3 col-span-2">
                    <p className="text-[9px] text-zinc-600 uppercase font-black">Avaliação</p>
                    <p className="text-xs font-bold text-yellow-400 flex items-center gap-1">
                      <Star className="w-3 h-3 fill-yellow-400" />
                      {isDriver ? ride.ratingDriver : ride.rating}.0
                    </p>
                  </div>
                )}
              </div>

              {reportedUserId && (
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
        ))}
      </div>

      {reportRide && (
        <ReportModal
          isOpen={Boolean(reportRide)}
          onClose={() => setReportRide(null)}
          rideId={reportRide.id}
          reportedUserId={isDriver ? reportRide.clienteId : reportRide.driverId}
          reportedLabel={isDriver ? 'o passageiro' : 'o motorista'}
        />
      )}
    </div>
  );
}
