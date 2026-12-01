'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { clientFetchJson } from '@/lib/api';
import { notifyAuthChange } from '@/lib/webUser';

// "Edit profile" popup from the header's account menu: name (required) and email (optional).
// The mobile number is the login and can't be changed here. POST /auth/profile saves it and
// re-signs the login cookie, then the header picks up the new name at once.

const NAME_RE = /^[\p{L} .'-]{2,60}$/u;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const field = 'w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm bg-white focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none';

export default function EditProfileModal({ user, onClose }) {
  const [name, setName] = useState(user.name && user.name !== 'User' ? user.name : '');
  const [email, setEmail] = useState(user.email || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const nameRef = useRef(null);

  useEffect(() => {
    nameRef.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  async function save(e) {
    e.preventDefault();
    setError('');
    const n = name.trim().replace(/\s+/g, ' ');
    const m = email.trim().toLowerCase();
    if (!NAME_RE.test(n)) return setError('Please enter your name (letters only, 2-60 characters).');
    if (m && !EMAIL_RE.test(m)) return setError('Please enter a valid email address.');
    setSaving(true);
    try {
      await clientFetchJson('/auth/profile', { method: 'POST', body: JSON.stringify({ name: n, email: m }) });
      notifyAuthChange({ ...user, name: n, email: m });
      setSaved(true);
      setTimeout(onClose, 900);
    } catch (err) {
      setError(err.status === 401 ? 'Your login has expired. Please log in again.' : err.message);
    } finally {
      setSaving(false);
    }
  }

  const steps = [true, Boolean(name.trim()), Boolean(email.trim())];
  const done = steps.filter(Boolean).length;

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/50 sm:p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="profile-title" className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-dropdown animate-pop-in" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 px-5 pt-5">
          <div>
            <h2 id="profile-title" className="text-lg font-extrabold font-heading text-gray-900">Your profile</h2>
            <p className="text-xs text-gray-500 mt-0.5">Owners and our team see your name when you contact them.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 -mt-1 w-10 h-10 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>

        {/* Completion */}
        <div className="px-5 mt-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-gray-600">Profile {Math.round((done / 3) * 100)}% complete</span>
            <span className="text-gray-400">{done} of 3</span>
          </div>
          <div className="mt-1.5 h-1.5 rounded-full bg-gray-100 overflow-hidden">
            <div className="h-full rounded-full bg-primary transition-all duration-300" style={{ width: `${(done / 3) * 100}%` }} />
          </div>
        </div>

        <form onSubmit={save} className="px-5 pb-5 pt-4 space-y-3" noValidate>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Mobile number</label>
            <div className="flex items-center justify-between rounded-lg bg-gray-50 border border-gray-200 px-3 py-2.5 text-sm text-gray-700">
              <span>+91 {user.phone}</span>
              <span className="text-[11px] font-semibold text-emerald-700">✓ Verified</span>
            </div>
          </div>
          <div>
            <label htmlFor="pf-name" className="block text-xs font-semibold text-gray-700 mb-1">Full name <span className="text-red-500">*</span></label>
            <input id="pf-name" ref={nameRef} className={field} maxLength={60} autoComplete="name" placeholder="e.g. Rahul Patel" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label htmlFor="pf-email" className="block text-xs font-semibold text-gray-700 mb-1">Email <span className="font-normal text-gray-400">(optional)</span></label>
            <input id="pf-email" type="email" className={field} autoComplete="email" inputMode="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
            <p className="text-[11px] text-gray-400 mt-1">For payment receipts and property alerts. We don&apos;t share it.</p>
          </div>

          {error && <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2" role="alert">{error}</p>}
          <button type="submit" disabled={saving || saved} className="btn-primary w-full !py-2.5 text-sm disabled:opacity-70">
            {saved ? '✓ Saved' : saving ? 'Saving…' : 'Save profile'}
          </button>
        </form>
      </div>
    </div>,
    document.body,
  );
}
