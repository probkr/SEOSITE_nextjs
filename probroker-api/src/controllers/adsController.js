const crypto = require('crypto');
const dns = require('dns').promises;
const net = require('net');
const { v4: uuidv4 } = require('uuid');
const Ad = require('../models/Ad');

// Kinds of page an ad can be placed on (see probroker-web/lib/ads.js).
const PLACEMENTS = ['listing', 'landing', 'society'];
// Where on the page (see probroker-web/lib/ads.js AD_POSITIONS).
const POSITIONS = ['feed', 'sidebar'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SLUG_RE = /^[a-z0-9-]+$/;
const PUBLIC_FIELDS = { _id: 0, id: 1, title: 1, subtitle: 1, image_url: 1, link_url: 1, cta_text: 1, positions: 1 };

const nowIso = () => new Date().toISOString();
// Start and end dates are whole days in India time.
const todayIst = () => new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);

// Ad links go to another site (https://...) or a page on this one (/path/). Anything else, such as
// javascript: links, is refused.
function cleanLink(value) {
  const u = String(value || '').trim();
  if (u.startsWith('/') && !u.startsWith('//')) return u;
  try {
    const parsed = new URL(u);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
  } catch (e) { /* invalid */ }
  return null;
}

function cleanImage(value) {
  const u = String(value || '').trim();
  try {
    const parsed = new URL(u);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
  } catch (e) { /* invalid */ }
  return null;
}

function cleanAd(body) {
  const title = String(body.title || '').trim().slice(0, 100); // optional: admin list + alt text
  const image_url = cleanImage(body.image_url);
  if (!image_url) return { error: 'Upload an image for the ad' };
  const link_url = cleanLink(body.link_url);
  if (!link_url) return { error: 'Link must start with https:// or / (a page on this site)' };

  const start_date = DATE_RE.test(body.start_date || '') ? body.start_date : '';
  const end_date = DATE_RE.test(body.end_date || '') ? body.end_date : '';
  if (start_date && end_date && end_date < start_date) return { error: 'End date is before the start date' };

  const list = (v) => (Array.isArray(v) ? v : []).map((s) => String(s).trim().toLowerCase());
  const priority = Math.max(-100, Math.min(100, parseInt(body.priority, 10) || 0));

  return {
    ad: {
      title,
      subtitle: String(body.subtitle || '').trim().slice(0, 200),
      image_url,
      link_url,
      cta_text: String(body.cta_text || '').trim().slice(0, 30) || 'Know More',
      placements: [...new Set(list(body.placements).filter((p) => PLACEMENTS.includes(p)))],
      positions: [...new Set(list(body.positions).filter((p) => POSITIONS.includes(p)))],
      cities: [...new Set(list(body.cities).filter((c) => SLUG_RE.test(c)))],
      priority,
      start_date,
      end_date,
      is_active: body.is_active !== false,
    },
  };
}

// ==================== ADMIN ====================
exports.listAds = async (req, res) => {
  const ads = await Ad.find({}, { _id: 0 }).sort({ is_active: -1, priority: -1, createdAt: -1 }).limit(500).lean();
  res.json(ads);
};

// Creates an ad, or updates it when body.id is an existing ad.
exports.saveAd = async (req, res) => {
  const { ad, error } = cleanAd(req.body || {});
  if (error) return res.status(400).json({ error });
  const id = req.body.id ? String(req.body.id) : '';
  if (id) {
    const result = await Ad.updateOne({ id }, { $set: { ...ad, updatedAt: nowIso() } });
    if (!result.matchedCount) return res.status(404).json({ error: 'Ad not found' });
    return res.json({ success: true, ad: { id, ...ad } });
  }
  const doc = { id: uuidv4(), ...ad, clicks: 0, createdAt: nowIso(), updatedAt: nowIso() };
  await Ad.create(doc);
  res.json({ success: true, ad: doc });
};

exports.toggleAd = async (req, res) => {
  const ad = await Ad.findOne({ id: req.params.adId }, { _id: 0, is_active: 1 }).lean();
  if (!ad) return res.status(404).json({ error: 'Ad not found' });
  await Ad.updateOne({ id: req.params.adId }, { $set: { is_active: !ad.is_active, updatedAt: nowIso() } });
  res.json({ success: true, is_active: !ad.is_active });
};

exports.deleteAd = async (req, res) => {
  await Ad.deleteOne({ id: req.params.adId });
  res.json({ success: true });
};

// PRObroker's upload service encrypts every response (probroker_backend encryptionMiddleware.js):
// AES-256-CBC, PKCS7, key and IV as UTF-8 text, Base64 output of JSON.stringify(response).
// The key stays here on the server (ENCRYPTION_KEY / ENCRYPTION_IV in .env), never in the browser.
function decryptUploadResponse(encrypted) {
  const key = Buffer.from(process.env.ENCRYPTION_KEY || '', 'utf8');
  const iv = Buffer.from(process.env.ENCRYPTION_IV || '', 'utf8');
  if (key.length !== 32 || iv.length !== 16) {
    const err = new Error('ENCRYPTION_KEY (32 characters) and ENCRYPTION_IV (16 characters) are not set in the API .env');
    err.status = 500;
    err.expose = true;
    throw err;
  }
  const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
  const text = Buffer.concat([decipher.update(String(encrypted), 'base64'), decipher.final()]).toString('utf8');
  return JSON.parse(text);
}

// The admin browser uploads the file itself to PRObroker's upload service (S3), then sends what it
// got back here as JSON: { encrypted } (the service's encrypted reply) or { url }. This returns the
// image link; it is stored with the ad when the ad is saved.
exports.uploadAdImage = async (req, res) => {
  let raw = req.body?.url;
  if (!raw && req.body?.encrypted) {
    let reply;
    try {
      reply = decryptUploadResponse(req.body.encrypted);
    } catch (e) {
      if (e.expose) return res.status(500).json({ error: e.message });
      console.error('[ads] could not decrypt upload response:', e.message);
      return res.status(400).json({ error: 'Could not read the upload response (wrong ENCRYPTION_KEY / ENCRYPTION_IV?)' });
    }
    if (!reply?.files?.[0]?.url) {
      return res.status(400).json({ error: reply?.error || reply?.message || 'Upload response has no image link' });
    }
    raw = reply.files[0].url;
  }
  const url = cleanImage(raw);
  if (!url) return res.status(400).json({ error: 'No image link received from the upload' });
  res.json({ url });
};

// ---------- "Paste an image link": copy any web image to our own storage ----------
// A link copied from a browser is often not the picture itself (a Google Images page), or a site
// that blocks other sites from showing its pictures, or one that disappears later. So the server
// downloads the picture once and uploads it to PRObroker's upload service, like a file upload.

const IMAGE_UPLOAD_URL = process.env.IMAGE_UPLOAD_URL
  || 'https://api.probroker.in/cjidnvij/ceksfbuebijn/user/uploadImages';
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

// Google / Bing image-result pages carry the real picture link in a query parameter.
function unwrapImageLink(raw) {
  try {
    const u = new URL(String(raw || '').trim());
    for (const key of ['imgurl', 'mediaurl', 'url', 'u']) {
      const inner = u.searchParams.get(key);
      if (inner && /^https?:\/\//i.test(inner) && /google\.|bing\.|imgres|images/i.test(u.hostname + u.pathname)) {
        return inner;
      }
    }
    return u.toString();
  } catch {
    return '';
  }
}

// Only public internet addresses: the server must never be used to reach its own network.
function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v6 = ip.toLowerCase();
  if (v6.startsWith('::ffff:')) return isPrivateIp(v6.slice(7));
  return v6 === '::' || v6 === '::1' || v6.startsWith('fc') || v6.startsWith('fd') || v6.startsWith('fe80');
}

async function assertPublicHost(url) {
  const { hostname, protocol } = new URL(url);
  if (protocol !== 'https:' && protocol !== 'http:') throw Object.assign(new Error('Link must start with https://'), { expose: true });
  const addrs = await dns.lookup(hostname, { all: true }).catch(() => []);
  if (!addrs.length) throw Object.assign(new Error('Could not find that website. Check the link.'), { expose: true });
  if (addrs.some((a) => isPrivateIp(a.address))) throw Object.assign(new Error('That link is not allowed'), { expose: true });
}

// Downloads the picture (following up to 3 redirects, each checked), max 10 MB.
async function downloadImage(link) {
  let url = link;
  for (let hop = 0; hop < 4; hop++) {
    await assertPublicHost(url);
    const res = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(15000),
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AllFlatsAdmin/1.0)', Accept: 'image/*' },
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      url = new URL(res.headers.get('location'), url).toString();
      continue;
    }
    if (!res.ok) throw Object.assign(new Error(`The website refused the picture (${res.status}). Try another link or upload the file.`), { expose: true });
    const type = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!type.startsWith('image/')) {
      throw Object.assign(new Error('That link is a web page, not a picture. Open the picture, right-click it and choose "Copy image address".'), { expose: true });
    }
    if (Number(res.headers.get('content-length')) > MAX_IMAGE_BYTES) throw Object.assign(new Error('Picture too large (max 10 MB)'), { expose: true });
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_IMAGE_BYTES) throw Object.assign(new Error('Picture too large (max 10 MB)'), { expose: true });
    return { buf, type };
  }
  throw Object.assign(new Error('Too many redirects on that link'), { expose: true });
}

// Sends one picture from this server to PRObroker's upload service and returns its S3 link.
// Server-to-server, so the service's CORS list (which doesn't include this site) never applies.
async function uploadToImageService(buf, type, name) {
  const fd = new FormData();
  fd.append('images', new Blob([buf], { type }), name);
  const up = await fetch(IMAGE_UPLOAD_URL, { method: 'POST', body: fd, signal: AbortSignal.timeout(30000) });
  const reply = await up.json().catch(() => null);
  const data = reply?.encrypted ? decryptUploadResponse(reply.encrypted) : reply;
  const url = cleanImage(data?.files?.[0]?.url);
  if (!up.ok || !url) {
    const err = new Error(`upload service ${up.status}: ${data?.error || data?.message || 'no image link'}`);
    err.uploadFailed = true;
    throw err;
  }
  return url;
}
exports.uploadToImageService = uploadToImageService;

// POST /admin/ads/import-image { url } -> { url } (the picture's new link on our storage)
exports.importAdImage = async (req, res) => {
  const link = unwrapImageLink(req.body?.url);
  if (!link) return res.status(400).json({ error: 'Paste a picture link starting with https://' });
  try {
    const { buf, type } = await downloadImage(link);
    const ext = (type.split('/')[1] || 'jpg').replace('jpeg', 'jpg').replace(/[^a-z0-9]/g, '') || 'jpg';
    let url;
    try {
      url = await uploadToImageService(buf, type, `ad-image.${ext}`);
    } catch (upErr) {
      if (!upErr.uploadFailed) throw upErr;
      console.error('[ads] image import upload failed:', upErr.message);
      return res.status(502).json({ error: 'Could not save the picture. Try again or upload the file.' });
    }
    res.json({ url });
  } catch (e) {
    if (e.expose) return res.status(400).json({ error: e.message });
    if (e.name === 'TimeoutError') return res.status(400).json({ error: 'That website took too long to answer. Try another link.' });
    console.error('[ads] image import failed:', e.message);
    res.status(400).json({ error: 'Could not get the picture from that link. Try another link or upload the file.' });
  }
};

// ==================== PUBLIC ====================
// GET /ads?placement=listing -> every active ad for that kind of page.
// The ad's start/end dates and cities are NOT checked: an active ad shows on every city's pages,
// any day, until it is switched off in /admin/ads. (The ?city= the site still sends is ignored.)
exports.publicAds = async (req, res) => {
  const placement = PLACEMENTS.includes(req.query.placement) ? req.query.placement : 'listing';

  const ads = await Ad.find({
    is_active: true,
    $or: [{ placements: { $size: 0 } }, { placements: placement }],
  }, PUBLIC_FIELDS).sort({ priority: -1, createdAt: -1 }).limit(20).lean();

  // Every listing page view asks for this, so browsers and the CDN may keep it for 2 minutes.
  res.set('Cache-Control', 'public, max-age=120');
  res.json({ data: ads });
};

// POST /ads/:adId/click -> counts a click (sent with navigator.sendBeacon, nothing to read back).
exports.countAdClick = async (req, res) => {
  const id = String(req.params.adId || '');
  if (id.length <= 64) await Ad.updateOne({ id, is_active: true }, { $inc: { clicks: 1 } });
  res.status(204).end();
};
