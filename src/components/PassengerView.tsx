import React, { useState, useEffect } from 'react';
import { mockService } from '../lib/mockService';
import { Ride } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import {
  MapPin, Navigation, Clock, CheckCircle2, CreditCard,
  Menu, Bike, Share2, Star, X, Loader2, ChevronRight,
  ArrowRight, MessageCircle, Home, Briefcase
} from 'lucide-react';
import { db } from '../lib/firebase';
import {
  collection, addDoc, serverTimestamp,
  query, where, onSnapshot, doc, updateDoc, getDoc,
} from 'firebase/firestore';
import ChatView from './ChatView';
import ReportModal from './ReportModal';
import { useFCMToken } from '../lib/useFCMToken';
import { useBlacklist } from '../lib/useBlacklist';
import { ShieldOff } from 'lucide-react';

interface AddressForm { rua: string; }
const emptyAddress = (): AddressForm => ({ rua: '' });
const formatAddress = (a: AddressForm): string => a.rua.trim();
interface PassengerViewProps { onOpenMenu: () => void }

// Estrutura de local salvo (compatível com SavedAddressesView)
interface SavedLocation {
  id: string;
  label: string;
  address: string;
  icon: 'home' | 'work' | 'pin';
}

function LocationIcon({ type }: { type: 'home' | 'work' | 'pin' }) {
  if (type === 'home') return <Home className="w-4 h-4" />;
  if (type === 'work') return <Briefcase className="w-4 h-4" />;
  return <MapPin className="w-4 h-4" />;
}

function iconColor(type: 'home' | 'work' | 'pin') {
  if (type === 'home') return 'text-yellow-400';
  if (type === 'work') return 'text-blue-400';
  return 'text-purple-400';
}

function iconBg(type: 'home' | 'work' | 'pin') {
  if (type === 'home') return 'bg-yellow-400/15 border-yellow-400/20';
  if (type === 'work') return 'bg-blue-400/15 border-blue-400/20';
  return 'bg-purple-400/15 border-purple-400/20';
}

export default function PassengerView({ onOpenMenu }: PassengerViewProps) {
  const user = mockService.getUser();

  const [currentRide,  setCurrentRide]  = useState<Ride | null>(null);
  useFCMToken((currentRide as any)?.id ?? null);
  const { blockUser } = useBlacklist();
  const [blocking, setBlocking] = useState(false);
  const [blocked,  setBlocked]  = useState(false);
  const [showBlockConfirm, setShowBlockConfirm] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [targetBlockUid, setTargetBlockUid] = useState<string | null>(null);
  const [loading,      setLoading]      = useState(false);
  const [showForm,     setShowForm]     = useState(false);
  const [showConfirm,  setShowConfirm]  = useState(false);
  const [showRating,   setShowRating]   = useState(false);
  const [ratingValue,  setRatingValue]  = useState(5);
  const [chatOpen,     setChatOpen]     = useState(false);
  const [unread,       setUnread]       = useState(0);
  const [step,         setStep]         = useState<'origem' | 'destino'>('origem');
  const [origem,       setOrigem]       = useState<AddressForm>(emptyAddress());
  const [destino,      setDestino]      = useState<AddressForm>(emptyAddress());
  const [pendingDemandCount, setPendingDemandCount] = useState(0);

  // ── Locais salvos ─────────────────────────────────────
  const savedLocations: SavedLocation[] = (() => {
    if (!user) return [];
    const locs: SavedLocation[] = [];
    // Locais do novo formato (favorite_locations)
    const extras = (user as any).favorite_locations as SavedLocation[] | undefined;
    if (Array.isArray(extras) && extras.length > 0) return extras;
    // Fallback para formato antigo (savedAddresses)
    if (user.savedAddresses?.home)
      locs.push({ id: 'home', label: 'Casa', address: user.savedAddresses.home, icon: 'home' });
    if (user.savedAddresses?.work)
      locs.push({ id: 'work', label: 'Trabalho', address: user.savedAddresses.work, icon: 'work' });
    return locs;
  })();

  // ── Corrida ativa ─────────────────────────────────────
  useEffect(() => {
    if (!user) return;

    // Duas queries simples ao invés de uma com 'in' (evita índice composto)
    // Query 1: corridas pendentes/aceitas
    const qAtiva = query(
      collection(db, 'corridas'),
      where('clienteId', '==', user.uid),
      where('status', 'in', ['pending', 'accepted'])
    );

    // Query 2: corrida recém-concluída (esperando avaliação)
    const qConcluida = query(
      collection(db, 'corridas'),
      where('clienteId', '==', user.uid),
      where('status', '==', 'completed')
    );

    const processar = (docs: any[]) => {
      if (docs.length === 0) { setCurrentRide(null); return; }
      const rd =
        docs.find((d: any) => d.status === 'completed') ||
        docs.find((d: any) => d.status === 'accepted')  ||
        docs[0];
      setCurrentRide({
        ...rd,
        passengerName: rd.clienteNome,
        destination:   rd.destino,
        status:        rd.status,
        driverInfo: (rd.status === 'accepted' || rd.status === 'completed') ? {
          name:    rd.driverName    || 'Piloto MotoFlash',
          rating:  4.9,
          pixKey:  rd.driverPixKey  || null,
          photoURL: rd.driverPhotoURL || '',
          vehicle: {
            model: rd.driverVehicle || 'Honda CG 160',
            color: rd.driverVehicleColor || '',
            plate: rd.driverPlate || ''
          }
        } : undefined
      });
    };

    // Mantém cache das duas queries e mescla
    let cacheAtiva:     any[] = [];
    let cacheConcluida: any[] = [];

    const unsubAtiva = onSnapshot(
      qAtiva,
      snap => { cacheAtiva = snap.docs.map(d => ({ id: d.id, ...d.data() })); processar([...cacheConcluida, ...cacheAtiva]); },
      err  => console.error('corrida ativa error:', err)
    );
    const unsubConcluida = onSnapshot(
      qConcluida,
      snap => { cacheConcluida = snap.docs.map(d => ({ id: d.id, ...d.data() })); processar([...cacheConcluida, ...cacheAtiva]); },
      err  => console.error('corrida concluida error:', err)
    );

    return () => { unsubAtiva(); unsubConcluida(); };
  }, [user?.uid]);

  useEffect(() => {
    if (!user || !(user as any).city) {
      setPendingDemandCount(0);
      return;
    }

    const qDemand = query(
      collection(db, 'corridas'),
      where('status', '==', 'pending'),
      where('city', '==', (user as any).city)
    );

    const unsub = onSnapshot(
      qDemand,
      snap => setPendingDemandCount(snap.size),
      err => console.error('alta demanda error:', err)
    );

    return unsub;
  }, [user?.uid, (user as any)?.city]);

  useEffect(() => {
    const driverId = (currentRide as any)?.driverId;
    const currentPhoto = (currentRide as any)?.driverInfo?.photoURL;
    if (!driverId || currentPhoto) return;

    getDoc(doc(db, 'users', driverId))
      .then(snap => {
        const photoURL = snap.data()?.photoURL || '';
        if (!photoURL) return;
        setCurrentRide(prev => prev ? ({
          ...prev,
          driverInfo: prev.driverInfo ? { ...(prev.driverInfo as any), photoURL } : prev.driverInfo,
        } as any) : prev);
      })
      .catch(() => {});
  }, [(currentRide as any)?.driverId, (currentRide as any)?.driverInfo?.photoURL]);

  const isAddressValid = (a: AddressForm) => a.rua.trim() !== '';
  const origemFormatada  = formatAddress(origem);
  const destinoFormatado = formatAddress(destino);
  const pronto = isAddressValid(origem) && isAddressValid(destino);

  // Aplica atalho de local salvo ao campo ativo
  const applyLocation = (loc: SavedLocation) => {
    if (step === 'origem') {
      setOrigem({ rua: loc.address });
    } else {
      setDestino({ rua: loc.address });
    }
  };

  const handleRequestRide = async () => {
    if (!user || !pronto) return;
    setLoading(true);
    try {
      await addDoc(collection(db, 'corridas'), {
        clienteId:       user.uid,
        clienteNome:     user.displayName || 'Passageiro MotoFlash',
        clientePhotoURL:  user.photoURL || '',
        city:            (user as any).city || '',
        origemFormatado: origemFormatada,
        origemRua:       origem.rua,
        destino:         destinoFormatado,
        destinoRua:      destino.rua,
        status:          'pending',
        timestamp:       serverTimestamp()
      });
      setShowConfirm(false);
      setShowForm(false);
    } catch (err) {
      console.error(err);
      alert('Erro ao conectar com o servidor.');
    } finally { setLoading(false); }
  };

  const cancelRide = async () => {
    if (!currentRide) return;
    try {
      await updateDoc(doc(db, 'corridas', (currentRide as any).id), {
        status: 'cancelled',
        cancelledBy: 'passenger',
        updatedAt: new Date().toISOString(),
      });
      setShowCancelConfirm(false);
    }
    catch (e) { console.error(e); }
  };

  const handleRatingSubmit = async () => {
    if (!currentRide) return;
    try {
      await updateDoc(doc(db, 'corridas', (currentRide as any).id), {
        status: 'archived',
        rating: ratingValue,
        updatedAt: new Date().toISOString(),
      });
      setCurrentRide(null); setShowRating(false);
      setOrigem(emptyAddress()); setDestino(emptyAddress());
      setStep('origem');
      setBlocked(false);
    } catch { setCurrentRide(null); setShowRating(false); }
  };

  const shareTrip = () => {
    if (!currentRide?.driverInfo) return;
    const d = currentRide.driverInfo;
    window.open(`https://wa.me/?text=${encodeURIComponent(
      `Estou a caminho! 🏍️\nPiloto: ${d.name}\nMoto: ${d.vehicle.model}\nCor: ${d.vehicle.color || 'Não informada'}\nPlaca: ${d.vehicle.plate}`
    )}`, '_blank');
  };

  const copyPix = () => {
    const key = (currentRide?.driverInfo as any)?.pixKey || '88999999999';
    navigator.clipboard.writeText(key);
    alert('Chave Pix copiada!');
  };

  // ── STATUS DA CORRIDA ─────────────────────────────────
  if (currentRide) {
    if (currentRide.status === 'completed') {
      return (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center overflow-y-auto bg-zinc-950 text-zinc-100">
          <motion.div initial={{ scale: 0.9 }} animate={{ scale: 1 }} className="w-full max-w-sm space-y-6">
            <div className="w-24 h-24 bg-green-500 rounded-[2rem] flex items-center justify-center mx-auto shadow-2xl shadow-green-500/20">
              <CheckCircle2 className="w-12 h-12 text-zinc-950" />
            </div>
            <div>
              <h2 className="text-4xl font-black italic tracking-tighter mb-1 text-green-500">VIAGEM CONCLUÍDA!</h2>
              <p className="text-zinc-500 font-bold uppercase tracking-widest text-xs">Agradecemos a preferência</p>
            </div>
            <div className="bg-zinc-900 border border-zinc-800 rounded-[2.5rem] p-6 space-y-4">
            <div className="bg-yellow-400/10 border border-yellow-400/20 rounded-2xl p-5 flex items-center justify-center">
  <p className="text-sm font-black text-zinc-400 uppercase tracking-widest text-center">
    Pagamento direto ao piloto
  </p>
</div>
              {(currentRide as any).driverInfo?.pixKey && (
                <div className="pt-4 border-t border-zinc-800">
                  <p className="text-[10px] text-zinc-500 uppercase font-black mb-3">Pagar via Pix ou Dinheiro</p>
                  <button onClick={copyPix} className="w-full py-4 bg-zinc-950 border border-zinc-800 rounded-2xl flex items-center justify-center gap-3 active:bg-zinc-800">
                    <span className="font-mono font-bold text-yellow-400">{(currentRide as any).driverInfo.pixKey}</span>
                    <div className="p-2 bg-yellow-400 rounded-lg text-zinc-950"><CreditCard className="w-4 h-4" /></div>
                  </button>
                </div>
              )}
            </div>
            <button onClick={() => setShowRating(true)} className="w-full py-5 bg-zinc-100 text-zinc-950 rounded-3xl font-black uppercase tracking-widest text-sm active:scale-95 transition-transform">
              Avaliar e Fechar
            </button>

            {(currentRide as any).driverId && (
              <button
                onClick={() => setShowReport(true)}
                className="w-full py-4 rounded-3xl font-black uppercase tracking-widest text-xs flex items-center justify-center gap-2 transition-all active:scale-95 bg-zinc-900 border border-red-500/20 text-red-400"
              >
                Reportar problema
              </button>
            )}

            {/* Bloquear Motorista — abre modal de confirmação */}
            {(currentRide as any).driverId && (
              <button
                onClick={() => {
                  setTargetBlockUid((currentRide as any).driverId);
                  setShowBlockConfirm(true);
                }}
                disabled={blocked}
                className={`w-full py-4 rounded-3xl font-black uppercase tracking-widest text-xs flex items-center justify-center gap-2 transition-all active:scale-95 ${
                  blocked
                    ? 'bg-zinc-800 text-zinc-600 border border-zinc-700 cursor-default'
                    : 'bg-zinc-900 border border-zinc-800 text-zinc-500 hover:border-red-500/40 hover:text-red-400'
                }`}
              >
                <ShieldOff className="w-3.5 h-3.5" />
                {blocked ? 'Motorista bloqueado' : 'Bloquear este motorista'}
              </button>
            )}
          </motion.div>

          <AnimatePresence>
            {showRating && (
              <div className="fixed inset-0 z-[300] flex items-center justify-center p-6 bg-black/90 backdrop-blur-md">
                <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.8, opacity: 0 }}
                  className="w-full max-w-sm bg-zinc-900 p-8 rounded-[3rem] text-center space-y-8">
                  <div className="w-16 h-16 bg-yellow-400 rounded-2xl flex items-center justify-center mx-auto">
                    <Star className="w-8 h-8 text-zinc-950 fill-zinc-950" />
                  </div>
                  <div>
                    <h2 className="text-3xl font-black italic tracking-tighter mb-1">Avalie o Piloto</h2>
                    <p className="text-zinc-500 text-xs uppercase tracking-widest font-bold">Como foi sua viagem?</p>
                  </div>
                  <div className="flex justify-center gap-3">
                    {[1,2,3,4,5].map(s => (
                      <button key={s} onClick={() => setRatingValue(s)} className="active:scale-90 transition-transform">
                        <Star className={`w-10 h-10 ${ratingValue >= s ? 'text-yellow-400 fill-yellow-400' : 'text-zinc-700'}`} />
                      </button>
                    ))}
                  </div>
                  <button onClick={handleRatingSubmit} className="w-full py-6 bg-yellow-400 text-zinc-950 rounded-3xl font-black uppercase tracking-widest text-sm active:scale-95">
                    Enviar Avaliação
                  </button>
                </motion.div>
              </div>
            )}
          </AnimatePresence>

          {/* ── MODAL CONFIRMAÇÃO DE BLOQUEIO ────────────── */}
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
                    <h2 className="text-2xl font-black tracking-tighter mb-2">Bloquear Motorista?</h2>
                    <p className="text-sm text-zinc-500 leading-relaxed">
                      O bloqueio é <span className="font-black text-zinc-300">anônimo</span> — ele não saberá que foi bloqueado. Vocês simplesmente não aparecerão mais um para o outro.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-3 pt-2">
                    <button
                      onClick={() => setShowBlockConfirm(false)}
                      className="py-5 bg-zinc-800 text-zinc-400 font-black rounded-2xl active:bg-zinc-700"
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
                          const resultado = await blockUser(uid, 'driver');
                          if (resultado === 'ok') setBlocked(true);
                        } finally {
                          setBlocking(false);
                        }
                      }}
                      disabled={blocking}
                      className="py-5 bg-red-500 text-white font-black rounded-2xl uppercase tracking-widest text-sm flex items-center justify-center gap-2 active:scale-95 disabled:opacity-60"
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
          <ReportModal
            isOpen={showReport}
            onClose={() => setShowReport(false)}
            rideId={(currentRide as any).id}
            reportedUserId={(currentRide as any).driverId}
            reportedLabel="o motorista"
          />
        </div>
      );
    }

    return (
      <>
      <div className="flex flex-col h-full bg-zinc-950 text-zinc-100 font-sans">
        <div className="flex-1 flex flex-col items-center justify-center p-8 gap-6">
          <motion.div
            animate={currentRide.status === 'pending' ? { scale: [1, 1.05, 1] } : { scale: 1 }}
            transition={{ repeat: Infinity, duration: 2 }}
            className={`w-32 h-32 rounded-[3rem] flex items-center justify-center shadow-2xl ${
              currentRide.status === 'pending'
                ? 'bg-zinc-900 border-2 border-red-500/30 shadow-red-500/10'
                : 'bg-yellow-400 shadow-yellow-400/20'
            }`}
          >
            {currentRide.status === 'pending'
              ? <Clock className="w-14 h-14 text-red-400" />
              : <Bike className="w-14 h-14 text-zinc-950" fill="currentColor" />
            }
          </motion.div>

          <div className="text-center">
            <motion.div
              animate={{ opacity: [1, 0.5, 1] }}
              transition={{ repeat: Infinity, duration: 1.5 }}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full mb-3 ${
                currentRide.status === 'pending'
                  ? 'bg-red-500/10 border border-red-500/20'
                  : 'bg-yellow-400/10 border border-yellow-400/20'
              }`}
            >
              <div className={`w-2 h-2 rounded-full ${currentRide.status === 'pending' ? 'bg-red-500' : 'bg-yellow-400'}`} />
              <span className={`text-xs font-black uppercase tracking-widest ${currentRide.status === 'pending' ? 'text-red-400' : 'text-yellow-400'}`}>
                {currentRide.status === 'pending' ? 'Procurando piloto...' : 'Piloto a caminho!'}
              </span>
            </motion.div>

{/* Localização: PassengerView.tsx na seção de corrida aceita */}
{currentRide.status === 'accepted' && currentRide.driverInfo && (
  <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-1">
    {(currentRide.driverInfo as any).photoURL && (
      <img
        src={(currentRide.driverInfo as any).photoURL}
        alt="Foto do motorista"
        className="w-16 h-16 rounded-2xl object-cover mx-auto bg-zinc-900 border border-yellow-400/30 mb-2"
      />
    )}
    <div className="flex items-center justify-center gap-2">
      <p className="text-2xl font-black italic">{currentRide.driverInfo.name}</p>
      {/* EXIBIÇÃO DA NOTA DO MOTORISTA */}
      <div className="flex items-center gap-1 bg-yellow-400/10 px-2 py-1 rounded-xl border border-yellow-400/20">
        <Star className="w-3 h-3 text-yellow-400 fill-yellow-400" />
        <span className="text-xs font-black text-yellow-400">{currentRide.driverInfo.rating || '5.0'}</span>
      </div>
    </div>
    <p className="text-zinc-500 text-sm">
      {currentRide.driverInfo.vehicle.model}
      {currentRide.driverInfo.vehicle.color && <> · {currentRide.driverInfo.vehicle.color}</>}
      {' · '}
      <span className="font-mono font-black text-zinc-400">{currentRide.driverInfo.vehicle.plate}</span>
    </p>
  </motion.div>
)}
          </div>

          <div className="w-full bg-zinc-900 border border-zinc-800 rounded-[2.5rem] p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-blue-500/20 rounded-xl shrink-0 mt-0.5">
                <div className="w-2.5 h-2.5 bg-blue-500 rounded-full" />
              </div>
              <div>
                <p className="text-[10px] text-zinc-500 uppercase font-black tracking-widest mb-0.5">Onde está</p>
                <p className="text-sm font-bold text-zinc-300 leading-snug">{(currentRide as any).origemFormatado || (currentRide as any).origemRua || 'Local de partida'}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="p-2 bg-yellow-400/20 rounded-xl shrink-0 mt-0.5">
                <MapPin className="w-3 h-3 text-yellow-400" />
              </div>
              <div>
                <p className="text-[10px] text-zinc-500 uppercase font-black tracking-widest mb-0.5">Onde vai</p>
                <p className="text-sm font-bold text-zinc-300 leading-snug">{currentRide.destination}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-zinc-950 border-t border-zinc-800 p-5 flex-shrink-0 space-y-3">
          {currentRide.status === 'accepted' && currentRide.driverInfo && (
            <div className="flex gap-3">
              <button onClick={shareTrip} className="flex-1 py-3 bg-zinc-900 border border-zinc-800 rounded-2xl flex items-center justify-center gap-2 text-zinc-400 font-bold text-sm active:bg-zinc-800">
                <Share2 className="w-4 h-4" /> Compartilhar
              </button>
              <button
                onClick={() => { setChatOpen(true); setUnread(0); }}
                className="flex-1 py-3 bg-zinc-900 border border-zinc-800 rounded-2xl flex items-center justify-center gap-2 text-yellow-400 font-bold text-sm active:bg-zinc-800 relative"
              >
                <MessageCircle className="w-4 h-4" /> Chat
                {unread > 0 && (
                  <span className="absolute top-1.5 right-3 w-4 h-4 bg-red-500 rounded-full text-white text-[9px] font-black flex items-center justify-center">
                    {unread}
                  </span>
                )}
              </button>
            </div>
          )}
          {currentRide.status === 'accepted' && (currentRide as any).driverId && (
            <button
              onClick={() => setShowReport(true)}
              className="w-full py-4 border border-red-500/30 text-red-400 rounded-2xl font-black uppercase text-xs tracking-widest active:bg-red-500/10"
            >
              Reportar problema
            </button>
          )}
          {(currentRide.status === 'pending' || currentRide.status === 'accepted') && (
            <button onClick={() => setShowCancelConfirm(true)} className="w-full py-4 border border-red-500/30 text-red-400 rounded-2xl font-black uppercase text-xs tracking-widest active:bg-red-500/10">
              {currentRide.status === 'pending' ? 'Cancelar Corrida' : 'Cancelar Viagem'}
            </button>
          )}
        </div>
      </div>

      <ChatView
        rideId={(currentRide as any).id}
        isOpen={chatOpen}
        onClose={() => setChatOpen(false)}
        onUnreadChange={setUnread}
      />
      <ReportModal
        isOpen={showReport}
        onClose={() => setShowReport(false)}
        rideId={(currentRide as any).id}
        reportedUserId={(currentRide as any).driverId}
        reportedLabel="o motorista"
      />

      <AnimatePresence>
        {showCancelConfirm && (
          <div className="fixed inset-0 z-[430] flex items-center justify-center p-6 bg-black/70 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="w-full max-w-sm bg-zinc-100 text-zinc-950 border border-red-200 p-7 rounded-[2rem] text-center space-y-5 shadow-2xl"
            >
              <div className="w-14 h-14 bg-red-100 rounded-2xl flex items-center justify-center mx-auto">
                <X className="w-7 h-7 text-red-600" />
              </div>
              <div>
                <h2 className="text-2xl font-black tracking-tighter mb-2">Cancelar viagem?</h2>
                <p className="text-sm text-zinc-700 font-medium leading-relaxed">
                  Tem certeza que deseja cancelar? Essa ação encerra a solicitação atual.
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
                  onClick={cancelRide}
                  className="py-4 bg-red-600 text-white font-black rounded-2xl uppercase tracking-widest text-sm active:scale-95 active:bg-red-500"
                >
                  Cancelar
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      </>
    );
  }

  // ── TELA INICIAL ──────────────────────────────────────
  return (
    <div className="flex flex-col h-full bg-zinc-950 text-zinc-100 overflow-hidden font-sans">
      <div className="p-6 pt-16 flex items-center gap-4 flex-shrink-0">
        <button onClick={onOpenMenu} className="p-4 bg-zinc-900 rounded-[1.5rem] text-zinc-400 active:bg-zinc-800">
          <Menu className="w-8 h-8" />
        </button>
        <div>
          <p className="text-zinc-500 text-xs uppercase tracking-widest font-black mb-1">MotoFlash</p>
          <h1 className="text-3xl font-black tracking-tighter">Pronto para <span className="text-yellow-400 italic">rodar?</span></h1>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-4">
        {pendingDemandCount >= 2 && (
          <div className="bg-yellow-400/10 border border-yellow-400/25 rounded-2xl p-4">
            <p className="text-xs text-yellow-200 font-bold leading-relaxed">
              ⚠️ Alta demanda! No momento, estamos com muitos chamados. O tempo de espera pode ser um pouco maior, mas logo um Flash chegará até você!
            </p>
          </div>
        )}

        {/* Origem */}
        <button
          onClick={() => { setStep('origem'); setShowForm(true); }}
          className="bg-zinc-900/50 border border-zinc-800 p-5 rounded-[2rem] flex items-center gap-4 text-left active:bg-zinc-800 w-full"
        >
          <div className="p-3 bg-blue-500/20 rounded-xl shrink-0">
            <div className="w-3 h-3 bg-blue-500 rounded-full animate-pulse" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-black mb-0.5">Onde você está?</p>
            <p className={`text-sm font-bold truncate ${isAddressValid(origem) ? 'text-zinc-100' : 'text-zinc-600'}`}>
              {isAddressValid(origem) ? origemFormatada : 'Rua, N°, Bairro, Referência...'}
            </p>
          </div>
          <ChevronRight className="w-4 h-4 text-zinc-600 shrink-0" />
        </button>

        {/* Destino */}
        <button
          onClick={() => { setStep('destino'); setShowForm(true); }}
          className="bg-zinc-900/50 border border-zinc-700 p-5 rounded-[2rem] flex items-center gap-4 text-left active:bg-zinc-800 w-full"
        >
          <div className="p-3 bg-yellow-400/20 rounded-xl shrink-0">
            <MapPin className="w-5 h-5 text-yellow-400" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-black mb-0.5">Para onde vai?</p>
            <p className={`text-sm font-bold truncate ${isAddressValid(destino) ? 'text-yellow-400' : 'text-zinc-600'}`}>
              {isAddressValid(destino) ? destinoFormatado : 'Rua, N°, Bairro, Referência...'}
            </p>
          </div>
          <ChevronRight className="w-4 h-4 text-zinc-600 shrink-0" />
        </button>

        {/* Atalhos de locais salvos na home (clique rápido no destino) */}
        {savedLocations.length > 0 && (
          <div>
            <p className="text-[10px] text-zinc-600 uppercase font-black tracking-widest mb-2">Atalhos rápidos</p>
            <div className="flex gap-2 flex-wrap">
              {savedLocations.map(loc => (
                <button
                  key={loc.id}
                  onClick={() => {
                    setDestino({ rua: loc.address });
                    // Se origem já está preenchida, vai direto pro confirm
                    if (isAddressValid(origem)) {
                      setShowConfirm(true);
                    } else {
                      setStep('origem');
                      setShowForm(true);
                    }
                  }}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl border text-sm font-bold active:scale-95 transition-transform ${iconBg(loc.icon)} ${iconColor(loc.icon)}`}
                >
                  <LocationIcon type={loc.icon} />
                  <span>{loc.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Valor */}
        {pronto && (
  <motion.div 
    initial={{ opacity: 0, y: 6 }} 
    animate={{ opacity: 1, y: 0 }}
    className="bg-zinc-900 border border-zinc-800 rounded-[2rem] p-5 flex items-center justify-center"
  >
    <p className="text-sm font-black text-yellow-400 uppercase tracking-widest text-center">
      Pagamento direto ao piloto
    </p>
  </motion.div>
)}

        {/* Botão solicitar */}
        <motion.button
          whileTap={{ scale: 0.93 }}
          onClick={() => pronto ? setShowConfirm(true) : setShowForm(true)}
          className={`w-full py-8 rounded-[2.5rem] flex flex-col items-center justify-center gap-3 transition-all ${
            pronto
              ? 'bg-yellow-400 text-zinc-950 shadow-[0_0_40px_rgba(250,204,21,0.2)]'
              : 'bg-zinc-800 text-zinc-500 border border-zinc-700'
          }`}
        >
          <Bike className="w-14 h-14" />
          <span className="text-2xl font-black italic tracking-tighter uppercase">
            {pronto ? 'Solicitar Agora' : 'Preencher Endereços'}
          </span>
          {pronto && (
            <span className="text-xs font-bold opacity-70 max-w-[80%] truncate">{destinoFormatado}</span>
          )}
        </motion.button>

      </div>

      {/* ── MODAL FORMULÁRIO DE ENDEREÇO ─────────────────── */}
      <AnimatePresence>
        {showForm && (
          <motion.div
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 280 }}
            className="fixed inset-0 z-[200] bg-zinc-950 flex flex-col font-sans"
          >
            {/* Header */}
            <div className="p-4 pt-14 border-b border-zinc-800 flex-shrink-0">
              <div className="flex items-center gap-3 mb-4">
                <button onClick={() => setShowForm(false)} className="p-3 bg-zinc-900 rounded-2xl text-zinc-400 active:bg-zinc-800">
                  <X className="w-5 h-5" />
                </button>
                <div>
                  <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-black">Informar endereço</p>
                  <p className="text-base font-black tracking-tight">
                    {step === 'origem' ? '📍 Onde está' : '🏁 Onde vai'}
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                <button onClick={() => setStep('origem')} className={`flex-1 py-3 rounded-2xl font-black text-xs uppercase tracking-widest transition-all ${step === 'origem' ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' : 'bg-zinc-900 text-zinc-600 border border-zinc-800'}`}>
                  📍 Origem {isAddressValid(origem) && <span className="text-green-500">✓</span>}
                </button>
                <button onClick={() => setStep('destino')} className={`flex-1 py-3 rounded-2xl font-black text-xs uppercase tracking-widest transition-all ${step === 'destino' ? 'bg-yellow-400/20 text-yellow-400 border border-yellow-400/30' : 'bg-zinc-900 text-zinc-600 border border-zinc-800'}`}>
                  🏁 Destino {isAddressValid(destino) && <span className="text-green-500">✓</span>}
                </button>
              </div>
            </div>

            {/* Corpo */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Input */}
              <div>
                <label className="flex items-center gap-2 text-[10px] text-zinc-500 uppercase font-black tracking-widest mb-3">
                  <Navigation className="w-3.5 h-3.5" />
                  {step === 'origem' ? 'Sua localização' : 'Destino'}
                </label>
                <input
                  type="text" autoFocus
                  value={step === 'origem' ? origem.rua : destino.rua}
                  onChange={e => step === 'origem' ? setOrigem({ rua: e.target.value }) : setDestino({ rua: e.target.value })}
                  placeholder="Ex: Avenida Santos Lopes, 300, Centro, Próxima à Praça das Rádios, Irecê"
                  className={`w-full bg-zinc-900 border rounded-2xl px-4 py-4 text-sm text-zinc-100 placeholder-zinc-600 outline-none transition-colors ${step === 'origem' ? 'border-blue-500/50 focus:border-blue-500' : 'border-yellow-400/50 focus:border-yellow-400'}`}
                />
                <p className="text-xs text-zinc-600 mt-2 leading-relaxed">Digite tudo em um campo: rua, número, bairro e um ponto de referência se quiser.</p>
              </div>

              {/* ── ATALHOS DE LOCAIS SALVOS ──────────────── */}
              {savedLocations.length > 0 && (
                <div>
                  <p className="text-[10px] text-zinc-500 uppercase font-black tracking-widest mb-3">
                    Locais salvos
                  </p>
                  <div className="flex flex-col gap-2">
                    {savedLocations.map(loc => (
                      <button
                        key={loc.id}
                        onClick={() => {
                          applyLocation(loc);
                          // Se os dois campos estiverem preenchidos após aplicar, fecha e confirma
                          const outroValido = step === 'origem'
                            ? isAddressValid(destino)
                            : isAddressValid(origem);
                          if (outroValido) {
                            setShowForm(false);
                            setShowConfirm(true);
                          } else {
                            // Avança para o próximo passo
                            setStep(step === 'origem' ? 'destino' : 'origem');
                          }
                        }}
                        className={`w-full flex items-center gap-4 p-4 rounded-2xl border active:scale-95 transition-all text-left ${iconBg(loc.icon)}`}
                      >
                        <div className={`p-2.5 rounded-xl bg-zinc-900/50 ${iconColor(loc.icon)}`}>
                          <LocationIcon type={loc.icon} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className={`text-sm font-black ${iconColor(loc.icon)}`}>{loc.label}</p>
                          <p className="text-xs text-zinc-500 truncate mt-0.5">{loc.address}</p>
                        </div>
                        <ArrowRight className="w-4 h-4 text-zinc-600 shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-5 border-t border-zinc-800 flex-shrink-0">
              {step === 'origem' && isAddressValid(origem) && (
                <button onClick={() => setStep('destino')} className="w-full py-4 bg-blue-500/20 border border-blue-500/30 text-blue-400 rounded-2xl font-black uppercase text-sm tracking-widest flex items-center justify-center gap-2 active:scale-95 transition-transform">
                  Próximo: Destino <ArrowRight className="w-4 h-4" />
                </button>
              )}
              {step === 'destino' && isAddressValid(destino) && (
                <button onClick={() => { setShowForm(false); setShowConfirm(true); }} className="w-full py-4 bg-yellow-400 text-zinc-950 rounded-2xl font-black uppercase text-sm tracking-widest active:scale-95 transition-transform">
                  Confirmar Destino ✓
                </button>
              )}
              {!isAddressValid(step === 'origem' ? origem : destino) && (
                <p className="text-center text-xs text-zinc-600 font-bold uppercase tracking-widest">
                  {savedLocations.length > 0 ? 'Digite ou escolha um local acima' : 'Digite o endereço para continuar'}
                </p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal confirmação */}
      <AnimatePresence>
        {showConfirm && (
          <div className="fixed inset-0 z-[300] flex items-end justify-center p-6 bg-black/80 backdrop-blur-sm">
            <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} className="w-full max-w-md bg-zinc-900 p-7 rounded-[3rem] space-y-5">
              <h2 className="text-2xl font-black text-zinc-100 text-center">Confirmar Pedido?</h2>
              <div className="space-y-3">
                <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 flex items-start gap-3">
                  <div className="p-2 bg-blue-500/20 rounded-xl shrink-0"><div className="w-2.5 h-2.5 bg-blue-500 rounded-full" /></div>
                  <div className="min-w-0">
                    <p className="text-[9px] text-zinc-500 uppercase font-black mb-0.5">Onde você está</p>
                    <p className="text-sm font-bold text-zinc-300 leading-snug">{origemFormatada}</p>
                  </div>
                </div>
                <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 flex items-start gap-3">
                  <div className="p-2 bg-yellow-400/20 rounded-xl shrink-0"><MapPin className="w-3 h-3 text-yellow-400" /></div>
                  <div className="min-w-0">
                    <p className="text-[9px] text-zinc-500 uppercase font-black mb-0.5">Onde você vai</p>
                    <p className="text-sm font-bold text-zinc-300 leading-snug">{destinoFormatado}</p>
                  </div>
                </div>
                <div className="w-full bg-zinc-900/50 border border-zinc-800 rounded-2xl p-4 flex items-center justify-center">
  <p className="text-[10px] font-black text-zinc-500 uppercase tracking-widest text-center">
    Pagamento direto ao piloto
  </p>
</div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <button onClick={() => setShowConfirm(false)} className="py-5 bg-zinc-800 text-zinc-400 font-bold rounded-2xl active:bg-zinc-700">Voltar</button>
                <button onClick={handleRequestRide} disabled={loading} className="py-5 bg-yellow-400 text-zinc-950 font-black rounded-2xl uppercase active:scale-95 disabled:opacity-60">
                  {loading ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : 'Chamar!'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
