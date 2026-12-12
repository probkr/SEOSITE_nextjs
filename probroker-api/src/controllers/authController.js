const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const User = require('../models/User');
const Property = require('../models/Property');
const OwnerListing = require('../models/OwnerListing');
const Inquiry = require('../models/Inquiry');
const PropertyDraft = require('../models/PropertyDraft');
const Requirement = require('../models/Requirement');
const Area = require('../models/Area');
const City = require('../models/City');
const { normalizePhone, isValidPhone, maskPhone, issueOtp, checkOtp } = require('../services/otpService');
const WebUser = require('../models/WebUser');
const { getCurrentUser, setUserSession, clearUserSession } = require('../middleware/userAuth');
const { adminPhones, ADMIN_SESSION_SECONDS } = require('../middleware/adminAuth');
const { ensureWallet, creditBalance } = require('../services/creditService');
const { sessionCookieOpts } = require('../config/cookies');
const { uploadToImageService } = require('./adsController');

// ---------- OTP ----------
// The only purposes a caller may name on /otp/*. Admin and WebUser flows set their own purpose
// server-side, so accepting them here would let this route create OTPs for those logins.
// 'inquiry' only proves the phone for a lead form: it returns a short-lived token and logs no one in.
const PUBLIC_OTP_PURPOSES = new Set(['login', 'post-property', 'inquiry']);
const INQUIRY_TOKEN_TTL = '30m';

exports.otpSend = async (req, res) => {
  const { phone: rawPhone, name = '', purpose = 'login' } = req.body || {};
  const phone = normalizePhone(rawPhone);
  if (!isValidPhone(phone)) {
    return res.status(400).json({ success: false, error: 'Invalid phone number. Must be 10 digits.' });
  }
  if (!PUBLIC_OTP_PURPOSES.has(purpose)) {
    return res.status(400).json({ success: false, error: 'Invalid OTP purpose' });
  }

  const result = await issueOtp({ phone, purpose, name });
  if (!result.ok) {
    return res.status(result.status).json({ success: false, error: result.error });
  }

  const respData = { success: true, message: `OTP sent to ${maskPhone(phone)}` };
  if (result.devOtp && process.env.NODE_ENV !== 'production') respData.dev_otp = result.devOtp;
  res.json(respData);
};

exports.otpVerify = async (req, res) => {
  const { phone: rawPhone, otp: otpEntered = '', purpose = 'login' } = req.body || {};
  const phone = normalizePhone(rawPhone);
  const otp = String(otpEntered).trim();

  if (phone.length !== 10 || otp.length !== 4) {
    return res.status(400).json({ success: false, error: 'Invalid phone or OTP format' });
  }
  if (!PUBLIC_OTP_PURPOSES.has(purpose)) {
    return res.status(400).json({ success: false, error: 'Invalid OTP purpose' });
  }

  const check = await checkOtp({ phone, otp, purpose });
  if (!check.ok) {
    return res.status(check.status).json({ success: false, error: check.error });
  }

  // Lead forms: hand back proof of the phone for POST /inquiries instead of a login session.
  if (purpose === 'inquiry') {
    const verifyToken = jwt.sign({ phone, purpose: 'inquiry' }, process.env.SECRET_KEY, { expiresIn: INQUIRY_TOKEN_TTL });
    return res.json({ success: true, phone, verifyToken });
  }

  const nowIso = new Date().toISOString();
  let userName = check.session.name || '';
  const existingUser = await User.findOne({ phone }, { _id: 0 }).lean();
  let userId;
  if (!existingUser) {
    userId = uuidv4();
    await User.create({ id: userId, phone, name: userName || 'User', createdAt: nowIso, lastLogin: nowIso });
  } else {
    userId = existingUser.id;
    const updateFields = { lastLogin: nowIso };
    if (userName && userName !== existingUser.name) updateFields.name = userName;
    await User.updateOne({ phone }, { $set: updateFields });
    if (!userName) userName = existingUser.name || 'User';
  }

  setUserSession(res, { phone, name: userName || 'User', userId });
  res.json({ success: true, phone, name: userName });
};

const SESSION_ENDED_MSG = {
  SESSION_REPLACED: 'You were logged out because your account was signed in on another device.',
  SESSION_EXPIRED: 'Your session has expired. Please log in again.',
  BLOCKED: 'This account has been disabled. Please contact support.',
};

exports.me = async (req, res) => {
  if (req.sessionEnded) {
    return res.status(401).json({ error: SESSION_ENDED_MSG[req.sessionEnded], code: req.sessionEnded });
  }
  const user = getCurrentUser(req);
  if (!user) {
    // An expired token leaves the flag behind, which would make the site keep asking.
    clearUserSession(res);
    return res.status(401).json({ error: 'Not logged in' });
  }
  // Also covers sessions that started before wallets existed, which never pass through login.
  const wallet = await ensureWallet(user);
  res.json({ phone: user.phone, name: user.name, email: user.email || '', freeCredits: await creditBalance(wallet) });
};

exports.logout = async (req, res) => {
  const user = getCurrentUser(req);
  // Only revoke the token this device holds -- never sign out a newer session elsewhere.
  if (user && user.src === 'web' && user.sid) {
    await WebUser.updateOne({ id: user.userId, authToken: user.sid }, { $unset: { authToken: '' } });
  }
  clearUserSession(res);
  res.json({ success: true });
};

// ---------- Admin login (JWT httpOnly cookie, replaces FastAPI SessionMiddleware) ----------
// Admin login is mobile OTP only (2Factor), limited to the numbers in ADMIN_PHONES.
const ADMIN_OTP_PURPOSE = 'admin-login';

exports.adminSendOtp = async (req, res) => {
  const phone = normalizePhone((req.body || {}).phone);
  if (!isValidPhone(phone)) {
    return res.status(400).json({ success: false, error: 'Enter a valid 10-digit mobile number.' });
  }
  const allowed = adminPhones();
  if (allowed.length === 0) {
    return res.status(503).json({ success: false, error: 'Admin login is not configured. Set ADMIN_PHONES in the API .env.' });
  }
  const body = { success: true, message: `OTP sent to ${maskPhone(phone)}` };
  // Same reply for any number, with no SMS sent, so this route can't be used to find admin numbers.
  if (!allowed.includes(phone)) return res.json(body);

  const result = await issueOtp({ phone, purpose: ADMIN_OTP_PURPOSE });
  if (!result.ok) return res.status(result.status).json({ success: false, error: result.error });

  if (result.devOtp && process.env.NODE_ENV !== 'production') body.dev_otp = result.devOtp;
  res.json(body);
};

exports.adminVerifyOtp = async (req, res) => {
  const body = req.body || {};
  const phone = normalizePhone(body.phone);
  const otp = String(body.otp || '').trim();
  if (!isValidPhone(phone) || !/^\d{4}$/.test(otp)) {
    return res.status(400).json({ success: false, error: 'Invalid phone or OTP format' });
  }
  // Matches checkOtp's "no session" reply, so a non-admin number looks like any expired OTP.
  if (!adminPhones().includes(phone)) {
    return res.status(400).json({ success: false, error: 'No valid OTP session found. Please request a new OTP.' });
  }

  const check = await checkOtp({ phone, otp, purpose: ADMIN_OTP_PURPOSE });
  if (!check.ok) return res.status(check.status).json({ success: false, error: check.error });

  const token = jwt.sign({ isAdmin: true, via: 'otp', phone, username: maskPhone(phone) }, process.env.SECRET_KEY, {
    expiresIn: ADMIN_SESSION_SECONDS,
  });
  res.cookie('admin_token', token, { ...sessionCookieOpts(), maxAge: ADMIN_SESSION_SECONDS * 1000 });
  res.json({ success: true });
};

exports.adminMe = async (req, res) => {
  // expiresAt lets the panel sign itself out when the 12-hour session ends, even with the tab left open.
  const expiresAt = (Math.min(req.admin.exp || Infinity, req.admin.iat + ADMIN_SESSION_SECONDS)) * 1000;
  res.json({ phone: req.admin.phone, username: req.admin.username, expiresAt });
};

exports.adminLogout = async (req, res) => {
  res.clearCookie('admin_token', sessionCookieOpts());
  res.json({ success: true });
};

// ---------- My properties (owner dashboard) ----------
// The logged-in session already proves the phone, so no second OTP is needed here.
// Older/imported rows may hold a +91/91/0-prefixed number, so match those spellings too.
exports.myProperties = async (req, res) => {
  const user = getCurrentUser(req);
  if (!user) return res.status(401).json({ error: 'Login required' });
  const phone = normalizePhone(user.phone);
  if (!isValidPhone(phone)) return res.json({ properties: [], pending: [] });
  const phoneQuery = { contactPhone: { $in: [phone, `+91${phone}`, `+91 ${phone}`, `91${phone}`, `0${phone}`] } };

  const [active, pending] = await Promise.all([
    Property.find(phoneQuery, { _id: 0, alternatePhones: 0, missingFields: 0, dataIssues: 0 }).sort({ createdAt: -1 }).lean(),
    OwnerListing.find(phoneQuery, { _id: 0 }).sort({ submittedAt: -1 }).lean(),
  ]);

  // Rows store only areaId/cityId; add the names so the page can show a readable title.
  const all = [...active, ...pending];
  const areaIds = [...new Set(all.map((p) => p.areaId).filter(Boolean))];
  const cityIds = [...new Set(all.map((p) => p.cityId).filter(Boolean))];
  const [areas, cities] = await Promise.all([
    areaIds.length ? Area.find({ id: { $in: areaIds } }, { _id: 0, id: 1, name: 1 }).lean() : [],
    cityIds.length ? City.find({ id: { $in: cityIds } }, { _id: 0, id: 1, name: 1 }).lean() : [],
  ]);
  const areaName = Object.fromEntries(areas.map((a) => [a.id, a.name]));
  const cityName = Object.fromEntries(cities.map((c) => [c.id, c.name]));
  const withNames = (p) => ({ ...p, areaName: areaName[p.areaId] || '', cityName: cityName[p.cityId] || '' });

  res.json({ properties: active.map(withNames), pending: pending.map(withNames) });
};

exports.myInquiries = async (req, res) => {
  const user = getCurrentUser(req);
  if (!user) return res.status(401).json({ error: 'Login required' });
  const myProps = await Property.find({ contactPhone: user.phone }, { _id: 0, propertyId: 1 }).lean();
  const propIds = myProps.map((p) => p.propertyId);
  const inquiries = await Inquiry.find({ propertyId: { $in: propIds } }, { _id: 0 }).sort({ createdAt: -1 }).lean();
  res.json(inquiries);
};

// Requirements carry no user id, only the phone typed into the form, so match on that.
// Older rows may hold a +91/91/0-prefixed number; new ones are normalised in createRequirement.
// type "contact-us" rows are Contact-page messages stored in the same collection -- not requirements.
const phoneSpellings = (phone) => [phone, `+91${phone}`, `+91 ${phone}`, `91${phone}`, `0${phone}`];
const REQUIREMENT_FIELDS = { _id: 0, id: 1, type: 1, property_type: 1, bhk: 1, budget_min: 1, budget_max: 1, city: 1, area: 1, notes: 1, status: 1, createdAt: 1 };

exports.myRequirements = async (req, res) => {
  const user = getCurrentUser(req);
  if (!user) return res.status(401).json({ error: 'Login required' });
  const phone = normalizePhone(user.phone);
  if (!isValidPhone(phone)) return res.json({ requirements: [] });

  const requirements = await Requirement.find(
    { phone: { $in: phoneSpellings(phone) }, type: { $ne: 'contact-us' } },
    REQUIREMENT_FIELDS,
  ).sort({ createdAt: -1 }).limit(50).lean();
  res.json({ requirements });
};

async function findOwnRequirement(id, user) {
  const phone = normalizePhone(user && user.phone);
  if (!isValidPhone(phone) || !id) return null;
  return Requirement.findOne({ id: String(id), phone: { $in: phoneSpellings(phone) }, type: { $ne: 'contact-us' } }, REQUIREMENT_FIELDS).lean();
}

// The fields a user may change on their own requirement. Status stays with the team.
const REQUIREMENT_TYPES = ['buy', 'rent'];
const REQUIREMENT_PROPERTY_TYPES = ['', 'flat', 'bungalow', 'office', 'shop'];
const REQUIREMENT_BHKS = ['', '1', '2', '3', '4', '5'];

exports.editMyRequirement = async (req, res) => {
  const user = getCurrentUser(req);
  if (!user) return res.status(401).json({ error: 'Login required' });
  const found = await findOwnRequirement(req.params.id, user);
  if (!found) return res.status(404).json({ error: 'Requirement not found' });

  const body = req.body || {};
  const update = {};
  if (REQUIREMENT_TYPES.includes(body.type)) update.type = body.type;
  if (REQUIREMENT_PROPERTY_TYPES.includes(body.property_type)) update.property_type = body.property_type;
  if (REQUIREMENT_BHKS.includes(String(body.bhk ?? ''))) update.bhk = String(body.bhk ?? '');
  for (const f of ['budget_min', 'budget_max']) {
    if (!(f in body)) continue;
    const n = parseInt(body[f], 10);
    update[f] = Number.isFinite(n) && n > 0 ? n : 0;
  }
  if (typeof body.city === 'string') update.city = body.city.trim().toLowerCase().slice(0, 60);
  if (typeof body.area === 'string') update.area = body.area.trim().slice(0, 100);
  if (typeof body.notes === 'string') update.notes = body.notes.trim().slice(0, 1000);
  if (update.budget_min && update.budget_max && update.budget_min > update.budget_max) {
    return res.status(400).json({ error: 'Minimum budget is more than the maximum' });
  }
  if (!Object.keys(update).length) return res.status(400).json({ error: 'Nothing to update' });

  update.updatedAt = new Date().toISOString();
  await Requirement.updateOne({ id: found.id }, { $set: update });
  res.json({ success: true });
};

exports.deleteMyRequirement = async (req, res) => {
  const user = getCurrentUser(req);
  if (!user) return res.status(401).json({ error: 'Login required' });
  const found = await findOwnRequirement(req.params.id, user);
  if (!found) return res.status(404).json({ error: 'Requirement not found' });
  await Requirement.deleteOne({ id: found.id });
  res.json({ success: true });
};

// True when the listing's phone is the logged-in user's phone (any +91/0 spelling).
const ownsListing = (prop, user) => {
  const phone = normalizePhone(user && user.phone);
  return Boolean(prop) && isValidPhone(phone) && normalizePhone(prop.contactPhone) === phone;
};

// Live listing first, then one still waiting for approval. isPending tells the two apart.
async function findOwnListing(propertyId, user) {
  const live = await Property.findOne({ propertyId }, { _id: 0, alternatePhones: 0, missingFields: 0, dataIssues: 0 }).lean();
  if (live) return ownsListing(live, user) ? { prop: live, isPending: false } : null;
  const pending = await OwnerListing.findOne({ propertyId }, { _id: 0 }).lean();
  if (pending) return ownsListing(pending, user) ? { prop: pending, isPending: true } : null;
  return null;
}

// What an owner may change on their own listing. Everything else (approval, verified badge,
// phone, slug, location ids...) stays admin-only, so a request body can't set it.
const OWNER_TEXT_FIELDS = { premiseName: 200, nearby: 300, description: 3000, additionalDetails: 1000 };
const OWNER_INT_FIELDS = ['price', 'sqft', 'bhk', 'floorNumber', 'totalFloors', 'ageOfProperty'];
const OWNER_FURNISHING = ['unfurnished', 'kitchen-fix', 'semi-furnished', 'furnished', 'fully-furnished'];
const OWNER_TENANTS = ['family', 'bachelors', 'both'];
// Owners can mark a live listing sold/rented or back to active. Never 'pending' (that is review).
const OWNER_STATUSES = ['active', 'sold', 'rented'];

function ownerUpdate(body, { isPending, currentStatus }) {
  const update = {};
  for (const [field, max] of Object.entries(OWNER_TEXT_FIELDS)) {
    if (typeof body[field] === 'string') update[field] = body[field].trim().slice(0, max);
  }
  for (const field of OWNER_INT_FIELDS) {
    if (!(field in body)) continue;
    if (body[field] === '' || body[field] === null) {
      update[field] = field === 'price' || field === 'sqft' ? 0 : null;
      continue;
    }
    const n = parseInt(body[field], 10);
    if (Number.isFinite(n) && n >= (field === 'floorNumber' ? -1 : 0)) update[field] = n;
  }
  if (OWNER_FURNISHING.includes(body.furnishing)) update.furnishing = body.furnishing;
  if (body.familyOrBachelors === '' || body.familyOrBachelors === null) update.familyOrBachelors = null;
  else if (OWNER_TENANTS.includes(body.familyOrBachelors)) update.familyOrBachelors = body.familyOrBachelors;
  if ('parking' in body) update.parking = body.parking === true || body.parking === 'true';
  // A live listing an admin has put on hold (status pending) stays where the admin put it.
  if (!isPending && OWNER_STATUSES.includes(body.status) && OWNER_STATUSES.includes(currentStatus)) {
    update.status = body.status;
  }
  return update;
}

exports.getMyProperty = async (req, res) => {
  const user = getCurrentUser(req);
  if (!user) return res.status(401).json({ error: 'Login required' });
  const found = await findOwnListing(req.params.propertyId, user);
  if (!found) return res.status(404).json({ error: 'Listing not found' });
  const { prop, isPending } = found;
  const [area, city] = await Promise.all([
    prop.areaId ? Area.findOne({ id: prop.areaId }, { _id: 0, name: 1 }).lean() : null,
    prop.cityId ? City.findOne({ id: prop.cityId }, { _id: 0, name: 1 }).lean() : null,
  ]);
  res.json({ property: { ...prop, areaName: area ? area.name : '', cityName: city ? city.name : '' }, isPending });
};

exports.updateMyPropertyStatus = async (req, res) => {
  const user = getCurrentUser(req);
  if (!user) return res.status(401).json({ error: 'Login required' });
  const { propertyId } = req.params;
  const status = (req.body || {}).status;
  const prop = await Property.findOne({ propertyId }, { _id: 0, contactPhone: 1, status: 1 }).lean();
  if (!ownsListing(prop, user)) return res.status(403).json({ error: 'Not your listing' });
  if (!OWNER_STATUSES.includes(status) || !OWNER_STATUSES.includes(prop.status)) {
    return res.status(400).json({ error: 'This status can not be set' });
  }
  await Property.updateOne({ propertyId }, { $set: { status, updatedAt: new Date().toISOString() } });
  res.json({ success: true });
};

exports.deleteMyProperty = async (req, res) => {
  const user = getCurrentUser(req);
  if (!user) return res.status(401).json({ error: 'Login required' });
  const { propertyId } = req.params;
  const prop = await Property.findOne({ propertyId }, { _id: 0, contactPhone: 1 }).lean();
  if (!ownsListing(prop, user)) return res.status(403).json({ error: 'Not your listing' });
  await Property.deleteOne({ propertyId });
  res.json({ success: true });
};

// ---------- Owner photos ----------
// The browser sends the files here (multipart "images"); this server forwards each one to
// PRObroker's upload service and stores the S3 link it gets back. The browser can't call that
// service itself: its CORS list doesn't include this site, so it answers 500.
const MAX_OWNER_PHOTOS = 20;
// The upload service's own image list (probroker_backend uploadMiddleware), minus SVG.
const OWNER_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/bmp', 'image/tiff'];

const photoList = (prop) => (Array.isArray(prop.photos) ? prop.photos.filter(Boolean) : []);

exports.addMyPropertyPhotos = async (req, res) => {
  const user = getCurrentUser(req);
  if (!user) return res.status(401).json({ error: 'Login required' });
  const { propertyId } = req.params;
  const found = await findOwnListing(propertyId, user);
  if (!found) return res.status(404).json({ error: 'Listing not found' });

  const files = Array.isArray(req.files) ? req.files : [];
  if (!files.length) return res.status(400).json({ error: 'Choose a photo to upload' });
  const bad = files.find((f) => !OWNER_PHOTO_TYPES.includes(f.mimetype));
  if (bad) return res.status(400).json({ error: `${bad.originalname || 'This file'}: use a JPG, PNG or WebP photo` });

  const current = photoList(found.prop);
  if (current.length + files.length > MAX_OWNER_PHOTOS) {
    return res.status(400).json({ error: `A listing can have up to ${MAX_OWNER_PHOTOS} photos` });
  }

  const added = [];
  for (const file of files) {
    try {
      added.push(await uploadToImageService(file.buffer, file.mimetype, file.originalname || 'photo.jpg'));
    } catch (e) {
      console.error(`[my-properties] photo upload failed for ${propertyId}:`, e.message);
      if (!added.length) {
        return res.status(502).json({ error: 'Could not upload the photo right now. Please try again.' });
      }
      break; // keep the ones that did upload
    }
  }

  const photos = [...current, ...added.filter((u) => !current.includes(u))];
  const Model = found.isPending ? OwnerListing : Property;
  await Model.updateOne({ propertyId }, { $set: { photos, updatedAt: new Date().toISOString() } });
  res.json({ success: true, photos, failed: files.length - added.length });
};

exports.removeMyPropertyPhoto = async (req, res) => {
  const user = getCurrentUser(req);
  if (!user) return res.status(401).json({ error: 'Login required' });
  const { propertyId } = req.params;
  const found = await findOwnListing(propertyId, user);
  if (!found) return res.status(404).json({ error: 'Listing not found' });

  const url = String((req.body || {}).url || '');
  const current = photoList(found.prop);
  if (!current.includes(url)) return res.status(404).json({ error: 'Photo not found on this listing' });
  const photos = current.filter((u) => u !== url);
  const Model = found.isPending ? OwnerListing : Property;
  await Model.updateOne({ propertyId }, { $set: { photos, updatedAt: new Date().toISOString() } });
  res.json({ success: true, photos });
};

// Also serves PATCH /properties/:id, so both routes accept only the owner fields above.
exports.editMyProperty = async (req, res) => {
  const user = getCurrentUser(req);
  if (!user) return res.status(401).json({ error: 'Login required' });
  const propertyId = req.params.propertyId || req.params.id;
  const found = await findOwnListing(propertyId, user);
  if (!found) return res.status(404).json({ error: 'Listing not found' });

  const update = ownerUpdate(req.body || {}, { isPending: found.isPending, currentStatus: found.prop.status });
  if (!Object.keys(update).length) return res.status(400).json({ error: 'Nothing to update' });
  update.updatedAt = new Date().toISOString();

  const Model = found.isPending ? OwnerListing : Property;
  await Model.updateOne({ propertyId }, { $set: update });
  res.json({ success: true });
};

// ---------- Draft auto-save (port of /api/save-partial-property) ----------
exports.savePartialProperty = async (req, res) => {
  const data = req.body || {};
  const phone = data.contactPhone || '';
  if (!phone) return res.status(400).json({ error: 'Phone number required' });

  const draftId = data.draftId || `DRAFT-${uuidv4().slice(0, 8).toUpperCase()}`;
  const draft = {
    draftId,
    contactPhone: phone,
    contactName: data.contactName || '',
    listingType: data.listingType || '',
    category: data.category || 'residential',
    transactionType: data.transactionType || 'buy',
    propertyType: data.propertyType || 'flat',
    bhk: data.bhk,
    cityId: data.city || '',
    areaId: data.area || '',
    premiseName: data.premiseName || '',
    price: data.price,
    sqft: data.sqft,
    furnishing: data.furnishing || '',
    completionPercent: data.completionPercent || 0,
    status: 'draft',
    updatedAt: new Date().toISOString(),
  };

  await PropertyDraft.updateOne(
    { draftId },
    { $set: draft, $setOnInsert: { createdAt: new Date().toISOString() } },
    { upsert: true },
  );

  res.json({ success: true, draftId, completionPercent: draft.completionPercent });
};

exports.uploadPropertyPhoto = async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  if (req.file.size > 10 * 1024 * 1024) return res.status(400).json({ error: 'File too large (max 10MB)' });
  if (!OWNER_PHOTO_TYPES.includes(req.file.mimetype)) return res.status(400).json({ error: 'Use a JPG, PNG or WebP photo' });
  // Stored through PRObroker's upload service (api.probroker.in), like every other owner photo.
  try {
    const url = await uploadToImageService(req.file.buffer, req.file.mimetype, req.file.originalname || 'photo.jpg');
    res.json({ url });
  } catch (e) {
    console.error('[upload-property-photo] failed:', e.message);
    res.status(502).json({ error: 'Upload failed, please try again' });
  }
};
