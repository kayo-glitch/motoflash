import React, { useState, useEffect } from 'react';
import { mockService } from '../lib/mockService';
import { Ride } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { Navigation, MapPin, Bell, User, History, Menu, ArrowDown, MessageCircle, Power, ShieldOff, Star, Bike, X } from 'lucide-react';
import ChatView from './ChatView';
import ReportModal from './ReportModal';
import { useFCMToken } from '../lib/useFCMToken';
import { useBlacklist } from '../lib/useBlacklist';
import { db } from '../lib/firebase';
import { collection, query, where, onSnapshot, doc, updateDoc, deleteField, setDoc, getDocs, getDoc } from 'firebase/firestore';

interface DriverViewProps {
  onOpenMenu: () => void;
  onOpenProfile?: () => void;
  onOpenRides?: () => void;
}

// ─── Helper: monta texto do endereço a partir dos campos ──
function buildAddress(ride: any, prefix: 'origem' | 'destino'): string {
  if (prefix === 'origem') {
    const parts = [
      ride.origemRua && ride.origemNumero
        ? `${ride.origemRua}, ${ride.origemNumero}`
        : ride.origemRua,
      ride.origemBairro,
      ride.origemCidade,
    ].filter(Boolean);
    return parts.length ? parts.join(' - ') : ride.origemFormatado || 'Origem não informada';
  } else {
    const parts = [
      ride.destinoRua && ride.destinoNumero
        ? `${ride.destinoRua}, ${ride.destinoNumero}`
        : ride.destinoRua,
      ride.destinoBairro,
      ride.destinoCidade,
    ].filter(Boolean);
    return parts.length ? parts.join(' - ') : ride.destino || 'Destino não informado';
  }
}

export default function DriverView({ onOpenMenu, onOpenProfile, onOpenRides }: DriverViewProps) {
  const [rides, setRides] = useState<Ride[]>([]);
  const [activeRides, setActiveRides] = useState<Ride[]>([]);
  const [selectedActiveRideId, setSelectedActiveRideId] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [isOnline, setIsOnline] = useState(false);
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [showBlockConfirm, setShowBlockConfirm] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [targetBlockUid, setTargetBlockUid] = useState<string | null>(null);

  // --- ESTADOS PARA AVALIAÇÃO ---
  const [showRatingModal, setShowRatingModal] = useState(false);
  const [ratingValue, setRatingValue] = useState(5);
  const [lastCompletedRideId, setLastCompletedRideId] = useState<string | null>(null);
  const [lastCompletedPassenger, setLastCompletedPassenger] = useState<{ uid: string; name: string } | null>(null);

  const user = mockService.getUser();
  const driverApproved = Boolean((user as any)?.is_approved || (user as any)?.isAdmin);
  const hasCompleteVehicle = Boolean(user?.vehicle?.model && user?.vehicle?.color && user?.vehicle?.plate);
  const driverCity = ((user as any)?.city || '').trim();
  const passengerRatingCacheRef = React.useRef<Record<string, number>>({});
  const { isBlocked, blockUser, blockedUids, blockedByUids } = useBlacklist();
  const activeRide = activeRides.find((ride: any) => ride.id === selectedActiveRideId) || activeRides[0] || null;
  
  // Registra token FCM
  useFCMToken((activeRide as any)?.id ?? null);

  const filterVisibleRides = (pendingRides: any[]) => {
    if (!isOnline) return [];
    return pendingRides.filter(r => !isBlocked(r.clienteId));
  };

  const withPassengerPhotos = async (items: any[]) => {
    return Promise.all(items.map(async (ride) => {
      if (!ride.clienteId) return ride;
      try {
        const snap = await getDoc(doc(db, 'users', ride.clienteId));
        const profile = snap.data() || {};
        let rating = passengerRatingCacheRef.current[ride.clienteId];

        if (!rating) {
          if (typeof profile.rating === 'number') {
            rating = profile.rating;
          } else {
            const ratingsSnap = await getDocs(query(
              collection(db, 'corridas'),
              where('clienteId', '==', ride.clienteId)
            ));
            const ratings = ratingsSnap.docs
              .map(d => d.data())
              .filter((r: any) => ['completed', 'archived'].includes(r.status))
              .map((r: any) => Number(r.ratingDriver))
              .filter((value: number) => Number.isFinite(value) && value > 0);
            rating = ratings.length
              ? ratings.reduce((sum: number, value: number) => sum + value, 0) / ratings.length
              : 5;
          }
          passengerRatingCacheRef.current[ride.clienteId] = rating;
        }

        return {
          ...ride,
          clientePhotoURL: ride.clientePhotoURL || profile.photoURL || '',
          clienteRating: rating,
        };
      } catch {
        return ride;
      }
    }));
  };

  // Carrega o status salvo do motorista. Offline significa fora de serviço.
  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(
      doc(db, 'drivers', user.uid),
      snap => setIsOnline(Boolean(snap.data()?.isOnline)),
      err => console.error('driver status error:', err)
    );
    return unsub;
  }, [user?.uid]);

  // Salva status online/offline no Firestore
  const toggleOnlineStatus = async () => {
    if (!user || togglingStatus) return;
    if (!driverApproved) return;
    setTogglingStatus(true);
    const newStatus = !isOnline;
    try {
      await setDoc(doc(db, 'drivers', user.uid), {
        isOnline: newStatus,
        city: driverCity,
        updatedAt: new Date().toISOString(),
      }, { merge: true });
      setIsOnline(newStatus);
    } catch (e) {
      console.error('Erro ao atualizar status:', e);
    } finally {
      setTogglingStatus(false);
    }
  };

  const allRidesRef = React.useRef<any[]>([]);

  useEffect(() => {
    if (!user) return;
    if (!isOnline) {
      setRides([]);
      return;
    }
    if (!driverCity) {
      setRides([]);
      return;
    }

    let initialized = false;

    const q = query(
      collection(db, "corridas"),
      where("status", "==", "pending"),
      where("city", "==", driverCity)
    );

    const unsubscribe = onSnapshot(q, async (snapshot) => {
      const pendingRides = snapshot.docs.map(d => ({
        id: d.id,
        ...d.data()
      })) as any[];

      const enrichedRides = await withPassengerPhotos(pendingRides);
      allRidesRef.current = enrichedRides;
      setRides(filterVisibleRides(enrichedRides));

      if (!initialized) {
        initialized = true;
        return;
      }

      snapshot.docChanges().forEach((change) => {
        if (change.type === "added") {
          const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/951/951-preview.mp3');
          audio.volume = 0.35;
          audio.play().catch(() => {});
        }
      });
    });

    return unsubscribe;
  }, [user?.uid, isOnline, blockedUids, blockedByUids, driverCity]);

  useEffect(() => {
    if (!user) return;

    const qActive = query(
      collection(db, "corridas"),
      where("driverId", "==", user.uid),
      where("status", "==", "accepted")
    );

    const unsubscribeActive = onSnapshot(qActive, async (snapshot) => {
      if (!snapshot.empty) {
        const accepted = await withPassengerPhotos(snapshot.docs.map(d => ({ id: d.id, ...d.data() })) as any[]);
        setActiveRides(accepted);
        setSelectedActiveRideId(prev =>
          accepted.some((ride: any) => ride.id === prev) ? prev : accepted[0]?.id ?? null
        );
        setBlocked(false);
      } else {
        setActiveRides([]);
        setSelectedActiveRideId(null);
      }
    });

    return unsubscribeActive;
  }, [user?.uid]);

  useEffect(() => {
    setRides(filterVisibleRides(allRidesRef.current));
  }, [blockedUids, blockedByUids, isOnline]);

  const acceptRide = async (rideId: string) => {
    if (!user) return;
    try {
      const activeSnap = await getDocs(query(
        collection(db, "corridas"),
        where("driverId", "==", user.uid),
        where("status", "==", "accepted")
      ));
      if (activeSnap.size >= 2) {
        alert('Você já tem 2 corridas aceitas. Finalize uma antes de aceitar outra.');
        return;
      }

      const rideRef = doc(db, "corridas", rideId);
      await updateDoc(rideRef, {
        status: 'accepted',
        driverId: user.uid,
        driverName: user.displayName || 'Piloto MotoFlash',
        driverPhotoURL: user.photoURL || '',
        driverPixKey: user.pixKey || '',
        driverVehicle: user.vehicle?.model || 'Honda CG 160',
        driverVehicleColor: user.vehicle?.color || '',
        driverPlate: user.vehicle?.plate || '',
        updatedAt: new Date().toISOString()
      });
      setSelectedActiveRideId(rideId);
    } catch (err) {
      console.error("Erro ao aceitar corrida:", err);
    }
  };

  const completeRide = async () => {
    if (!activeRide) return;
    const rideId = activeRide.id;
    const passengerUid = (activeRide as any).clienteId || '';
    const passengerName = (activeRide as any).clienteNome || 'Passageiro';
    try {
      const rideRef = doc(db, "corridas", rideId);
      await updateDoc(rideRef, {
        status: 'completed',
        updatedAt: new Date().toISOString()
      });
      // Prepara e abre o modal de avaliação
      setLastCompletedRideId(rideId);
      setLastCompletedPassenger(passengerUid ? { uid: passengerUid, name: passengerName } : null);
      setShowRatingModal(true);
    } catch (err) {
      console.error(err);
    }
  };

  const submitRating = async () => {
    if (!lastCompletedRideId) return;
    try {
      const rideRef = doc(db, "corridas", lastCompletedRideId);
      await updateDoc(rideRef, {
        ratingDriver: ratingValue 
      });
      setShowRatingModal(false);
      setLastCompletedRideId(null);
      setLastCompletedPassenger(null);
      setRatingValue(5);
    } catch (err) {
      console.error("Erro ao salvar avaliação:", err);
      setShowRatingModal(false);
    }
  };

  const returnRide = async () => {
    if (!activeRide) return;
    try {
      const rideRef = doc(db, "corridas", activeRide.id);
      await updateDoc(rideRef, {
        status: 'pending',
        driverId: deleteField(),
        driverName: deleteField()
      });
      setShowCancelConfirm(false);
    } catch (err) {
      console.error(err);
    }
  };

  // ── TELA DE CORRIDA ATIVA ──────────────────────────────
  if (activeRide) {
    const origemAtiva  = buildAddress(activeRide, 'origem');
    const destinoAtivo = buildAddress(activeRide, 'destino');
    const origemRef    = (activeRide as any).origemRef;
    const destinoRef   = (activeRide as any).destinoRef;
    const passengerRating = Number((activeRide as any).clienteRating || 5);

    return (
      <>
      <div className="flex flex-col h-full bg-zinc-950 text-zinc-100 font-sans">
        <div className="flex-1 overflow-y-auto p-6 pt-12 space-y-4">

          {activeRides.length > 1 && (
            <div className="flex gap-2">
              {activeRides.map((ride: any, index) => (
                <button
                  key={ride.id}
                  onClick={() => setSelectedActiveRideId(ride.id)}
                  className={`flex-1 py-3 rounded-2xl border font-black uppercase text-[10px] tracking-widest transition-colors ${
                    ride.id === (activeRide as any).id
                      ? 'bg-yellow-400 text-zinc-950 border-yellow-400'
                      : 'bg-zinc-900 text-zinc-500 border-zinc-800'
                  }`}
                >
                  Corrida {index + 1}
                </button>
              ))}
            </div>
          )}

          {/* Passageiro */}
          <div className="flex items-center justify-between gap-4 mb-2">
            <div className="flex items-center gap-4 min-w-0">
              {(activeRide as any).clientePhotoURL ? (
                <img
                  src={(activeRide as any).clientePhotoURL}
                  alt="Foto do passageiro"
                  className="w-14 h-14 rounded-2xl object-cover bg-zinc-900 border border-yellow-400/30 shrink-0"
                />
              ) : (
                <div className="w-14 h-14 bg-yellow-400 rounded-2xl flex items-center justify-center text-zinc-950 font-black text-xl shrink-0">
                  {((activeRide as any).clienteNome || 'P')[0]}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-black">Passageiro</p>
                <h3 className="text-2xl font-black italic tracking-tighter truncate">{(activeRide as any).clienteNome || 'Passageiro'}</h3>
              </div>
            </div>
            <div className="shrink-0 px-3 py-2 rounded-2xl bg-zinc-900 border border-yellow-400/20 flex items-center gap-1.5">
              <Star className="w-3.5 h-3.5 text-yellow-400 fill-yellow-400" />
              <span className="text-xs font-black text-yellow-400">{passengerRating.toFixed(1)}</span>
            </div>
          </div>

          {/* Endereços */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-[2.5rem] overflow-hidden shadow-2xl">
            <div className="p-6 border-b border-zinc-800">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-3 h-3 bg-blue-500 rounded-full shrink-0" />
                <p className="text-[10px] text-blue-400 uppercase font-black tracking-[0.3em]">Buscar o passageiro</p>
              </div>
              <p className="text-base font-bold text-zinc-100 leading-snug">{origemAtiva}</p>
              {origemRef && (
                <p className="mt-2 text-sm text-zinc-500 bg-zinc-800/60 rounded-xl px-3 py-2 leading-snug">
                  📍 {origemRef}
                </p>
              )}
            </div>

            <div className="flex justify-center py-3 bg-zinc-900">
              <div className="p-2 bg-zinc-800 rounded-full">
                <ArrowDown className="w-4 h-4 text-yellow-400" />
              </div>
            </div>

            <div className="p-6 border-t border-zinc-800">
              <div className="flex items-center gap-2 mb-3">
                <MapPin className="w-3 h-3 text-yellow-400 shrink-0" />
                <p className="text-[10px] text-yellow-400 uppercase font-black tracking-[0.3em]">Levar o passageiro</p>
              </div>
              <p className="text-base font-bold text-zinc-100 leading-snug">{destinoAtivo}</p>
              {destinoRef && (
                <p className="mt-2 text-sm text-zinc-500 bg-zinc-800/60 rounded-xl px-3 py-2 leading-snug">
                  📍 {destinoRef}
                </p>
              )}
            </div>
          </div>

          <button
            onClick={() => { setChatOpen(true); setUnread(0); }}
            className="w-full py-5 bg-zinc-900 border border-zinc-800 rounded-[2rem] flex items-center justify-center gap-3 text-zinc-300 font-black uppercase text-sm tracking-widest active:bg-zinc-800 relative"
          >
            <MessageCircle className="w-5 h-5 text-yellow-400" />
            Chat com Passageiro
            {unread > 0 && (
              <span className="absolute top-3 right-5 w-5 h-5 bg-red-500 rounded-full text-white text-[10px] font-black flex items-center justify-center">
                {unread}
              </span>
            )}
          </button>

          <div className="bg-green-500/10 border border-green-500/20 rounded-2xl px-4 py-3">
            <p className="text-[11px] text-green-300 font-black uppercase tracking-widest text-center leading-snug">
              Finalize a corrida somente quando deixar o passageiro no local
            </p>
          </div>

          <button
            onClick={completeRide}
            className="w-full py-10 bg-green-500 text-zinc-950 rounded-[2.5rem] font-black text-3xl italic uppercase tracking-tighter shadow-2xl active:scale-95 transition-transform"
          >
            Finalizar Corrida
          </button>

          <button
            onClick={() => setShowCancelConfirm(true)}
            className="w-full py-4 rounded-[2rem] border border-red-500/25 bg-red-500/10 text-red-400 font-black uppercase text-[10px] tracking-widest active:bg-red-500/15 transition-colors"
          >
            Cancelar Corrida
          </button>

          {isOnline && activeRides.length < 2 && rides.length > 0 && (
            <div className="pt-4 border-t border-zinc-900 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-[10px] text-zinc-500 uppercase font-black tracking-widest">Próximas corridas</p>
                <span className="text-[10px] text-yellow-400 font-black">{activeRides.length}/2 aceitas</span>
              </div>
              {rides.map((ride: any) => {
                const origemTexto = buildAddress(ride, 'origem');
                const destinoTexto = buildAddress(ride, 'destino');

                return (
                  <div key={ride.id} className="bg-zinc-900 border border-zinc-800 rounded-[2rem] p-4 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {ride.clientePhotoURL ? (
                          <img
                            src={ride.clientePhotoURL}
                            alt="Foto do passageiro"
                            className="w-11 h-11 rounded-2xl object-cover bg-zinc-950 border border-yellow-400/20 shrink-0"
                          />
                        ) : (
                          <div className="w-11 h-11 bg-yellow-400 rounded-2xl flex items-center justify-center text-zinc-950 font-black shrink-0">
                            {(ride.clienteNome || 'P')[0]}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-black text-zinc-100 truncate">{ride.clienteNome || 'Passageiro'}</p>
                          <p className="text-[10px] uppercase tracking-widest text-zinc-600 font-black">Solicitação disponível</p>
                        </div>
                      </div>
                      <button
                        onClick={() => acceptRide(ride.id)}
                        className="px-4 py-3 bg-yellow-400 text-zinc-950 rounded-2xl font-black uppercase text-[10px] tracking-widest active:scale-95 shrink-0"
                      >
                        Aceitar
                      </button>
                    </div>
                    <div className="bg-zinc-950 rounded-2xl border border-zinc-800 overflow-hidden">
                      <div className="p-3 border-b border-zinc-800">
                        <p className="text-[9px] text-blue-400 uppercase font-black tracking-widest mb-1">Buscar</p>
                        <p className="text-xs font-bold text-zinc-300 leading-snug">{origemTexto}</p>
                      </div>
                      <div className="p-3">
                        <p className="text-[9px] text-yellow-400 uppercase font-black tracking-widest mb-1">Levar</p>
                        <p className="text-xs font-bold text-zinc-300 leading-snug">{destinoTexto}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeRides.length >= 2 && (
            <div className="bg-zinc-900 border border-zinc-800 rounded-[2rem] p-4 text-center">
              <p className="text-[10px] text-zinc-500 uppercase font-black tracking-widest">Limite de 2 corridas aceitas</p>
            </div>
          )}
        </div>
      </div>

      <ChatView
        rideId={(activeRide as any).id}
        isOpen={chatOpen}
        onClose={() => setChatOpen(false)}
        onUnreadChange={setUnread}
      />
      <ReportModal
        isOpen={showReport}
        onClose={() => setShowReport(false)}
        rideId={(activeRide as any).id}
        reportedUserId={(activeRide as any).clienteId}
        reportedLabel="o passageiro"
      />

      <AnimatePresence>
        {showCancelConfirm && (
          <div className="fixed inset-0 z-[300] flex items-center justify-center p-6 bg-black/70 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.85, opacity: 0 }}
              className="w-full max-w-sm bg-zinc-100 text-zinc-950 border border-red-200 p-7 rounded-[2rem] text-center space-y-5 shadow-2xl"
            >
              <div className="w-14 h-14 bg-red-100 rounded-2xl flex items-center justify-center mx-auto">
                <X className="w-7 h-7 text-red-600" />
              </div>
              <div>
                <h2 className="text-2xl font-black tracking-tighter mb-2">Cancelar corrida?</h2>
                <p className="text-sm text-zinc-700 font-medium leading-relaxed">
                  Tem certeza que deseja cancelar esta corrida? Ela voltará para a fila de chamadas.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  onClick={() => setShowCancelConfirm(false)}
                  className="py-4 bg-white text-zinc-800 font-black rounded-2xl border border-zinc-300 active:bg-zinc-200"
                >
                  Voltar
                </button>
                <button
                  onClick={returnRide}
                  className="py-4 bg-red-600 text-white font-black rounded-2xl uppercase tracking-widest text-sm active:scale-95 active:bg-red-500"
                >
                  Cancelar
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── MODAL CONFIRMAÇÃO DE BLOQUEIO ────────────────── */}
      <AnimatePresence>
        {showBlockConfirm && (
          <div className="fixed inset-0 z-[300] flex items-center justify-center p-6 bg-black/80 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.85, opacity: 0 }}
              className="w-full max-w-sm bg-zinc-900 border border-red-500/20 p-8 rounded-[3rem] text-center space-y-5"
            >
              <div className="w-16 h-16 bg-red-500/10 rounded-[1.5rem] flex items-center justify-center mx-auto">
                <ShieldOff className="w-8 h-8 text-red-400" />
              </div>
              <div>
                <h2 className="text-2xl font-black tracking-tighter mb-2">Bloquear Passageiro?</h2>
                <p className="text-sm text-zinc-500 leading-relaxed">
                  O bloqueio é <span className="font-black text-zinc-300">anônimo</span> — ele não saberá que foi bloqueado. Vocês simplesmente não aparecerão mais um para o outro.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  onClick={() => setShowBlockConfirm(false)}
                  className="py-5 bg-zinc-800 text-zinc-100 font-black rounded-2xl border border-zinc-700 active:bg-zinc-700"
                >
                  Cancelar
                </button>
                <button
                  onClick={async () => {
                    const uid = targetBlockUid;
                    setShowBlockConfirm(false);
                    setTargetBlockUid(null);
                    if (!uid) return;
                    setBlocking(true);
                    try {
                      const resultado = await blockUser(uid, 'passenger');
                      if (resultado === 'ok') setBlocked(true);
                    } finally {
                      setBlocking(false);
                    }
                  }}
                  disabled={blocking}
                  className="py-5 bg-red-500 text-white font-black rounded-2xl uppercase tracking-widest text-sm flex items-center justify-center gap-2 active:scale-95 active:bg-red-400 disabled:opacity-60 shadow-lg shadow-red-500/20"
                >
                  {blocking
                    ? <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                    : <><ShieldOff className="w-4 h-4" /> Bloquear</>
                  }
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      </>
    );
  }

  // ── TELA PRINCIPAL DO MOTORISTA ────────────────────────
  return (
    <div className="flex flex-col h-full bg-zinc-950 text-zinc-100 font-sans">
      <div className="p-5 pt-14 border-b border-zinc-900 bg-zinc-950/50 backdrop-blur-md">
        <div className="flex justify-between items-center mb-4">
          <button onClick={onOpenMenu} className="p-3 bg-zinc-900 rounded-[1.25rem] text-zinc-400 hover:text-yellow-400 transition-colors">
            <Menu className="w-6 h-6" />
          </button>
          <div className="relative p-3 bg-zinc-900 border border-zinc-800 rounded-2xl">
            <Bell className="w-5 h-5 text-yellow-400" />
            {rides.length > 0 && (
              <div className="absolute top-0 right-0 w-4 h-4 bg-red-500 rounded-full border-[3px] border-zinc-950 flex items-center justify-center">
                <span className="text-[8px] font-black text-white">{rides.length}</span>
              </div>
            )}
            {rides.length > 0 && (
              <div className="absolute right-0 top-full mt-2 px-3 py-1.5 rounded-full bg-yellow-400 text-zinc-950 text-[9px] font-black uppercase tracking-widest whitespace-nowrap shadow-lg shadow-yellow-400/10">
                Passageiros em espera
              </div>
            )}
          </div>
        </div>

        <motion.button
          whileTap={{ scale: 0.97 }}
          onClick={toggleOnlineStatus}
          disabled={togglingStatus || !driverApproved}
          className={`w-full py-3.5 rounded-[1.5rem] flex items-center justify-between px-4 transition-all ${
            !driverApproved
              ? 'bg-zinc-900 border-2 border-red-500/30 opacity-80'
              : isOnline
              ? 'bg-green-500/15 border-2 border-green-500/40'
              : 'bg-zinc-900 border-2 border-zinc-800'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-2xl flex items-center justify-center transition-all ${
              isOnline ? 'bg-green-500 shadow-lg shadow-green-500/30' : 'bg-zinc-800'
            }`}>
              <Power className={`w-5 h-5 ${isOnline ? 'text-zinc-950' : 'text-zinc-500'}`} />
            </div>
            <div className="text-left">
              <p className={`font-black text-sm tracking-tight ${isOnline ? 'text-green-400' : 'text-zinc-400'}`}>
                {!driverApproved ? 'Verificação pendente' : isOnline ? 'Você está disponível' : 'Você está fora de serviço'}
              </p>
              <p className="text-[10px] text-zinc-600 uppercase font-black tracking-widest">
                {!driverApproved ? 'Aguarde aprovação para ficar online' : isOnline ? 'Recebendo chamadas' : 'Toque para ficar online'}
              </p>
            </div>
          </div>
          <div className={`w-12 h-7 rounded-full transition-all relative ${isOnline ? 'bg-green-500' : 'bg-zinc-700'}`}>
            <motion.div
              animate={{ x: isOnline ? 20 : 2 }}
              transition={{ type: 'spring', stiffness: 300, damping: 25 }}
              className="absolute top-1 w-5 h-5 bg-white rounded-full shadow-md"
            />
          </div>
        </motion.button>

        {!hasCompleteVehicle && (
          <button
            onClick={onOpenProfile}
            className="mt-3 w-full p-4 rounded-[1.5rem] bg-yellow-400/10 border border-yellow-400/25 flex items-center gap-3 text-left active:scale-[0.99] transition-transform"
          >
            <div className="w-10 h-10 rounded-2xl bg-yellow-400 text-zinc-950 flex items-center justify-center shrink-0">
              <Bike className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-black text-yellow-300">Complete os dados da sua moto para começar</p>
              <p className="text-[10px] text-zinc-500 uppercase font-black tracking-widest mt-0.5">Modelo, cor e placa</p>
            </div>
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <AnimatePresence initial={false}>
          {rides.length === 0 ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="h-full flex flex-col items-center justify-center text-center py-20"
            >
              <Navigation className="w-10 h-10 text-zinc-800 mb-4" />
              <p className="text-lg font-black text-zinc-600 uppercase tracking-widest">
                {isOnline ? 'Silêncio no Rádio' : 'Você está offline'}
              </p>
            </motion.div>
          ) : (
            rides.map((ride: any) => {
              const origemTexto  = buildAddress(ride, 'origem');
              const destinoTexto = buildAddress(ride, 'destino');

              return (
                <motion.div
                  key={ride.id}
                  layout
                  initial={{ x: -20, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  exit={{ x: 20, opacity: 0 }}
                  className="bg-zinc-900 border border-red-500/25 rounded-[2rem] flex flex-col gap-3 shadow-xl mb-3 overflow-hidden"
                >
                  <div className="flex justify-between items-center gap-3 px-5 pt-5">
                    <div className="flex items-center gap-3 min-w-0">
                      {ride.clientePhotoURL ? (
                        <img
                          src={ride.clientePhotoURL}
                          alt="Foto do passageiro"
                          className="w-11 h-11 rounded-2xl object-cover bg-zinc-950 border border-red-500/20 shrink-0"
                        />
                      ) : (
                        <div className="bg-red-500/10 p-3 rounded-2xl">
                          <User className="text-red-500 w-5 h-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                           <h3 className="font-black text-base text-zinc-100 tracking-tighter italic truncate">
                             {ride.clienteNome || 'Passageiro'}
                           </h3>
                           {/* EXIBIÇÃO DE REPUTAÇÃO DO PASSAGEIRO */}
                           <div className="flex items-center gap-1 bg-zinc-800 px-2 py-0.5 rounded-lg">
                             <Star className="w-3 h-3 text-yellow-400 fill-yellow-400" />
                             <span className="text-[10px] font-black text-yellow-400">{ride.clienteRating || '5.0'}</span>
                           </div>
                        </div>
                        <p className="text-[10px] uppercase tracking-widest text-zinc-500 font-black">Solicitação Ativa</p>
                      </div>
                    </div>
                    <div className="text-[9px] text-zinc-600 font-black uppercase tracking-widest text-right leading-tight max-w-[82px] shrink-0">
                      Pagamento direto
                    </div>
                  </div>

                  <div className="mx-4 bg-zinc-950 rounded-[1.5rem] border border-zinc-800 overflow-hidden">
                    <div className="p-3 border-b border-zinc-800">
                    <p className="text-[9px] text-blue-400 uppercase font-black tracking-[0.25em] mb-1">Buscar o passageiro</p>
                      <p className="text-xs font-bold text-zinc-200 leading-snug line-clamp-2">{origemTexto}</p>
                    </div>
                    <div className="p-3 border-t border-zinc-800">
                      <p className="text-[9px] text-yellow-400 uppercase font-black tracking-[0.25em] mb-1">Levar o passageiro</p>
                      <p className="text-xs font-bold text-zinc-200 leading-snug line-clamp-2">{destinoTexto}</p>
                    </div>
                  </div>

                  <div className="px-4 pb-4">
                    <button
                      onClick={() => acceptRide(ride.id)}
                      className="w-full py-4 bg-yellow-400 text-zinc-950 font-black rounded-[1.5rem] uppercase text-base italic tracking-tighter active:scale-95 transition-transform"
                    >
                      ACEITAR AGORA
                    </button>
                  </div>
                </motion.div>
              );
            })
          )}
        </AnimatePresence>
      </div>

      {/* --- MODAL DE AVALIAÇÃO DO PASSAGEIRO --- */}
      <AnimatePresence>
        {showRatingModal && (
          <div className="fixed inset-0 z-[400] flex items-center justify-center p-6 bg-black/90 backdrop-blur-md">
            <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.8, opacity: 0 }}
              className="w-full max-w-sm bg-zinc-900 p-8 rounded-[3rem] text-center space-y-8 border border-zinc-800">
              <div className="w-16 h-16 bg-yellow-400 rounded-2xl flex items-center justify-center mx-auto">
                <Star className="w-8 h-8 text-zinc-950 fill-zinc-950" />
              </div>
              <div>
                <h2 className="text-3xl font-black italic tracking-tighter mb-1 uppercase">Avalie o Passageiro</h2>
                <p className="text-zinc-500 text-xs uppercase tracking-widest font-bold">Como foi a viagem?</p>
              </div>
              <div className="flex justify-center gap-3">
                {[1,2,3,4,5].map(s => (
                  <button key={s} onClick={() => setRatingValue(s)} className="active:scale-90 transition-transform">
                    <Star className={`w-10 h-10 ${ratingValue >= s ? 'text-yellow-400 fill-yellow-400' : 'text-zinc-700'}`} />
                  </button>
                ))}
              </div>
              <button onClick={submitRating} className="w-full py-6 bg-yellow-400 text-zinc-950 rounded-3xl font-black uppercase tracking-widest text-sm active:scale-95">
                Finalizar e Avaliar
              </button>
              {lastCompletedPassenger && (
                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => setShowReport(true)}
                    className="py-4 rounded-2xl bg-zinc-950 border border-red-500/25 text-red-300 font-black uppercase tracking-widest text-[10px] active:bg-red-500/10"
                  >
                    Reportar problema
                  </button>
                  <button
                    onClick={() => {
                      setTargetBlockUid(lastCompletedPassenger.uid);
                      setShowBlockConfirm(true);
                    }}
                    disabled={blocked}
                    className="py-4 rounded-2xl bg-zinc-950 border border-zinc-700 text-zinc-300 font-black uppercase tracking-widest text-[10px] active:bg-zinc-800 disabled:opacity-50"
                  >
                    {blocked ? 'Bloqueado' : 'Bloquear'}
                  </button>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ReportModal
        isOpen={showReport}
        onClose={() => setShowReport(false)}
        rideId={lastCompletedRideId || ''}
        reportedUserId={lastCompletedPassenger?.uid}
        reportedLabel="o passageiro"
      />

      {/* ── MODAL CONFIRMAÇÃO DE BLOQUEIO APÓS CORRIDA ─── */}
      <AnimatePresence>
        {showBlockConfirm && (
          <div className="fixed inset-0 z-[430] flex items-center justify-center p-6 bg-black/70 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.85, opacity: 0 }}
              className="w-full max-w-sm bg-zinc-100 text-zinc-950 border border-red-200 p-7 rounded-[2rem] text-center space-y-5 shadow-2xl"
            >
              <div className="w-14 h-14 bg-red-100 rounded-2xl flex items-center justify-center mx-auto">
                <ShieldOff className="w-7 h-7 text-red-600" />
              </div>
              <div>
                <h2 className="text-2xl font-black tracking-tighter mb-2">Bloquear Passageiro?</h2>
                <p className="text-sm text-zinc-700 font-medium leading-relaxed">
                  O bloqueio é <span className="font-black text-zinc-950">anônimo</span> — ele não saberá que foi bloqueado. Vocês simplesmente não aparecerão mais um para o outro.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  onClick={() => setShowBlockConfirm(false)}
                  className="py-4 bg-white text-zinc-800 font-black rounded-2xl border border-zinc-300 active:bg-zinc-200"
                >
                  Cancelar
                </button>
                <button
                  onClick={async () => {
                    const uid = targetBlockUid;
                    setShowBlockConfirm(false);
                    setTargetBlockUid(null);
                    if (!uid) return;
                    setBlocking(true);
                    try {
                      const resultado = await blockUser(uid, 'passenger');
                      if (resultado === 'ok') setBlocked(true);
                    } finally {
                      setBlocking(false);
                    }
                  }}
                  disabled={blocking}
                  className="py-4 bg-red-600 text-white font-black rounded-2xl uppercase tracking-widest text-sm flex items-center justify-center gap-2 active:scale-95 active:bg-red-500 disabled:opacity-60"
                >
                  {blocking
                    ? <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                    : <><ShieldOff className="w-4 h-4" /> Bloquear</>
                  }
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <div className="p-6 border-t border-zinc-900 bg-zinc-950/90 backdrop-blur-xl flex justify-around items-center mb-10">
        <button className="flex flex-col items-center gap-1.5 text-yellow-400 px-4 py-2 bg-zinc-900 rounded-2xl border border-zinc-800">
          <Navigation className="w-5 h-5" />
          <span className="text-[9px] uppercase font-black tracking-widest">Início</span>
        </button>
        <button
          onClick={onOpenRides}
          className="flex flex-col items-center gap-1.5 text-zinc-500 px-4 py-2 rounded-2xl active:bg-zinc-900 active:text-yellow-400 transition-colors"
        >
          <History className="w-5 h-5" />
          <span className="text-[9px] uppercase font-black tracking-widest">Corridas</span>
        </button>
        <button
          onClick={onOpenProfile}
          className="flex flex-col items-center gap-1.5 text-zinc-500 px-4 py-2 rounded-2xl active:bg-zinc-900 active:text-yellow-400 transition-colors"
        >
          <User className="w-5 h-5" />
          <span className="text-[9px] uppercase font-black tracking-widest">Perfil</span>
        </button>
      </div>
    </div>
  );
}
