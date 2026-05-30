import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithCredential,
  linkWithCredential,
  EmailAuthProvider,
} from "firebase/auth";
import { Capacitor } from '@capacitor/core';

const firebaseConfig = {
  apiKey: "AIzaSyCXuYq2nP7UnItIQaWOKuVIHtqBLD4i0iU",
  authDomain: "motoflash-irece.firebaseapp.com",
  projectId: "motoflash-irece",
  storageBucket: "motoflash-irece.firebasestorage.app",
  messagingSenderId: "470473000956",
  appId: "1:470473000956:web:fbcaea0f22255bf0505479"
};

const app = initializeApp(firebaseConfig);

export const db   = getFirestore(app);
export const auth = getAuth(app);
export const storage = getStorage(app);

export const VAPID_KEY = "BDjonaRT5il3LAEWlLBt0Y-nScVBGgn0Zdyf_n_1bwhN6ANCNTgVK6R_zfe0mq-w7YGeeASJdA0REkTMi6s8uhI";

// ── Google Sign-In ─────────────────────────────────────
export async function signInWithGoogle(): Promise<{
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  isNewUser: boolean;
}> {
  if (Capacitor.isNativePlatform()) {
    // Android nativo via @capgo/capacitor-social-login
    const { SocialLogin } = await import('@capgo/capacitor-social-login');

    const result = await SocialLogin.login({
      provider: 'google',
      options: {},
    });

    // O token pode estar em locais diferentes dependendo da versão
    const googleResult = result.result as any;
    const idToken =
      googleResult?.idToken ||
      googleResult?.authentication?.idToken ||
      googleResult?.credential?.idToken ||
      null;

    if (!idToken) {
      throw new Error('Google Sign-In cancelado ou sem token.');
    }

    const credential = GoogleAuthProvider.credential(idToken);
    const fbResult   = await signInWithCredential(auth, credential);
    const isNewUser  =
      fbResult.user.metadata.creationTime === fbResult.user.metadata.lastSignInTime;

    return {
      uid:         fbResult.user.uid,
      displayName: fbResult.user.displayName || googleResult?.profile?.name || 'Usuário',
      email:       fbResult.user.email || googleResult?.profile?.email || '',
      photoURL:    fbResult.user.photoURL || googleResult?.profile?.imageUrl || '',
      isNewUser,
    };
  } else {
    // Web via popup
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const fbResult = await signInWithPopup(auth, provider);
    const isNewUser =
      fbResult.user.metadata.creationTime === fbResult.user.metadata.lastSignInTime;
    return {
      uid:         fbResult.user.uid,
      displayName: fbResult.user.displayName || 'Usuário',
      email:       fbResult.user.email || '',
      photoURL:    fbResult.user.photoURL || '',
      isNewUser,
    };
  }
}

// ── Adicionar senha a conta Google ─────────────────────
export async function addPasswordToGoogleAccount(password: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('Usuário não autenticado.');
  const credential = EmailAuthProvider.credential(user.email, password);
  await linkWithCredential(user, credential);
}

// ── Messaging (só web) ─────────────────────────────────
let _messaging: any = null;

export function getMessagingInstance() {
  if (Capacitor.isNativePlatform()) return null;
  if (_messaging) return _messaging;
  try {
    const { getMessaging } = require('firebase/messaging');
    _messaging = getMessaging(app);
    return _messaging;
  } catch {
    return null;
  }
}

export async function registerFCMToken(): Promise<string | null> {
  if (Capacitor.isNativePlatform()) return null;
  try {
    const { getMessaging, getToken } = await import('firebase/messaging');
    const msg = getMessaging(app);
    const swReg = await navigator.serviceWorker.register('/sw.js');
    const token = await getToken(msg, {
      vapidKey: VAPID_KEY,
      serviceWorkerRegistration: swReg,
    });
    if (token) { console.log('FCM Token:', token); return token; }
    return null;
  } catch (err) {
    console.warn('Erro ao registrar FCM:', err);
    return null;
  }
}

export function onMessage(messaging: any, callback: (payload: any) => void) {
  if (!messaging) return () => {};
  try {
    const { onMessage: _onMessage } = require('firebase/messaging');
    return _onMessage(messaging, callback);
  } catch {
    return () => {};
  }
}

export default app;
