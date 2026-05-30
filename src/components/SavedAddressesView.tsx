import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Home, Briefcase, MapPin, ChevronLeft,
  Trash2, Pencil, X, Plus, Check, Loader2
} from 'lucide-react';
import { mockService } from '../lib/mockService';
import { db } from '../lib/firebase';
import { doc, setDoc } from 'firebase/firestore';
import { UserProfile } from '../types';

interface SavedAddressesViewProps {
  onBack: () => void;
}

// Estrutura de um local salvo
interface SavedLocation {
  id: string;       // 'home' | 'work' | uuid customizado
  label: string;    // nome exibido
  address: string;  // endereço
  icon: 'home' | 'work' | 'pin';
}

// Ícones por tipo
function LocationIcon({ type, className }: { type: 'home' | 'work' | 'pin'; className?: string }) {
  if (type === 'home')   return <Home      className={className} />;
  if (type === 'work')   return <Briefcase className={className} />;
  return                        <MapPin    className={className} />;
}

// Cores por tipo
function iconColor(type: 'home' | 'work' | 'pin') {
  if (type === 'home') return 'text-yellow-400';
  if (type === 'work') return 'text-blue-400';
  return 'text-purple-400';
}

// Converte o formato antigo (savedAddresses) para o novo (array)
function migrateAddresses(user: UserProfile): SavedLocation[] {
  const locations: SavedLocation[] = [];
  if (user.savedAddresses?.home) {
    locations.push({ id: 'home', label: 'Casa', address: user.savedAddresses.home, icon: 'home' });
  }
  if (user.savedAddresses?.work) {
    locations.push({ id: 'work', label: 'Trabalho', address: user.savedAddresses.work, icon: 'work' });
  }
  // Locais extras salvos no campo favorite_locations
  const extras = (user as any).favorite_locations as SavedLocation[] | undefined;
  if (Array.isArray(extras)) {
    extras.forEach(l => { if (!locations.find(x => x.id === l.id)) locations.push(l); });
  }
  return locations;
}

// Salva no Firestore
async function persistLocations(uid: string, locations: SavedLocation[]) {
  // Mantém compatibilidade com savedAddresses (home/work)
  const home = locations.find(l => l.id === 'home');
  const work = locations.find(l => l.id === 'work');
  const extras = locations.filter(l => l.id !== 'home' && l.id !== 'work');

  await setDoc(doc(db, 'users', uid), {
    savedAddresses: {
      home: home?.address || null,
      work: work?.address || null,
    },
    favorite_locations: locations,
  }, { merge: true });
}

export default function SavedAddressesView({ onBack }: SavedAddressesViewProps) {
  const user = mockService.getUser();
  const [locations, setLocations] = useState<SavedLocation[]>(() =>
    user ? migrateAddresses(user) : []
  );
  const [saving, setSaving] = useState(false);

  // Modal de edição
  const [editingId,    setEditingId]    = useState<string | null>(null);
  const [tempLabel,    setTempLabel]    = useState('');
  const [tempAddress,  setTempAddress]  = useState('');
  const [tempIcon,     setTempIcon]     = useState<'home' | 'work' | 'pin'>('pin');

  // Modal de novo local
  const [showAddModal, setShowAddModal] = useState(false);
  const [newLabel,     setNewLabel]     = useState('');
  const [newAddress,   setNewAddress]   = useState('');
  const [newIcon,      setNewIcon]      = useState<'home' | 'work' | 'pin'>('pin');

  if (!user) return null;

  const openEdit = (loc: SavedLocation) => {
    setEditingId(loc.id);
    setTempLabel(loc.label);
    setTempAddress(loc.address);
    setTempIcon(loc.icon);
  };

  const closeEdit = () => {
    setEditingId(null);
    setTempLabel('');
    setTempAddress('');
  };

  const handleSaveEdit = async () => {
    if (!tempLabel.trim() || !tempAddress.trim()) return;
    setSaving(true);
    const updated = locations.map(l =>
      l.id === editingId
        ? { ...l, label: tempLabel.trim(), address: tempAddress.trim(), icon: tempIcon }
        : l
    );
    try {
      await persistLocations(user.uid, updated);
      const updatedUser = { ...user, savedAddresses: {
        home: updated.find(l => l.id === 'home')?.address,
        work: updated.find(l => l.id === 'work')?.address,
      }, favorite_locations: updated } as any;
      mockService.setUser(updatedUser);
      setLocations(updated);
      closeEdit();
    } catch (e) { console.error(e); }
    finally { setSaving(false); }
  };

  const handleDelete = async (id: string) => {
    setSaving(true);
    const updated = locations.filter(l => l.id !== id);
    try {
      await persistLocations(user.uid, updated);
      const updatedUser = { ...user, savedAddresses: {
        home: updated.find(l => l.id === 'home')?.address,
        work: updated.find(l => l.id === 'work')?.address,
      }, favorite_locations: updated } as any;
      mockService.setUser(updatedUser);
      setLocations(updated);
    } catch (e) { console.error(e); }
    finally { setSaving(false); }
  };

  const handleAddNew = async () => {
    if (!newLabel.trim() || !newAddress.trim()) return;
    setSaving(true);
    const id = `loc_${Date.now()}`;
    const newLoc: SavedLocation = {
      id, label: newLabel.trim(), address: newAddress.trim(), icon: newIcon,
    };
    const updated = [...locations, newLoc];
    try {
      await persistLocations(user.uid, updated);
      const updatedUser = { ...user, favorite_locations: updated } as any;
      mockService.setUser(updatedUser);
      setLocations(updated);
      setShowAddModal(false);
      setNewLabel(''); setNewAddress(''); setNewIcon('pin');
    } catch (e) { console.error(e); }
    finally { setSaving(false); }
  };

  return (
    <div className="h-full bg-zinc-950 text-zinc-100 flex flex-col font-sans">

      {/* Header */}
      <div className="p-6 pt-16 flex items-center gap-4 flex-shrink-0">
        <button onClick={onBack} className="p-3 bg-zinc-900 rounded-2xl text-zinc-400 active:bg-zinc-800">
          <ChevronLeft className="w-6 h-6" />
        </button>
        <h1 className="text-2xl font-black tracking-tighter">
          Locais <span className="text-yellow-400 italic">Salvos</span>
        </h1>
      </div>

      <div className="flex-1 overflow-y-auto px-6 pb-8 space-y-4">
        <p className="text-zinc-500 text-xs uppercase tracking-widest font-bold">
          Toque no lápis para editar nome ou endereço
        </p>

        {/* Lista de locais */}
        <AnimatePresence initial={false}>
          {locations.length === 0 && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
              className="text-center py-12">
              <MapPin className="w-10 h-10 text-zinc-800 mx-auto mb-3" />
              <p className="text-zinc-600 font-black uppercase text-xs tracking-widest">Nenhum local salvo</p>
            </motion.div>
          )}

          {locations.map(loc => (
            <motion.div
              key={loc.id}
              layout
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="bg-zinc-900 border border-zinc-800 rounded-[2rem] overflow-hidden"
            >
              {/* Cabeçalho do card */}
              <div className="flex items-center justify-between px-5 pt-5 pb-3">
                <div className="flex items-center gap-3">
                  <div className={`p-3 bg-zinc-800 rounded-2xl ${iconColor(loc.icon)}`}>
                    <LocationIcon type={loc.icon} className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-black text-base tracking-tight">{loc.label}</h3>
                    <p className="text-xs text-zinc-500 mt-0.5 max-w-[200px] truncate">
                      {loc.address || 'Sem endereço'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={() => openEdit(loc)}
                    className="p-2 text-zinc-500 hover:text-yellow-400 active:scale-90 transition-all">
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button onClick={() => handleDelete(loc.id)}
                    className="p-2 text-zinc-600 hover:text-red-400 active:scale-90 transition-all">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>

        {/* Botão adicionar novo */}
        <button
          onClick={() => setShowAddModal(true)}
          className="w-full py-5 border-2 border-dashed border-zinc-800 rounded-[2rem] flex items-center justify-center gap-3 text-zinc-500 font-black uppercase text-xs tracking-widest active:border-yellow-400 active:text-yellow-400 transition-colors"
        >
          <Plus className="w-4 h-4" /> Adicionar novo local
        </button>
      </div>

      {/* ── MODAL EDITAR ──────────────────────────────── */}
      <AnimatePresence>
        {editingId && (
          <div className="fixed inset-0 z-[300] flex items-end justify-center p-4 bg-black/80 backdrop-blur-sm">
            <motion.div
              initial={{ y: '100%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0 }}
              transition={{ type: 'spring', damping: 28, stiffness: 260 }}
              className="w-full max-w-md bg-zinc-900 rounded-[2.5rem] p-6 space-y-5 border border-zinc-800"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-black tracking-tighter">Editar Local</h2>
                <button onClick={closeEdit} className="p-2 text-zinc-500 active:text-zinc-300">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Ícone */}
              <div>
                <p className="text-[10px] text-zinc-500 uppercase font-black tracking-widest mb-2">Ícone</p>
                <div className="flex gap-3">
                  {(['home', 'work', 'pin'] as const).map(type => (
                    <button key={type} onClick={() => setTempIcon(type)}
                      className={`flex-1 py-3 rounded-2xl border-2 flex flex-col items-center gap-1 transition-all ${
                        tempIcon === type ? 'border-yellow-400 bg-yellow-400/10' : 'border-zinc-700 bg-zinc-950'
                      }`}>
                      <LocationIcon type={type} className={`w-5 h-5 ${tempIcon === type ? 'text-yellow-400' : 'text-zinc-500'}`} />
                      <span className={`text-[9px] font-black uppercase ${tempIcon === type ? 'text-yellow-400' : 'text-zinc-600'}`}>
                        {type === 'home' ? 'Casa' : type === 'work' ? 'Trabalho' : 'Local'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Nome */}
              <div>
                <p className="text-[10px] text-zinc-500 uppercase font-black tracking-widest mb-2">Nome do local</p>
                <input
                  type="text"
                  value={tempLabel}
                  onChange={e => setTempLabel(e.target.value)}
                  placeholder="Ex: Casa, Faculdade, Academia..."
                  autoFocus
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-2xl px-4 py-3 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-yellow-400 transition-colors"
                />
              </div>

              {/* Endereço */}
              <div>
                <p className="text-[10px] text-zinc-500 uppercase font-black tracking-widest mb-2">Endereço</p>
                <input
                  type="text"
                  value={tempAddress}
                  onChange={e => setTempAddress(e.target.value)}
                  placeholder="Ex: Rua das Flores, 123, Centro"
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-2xl px-4 py-3 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-yellow-400 transition-colors"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <button onClick={closeEdit}
                  className="py-4 bg-zinc-800 text-zinc-400 font-bold rounded-2xl active:bg-zinc-700">
                  Cancelar
                </button>
                <button onClick={handleSaveEdit} disabled={saving || !tempLabel.trim() || !tempAddress.trim()}
                  className="py-4 bg-yellow-400 text-zinc-950 font-black rounded-2xl uppercase text-sm tracking-widest active:scale-95 disabled:opacity-60 flex items-center justify-center gap-2">
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Check className="w-4 h-4" /> Salvar</>}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── MODAL ADICIONAR ───────────────────────────── */}
      <AnimatePresence>
        {showAddModal && (
          <div className="fixed inset-0 z-[300] flex items-end justify-center p-4 bg-black/80 backdrop-blur-sm">
            <motion.div
              initial={{ y: '100%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0 }}
              transition={{ type: 'spring', damping: 28, stiffness: 260 }}
              className="w-full max-w-md bg-zinc-900 rounded-[2.5rem] p-6 space-y-5 border border-zinc-800"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-black tracking-tighter">Novo Local</h2>
                <button onClick={() => { setShowAddModal(false); setNewLabel(''); setNewAddress(''); setNewIcon('pin'); }}
                  className="p-2 text-zinc-500 active:text-zinc-300">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Ícone */}
              <div>
                <p className="text-[10px] text-zinc-500 uppercase font-black tracking-widest mb-2">Ícone</p>
                <div className="flex gap-3">
                  {(['home', 'work', 'pin'] as const).map(type => (
                    <button key={type} onClick={() => setNewIcon(type)}
                      className={`flex-1 py-3 rounded-2xl border-2 flex flex-col items-center gap-1 transition-all ${
                        newIcon === type ? 'border-yellow-400 bg-yellow-400/10' : 'border-zinc-700 bg-zinc-950'
                      }`}>
                      <LocationIcon type={type} className={`w-5 h-5 ${newIcon === type ? 'text-yellow-400' : 'text-zinc-500'}`} />
                      <span className={`text-[9px] font-black uppercase ${newIcon === type ? 'text-yellow-400' : 'text-zinc-600'}`}>
                        {type === 'home' ? 'Casa' : type === 'work' ? 'Trabalho' : 'Local'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Nome */}
              <div>
                <p className="text-[10px] text-zinc-500 uppercase font-black tracking-widest mb-2">Nome do local</p>
                <input
                  type="text"
                  value={newLabel}
                  onChange={e => setNewLabel(e.target.value)}
                  placeholder="Ex: Faculdade, Academia, Mercado..."
                  autoFocus
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-2xl px-4 py-3 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-yellow-400 transition-colors"
                />
              </div>

              {/* Endereço */}
              <div>
                <p className="text-[10px] text-zinc-500 uppercase font-black tracking-widest mb-2">Endereço</p>
                <input
                  type="text"
                  value={newAddress}
                  onChange={e => setNewAddress(e.target.value)}
                  placeholder="Ex: Av. Brasil, 456, Bairro"
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-2xl px-4 py-3 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-yellow-400 transition-colors"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <button onClick={() => { setShowAddModal(false); setNewLabel(''); setNewAddress(''); setNewIcon('pin'); }}
                  className="py-4 bg-zinc-800 text-zinc-400 font-bold rounded-2xl active:bg-zinc-700">
                  Cancelar
                </button>
                <button onClick={handleAddNew} disabled={saving || !newLabel.trim() || !newAddress.trim()}
                  className="py-4 bg-yellow-400 text-zinc-950 font-black rounded-2xl uppercase text-sm tracking-widest active:scale-95 disabled:opacity-60 flex items-center justify-center gap-2">
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Plus className="w-4 h-4" /> Adicionar</>}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}