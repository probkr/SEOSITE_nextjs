'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { clientFetch } from '@/lib/api';
import { CITIES } from '@/lib/config';
import { useWebUser } from '@/lib/webUser';
import { OtpHint, OtpStep, phone10, usePhoneOtp, validPhone } from './PhoneOtp';

// /submit-requirement form, in four short steps on one card: what, where, budget, contact.
// Guests confirm their number with an SMS OTP before the requirement is saved; a logged-in user
// submitting with their own number skips it. Saved via POST /requirements (same fields as before).

const fieldCls = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all';

const PROPERTY_TYPES = [
  { value: '', label: 'Any', icon: 'M4 6h16M4 12h16M4 18h16' },
  { value: 'flat', label: 'Flat', icon: 'M4 21V5a2 2 0 012-2h12a2 2 0 012 2v16M9 7h1m4 0h1M9 11h1m4 0h1M9 15h1m4 0h1M3 21h18' },
  { value: 'bungalow', label: 'Bungalow', icon: 'M3 12l9-8 9 8M5 10v10h14V10M10 20v-6h4v6' },
  { value: 'office', label: 'Office', icon: 'M9 7V5a2 2 0 012-2h2a2 2 0 012 2v2M3 9a2 2 0 012-2h14a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9zm0 4h18' },
  { value: 'shop', label: 'Shop', icon: 'M3 9l1.5-5h15L21 9M3 9h18M3 9a3 3 0 006 0 3 3 0 006 0 3 3 0 006 0M5 12v9h14v-9M9 21v-5h6v5' },
];
const HOMES = ['', 'flat', 'bungalow'];
const BHKS = ['', '1', '2', '3', '4', '5'];

// Quick budget picks (rupees). max '' = no upper limit.
const BUDGETS = {
  buy: [
    { label: 'Under ₹30L', min: '', max: '3000000' },
    { label: '₹30L – 60L', min: '3000000', max: '6000000' },
    { label: '₹60L – 1Cr', min: '6000000', max: '10000000' },
    { label: '₹1Cr +', min: '10000000', max: '' },
  ],
  rent: [
    { label: 'Under ₹15K', min: '', max: '15000' },
    { label: '₹15K – 30K', min: '15000', max: '30000' },
    { label: '₹30K – 60K', min: '30000', max: '60000' },
    { label: '₹60K +', min: '60000', max: '' },
  ],
};

// 3500000 -> "₹35 Lakh", 12000000 -> "₹1.2 Cr", 25000 -> "₹25,000"
function readable(v) {
  const n = Number(v);
  if (!n) return '';
  if (n >= 1e7) return `₹${+(n / 1e7).toFixed(2)} Cr`;
  if (n >= 1e5) return `₹${+(n / 1e5).toFixed(2)} Lakh`;
  return `₹${n.toLocaleString('en-IN')}`;
}

const Icon = ({ d, className = 'w-5 h-5' }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d={d} />
  </svg>
);

function Section({ n, title, children }) {
  return (
    <fieldset className="space-y-2">
      <legend className="flex items-center gap-1.5 text-[13px] font-bold text-gray-900 mb-2">
        <span className="w-5 h-5 rounded-full bg-primary text-white text-[10px] font-bold flex items-center justify-center">{n}</span>
        {title}
      </legend>
      {children}
    </fieldset>
  );
}

function Chip({ active, onClick, children, className = '' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-full border text-xs font-semibold transition-all ${active ? 'border-primary bg-primary-50 text-primary' : 'border-gray-300 text-gray-600 hover:border-gray-400'} ${className}`}
    >
      {children}
    </button>
  );
}

export default function RequirementForm() {
  const user = useWebUser();
  const otp = usePhoneOtp();
  const [form, setForm] = useState({
    type: 'buy', property_type: '', budget_min: '', budget_max: '', city: '', area: '', bhk: '', name: '', phone: '', notes: '',
  });
  const [step, setStep] = useState('form'); // form | otp | done
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    setForm((f) => ({ ...f, name: f.name || user.name || '', phone: f.phone || user.phone || '' }));
  }, [user]);

  const patch = (p) => setForm((f) => ({ ...f, ...p }));
  const set = (k) => (e) => patch({ [k]: e.target.value });
  const ownNumber = !!(user && user.phone && phone10(user.phone) === phone10(form.phone));
  const needOtp = !ownNumber;
  const showBhk = HOMES.includes(form.property_type);

  async function save(verifyToken) {
    setSubmitting(true);
    // credentials: a logged-in user's session also counts as proof of their own number.
    const res = await clientFetch('/requirements', {
      method: 'POST',
      body: { ...form, bhk: showBhk ? form.bhk : '', phone: phone10(form.phone), ...(verifyToken && { verifyToken }) },
    }).catch(() => null);
    setSubmitting(false);
    if (res && res.ok) {
      setStep('done');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setStep('form');
      setError('Something went wrong. Please try again.');
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (form.budget_min && form.budget_max && Number(form.budget_min) > Number(form.budget_max)) {
      return setError('Minimum budget is higher than the maximum.');
    }
    if (!form.name.trim()) return setError('Please enter your name.');
    if (!validPhone(form.phone)) return setError('Please enter a valid 10-digit mobile number.');
    if (needOtp) {
      if (await otp.send(form.phone, form.name)) setStep('otp');
      return;
    }
    await save();
  }

  if (step === 'done') {
    const city = CITIES.find((c) => c.slug === form.city)?.name;
    return (
      <div className="card p-8 text-center max-w-xl mx-auto animate-pop-in">
        <div className="w-16 h-16 mx-auto rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
          <Icon d="M5 13l4 4L19 7" className="w-8 h-8" />
        </div>
        <h2 className="mt-4 text-xl font-extrabold font-heading text-gray-900">Requirement submitted!</h2>
        <p className="mt-1 text-gray-500">Our team will call you on <b className="text-gray-700">+91 {phone10(form.phone)}</b> with matching properties.</p>
        <div className="mt-5 inline-flex flex-wrap justify-center gap-2 text-xs">
          <span className="rounded-full bg-primary-50 text-primary font-semibold px-3 py-1">{form.type === 'rent' ? 'Rent' : 'Buy'}</span>
          {form.property_type && <span className="rounded-full bg-gray-100 text-gray-700 font-semibold px-3 py-1 capitalize">{form.property_type}</span>}
          {showBhk && form.bhk && <span className="rounded-full bg-gray-100 text-gray-700 font-semibold px-3 py-1">{form.bhk} BHK</span>}
          {(city || form.area) && <span className="rounded-full bg-gray-100 text-gray-700 font-semibold px-3 py-1">{[form.area, city].filter(Boolean).join(', ')}</span>}
        </div>
        <div className="mt-6 grid sm:grid-cols-2 gap-2">
          <Link href="/my-requirements/" className="btn-primary !py-2.5 text-sm">View my requirements</Link>
          <Link href={form.city ? `/${form.city}/` : '/'} className="btn-outline !py-2.5 text-sm">Browse properties</Link>
        </div>
      </div>
    );
  }

  if (step === 'otp') {
    return (
      <div className="card p-6 max-w-xl mx-auto">
        <h2 className="font-bold font-heading text-lg text-gray-900 mb-3">Verify your mobile number</h2>
        <OtpStep
          otp={otp}
          phone={form.phone}
          name={form.name}
          submitting={submitting}
          verifyLabel="Verify & Submit Requirement"
          onVerified={save}
          onChangeNumber={() => { setStep('form'); otp.setError(''); }}
        />
      </div>
    );
  }

  const busy = otp.busy || submitting;
  const shownError = error || otp.error;
  const budgets = BUDGETS[form.type] || BUDGETS.buy;
  return (
    <form onSubmit={handleSubmit} className="card p-4 sm:p-6 space-y-5" noValidate>
      <Section n={1} title="What are you looking for?">
        <div className="grid grid-cols-2 p-0.5 rounded-lg bg-gray-100">
          {[['buy', 'Buy'], ['rent', 'Rent']].map(([v, l]) => (
            <button
              key={v}
              type="button"
              onClick={() => patch({ type: v, budget_min: '', budget_max: '' })}
              aria-pressed={form.type === v}
              className={`h-8 rounded-md text-sm font-bold transition-all ${form.type === v ? 'bg-white text-primary shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
            >
              {l}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PROPERTY_TYPES.map((t) => (
            <Chip key={t.value} active={form.property_type === t.value} onClick={() => patch({ property_type: t.value })} className="pl-2 pr-3 py-1 inline-flex items-center gap-1">
              <Icon d={t.icon} className="w-3.5 h-3.5" />
              {t.label}
            </Chip>
          ))}
        </div>
        {showBhk && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-gray-500 mr-0.5">BHK</span>
            <div className="contents">
              {BHKS.map((b) => (
                <Chip key={b} active={form.bhk === b} onClick={() => patch({ bhk: b })} className="px-2.5 py-1">
                  {b ? `${b}${b === '5' ? '+' : ''}` : 'Any'}
                </Chip>
              ))}
            </div>
          </div>
        )}
      </Section>

      <Section n={2} title="Where?">
        <div className="grid grid-cols-2 gap-2">
          <select className={fieldCls} value={form.city} onChange={set('city')} aria-label="City">
            <option value="">Any city</option>
            {CITIES.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </select>
          <input placeholder="Area, e.g. Bopal" className={fieldCls} value={form.area} onChange={set('area')} aria-label="Preferred area" />
        </div>
      </Section>

      <Section n={3} title={form.type === 'rent' ? 'Monthly rent budget' : 'Budget'}>
        <div className="flex flex-wrap gap-1.5">
          {budgets.map((b) => (
            <Chip key={b.label} active={form.budget_min === b.min && form.budget_max === b.max} onClick={() => patch({ budget_min: b.min, budget_max: b.max })} className="px-3 py-1">
              {b.label}
            </Chip>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <input type="number" min={0} inputMode="numeric" placeholder="Min ₹" className={fieldCls} value={form.budget_min} onChange={set('budget_min')} aria-label="Minimum budget" />
            {form.budget_min && <div className="text-[11px] text-gray-400 mt-0.5">{readable(form.budget_min)}</div>}
          </div>
          <div>
            <input type="number" min={0} inputMode="numeric" placeholder="Max ₹" className={fieldCls} value={form.budget_max} onChange={set('budget_max')} aria-label="Maximum budget" />
            {form.budget_max && <div className="text-[11px] text-gray-400 mt-0.5">{readable(form.budget_max)}</div>}
          </div>
        </div>
      </Section>

      <Section n={4} title="Your details">
        <div className="grid sm:grid-cols-2 gap-2">
        <input required placeholder="Full name" autoComplete="name" className={fieldCls} value={form.name} onChange={set('name')} aria-label="Full name" />
        <div className="flex items-stretch">
          <span className="flex items-center px-2.5 rounded-l-lg border border-r-0 border-gray-300 bg-gray-50 text-sm font-semibold text-gray-500">+91</span>
          <input
            required
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            maxLength={14}
            placeholder="10-digit mobile number"
            className={`${fieldCls} rounded-l-none`}
            value={form.phone}
            onChange={set('phone')}
            aria-label="Mobile number"
          />
        </div>
        </div>
        {ownNumber && <p className="text-[11px] text-emerald-700 -mt-1">✓ Your logged-in number, no OTP needed.</p>}
        <textarea placeholder="Anything else? e.g. near a school, parking, furnished…" rows={2} className={fieldCls} value={form.notes} onChange={set('notes')} aria-label="Other requirements" />
      </Section>

      <div className="space-y-2">
        {shownError && <p className="text-red-600 text-sm bg-red-50 rounded-lg px-3 py-2" role="alert">{shownError}</p>}
        <button className="btn-primary w-full !py-2.5 text-sm disabled:opacity-60" disabled={busy}>
          {busy ? (needOtp ? 'Sending OTP...' : 'Submitting...') : needOtp ? 'Verify with OTP & Submit' : 'Submit Requirement'}
        </button>
        {needOtp && <OtpHint />}
      </div>
    </form>
  );
}
