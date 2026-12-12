'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  getInstallPrompt,
  isAppInstalled,
  isIosSafari,
  showInstallPrompt,
  subscribeInstallPrompt,
} from '@/lib/pwaInstall';

const LABEL = 'Download App';

// What to tell people when the browser hasn't offered its own install dialog.
function installSteps() {
  if (isIosSafari()) return 'Tap the Share button in Safari, then tap “Add to Home Screen”.';
  if (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) {
    return 'Open the browser menu, then tap “Install app” or “Add to Home screen”.';
  }
  return 'Open this site in Chrome, Edge or Brave and click the install icon in the address bar.';
}

const downloadIcon = (
  <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 4v11m0 0l-4-4m4 4l4-4M5 20h14" />
  </svg>
);

// Installs the site as an app. Opens the browser's install dialog when it has offered one,
// otherwise a popup with the steps to do it by hand. Hidden inside the installed app.
// labelClassName: e.g. 'hidden xl:inline' for an icon-only button on narrower screens.
export default function DownloadAppButton({ className = '', labelClassName = '' }) {
  const [prompt, setPrompt] = useState(null);
  // null until mounted: the server can't know, and rendering nothing first avoids a flash
  // of the button inside the installed app.
  const [installed, setInstalled] = useState(null);
  const [steps, setSteps] = useState(null);

  useEffect(() => {
    setInstalled(isAppInstalled());
    setPrompt(getInstallPrompt());
    const unsubscribe = subscribeInstallPrompt(setPrompt);
    const onInstalled = () => {
      setInstalled(true);
      setSteps(null);
    };
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      unsubscribe();
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  useEffect(() => {
    if (!steps) return undefined;
    const onKeyDown = (e) => { if (e.key === 'Escape') setSteps(null); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [steps]);

  if (installed !== false) return null;

  async function handleClick() {
    if (!prompt) {
      setSteps(installSteps());
      return;
    }
    try {
      await showInstallPrompt();
    } catch {
      setSteps(installSteps());
    }
  }

  return (
    <>
      <button type="button" onClick={handleClick} title={LABEL} aria-label={LABEL} className={className}>
        {downloadIcon}
        <span className={labelClassName}>{LABEL}</span>
      </button>

      {/* Portal: the header menu and footer would otherwise clip or stack under the popup. */}
      {steps &&
        createPortal(
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/50" onClick={() => setSteps(null)}>
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="download-app-title"
              className="relative w-full max-w-sm bg-white rounded-2xl shadow-dropdown p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                autoFocus
                onClick={() => setSteps(null)}
                aria-label="Close"
                className="absolute right-3 top-3 w-8 h-8 rounded-full flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
              <div className="flex items-center gap-3 pr-8">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/icon-192.png" alt="" width={48} height={48} className="w-12 h-12 rounded-full" />
                <h2 id="download-app-title" className="font-bold font-heading text-lg text-gray-900">{LABEL}</h2>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-gray-700">{steps}</p>
              <p className="mt-3 text-xs leading-relaxed text-gray-500">
                Already installed? Open AllFlats from your home screen or Start menu.
              </p>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
