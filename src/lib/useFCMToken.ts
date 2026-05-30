import { useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { setupPushNotifications } from './pushNotifications';
import { db, registerFCMToken, getMessagingInstance, onMessage } from './firebase';
import { doc, updateDoc, setDoc } from 'firebase/firestore';
import { mockService } from './mockService';

export function useFCMToken(rideId: string | null) {
  const user = mockService.getUser();

  useEffect(() => {
    if (!user) return;

    if (Capacitor.isNativePlatform()) {
      // Android/iOS: usa Capacitor Push Notifications nativo
      setupPushNotifications(rideId);
      return;
    }

    // Navegador web: usa FCM Web
    const register = async () => {
      try {
        if (!('Notification' in window)) return;
        if (Notification.permission === 'default') {
          await Notification.requestPermission();
        }
        if (Notification.permission !== 'granted') return;

        const token = await registerFCMToken();
        if (!token) return;

        if (user.role === 'driver') {
          await setDoc(doc(db, 'drivers', user.uid), {
            fcmToken:  token,
            name:      user.displayName,
            city:      (user as any).city || '',
            updatedAt: new Date().toISOString(),
          }, { merge: true });
          console.log('✅ Token FCM salvo em /drivers');
        }

        if (rideId) {
          const field = user.role === 'driver' ? 'driverFcmToken' : 'passengerFcmToken';
          await updateDoc(doc(db, 'corridas', rideId), { [field]: token });
          console.log(`✅ Token FCM salvo na corrida (${user.role})`);
        }
      } catch (e) {
        console.warn('FCM token error:', e);
      }
    };
    register();
  }, [rideId, user?.uid]);

  // Foreground só no navegador
  useEffect(() => {
    if (Capacitor.isNativePlatform()) return;
    const messaging = getMessagingInstance();
    if (!messaging) return;
    return onMessage(messaging, (payload: any) => {
      const title = payload.notification?.title || 'MotoFlash';
      const body  = payload.notification?.body  || '';
      if (Notification.permission === 'granted') {
        new Notification(title, { body, icon: '/icon-192.png', tag: 'motoflash' });
      }
    });
  }, []);
}
