'use client';
import { useRef, useState } from 'react';
import { clientFetchJson } from '@/lib/api';
import { isVideoUrl } from '@/lib/media';

// Owner photo upload for My Properties. Each file goes to our API (multipart "images"), which
// forwards it to PRObroker's upload service and adds the returned S3 link to the listing.
// (The browser can't call that service directly: its CORS list doesn't include this site.)
const MAX_PHOTOS = 20;
const MAX_BYTES = 10 * 1024 * 1024;
// What the upload service accepts as images (SVG left out on purpose).
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/bmp', 'image/tiff'];

export default function PropertyPhotoManager({ propertyId, photos: initialPhotos, onChange, onAuthExpired }) {
  const [photos, setPhotos] = useState(() => (Array.isArray(initialPhotos) ? initialPhotos.filter(Boolean) : []));
  const [busy, setBusy] = useState({ uploading: 0, done: 0, removing: '' });
  const [error, setError] = useState('');
  const inputRef = useRef(null);
  const base = `/my-properties/${encodeURIComponent(propertyId)}/photos`;

  const apply = (next) => { setPhotos(next); onChange?.(next); };

  function handleError(err) {
    if (err.status === 401 && onAuthExpired) { onAuthExpired(); return; }
    setError(err.message || 'Something went wrong.');
  }

  async function handleFiles(e) {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    setError('');
    const room = MAX_PHOTOS - photos.length;
    if (room <= 0) { setError(`A listing can have up to ${MAX_PHOTOS} photos.`); return; }
    const valid = files.filter((f) => PHOTO_TYPES.includes(f.type) && f.size <= MAX_BYTES);
    if (valid.length < files.length) setError('Some files were skipped (JPG, PNG or WebP only, max 10 MB each).');
    const queue = valid.slice(0, room);
    if (valid.length > room) setError(`Only ${room} more photo${room === 1 ? '' : 's'} can be added (max ${MAX_PHOTOS}).`);
    if (!queue.length) return;

    setBusy({ uploading: queue.length, done: 0, removing: '' });
    for (const file of queue) {
      try {
        const fd = new FormData();
        fd.append('images', file);
        const res = await clientFetchJson(base, { method: 'POST', body: fd });
        apply(res.photos || []);
      } catch (err) {
        handleError(err);
        if (err.status === 401) break;
      }
      setBusy((b) => ({ ...b, done: b.done + 1 }));
    }
    setBusy({ uploading: 0, done: 0, removing: '' });
  }

  async function removePhoto(url) {
    setError('');
    setBusy((b) => ({ ...b, removing: url }));
    try {
      const res = await clientFetchJson(`${base}/remove`, { method: 'POST', body: { url } });
      apply(res.photos || []);
    } catch (err) {
      handleError(err);
    } finally {
      setBusy((b) => ({ ...b, removing: '' }));
    }
  }

  const uploading = busy.uploading > 0;

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-semibold text-gray-600">Photos ({photos.length}/{MAX_PHOTOS})</span>
        {photos.length > 0 && <span className="text-[11px] text-gray-400">First photo is the cover</span>}
      </div>
      <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
        {photos.map((url, i) => (
          <div key={url} className="relative aspect-square rounded-lg overflow-hidden bg-gray-100 group">
            {isVideoUrl(url) ? (
              <video src={url} className="w-full h-full object-cover" muted playsInline />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={url} alt={`Photo ${i + 1}`} className="w-full h-full object-cover" loading="lazy" />
            )}
            {i === 0 && <span className="absolute bottom-1 left-1 badge !text-[9px] !px-1.5 !py-0 bg-black/65 text-white">Cover</span>}
            <button
              type="button"
              onClick={() => removePhoto(url)}
              disabled={uploading || busy.removing === url}
              aria-label={`Remove photo ${i + 1}`}
              className="absolute top-1 right-1 w-6 h-6 rounded-full bg-white/95 text-gray-700 shadow flex items-center justify-center hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
            >
              {busy.removing === url ? (
                <span className="w-3 h-3 border-2 border-gray-300 border-t-gray-600 rounded-full animate-spin" />
              ) : (
                <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" /></svg>
              )}
            </button>
          </div>
        ))}
        {photos.length < MAX_PHOTOS && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className="aspect-square rounded-lg border-2 border-dashed border-gray-300 text-gray-500 hover:border-primary hover:text-primary flex flex-col items-center justify-center gap-1 text-[11px] font-semibold disabled:opacity-60"
          >
            {uploading ? (
              <>
                <span className="w-5 h-5 border-2 border-gray-300 border-t-primary rounded-full animate-spin" />
                {busy.done}/{busy.uploading}
              </>
            ) : (
              <>
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" d="M12 5v14M5 12h14" /></svg>
                Add photos
              </>
            )}
          </button>
        )}
      </div>
      <input ref={inputRef} type="file" accept={PHOTO_TYPES.join(',')} multiple className="hidden" onChange={handleFiles} />
      {error && <p className="text-red-600 text-xs mt-2" role="alert">{error}</p>}
    </div>
  );
}
