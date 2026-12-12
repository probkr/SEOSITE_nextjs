'use client';
import { useEffect, useState } from 'react';
import { getWebUser } from '@/lib/webUser';
import { openLogin } from '@/lib/loginModal';

const SAVED_KEY = 'pb_saved_properties';

function readSavedIds() {
  try {
    const ids = JSON.parse(localStorage.getItem(SAVED_KEY) || '[]');
    return Array.isArray(ids) ? ids : [];
  } catch {
    return [];
  }
}

function writeSaved(id, on) {
  try {
    const ids = readSavedIds().filter((x) => x !== id);
    localStorage.setItem(SAVED_KEY, JSON.stringify(on ? [...ids, id] : ids));
  } catch {}
}

// mapQuery is optional: when given, a third button opens that search in Google Maps.
// bordered: for a white background (the row card's details), where the shadow alone is too faint.
// small: 32px buttons instead of 44px (the row card's price line on phones).
export default function CardActions({ id, title, path, mapQuery, bordered = false, small = false }) {
  const edge = bordered ? 'border border-gray-200' : '';
  const box = small ? 'w-8 h-8' : 'w-11 h-11';
  const icon = small ? 'w-3.5 h-3.5' : 'w-4 h-4';
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!id) return;
    setSaved(readSavedIds().includes(id));
  }, [id]);

  function save() {
    writeSaved(id, true);
    setSaved(true);
  }

  // Saving needs a login: guests get the login popup, and the property is saved once they're in.
  // Removing a saved property never asks.
  async function toggleSave(e) {
    e.preventDefault();
    e.stopPropagation();
    if (!id) return;
    if (saved) {
      writeSaved(id, false);
      setSaved(false);
      return;
    }
    const res = await getWebUser();
    // offline only happens with a session cookie present, so treat it as logged in.
    if (res.user || res.offline) save();
    else openLogin({ onSuccess: save });
  }

  async function share(e) {
    e.preventDefault();
    e.stopPropagation();
    const url = typeof window !== 'undefined' ? `${window.location.origin}${path}` : path;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch {
        return;
      }
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(url);
      } catch {}
    }
  }

  return (
    <div className="flex items-center gap-1.5 pointer-events-auto">
      <button
        type="button"
        onClick={toggleSave}
        aria-label={saved ? 'Remove from saved' : 'Save property'}
        className={`${box} rounded-full flex items-center justify-center shadow-card transition-colors ${
          saved ? 'bg-primary text-white' : `bg-white/95 text-gray-500 hover:text-primary ${edge}`
        }`}
      >
        <svg className={icon} viewBox="0 0 20 20" fill={saved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7">
          <path d="M10 17.25l-.61-.55C4.77 12.36 2 9.86 2 6.9 2 4.5 3.9 2.6 6.3 2.6c1.36 0 2.67.63 3.7 1.72A5.02 5.02 0 0113.7 2.6C16.1 2.6 18 4.5 18 6.9c0 2.96-2.77 5.46-7.39 9.8l-.61.55z" />
        </svg>
      </button>
      <button
        type="button"
        onClick={share}
        aria-label="Share property"
        className={`${box} rounded-full bg-white/95 text-gray-500 hover:text-primary shadow-card flex items-center justify-center ${edge}`}
      >
        <svg className={icon} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
          <circle cx="15" cy="4.5" r="2.2" />
          <circle cx="15" cy="15.5" r="2.2" />
          <circle cx="5" cy="10" r="2.2" />
          <line x1="6.9" y1="8.8" x2="13.1" y2="5.7" />
          <line x1="6.9" y1="11.2" x2="13.1" y2="14.3" />
        </svg>
      </button>
      {mapQuery && (
        <a
          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          aria-label="View on Google Maps"
          title="View on Google Maps"
          className="w-11 h-11 rounded-full bg-white/95 text-gray-500 hover:text-primary shadow-card flex items-center justify-center"
        >
          <svg className="w-4 h-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
            <path d="M10 18s5.5-4.9 5.5-9.3A5.5 5.5 0 0010 3.2a5.5 5.5 0 00-5.5 5.5C4.5 13.1 10 18 10 18z" />
            <circle cx="10" cy="8.7" r="2" />
          </svg>
        </a>
      )}
    </div>
  );
}
