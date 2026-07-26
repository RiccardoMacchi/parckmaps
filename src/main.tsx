import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { installViewportFix } from './utils/viewportFix';
import './index.css';

// Prima del render: su iOS l'altezza dell'app segue il visualViewport
// (la tastiera lascia il viewport "incastrato" all'altezza ridotta).
installViewportFix();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Registrazione del service worker per la PWA (solo in produzione).
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* registrazione non critica */
    });
  });
}
