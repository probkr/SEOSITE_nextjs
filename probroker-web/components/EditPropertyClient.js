'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { clientFetch } from '@/lib/api';
import { buildPropertyTitle } from '@/lib/format';
import PropertyEditForm from './PropertyEditForm';
import PropertyPhotoManager from './PropertyPhotoManager';

// Direct /edit-property/<id>/ link. My Properties opens the same form in a popup instead.
export default function EditPropertyClient({ propertyId }) {
  const router = useRouter();
  const [load, setLoad] = useState({ status: 'loading', property: null, isPending: false });
  const loginHref = `/auth/login/?next=${encodeURIComponent(`/edit-property/${propertyId}/`)}`;

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await clientFetch(`/my-properties/${encodeURIComponent(propertyId)}`, { cache: 'no-store' });
        if (res.status === 401) { router.replace(loginHref); return; }
        if (res.status === 404) { if (alive) setLoad({ status: 'missing', property: null, isPending: false }); return; }
        const body = await res.json().catch(() => null);
        if (!res.ok || !body?.property) throw new Error();
        if (alive) setLoad({ status: 'ready', property: body.property, isPending: Boolean(body.isPending) });
      } catch {
        if (alive) setLoad({ status: 'error', property: null, isPending: false });
      }
    })();
    return () => { alive = false; };
  }, [propertyId, router, loginHref]);

  if (load.status === 'loading') {
    return <div className="card p-6 max-w-2xl h-80 animate-pulse bg-gray-50" aria-hidden="true" />;
  }
  if (load.status !== 'ready') {
    return (
      <div className="card p-8 max-w-2xl text-center">
        <p className="font-semibold text-gray-800">
          {load.status === 'missing' ? 'This listing isn’t linked to your mobile number.' : 'We couldn’t load this listing.'}
        </p>
        <Link href="/my-properties/" className="btn-primary mt-4 !py-2">Back to My Properties</Link>
      </div>
    );
  }

  const p = load.property;
  return (
    <div className="card p-5 max-w-2xl">
      <div className="mb-4">
        <div className="text-xs font-semibold text-gray-500">ID {p.propertyId}{load.isPending ? ' · Under review' : ''}</div>
        <h2 className="font-bold text-base text-gray-900">{buildPropertyTitle(p)}</h2>
      </div>
      <div className="mb-5">
        <PropertyPhotoManager propertyId={p.propertyId} photos={p.photos} onAuthExpired={() => router.replace(loginHref)} />
      </div>
      <PropertyEditForm
        property={p}
        isPending={load.isPending}
        onCancel={() => router.push('/my-properties/')}
        onAuthExpired={() => router.replace(loginHref)}
        footerClassName="mt-4"
      />
    </div>
  );
}
