'use client';

// Chrome fires `beforeinstallprompt` once, seconds after the first page load, often before
// the component that shows the install button has mounted. So the listener is added as soon
// as this module loads (components/PwaSetup.js imports it from the root layout), and the event
// is kept so any "Download App" button can use it later.

let deferredPrompt = null;
const listeners = new Set();

const notify = () => listeners.forEach((listener) => listener(deferredPrompt));

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    // Stops the browser's own mini-infobar, so our button opens the dialog instead.
    event.preventDefault();
    deferredPrompt = event;
    notify();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    notify();
  });
}

export const getInstallPrompt = () => deferredPrompt;

export const subscribeInstallPrompt = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

// True when the site is open as the installed app (from the home screen or Start menu).
export const isAppInstalled = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(display-mode: standalone)')?.matches === true || window.navigator?.standalone === true);

// iPhone/iPad Safari has no install dialog: people add the app from the Share menu by hand.
export const isIosSafari = () => {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/.test(ua) || (ua.includes('Mac') && 'ontouchend' in document);
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
  return isIos && isSafari;
};

// Opens the browser's install dialog. The saved event works only once, so it is dropped
// as soon as it is used. Resolves to { outcome: 'accepted' | 'dismissed' | 'unavailable' }.
export const showInstallPrompt = async () => {
  if (!deferredPrompt) return { outcome: 'unavailable' };

  const event = deferredPrompt;
  deferredPrompt = null;
  notify();

  event.prompt();
  return event.userChoice;
};
