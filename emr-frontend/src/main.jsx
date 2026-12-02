// src/main.jsx or src/index.js

import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom'; // ✅ IMPORT THIS
import App from './App';
import './index.css';
import './styles/responsive.css';

// ✅ Ignore browser extension errors
window.addEventListener('error', function (e) {
  if (e.message && e.message.includes('startTime')) {
    e.preventDefault();
    e.stopPropagation();
    return false;
  }
  if (e.filename && e.filename.includes('chrome-extension')) {
    e.preventDefault();
    e.stopPropagation();
    return false;
  }
  return true;
});

window.addEventListener('unhandledrejection', function (e) {
  if (e.reason && e.reason.message && e.reason.message.includes('startTime')) {
    e.preventDefault();
    e.stopPropagation();
    return false;
  }
  return true;
});

// Suppress console errors from extensions
const originalConsoleError = console.error;
console.error = function (...args) {
  const message = args[0] || '';
  if (typeof message === 'string' &&
    (message.includes('startTime') ||
      message.includes('chrome-extension') ||
      message.includes('content script'))) {
    return;
  }
  originalConsoleError.apply(console, args);
};

// ✅ WRAP APP WITH BrowserRouter
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>  { }
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
// rebuild 2026-09-28
// if ('serviceWorker' in navigator) {
//   window.addEventListener('load', () => {
//     navigator.serviceWorker.register('/sw.js').then(
//       (registration) => {
//         console.log('Service Worker registered with scope:', registration.scope);
//       },
//       (error) => {
//         console.log('Service Worker registration failed:', error);
//       }
//     );
//   });
// }

// if ('serviceWorker' in navigator) {
//   window.addEventListener('load', () => {
//     navigator.serviceWorker.register('/sw.js').then(
//       (registration) => console.log('SW registered'),
//       (err) => console.log('SW registration failed: ', err)
//     );
//   });
// }