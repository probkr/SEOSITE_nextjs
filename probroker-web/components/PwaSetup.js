'use client';

import { useEffect } from 'react';
// Imported for its side effect: it starts listening for the browser's install event right away.
import '@/lib/pwaInstall';

// Mounted once in the root layout. Registers the service worker that makes the site installable.
// Production only: on localhost:3000 it would also take over any other project run on that port.
export default function PwaSetup() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    const register = () => navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
    if (document.readyState === 'complete') register();
    else {
      window.addEventListener('load', register, { once: true });
      return () => window.removeEventListener('load', register);
    }
    return undefined;
  }, []);

  return null;
}
