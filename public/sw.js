// sw.js — Service Worker unificado: cache + FCM push
importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging-compat.js');

// ─── Firebase config ──────────────────────────────────
firebase.initializeApp({
  apiKey: "AIzaSyCXuYq2nP7UnItIQaWOKuVIHtqBLD4i0iU",
  authDomain: "motoflash-irece.firebaseapp.com",
  projectId: "motoflash-irece",
  storageBucket: "motoflash-irece.firebasestorage.app",
  messagingSenderId: "470473000956",
  appId: "1:470473000956:web:fbcaea0f22255bf0505479"
});

const messaging = firebase.messaging();

// ─── Notificação em background / tela bloqueada ───────
messaging.onBackgroundMessage((payload) => {
  const title = payload.notification?.title || 'MotoFlash';
  const body  = payload.notification?.body  || 'Nova mensagem';

  self.registration.showNotification(title, {
    body,
    icon:      '/icon-192.png',
    badge:     '/icon-192.png',
    tag:       'motoflash-chat',
    renotify:  true,
    vibrate:   [200, 100, 200],
    data:      payload.data || {},
  });
});

// ─── Cache (PWA offline) ──────────────────────────────
const CACHE_NAME = 'motoflash-v5';
const ASSETS = ['/', '/index.html'];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  if (event.data?.type === 'CLEAR_APP_CACHE') {
    event.waitUntil(
      caches.keys().then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
    );
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
      .then(() => self.clients.matchAll({ type: 'window', includeUncontrolled: true }))
      .then((clients) => {
        clients.forEach((client) => client.postMessage({ type: 'SW_ACTIVATED' }));
      })
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const wantsHtml =
    event.request.mode === 'navigate' ||
    event.request.headers.get('accept')?.includes('text/html');

  if (wantsHtml) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', copy));
          return response;
        })
        .catch(() => caches.match('/index.html').then((response) => response || caches.match('/')))
    );
    return;
  }

  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});
