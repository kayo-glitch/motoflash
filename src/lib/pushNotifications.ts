// src/lib/pushNotifications.ts
// Gerencia notificações push nativas via Capacitor

import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { db } from './firebase';
import { doc, setDoc, updateDoc } from 'firebase/firestore';
import { mockService } from './mockService';

export async function setupPushNotifications(rideId?: string | null) {
  // Só roda no Android/iOS nativo — ignora no navegador
  if (!Capacitor.isNativePlatform()) return;

  const user = mockService.getUser();
  if (!user) return;

  // Pede permissão
  const permission = await PushNotifications.requestPermissions();
  if (permission.receive !== 'granted') {
    console.warn('Permissão de notificação negada');
    return;
  }

  // Registra no FCM
  await PushNotifications.register();

  // Recebe o token FCM nativo
  PushNotifications.addListener('registration', async (token) => {
    console.log('✅ FCM Token nativo:', token.value);

    try {
      // Motorista: salva em /drivers
      if (user.role === 'driver') {
        await setDoc(doc(db, 'drivers', user.uid), {
          fcmToken:  token.value,
          name:      user.displayName,
          city:      (user as any).city || '',
          updatedAt: new Date().toISOString(),
        }, { merge: true });
      }

      // Se tiver corrida ativa: salva na corrida (para chat)
      if (rideId) {
        const field = user.role === 'driver' ? 'driverFcmToken' : 'passengerFcmToken';
        await updateDoc(doc(db, 'corridas', rideId), { [field]: token.value });
      }
    } catch (e) {
      console.warn('Erro ao salvar token FCM:', e);
    }
  });

  // Erro no registro
  PushNotifications.addListener('registrationError', (err) => {
    console.error('Erro FCM:', err);
  });

  // Notificação recebida com app ABERTO (foreground)
  PushNotifications.addListener('pushNotificationReceived', (notification) => {
    console.log('📩 Notificação recebida (foreground):', notification);
    // O Capacitor já exibe automaticamente no Android
  });

  // Usuário tocou na notificação
  PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
    console.log('👆 Notificação tocada:', action);
    // Aqui você pode navegar para uma tela específica se quiser
  });
}

// Chama quando a corrida muda para atualizar o token na corrida
export async function updateRideToken(rideId: string) {
  if (!Capacitor.isNativePlatform()) return;

  const user = mockService.getUser();
  if (!user) return;

  // Re-registra com o rideId atualizado
  await setupPushNotifications(rideId);
}
