// firebase-messaging-sw.js
// Este arquivo DEVE ficar na pasta /public do seu projeto

importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "AIzaSyCXuYq2nP7UnItIQaWOKuVIHtqBLD4i0iU",
  authDomain: "motoflash-irece.firebaseapp.com",
  projectId: "motoflash-irece",
  storageBucket: "motoflash-irece.firebasestorage.app",
  messagingSenderId: "470473000956",
  appId: "1:470473000956:web:fbcaea0f22255bf0505479"
});

const messaging = firebase.messaging();

// Notificação quando app está em BACKGROUND ou tela bloqueada
messaging.onBackgroundMessage((payload) => {
  const { title, body } = payload.notification ?? {};
  self.registration.showNotification(title || 'MotoFlash', {
    body: body || 'Nova mensagem',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: 'motoflash-chat',
    renotify: true,
    vibrate: [200, 100, 200],
    data: payload.data,
  });
});