import React from 'react';
import { motion } from 'motion/react';
import { User, MapPin, History, Settings, LogOut, X, Shield, Star, DollarSign, AlertTriangle, UserCheck } from 'lucide-react';
import { UserProfile } from '../types';

type MenuItem = {
  id: string;
  label: string;
  icon: React.ComponentType<any>;
  disabled?: boolean;
};

interface SidebarProps {
  user: UserProfile;
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (view: string) => void;
  onLogout: () => void;
}

export default function Sidebar({ user, isOpen, onClose, onNavigate, onLogout }: SidebarProps) {
  const isAdmin = Boolean((user as any).isAdmin);
  const menuItems: MenuItem[] = [
    { id: 'profile', label: 'Meu Perfil', icon: User },
    { id: 'addresses', label: 'Locais Salvos', icon: MapPin },
    { id: 'prices', label: 'Tabela de Preços', icon: DollarSign }, // Novo item aqui
    { id: 'history', label: 'Histórico', icon: History },
    { id: 'settings', label: 'Configurações', icon: Settings },
    { id: 'blocked', label: 'Bloqueados', icon: Shield },
    ...(isAdmin ? [{ id: 'adminReports', label: 'Reports Admin', icon: AlertTriangle }] : []),
    ...(isAdmin ? [{ id: 'driverApprovals', label: 'Aprovar Mototaxistas', icon: UserCheck }] : []),
    { id: 'terms', label: 'Termos de Uso', icon: Shield },
  ];

  return (
    <div className="relative">
      {/* Overlay */}
      {isOpen && (
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[200]"
        />
      )}

      {/* Sidebar Panel */}
      <motion.div 
        initial={{ x: '-100%' }}
        animate={{ x: isOpen ? 0 : '-100%' }}
        transition={{ type: 'spring', damping: 25, stiffness: 200 }}
        className="fixed top-0 left-0 bottom-0 w-80 bg-zinc-950 border-r border-zinc-900 z-[210] flex flex-col p-8"
      >
        <button onClick={onClose} className="self-end p-2 text-zinc-500 hover:text-zinc-100 mb-8">
          <X className="w-6 h-6" />
        </button>

        {/* User Info */}
        <div className="mb-12">
          <div className="w-16 h-16 rounded-[1.5rem] bg-yellow-400 p-0.5 mb-4 shadow-lg shadow-yellow-400/10">
            <img 
              src={user.photoURL || `https://ui-avatars.com/api/?name=${user.displayName}&background=FACC15&color=0A0A0A`} 
              className="w-full h-full rounded-[1.3rem] object-cover"
              alt="Avatar"
            />
          </div>
          <h2 className="text-xl font-black text-zinc-100">{user.displayName}</h2>
          <div className="flex items-center gap-2 mt-1">
            <Star className="w-3 h-3 text-yellow-400 fill-yellow-400" />
            <span className="text-xs font-bold text-zinc-500 uppercase tracking-widest">{user.rating?.toFixed(1) || '5.0'}</span>
            <span className="text-[10px] text-zinc-800">•</span>
            <span className="text-[10px] text-zinc-600 font-bold uppercase tracking-widest">{user.role === 'driver' ? 'Motorista' : 'Passageiro'}</span>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-2 overflow-y-auto">
          {menuItems.map((item) => (
            <button
              key={item.id}
              disabled={item.disabled}
              onClick={() => { onNavigate(item.id); onClose(); }}
              className={`w-full flex items-center gap-4 p-4 rounded-2xl transition-all ${
                item.disabled 
                  ? 'opacity-30 cursor-not-allowed' 
                  : 'hover:bg-zinc-900 active:scale-95 text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <item.icon className="w-5 h-5" />
              <span className="font-bold text-sm tracking-tight">{item.label}</span>
              {item.disabled && (
                <span className="ml-auto text-[8px] bg-zinc-800 text-zinc-500 px-2 py-0.5 rounded-full font-black uppercase">breve</span>
              )}
            </button>
          ))}
        </nav>

        {/* Footer */}
        <div className="pt-8 border-t border-zinc-900 space-y-6">
          <div className="flex items-center gap-3 p-4 bg-zinc-900/30 rounded-2xl border border-zinc-900/50">
            <Shield className="w-10 h-10 text-yellow-400/20" />
            <div>
              <p className="text-[10px] font-black text-zinc-500 uppercase tracking-widest">Segurança</p>
              <p className="text-xs font-bold text-zinc-400">Verificação MotoFlash Ativa</p>
            </div>
          </div>
          
          <button 
            onClick={() => { onLogout(); onClose(); }}
            className="w-full flex items-center gap-4 p-4 text-red-500/70 hover:text-red-400 rounded-2xl hover:bg-red-500/5 transition-all"
          >
            <LogOut className="w-5 h-5" />
            <span className="font-black text-xs uppercase tracking-widest">Sair da Conta</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
}
