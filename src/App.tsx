import React, { useState, useEffect } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from './lib/firebase';
import { mockService } from './lib/mockService';
import { UserRole, UserProfile } from './types';
import PassengerView from './components/PassengerView';
import DriverView from './components/DriverView';
import AuthView, { CompleteGoogleSignupScreen } from './components/AuthView';
import Sidebar from './components/Sidebar';
import TermsView from './components/TermsView';
import BlockedView from './components/BlockedView';
import ProfileView from './components/ProfileView';
import SavedAddressesView from './components/SavedAddressesView';
import PriceTableView from './components/PriceTableView'; //
import DriverRidesView from './components/DriverRidesView';
import AdminReportsView from './components/AdminReportsView';
import AdminDriverApprovalsView from './components/AdminDriverApprovalsView';
import RideHistoryView from './components/RideHistoryView';
import SettingsView from './components/SettingsView';
import DriverVerificationView from './components/DriverVerificationView';
import UpdatePrompt from './components/UpdatePrompt';
// Importação do novo sistema de notificações
import NotificationListener from './components/NotificationListener.tsx';
import { motion } from 'motion/react';
import { Bike, Navigation, Loader2 } from 'lucide-react';

export default function App() {
  const [user,          setUser]          = useState<UserProfile | null>(null);
  const [loading,       setLoading]       = useState(true);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  // Adicionado 'prices' ao tipo da view
  const [currentView,   setCurrentView]   = useState<'main' | 'profile' | 'addresses' | 'terms' | 'blocked' | 'prices' | 'driverRides' | 'adminReports' | 'driverApprovals' | 'history' | 'settings'>('main');

  // ── Escuta mudanças de autenticação ──────────────────
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        setUser(null);
        setLoading(false);
        return;
      }

      // Busca perfil no Firestore
      const userRef  = doc(db, 'users', firebaseUser.uid);
      const userSnap = await getDoc(userRef);

      if (userSnap.exists()) {
        const profile = { uid: firebaseUser.uid, ...userSnap.data() } as UserProfile;
        mockService.setUser(profile);
        setUser(profile);
      } else {
        // Novo usuário — cria perfil básico
        const newProfile: UserProfile = {
          uid:         firebaseUser.uid,
          displayName: firebaseUser.displayName || 'Usuário',
          email:       firebaseUser.email || '',
          role:        '' as any,
        };
        await setDoc(userRef, newProfile);
        mockService.setUser(newProfile);
        setUser(newProfile);
      }

      setLoading(false);
    });
    return unsub;
  }, []);

  const selectRole = async (role: UserRole) => {
    if (!user) return;
    const updates: Record<string, any> = { role };
    if (role === 'driver' && (user as any).isAdmin) {
      updates.is_approved = true;
      updates.verification_status = 'approved';
    } else if (role === 'driver' && (user as any).is_approved !== true) {
      updates.is_approved = false;
      updates.verification_status = (user as any).verification_status || 'not_submitted';
    }
    const updated = { ...user, ...updates };
    await setDoc(doc(db, 'users', user.uid), updates, { merge: true });
    mockService.setUser(updated);
    setUser(updated);
  };

  const refreshCurrentUser = async () => {
    const firebaseUser = auth.currentUser;
    if (!firebaseUser) return;

    const userRef = doc(db, 'users', firebaseUser.uid);
    const userSnap = await getDoc(userRef);
    const profile = userSnap.exists()
      ? { uid: firebaseUser.uid, ...userSnap.data() } as UserProfile
      : {
          uid: firebaseUser.uid,
          displayName: firebaseUser.displayName || 'Usuário',
          email: firebaseUser.email || '',
          city: '',
          role: '' as any,
        };

    mockService.setUser(profile);
    setUser(profile);
  };

  const logout = async () => {
    await signOut(auth);
    mockService.logout();
    setUser(null);
    setCurrentView('main');
  };

  // ── Loading ───────────────────────────────────────────
  if (loading) {
    return (
      <div className="h-screen w-screen bg-zinc-950 flex items-center justify-center">
        <Loader2 className="w-12 h-12 text-yellow-400 animate-spin" />
      </div>
    );
  }

  // ── Não logado → tela de login ───────────────────────
  if (!user) {
    return <AuthView onSuccess={refreshCurrentUser} />;
  }

  const needsGoogleSignupCompletion =
    auth.currentUser?.providerData.some(p => p.providerId === 'google.com') &&
    (!(user as any).cpf || !(user as any).city);

  if (needsGoogleSignupCompletion) {
    return (
      <CompleteGoogleSignupScreen
        email={user.email || auth.currentUser?.email || ''}
        onDone={(updates) => {
          const updated = { ...user, ...updates };
          mockService.setUser(updated);
          setUser(updated);
        }}
      />
    );
  }

  // ── Logado sem papel → escolha de papel ──────────────
  if (!user.role) {
    return (
      <div className="h-screen w-screen bg-zinc-950 text-zinc-100 flex flex-col p-8 justify-center max-w-md mx-auto font-sans">
        <div className="mb-12">
          <h1 className="text-4xl font-black tracking-tighter mb-2">
            Olá, <span className="text-yellow-400">{user.displayName?.split(' ')[0]}!</span>
          </h1>
          <p className="text-zinc-500 uppercase text-[11px] tracking-widest font-bold">Como vai usar o MotoFlash?</p>
        </div>

        <div className="grid grid-cols-1 gap-6">
          <motion.button
            whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
            onClick={() => selectRole('passenger')}
            className="p-8 bg-zinc-900 border border-zinc-800 rounded-[2.5rem] text-left group hover:border-yellow-400 transition-colors shadow-2xl"
          >
            <div className="w-14 h-14 bg-zinc-800 rounded-2xl flex items-center justify-center mb-4 group-hover:bg-yellow-400 transition-colors">
              <Navigation className="w-8 h-8 text-yellow-400 group-hover:text-zinc-950" />
            </div>
            <h2 className="text-2xl font-bold mb-1">Passageiro</h2>
            <p className="text-zinc-500 text-sm">Preciso de agilidade para chegar ao destino.</p>
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
            onClick={() => selectRole('driver')}
            className="p-8 bg-zinc-900 border border-zinc-800 rounded-[2.5rem] text-left group hover:border-yellow-400 transition-colors shadow-2xl"
          >
            <div className="w-14 h-14 bg-zinc-800 rounded-2xl flex items-center justify-center mb-4 group-hover:bg-yellow-400 transition-colors">
              <Bike className="w-8 h-8 text-yellow-400 group-hover:text-zinc-950" />
            </div>
            <h2 className="text-2xl font-bold mb-1">Motorista</h2>
            <p className="text-zinc-500 text-sm">Quero pilotar e aumentar meus lucros.</p>
          </motion.button>
        </div>

        <button
          onClick={logout}
          className="mt-8 text-zinc-600 text-xs font-bold uppercase tracking-widest text-center"
        >
          Sair da conta
        </button>
      </div>
    );
  }

  const needsDriverVerification =
    user.role === 'driver' &&
    !(user as any).isAdmin &&
    (user as any).is_approved !== true;

  if (needsDriverVerification) {
    return (
      <DriverVerificationView
        user={user}
        onLogout={logout}
        onBackToPassenger={async () => {
          const updates = { role: 'passenger' as UserRole };
          await setDoc(doc(db, 'users', user.uid), updates, { merge: true });
          const updated = { ...user, ...updates };
          mockService.setUser(updated);
          setUser(updated);
          setCurrentView('main');
        }}
        onSubmitted={(updates) => {
          const updated = { ...user, ...updates };
          mockService.setUser(updated);
          setUser(updated);
        }}
        onApproved={(updates) => {
          const updated = { ...user, ...updates, role: 'driver' as UserRole };
          mockService.setUser(updated);
          setUser(updated);
          setCurrentView('main');
          setTimeout(() => window.location.reload(), 350);
        }}
      />
    );
  }

  // ── App principal ─────────────────────────────────────
  const renderView = () => {
    switch (currentView) {
      case 'profile':
        return (
          <ProfileView
            onBack={() => setCurrentView('main')}
            onProfileUpdated={(updates) => {
              if (!user) return;
              const updated = { ...user, ...updates };
              mockService.setUser(updated);
              setUser(updated);
            }}
            onRoleChange={(newRole) => {
              if (!user) return;
              const updated = { ...user, role: newRole };
              mockService.setUser(updated);
              setUser(updated);
              setCurrentView('main');
            }}
          />
        );
      case 'terms':     return <TermsView onBack={() => setCurrentView('main')} />;
      case 'blocked':   return <BlockedView onBack={() => setCurrentView('main')} />;
      case 'addresses': return <SavedAddressesView onBack={() => setCurrentView('main')} />;
      case 'prices':    return <PriceTableView onBack={() => setCurrentView('main')} />; //
      case 'driverRides': return <DriverRidesView onBack={() => setCurrentView('main')} />;
      case 'adminReports': return <AdminReportsView onBack={() => setCurrentView('main')} />;
      case 'driverApprovals': return <AdminDriverApprovalsView onBack={() => setCurrentView('main')} />;
      case 'history': return <RideHistoryView onBack={() => setCurrentView('main')} />;
      case 'settings': return <SettingsView onBack={() => setCurrentView('main')} onAccountDeleted={logout} />;
      default:
        return user.role === 'passenger'
          ? <PassengerView onOpenMenu={() => setIsSidebarOpen(true)} />
          : <DriverView
              onOpenMenu={() => setIsSidebarOpen(true)}
              onOpenProfile={() => setCurrentView('profile')}
              onOpenRides={() => setCurrentView('history')}
            />;
    }
  };

  return (
    <div className="h-screen w-screen bg-zinc-950 flex flex-col max-w-md mx-auto relative shadow-2xl border-x border-zinc-900 overflow-hidden">
      <div className="h-6 w-32 bg-zinc-800 absolute top-0 left-1/2 -translate-x-1/2 rounded-b-xl z-[110]" />
      
      {/* 
        ADIÇÃO: O Listener de Notificações fica aqui. 
        Ele é invisível até que um novo documento seja criado na sub-coleção 'user_notifications'.
      */}
      <NotificationListener userId={user.uid} />
      <UpdatePrompt />

      <div className="flex-1 overflow-hidden">
        {renderView()}
      </div>
      
      <Sidebar
        user={user}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        onNavigate={(view: any) => { setCurrentView(view); setIsSidebarOpen(false); }}
        onLogout={logout}
      />
    </div>
  );
}
