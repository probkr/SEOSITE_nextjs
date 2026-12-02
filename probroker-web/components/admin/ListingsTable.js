'use client';

import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { clientFetchJson } from '@/lib/api';
import { formatPrice, formatDate } from '@/lib/format';
import Badge from '@/components/admin/Badge';
import PropertyEditDrawer from '@/components/admin/PropertyEditDrawer';

const STATUS_BADGE = { active: 'green', pending: 'yellow', sold: 'gray', rented: 'gray' };
const SOURCE_BADGE = { import: 'blue', owner: 'yellow', probroker: 'purple' };

export default function ListingsTable({ listings }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState(null);
  const [editingId, setEditingId] = useState(null); // propertyId open in the right-side panel
  const closeEditor = useCallback(() => setEditingId(null), []);
  const handleSaved = useCallback(() => router.refresh(), [router]);
  // Optimistic per-row verified state, so the tag flips instantly without refetching the page.
  const [verifiedOverride, setVerifiedOverride] = useState({});
  const isVerified = (p) => (p.propertyId in verifiedOverride ? verifiedOverride[p.propertyId] : p.isVerified === true);

  async function toggleVerified(p) {
    const next = !isVerified(p);
    setVerifiedOverride((m) => ({ ...m, [p.propertyId]: next }));
    try {
      await clientFetchJson(`/admin/listings/${p.propertyId}/verify`, {
        method: 'POST',
        body: JSON.stringify({ verified: next })
      });
    } catch (e) {
      setVerifiedOverride((m) => ({ ...m, [p.propertyId]: !next }));
      alert('Error: ' + e.message);
    }
  }

  async function toggleStatus(p) {
    const newStatus = p.status === 'active' ? 'sold' : 'active';
    if (p.status === 'active' && !confirm('Mark as sold?')) return;
    setBusyId(p.propertyId);
    try {
      await clientFetchJson(`/admin/listings/${p.propertyId}/status`, {
        method: 'POST',
        body: JSON.stringify({ status: newStatus })
      });
      router.refresh();
    } catch (e) {
      alert('Error: ' + e.message);
    } finally {
      setBusyId(null);
    }
  }

  async function deleteListing(p) {
    if (!confirm('Delete this property?')) return;
    setBusyId(p.propertyId);
    try {
      await clientFetchJson(`/admin/listings/${p.propertyId}/delete`, { method: 'POST' });
      router.refresh();
    } catch (e) {
      alert('Error: ' + e.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
    <table className="w-full text-sm">
      <thead className="bg-gray-50 text-[11px] uppercase text-gray-500">
        <tr>
          <th className="text-left px-3.5 py-2.5">Property</th>
          <th className="text-left px-3.5 py-2.5">Area</th>
          <th className="text-left px-3.5 py-2.5">Price</th>
          <th className="text-left px-3.5 py-2.5">Type</th>
          <th className="text-left px-3.5 py-2.5">Status</th>
          <th className="text-left px-3.5 py-2.5">Source</th>
          <th className="text-left px-3.5 py-2.5">Verified</th>
          <th className="text-left px-3.5 py-2.5">Date</th>
          <th className="text-left px-3.5 py-2.5">Actions</th>
        </tr>
      </thead>
      <tbody>
        {listings.map((p) => (
          <tr key={p.propertyId} className="border-t border-gray-100">
            <td className="px-3.5 py-2.5 max-w-[220px]">
              <div className="font-semibold text-gray-900 truncate">{p.bhk || ''} {p.propertyType} in {p.premiseName}</div>
              <div className="text-[11px] text-gray-400">{p.propertyId}</div>
            </td>
            <td className="px-3.5 py-2.5">
              <div>{p.areaName}</div>
              <div className="text-[11px] text-gray-400">{p.cityName}</div>
            </td>
            <td className="px-3.5 py-2.5 font-bold whitespace-nowrap">{formatPrice(p.price)}</td>
            <td className="px-3.5 py-2.5">
              <Badge color="purple">{p.category || 'residential'}</Badge>
              {p.bhk ? <Badge color="gray">{p.bhk}BHK</Badge> : null}
            </td>
            <td className="px-3.5 py-2.5"><Badge color={STATUS_BADGE[p.status] || 'gray'}>{p.status}</Badge></td>
            <td className="px-3.5 py-2.5"><Badge color={SOURCE_BADGE[p.source] || 'purple'}>{p.source || 'probroker'}</Badge></td>
            <td className="px-3.5 py-2.5">
              <button
                type="button"
                onClick={() => toggleVerified(p)}
                aria-pressed={isVerified(p)}
                title={isVerified(p) ? 'Click to remove the Verified tag' : 'Click to mark as Verified'}
                className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold border transition-colors ${
                  isVerified(p)
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-200 hover:bg-emerald-200'
                    : 'bg-white text-gray-500 border-dashed border-gray-300 hover:border-emerald-400 hover:text-emerald-700'
                }`}
              >
                {isVerified(p) ? '✓ Verified' : '+ Verify'}
              </button>
            </td>
            <td className="px-3.5 py-2.5 text-xs text-gray-400 whitespace-nowrap">{formatDate(p.createdAt)}</td>
            <td className="px-3.5 py-2.5 whitespace-nowrap">
              <div className="flex gap-1">
                <button type="button" onClick={() => setEditingId(p.propertyId)} className="bg-btn hover:bg-btn-hover text-white text-xs rounded px-2.5 py-1.5">Edit</button>
                <a href={`/property/${p.slug || p.propertyId}`} target="_blank" rel="noreferrer" className="border border-gray-200 text-xs rounded px-2.5 py-1.5">View</a>
                <button disabled={busyId === p.propertyId} onClick={() => toggleStatus(p)} className="border border-gray-200 text-xs rounded px-2.5 py-1.5">
                  {p.status === 'active' ? 'Sold' : 'Activate'}
                </button>
                <button disabled={busyId === p.propertyId} onClick={() => deleteListing(p)} className="bg-red-500 text-white text-xs rounded px-2.5 py-1.5">✕</button>
              </div>
            </td>
          </tr>
        ))}
        {listings.length === 0 && (
          <tr><td colSpan={9} className="text-center py-10 text-gray-400">No properties found</td></tr>
        )}
      </tbody>
    </table>
    {editingId && <PropertyEditDrawer propertyId={editingId} onClose={closeEditor} onSaved={handleSaved} />}
    </>
  );
}
