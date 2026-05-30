import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import App from './App.tsx';
import './index.css';

// Inicializa o Google Sign-In
// No Android nativo usa o strings.xml automaticamente
// No web usa o clientId abaixo
import('@capgo/capacitor-social-login').then(({ SocialLogin }) => {
  SocialLogin.initialize({
    google: {
      webClientId: '470473000956-qsjedko2atlhbvnp7k2fditc297vt4jg.apps.googleusercontent.com',
    },
  }).catch(console.warn);
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);