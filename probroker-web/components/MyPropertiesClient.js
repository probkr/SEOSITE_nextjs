'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { clientFetch } from '@/lib/api';
import OwnerPropertyCard from './OwnerPropertyCard';
import EditPropertyModal from './EditPropertyModal';

// The logged-in session already proves the phone number, so this page never asks for an OTP:
// guests are sent to the normal login page and come back here afterwards.
const LOGIN_HREF = '/auth/login/?next=%2Fmy-properties%2F';
const GRID = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4';

export default function MyPropertiesClient() {
  const router = useRouter();
  const [state, setState] = useState({ status: 'loading', properties: [], pending: [] });
  const [editing, setEditing] = useState(null); // { property, isPending }
  const alive = useRef(true);

  // quiet: refresh after a save without flashing the loading skeleton.
  const load = useCallback(async (quiet = false) => {
    if (!quiet) setState((s) => ({ ...s, status: 'loading' }));
    try {
      const res = await clientFetch('/my-properties', { cache: 'no-store' });
      if (res.status === 401) {
        router.replace(LOGIN_HREF);
        return;
      }
      const body = await res.json().catch(() => null);
      if (!res.ok || !body) throw new Error();
      if (alive.current) setState({ status: 'ready', properties: body.properties || [], pending: body.pending || [] });
    } catch {
      if (alive.current && !quiet) setState({ status: 'error', properties: [], pending: [] });
    }
  }, [router]);

  useEffect(() => {
    alive.current = true;
    load();
    return () => { alive.current = false; };
  }, [load]);

  const openEditor = useCallback((property, isPending) => setEditing({ property, isPending }), []);
  const closeEditor = useCallback(() => setEditing(null), []);
  const handleSaved = useCallback(() => {
    load(true);
    setTimeout(() => { if (alive.current) setEditing(null); }, 700);
  }, [load]);
  // Photos save on their own as each upload finishes, so the cards behind the popup follow along.
  const refreshQuietly = useCallback(() => { load(true); }, [load]);
  const handleAuthExpired = useCallback(() => router.replace(LOGIN_HREF), [router]);

  if (state.status === 'loading') {
    return (
      <div className={GRID} aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
            <div className="aspect-[5/3] bg-gray-100 animate-pulse" />
            <div className="p-4 space-y-3">
              <div className="h-5 w-1/3 bg-gray-100 rounded animate-pulse" />
              <div className="h-4 w-3/4 bg-gray-100 rounded animate-pulse" />
              <div className="h-10 bg-gray-100 rounded-lg animate-pulse" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (state.status === 'error') {
    return (
      <div className="bg-white border border-gray-200/80 rounded-2xl p-8 text-center">
        <p className="text-gray-700 font-semibold">We couldn’t load your properties.</p>
        <button type="button" onClick={() => window.location.reload()} className="btn-outline mt-4 !py-2">Try again</button>
      </div>
    );
  }

  const { properties, pending } = state;
  if (properties.length === 0 && pending.length === 0) {
    return (
      <div className="bg-white border border-dashed border-gray-300 rounded-2xl px-6 py-12 text-center">
        <h2 className="text-lg font-bold">No properties yet</h2>
        <p className="mt-1 text-sm text-gray-500 max-w-sm mx-auto">
          Properties listed with your mobile number will show up here.
        </p>
        <Link href="/post-property/" className="btn-primary mt-5 !py-2.5">Post Property FREE</Link>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {properties.length > 0 && (
        <section>
          <h2 className="font-bold text-lg mb-3">Your listings ({properties.length})</h2>
          <div className={GRID}>
            {properties.map((p) => <OwnerPropertyCard key={p.propertyId} p={p} onUpdate={openEditor} />)}
          </div>
        </section>
      )}
      {pending.length > 0 && (
        <section>
          <h2 className="font-bold text-lg mb-3">Under review ({pending.length})</h2>
          <div className={GRID}>
            {pending.map((p) => <OwnerPropertyCard key={p.propertyId || p.id} p={p} isPending onUpdate={openEditor} />)}
          </div>
        </section>
      )}
      {editing && (
        <EditPropertyModal
          property={editing.property}
          isPending={editing.isPending}
          onClose={closeEditor}
          onSaved={handleSaved}
          onPhotosChange={refreshQuietly}
          onAuthExpired={handleAuthExpired}
        />
      )}
    </div>
  );
}
