const { v4: uuidv4 } = require('uuid');
const ExcelJS = require('exceljs');
const archiver = require('archiver');
const { parse: csvParse } = require('csv-parse/sync');

const City = require('../models/City');
const Area = require('../models/Area');
const Society = require('../models/Society');
const Property = require('../models/Property');
const OwnerListing = require('../models/OwnerListing');
const Inquiry = require('../models/Inquiry');
const Redirect = require('../models/Redirect');
const BlogPost = require('../models/BlogPost');
const Page = require('../models/Page');
const Setting = require('../models/Setting');
const ImportJob = require('../models/ImportJob');
const SubscriptionOrder = require('../models/SubscriptionOrder');

const { generateSlug, generatePropertySlug, generatePropertyId } = require('../services/slugify');
const { uploadImageToR2, uploadRawToR2 } = require('../services/r2Storage');
const { uploadToImageService } = require('./adsController');
const { normalizeImportRecord } = require('../services/importMapper');
const { generateAiDescription } = require('../services/priceFormat');

const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const nowIso = () => new Date().toISOString();

// ==================== DASHBOARD ====================
// Dates are stored as ISO strings, so "YYYY-MM-DD" prefixes compare and group correctly.
const TREND_WEEKS = 12;
const RECENT_LIMIT = 5;
// Fields the dashboard lists need to name a property: "3 BHK flat, Shaligram · Bopal, Ahmedabad".
const LIST_FIELDS = {
  propertyId: 1, category: 1, transactionType: 1, propertyType: 1, bhk: 1, sqft: 1,
  premiseName: 1, areaId: 1, cityId: 1, price: 1, listingType: 1,
};
const DAY = 86400000;
const ymd = (d) => d.toISOString().slice(0, 10);

// Monday (UTC) of the current week, minus (TREND_WEEKS - 1) weeks: first day of the trend.
function trendStart() {
  const now = new Date();
  const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  return new Date(monday.getTime() - (TREND_WEEKS - 1) * 7 * DAY);
}

// Per-week counts, zero-filled: [{ week: 'YYYY-MM-DD' (that week's Monday), count }].
async function weeklyCounts(Model, field, start) {
  const rows = await Model.aggregate([
    { $match: { [field]: { $gte: ymd(start) } } },
    { $group: { _id: { $substrBytes: [`$${field}`, 0, 10] }, count: { $sum: 1 } } },
  ]);
  const weeks = Array.from({ length: TREND_WEEKS }, (_, i) => ({ week: ymd(new Date(start.getTime() + i * 7 * DAY)), count: 0 }));
  for (const r of rows) {
    const i = Math.floor((new Date(`${r._id}T00:00:00Z`).getTime() - start.getTime()) / (7 * DAY));
    if (i >= 0 && i < TREND_WEEKS) weeks[i].count += r.count;
  }
  return weeks;
}

exports.dashboard = async (req, res) => {
  const start = trendStart();
  const week = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);

  const [
    totalActive, totalPending, totalSold, totalRented, totalProperties, totalVerified,
    totalCities, totalAreas, totalSocieties,
    totalInquiries, inquiriesThisWeek, newListingsThisWeek,
    pendingOwnerListings,
    blogPublished, blogDraft,
    revenueAgg,
    byTransaction, byCategory, byCityAgg,
    listingTrend, inquiryTrend,
    recentProps, recentInqs, recentOwner,
  ] = await Promise.all([
    Property.countDocuments({ status: 'active' }),
    Property.countDocuments({ status: 'pending' }),
    Property.countDocuments({ status: 'sold' }),
    Property.countDocuments({ status: 'rented' }),
    Property.estimatedDocumentCount(),
    Property.countDocuments({ status: 'active', isVerified: true }),
    City.countDocuments({}),
    Area.countDocuments({}),
    Society.countDocuments({}),
    Inquiry.countDocuments({}),
    Inquiry.countDocuments({ createdAt: { $gte: week } }),
    Property.countDocuments({ createdAt: { $gte: week } }),
    OwnerListing.countDocuments({ isApproved: false }),
    BlogPost.countDocuments({ status: 'published' }),
    BlogPost.countDocuments({ status: { $ne: 'published' } }),
    SubscriptionOrder.aggregate([
      { $match: { status: 'paid' } },
      { $group: { _id: null, amount: { $sum: '$amount' }, orders: { $sum: 1 } } },
    ]),
    Property.aggregate([{ $match: { status: 'active' } }, { $group: { _id: '$transactionType', count: { $sum: 1 } } }]),
    Property.aggregate([{ $match: { status: 'active' } }, { $group: { _id: '$category', count: { $sum: 1 } } }]),
    Property.aggregate([
      { $match: { status: 'active' } },
      { $group: { _id: '$cityId', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 6 },
    ]),
    weeklyCounts(Property, 'createdAt', start),
    weeklyCounts(Inquiry, 'createdAt', start),
    // ~470 old rows hold createdAt as a BSON Date, which sorts above every string in a descending
    // sort and would push March rows to the top. Newest-first only works on the ISO strings.
    Property.find({ createdAt: { $type: 'string' } }, { _id: 0, ...LIST_FIELDS, status: 1, slug: 1, createdAt: 1 })
      .sort({ createdAt: -1 }).limit(RECENT_LIMIT).lean(),
    Inquiry.find({}, { _id: 0, id: 1, name: 1, phone: 1, propertyId: 1, phoneVerified: 1, createdAt: 1 })
      .sort({ createdAt: -1 }).limit(RECENT_LIMIT).lean(),
    OwnerListing.find({ isApproved: false }, { _id: 0, id: 1, ...LIST_FIELDS, contactName: 1, submittedAt: 1, createdAt: 1 })
      .sort({ submittedAt: -1 }).limit(RECENT_LIMIT).lean(),
  ]);

  // Area / city names for every row shown, and the property behind each inquiry.
  const inqPropIds = [...new Set(recentInqs.map((i) => i.propertyId).filter(Boolean))];
  const inqProps = await Property.find({ propertyId: { $in: inqPropIds } }, { _id: 0, ...LIST_FIELDS }).lean();
  const rows = [...recentProps, ...recentOwner, ...inqProps];
  const areaIds = [...new Set(rows.map((p) => p.areaId).filter(Boolean))];
  const cityIds = [...new Set([...rows.map((p) => p.cityId), ...byCityAgg.map((c) => c._id)].filter(Boolean))];
  const [areas, cities] = await Promise.all([
    Area.find({ id: { $in: areaIds } }, { _id: 0, id: 1, name: 1 }).lean(),
    City.find({ id: { $in: cityIds } }, { _id: 0, id: 1, name: 1 }).lean(),
  ]);
  const areaMap = Object.fromEntries(areas.map((a) => [a.id, a.name]));
  const cityMap = Object.fromEntries(cities.map((c) => [c.id, c.name]));
  const withPlace = (p) => ({ ...p, areaName: areaMap[p.areaId] || '', cityName: cityMap[p.cityId] || '' });
  const inqPropMap = Object.fromEntries(inqProps.map((p) => [p.propertyId, withPlace(p)]));
  const toObj = (rows2) => Object.fromEntries(rows2.map((r) => [r._id || 'unknown', r.count]));

  res.json({
    total_listings: totalActive,
    total_properties: totalProperties,
    pending_listings: totalPending,
    pending_owner_listings: pendingOwnerListings,
    pending_approvals: totalPending + pendingOwnerListings,
    sold_listings: totalSold,
    rented_listings: totalRented,
    verified_listings: totalVerified,
    new_listings_week: newListingsThisWeek,
    total_inquiries: totalInquiries,
    inquiries_week: inquiriesThisWeek,
    total_cities: totalCities,
    total_areas: totalAreas,
    total_societies: totalSocieties,
    blog_published: blogPublished,
    blog_draft: blogDraft,
    revenue_total: revenueAgg[0]?.amount || 0,
    paid_orders: revenueAgg[0]?.orders || 0,
    by_transaction: toObj(byTransaction),
    by_category: toObj(byCategory),
    by_city: byCityAgg.map((c) => ({ name: cityMap[c._id] || 'Unknown', count: c.count })),
    listing_trend: listingTrend,
    inquiry_trend: inquiryTrend,
    recent_properties: recentProps.map(withPlace),
    recent_inquiries: recentInqs.map((i) => ({ ...i, property: inqPropMap[i.propertyId] || null })),
    recent_owner_listings: recentOwner.map(withPlace),
  });
};

// ==================== LISTINGS (properties) ====================
exports.listListings = async (req, res) => {
  const { page: pageParam = 1, city = '', status = '', q = '', date_from = '', date_to = '', verified = '', area = '', society = '' } = req.query;
  const page = parseInt(pageParam, 10) || 1;
  const filters = {};
  if (city) {
    const cityDoc = await City.findOne({ slug: city }, { _id: 0 }).lean();
    if (cityDoc) filters.cityId = cityDoc.id;
  }
  if (status) filters.status = status;
  if (area) filters.areaId = area; // from the Areas / Societies panels
  if (society) filters.societyId = society;
  if (verified === 'true') filters.isVerified = true;
  else if (verified === 'false') filters.isVerified = { $ne: true };
  if (q) {
    filters.$or = [
      { title: { $regex: esc(q), $options: 'i' } },
      { premiseName: { $regex: esc(q), $options: 'i' } },
      { propertyId: { $regex: esc(q), $options: 'i' } },
    ];
  }
  if (date_from || date_to) {
    const dateFilter = {};
    if (date_from) dateFilter.$gte = `${date_from}T00:00:00`;
    if (date_to) dateFilter.$lte = `${date_to}T23:59:59`;
    filters.createdAt = dateFilter;
  }

  const perPage = Math.min(100, Math.max(10, parseInt(req.query.per_page, 10) || 20));
  const skip = (page - 1) * perPage;

  // Sorting. "Newest/oldest" sort on createdAt converted to a string: ~470 old rows store it as a
  // BSON Date, and a plain sort puts every Date above every string, so March rows topped the list.
  const SORTS = {
    newest: { _sk: -1 },
    oldest: { _sk: 1 },
    price_desc: { price: -1, _sk: -1 },
    price_asc: { price: 1, _sk: -1 },
  };
  const sort = SORTS[req.query.sort] || SORTS.newest;

  const [total, listings, statusRows, allCities] = await Promise.all([
    Property.countDocuments(filters),
    Property.aggregate([
      { $match: filters },
      { $addFields: { _sk: { $toString: '$createdAt' } } },
      { $sort: sort },
      { $skip: skip },
      { $limit: perPage },
      { $project: { _id: 0, _sk: 0 } },
    ]).allowDiskUse(true),
    // Status tab counts: every filter except status itself.
    Property.aggregate([
      { $match: Object.fromEntries(Object.entries(filters).filter(([k]) => k !== 'status')) },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    City.find({}, { _id: 0, id: 1, name: 1, slug: 1 }).sort({ name: 1 }).lean(),
  ]);

  const areaIds = [...new Set(listings.map((l) => l.areaId).filter(Boolean))];
  const areas = await Area.find({ id: { $in: areaIds } }, { _id: 0, id: 1, name: 1, slug: 1 }).lean();
  const cities = allCities;
  const areaMap = Object.fromEntries(areas.map((a) => [a.id, a]));
  const cityMap = Object.fromEntries(cities.map((c) => [c.id, c]));
  for (const l of listings) {
    l.areaName = areaMap[l.areaId]?.name || '';
    l.cityName = cityMap[l.cityId]?.name || '';
    l.areaSlug = areaMap[l.areaId]?.slug || '';
    l.citySlug = cityMap[l.cityId]?.slug || '';
  }

  const statusCounts = Object.fromEntries(statusRows.map((r) => [r._id || 'unknown', r.count]));
  statusCounts.all = statusRows.reduce((s, r) => s + r.count, 0);

  res.json({
    listings, total, page, perPage,
    totalPages: Math.ceil(total / perPage) || 1,
    cities: allCities.map(({ name, slug }) => ({ name, slug })),
    statusCounts,
  });
};

exports.updateListingStatus = async (req, res) => {
  const { propertyId } = req.params;
  const { status } = req.body;
  await Property.updateOne({ propertyId }, { $set: { status, updatedAt: nowIso() } });
  res.json({ success: true });
};

exports.setListingVerified = async (req, res) => {
  const verified = (req.body || {}).verified === true;
  const r = await Property.updateOne({ propertyId: req.params.propertyId }, { $set: { isVerified: verified, updatedAt: nowIso() } });
  if (!r.matchedCount) return res.status(404).json({ error: 'Property not found' });
  res.json({ success: true, isVerified: verified });
};

exports.deleteListing = async (req, res) => {
  await Property.deleteOne({ propertyId: req.params.propertyId });
  res.json({ success: true });
};

// Dropdown options for the edit panel: only the areas of one city and the societies of one area,
// names and ids only. Loading every area and society (full documents) made the edit page hang.
async function listingOptions(cityId, areaId) {
  const [areas, societies] = await Promise.all([
    cityId ? Area.find({ cityId, isActive: { $ne: false } }, { _id: 0, id: 1, name: 1, cityId: 1 }).sort({ name: 1 }).lean() : [],
    areaId ? Society.find({ areaId, isActive: { $ne: false } }, { _id: 0, id: 1, name: 1, areaId: 1 }).sort({ name: 1 }).limit(1000).lean() : [],
  ]);
  return { areas, societies };
}

exports.getListingForEdit = async (req, res) => {
  const prop = await Property.findOne({ propertyId: req.params.propertyId }, { _id: 0 }).lean();
  if (!prop) return res.status(404).json({ error: 'Property not found' });
  const [area, city, cities, options] = await Promise.all([
    Area.findOne({ id: prop.areaId }, { _id: 0, name: 1, slug: 1 }).lean(),
    City.findOne({ id: prop.cityId }, { _id: 0, name: 1, slug: 1 }).lean(),
    City.find({ isActive: { $ne: false } }, { _id: 0, id: 1, name: 1 }).sort({ name: 1 }).lean(),
    listingOptions(prop.cityId, prop.areaId),
  ]);
  prop.areaName = area ? area.name : '';
  prop.cityName = city ? city.name : '';
  prop.areaSlug = area ? area.slug : '';
  prop.citySlug = city ? city.slug : '';
  res.json({ property: prop, cities, areas: options.areas, societies: options.societies });
};

// GET /admin/listing-options?cityId=&areaId= -> { areas, societies } when the city/area changes.
exports.getListingOptions = async (req, res) => {
  res.json(await listingOptions(String(req.query.cityId || ''), String(req.query.areaId || '')));
};

function buildPropertyTitle(prop) {
  const bhkPart = prop.bhk && prop.bhk > 0 ? `${prop.bhk} BHK ` : '';
  const trans = prop.transactionType === 'buy' ? 'for Sale' : 'for Rent';
  const typeTitle = String(prop.propertyType || '').replace(/-/g, ' ');
  return `${bhkPart}${typeTitle} ${trans} in ${prop.premiseName || prop.areaName || ''}, ${prop.areaName || ''}, ${prop.cityName || ''}`.replace(/\s+/g, ' ').trim();
}

function buildPropertySlug(prop) {
  return generatePropertySlug({
    propertyType: prop.propertyType,
    bhk: prop.bhk,
    areaSlug: prop.areaSlug,
    citySlug: prop.citySlug,
    propertyId: prop.propertyId,
    transactionType: prop.transactionType,
    societyName: prop.premiseName,
  });
}

exports.saveListingEdit = async (req, res) => {
  const { propertyId } = req.params;
  const form = req.body || {};
  const update = {};

  if (form.cityId) update.cityId = form.cityId;
  if (form.areaId) update.areaId = form.areaId;
  if (form.societyId) {
    const soc = await Society.findOne({ id: form.societyId }, { _id: 0 }).lean();
    if (soc) { update.societyId = soc.id; update.premiseName = soc.name; }
  } else if (form.premiseName !== undefined) {
    update.premiseName = form.premiseName;
  }

  if (form.category) update.category = form.category;
  if (form.propertyType) update.propertyType = form.propertyType;
  if (form.transactionType) update.transactionType = form.transactionType;

  update.bhk = parseInt(form.bhk, 10) || null; // null = no BHK (commercial / unknown)

  for (const field of ['price', 'sqft', 'floorNumber', 'totalFloors']) {
    if (form[field] !== undefined && form[field] !== '') {
      const val = parseFloat(form[field]);
      if (!Number.isNaN(val)) update[field] = val;
    }
  }

  for (const field of ['furnishing', 'description', 'contactName', 'contactPhone']) {
    if (form[field] !== undefined) update[field] = form[field];
  }

  if (form.status) update.status = form.status;
  if (form.isApproved !== undefined) update.isApproved = form.isApproved === 'true' || form.isApproved === true;
  if (form.isVerified !== undefined) update.isVerified = form.isVerified === 'true' || form.isVerified === true;

  if (form.custom_schema && form.custom_schema.trim()) {
    try {
      JSON.parse(form.custom_schema);
      update.custom_schema = form.custom_schema;
    } catch (e) {
      return res.status(400).json({ error: 'Invalid JSON in schema markup' });
    }
  } else {
    update.custom_schema = '';
  }

  // The admin form sends `images` as an array; older callers sent `images_json` as a string.
  if (Array.isArray(form.images) || form.images_json) {
    try {
      const images = (Array.isArray(form.images) ? form.images : JSON.parse(form.images_json))
        .filter((im) => im && typeof im.url === 'string' && /^https?:\/\//i.test(im.url))
        .map((im) => ({
          url: im.url,
          alt_text: String(im.alt_text || '').slice(0, 200),
          title: String(im.title || '').slice(0, 200),
          caption: String(im.caption || '').slice(0, 300),
          is_primary: im.is_primary === true,
        }));
      const areaDoc = update.areaId ? await Area.findOne({ id: update.areaId }, { _id: 0 }).lean() : null;
      const cityDoc = update.cityId ? await City.findOne({ id: update.cityId }, { _id: 0 }).lean() : null;
      let ad = areaDoc, cd = cityDoc;
      if (!ad || !cd) {
        const prop = await Property.findOne({ propertyId }, { _id: 0 }).lean();
        if (prop) {
          ad = ad || await Area.findOne({ id: prop.areaId }, { _id: 0 }).lean();
          cd = cd || await City.findOne({ id: prop.cityId }, { _id: 0 }).lean();
        }
      }
      const autoAlt = buildPropertyTitle({ ...update, areaName: ad ? ad.name : '', cityName: cd ? cd.name : '' });
      images.forEach((img, i) => {
        if (!img.alt_text || !img.alt_text.trim()) {
          img.alt_text = autoAlt + (i > 0 ? ` - image ${i + 1}` : '');
        }
        img.order_index = i;
      });
      if (images.length && !images.some((im) => im.is_primary)) images[0].is_primary = true;
      update.images = images;
      update.photos = [...images].sort((a, b) => (a.order_index || 0) - (b.order_index || 0)).map((im) => im.url);
    } catch (e) {
      console.error('Error parsing images JSON:', e);
    }
  }

  const existing = await Property.findOne({ propertyId }, { _id: 0 }).lean() || {};
  const propForSlug = { ...existing, ...update, propertyId };
  const area = await Area.findOne({ id: propForSlug.areaId }, { _id: 0 }).lean();
  const city = await City.findOne({ id: propForSlug.cityId }, { _id: 0 }).lean();
  propForSlug.areaName = area ? area.name : '';
  propForSlug.cityName = city ? city.name : '';
  propForSlug.areaSlug = area ? area.slug : '';
  propForSlug.citySlug = city ? city.slug : '';

  const newSlug = buildPropertySlug(propForSlug);
  const newTitle = buildPropertyTitle(propForSlug);
  const oldSlug = existing.slug || '';
  update.slug = newSlug;
  update.title = newTitle;
  if (oldSlug && oldSlug !== newSlug) update.oldSlug = oldSlug;
  update.updatedAt = nowIso();

  await Property.updateOne({ propertyId }, { $set: update });
  res.json({ success: true });
};

exports.uploadListingImage = async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  if (req.file.size > 10 * 1024 * 1024) return res.status(400).json({ error: 'File too large (max 10MB)' });
  if (!String(req.file.mimetype || '').startsWith('image/') || req.file.mimetype === 'image/svg+xml') {
    return res.status(400).json({ error: 'Use a JPG, PNG or WebP image' });
  }
  // Stored through PRObroker's upload service (api.probroker.in), like owner photos. R2 isn't set up.
  let result;
  try {
    result = { url: await uploadToImageService(req.file.buffer, req.file.mimetype, req.file.originalname || 'photo.jpg') };
  } catch (e) {
    console.error('[admin] listing image upload failed:', e.message);
    return res.status(502).json({ error: 'Upload failed, please try again' });
  }

  const prop = await Property.findOne({ propertyId: req.params.propertyId }, { _id: 0 }).lean();
  let altText = '';
  if (prop) {
    const area = await Area.findOne({ id: prop.areaId }, { _id: 0 }).lean();
    const city = await City.findOne({ id: prop.cityId }, { _id: 0 }).lean();
    altText = buildPropertyTitle({ ...prop, areaName: area ? area.name : '', cityName: city ? city.name : '' });
  }
  res.json({ success: true, url: result.url, alt_text: altText });
};

// ==================== OWNER LISTINGS (pending approval) ====================
exports.listOwnerListings = async (req, res) => {
  const page = parseInt(req.query.page, 10) || 1;
  const perPage = Math.min(100, Math.max(10, parseInt(req.query.per_page, 10) || 50));
  const [total, listings] = await Promise.all([
    OwnerListing.countDocuments({ isApproved: false }),
    OwnerListing.find({ isApproved: false }, { _id: 0 }).sort({ submittedAt: -1 }).skip((page - 1) * perPage).limit(perPage).lean(),
  ]);
  const areaIds = [...new Set(listings.map((l) => l.areaId).filter(Boolean))];
  const cityIds = [...new Set(listings.map((l) => l.cityId).filter(Boolean))];
  const [areas, cities] = await Promise.all([
    Area.find({ id: { $in: areaIds } }, { _id: 0 }).lean(),
    City.find({ id: { $in: cityIds } }, { _id: 0 }).lean(),
  ]);
  const areaMap = Object.fromEntries(areas.map((a) => [a.id, a]));
  const cityMap = Object.fromEntries(cities.map((c) => [c.id, c]));
  for (const l of listings) {
    l.areaName = areaMap[l.areaId]?.name || '';
    l.cityName = cityMap[l.cityId]?.name || '';
  }
  res.json({ listings, total, page, perPage, totalPages: Math.ceil(total / perPage) || 1 });
};

exports.approveOwnerListing = async (req, res) => {
  const listing = await OwnerListing.findOne({ id: req.params.listingId }, { _id: 0 }).lean();
  if (!listing) return res.status(404).json({ error: 'Listing not found' });
  const now = nowIso();
  listing.isApproved = true;
  listing.status = 'active';
  // Listed on the day the owner submitted it; added to the properties collection now.
  listing.listedDate = listing.listedDate || listing.submittedAt || listing.createdAt || now;
  listing.createdAt = now;
  listing.updatedAt = now;
  await Property.create(listing);
  await OwnerListing.deleteOne({ id: req.params.listingId });
  res.json({ success: true });
};

exports.rejectOwnerListing = async (req, res) => {
  await OwnerListing.deleteOne({ id: req.params.listingId });
  res.json({ success: true });
};

// ==================== AREAS ====================
// ---- Shared helpers for the Areas / Societies / Cities admin lists ----
const hasText = (field) => ({ $gt: [{ $strLenCP: { $ifNull: [`$${field}`, ''] } }, 0] });
const pageArgs = (req, def = 50) => ({
  page: Math.max(1, parseInt(req.query.page, 10) || 1),
  perPage: Math.min(100, Math.max(10, parseInt(req.query.per_page, 10) || def)),
});
async function resolveCityId(city) {
  if (!city) return '';
  const doc = await City.findOne({ $or: [{ id: city }, { slug: city }] }, { _id: 0, id: 1 }).lean();
  return doc ? doc.id : '__none__';
}
function activeFilter(status) {
  if (status === 'active') return { isActive: { $ne: false } };
  if (status === 'inactive') return { isActive: false };
  return {};
}

// GET /admin/areas?q=&city=&status=active|inactive&featured=true&sort=name|properties|societies|updated&page=&per_page=
// ?options=1[&city=] returns only { id, name, cityId } for dropdowns (no paging).
// ~400 areas in all, so the matching set is counted and sorted in memory (sorting by property count needs it).
exports.listAreasAdmin = async (req, res) => {
  const { q = '', status = '', featured = '', sort = 'name' } = req.query;
  const cityId = await resolveCityId(req.query.city);

  if (req.query.options === '1') {
    const areas = await Area.find(cityId ? { cityId } : {}, { _id: 0, id: 1, name: 1, cityId: 1 }).sort({ name: 1 }).lean();
    return res.json({ areas });
  }

  const { page, perPage } = pageArgs(req);
  const base = { ...activeFilter(status) };
  if (q) base.name = { $regex: esc(q.trim()), $options: 'i' };
  if (featured === 'true') base.is_featured = true;
  const match = cityId ? { ...base, cityId } : base;

  const [rows, cityRows, cities] = await Promise.all([
    Area.aggregate([
      { $match: match },
      {
        $project: {
          _id: 0, id: 1, name: 1, slug: 1, cityId: 1, isActive: 1, is_featured: 1, createdAt: 1, updatedAt: 1,
          metaTitle: 1, metaDescription: 1,
          seo: {
            description: hasText('description'), overview: hasText('overview'), priceOverview: hasText('priceOverview'),
            connectivity: hasText('connectivity'), metaTitle: hasText('metaTitle'), metaDescription: hasText('metaDescription'),
          },
          faqCount: { $size: { $ifNull: ['$faqs', []] } },
        },
      },
    ]),
    Area.aggregate([{ $match: base }, { $group: { _id: '$cityId', count: { $sum: 1 } } }]),
    City.find({}, { _id: 0, id: 1, name: 1, slug: 1 }).sort({ name: 1 }).lean(),
  ]);

  const ids = rows.map((a) => a.id);
  const [propRows, socRows] = await Promise.all([
    Property.aggregate([
      { $match: { areaId: { $in: ids } } },
      { $group: { _id: '$areaId', total: { $sum: 1 }, active: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } } } },
    ]),
    Society.aggregate([{ $match: { areaId: { $in: ids } } }, { $group: { _id: '$areaId', count: { $sum: 1 } } }]),
  ]);
  const propMap = Object.fromEntries(propRows.map((r) => [r._id, r]));
  const socMap = Object.fromEntries(socRows.map((r) => [r._id, r.count]));
  const cityMap = Object.fromEntries(cities.map((c) => [c.id, c]));
  for (const a of rows) {
    a.cityName = cityMap[a.cityId]?.name || '';
    a.citySlug = cityMap[a.cityId]?.slug || '';
    a.propertyCount = propMap[a.id]?.total || 0;
    a.activePropertyCount = propMap[a.id]?.active || 0;
    a.societyCount = socMap[a.id] || 0;
    a.seoScore = Object.values(a.seo).filter(Boolean).length + (a.faqCount > 0 ? 1 : 0); // out of 7
  }
  const SORTERS = {
    name: (x, y) => x.name.localeCompare(y.name),
    properties: (x, y) => y.propertyCount - x.propertyCount || x.name.localeCompare(y.name),
    societies: (x, y) => y.societyCount - x.societyCount || x.name.localeCompare(y.name),
    updated: (x, y) => String(y.updatedAt || y.createdAt || '').localeCompare(String(x.updatedAt || x.createdAt || '')),
    seo: (x, y) => x.seoScore - y.seoScore || y.propertyCount - x.propertyCount,
  };
  rows.sort(SORTERS[sort] || SORTERS.name);

  const total = rows.length;
  const cityCounts = Object.fromEntries(cityRows.map((r) => [r._id, r.count]));
  cityCounts.all = cityRows.reduce((s, r) => s + r.count, 0);
  res.json({
    areas: rows.slice((page - 1) * perPage, page * perPage),
    total, page, perPage, totalPages: Math.ceil(total / perPage) || 1,
    cities, cityCounts,
  });
};

// POST /admin/areas/set-active/:areaId { active: true|false }
exports.setAreaActive = async (req, res) => {
  const active = (req.body || {}).active === true;
  const r = await Area.updateOne({ id: req.params.areaId }, { $set: { isActive: active, updatedAt: nowIso() } });
  if (!r.matchedCount) return res.status(404).json({ error: 'Area not found' });
  res.json({ success: true, isActive: active });
};

exports.addArea = async (req, res) => {
  const { name, cityId, description = '', metaTitle = '', metaDescription = '' } = req.body;
  const trimmed = (name || '').trim();
  if (!trimmed) return res.status(400).json({ error: 'Area name is required' });
  const existing = await Area.findOne({ name: { $regex: `^${esc(trimmed)}$`, $options: 'i' } }).lean();
  if (existing) return res.status(400).json({ error: `Area '${trimmed}' already exists` });
  const slug = generateSlug(trimmed);
  const area = {
    id: uuidv4(), name: trimmed, slug, cityId, isActive: true, description,
    metaTitle: metaTitle || `Properties in ${trimmed} | AllFlats`,
    metaDescription: metaDescription || `Find properties for sale and rent in ${trimmed}.`,
    createdAt: nowIso(),
  };
  await Area.create(area);
  res.json({ success: true, area });
};

exports.getAreaForEdit = async (req, res) => {
  const area = await Area.findOne({ id: req.params.areaId }, { _id: 0 }).lean();
  if (!area) return res.status(404).json({ error: 'Area not found' });
  const [city, cities] = await Promise.all([
    City.findOne({ id: area.cityId }, { _id: 0 }).lean(),
    City.find({ isActive: true }, { _id: 0 }).sort({ name: 1 }).lean(),
  ]);
  res.json({ area, city, cities });
};

exports.saveAreaEdit = async (req, res) => {
  const { areaId } = req.params;
  const form = req.body || {};
  const faqs = [];
  let i = 0;
  while (form[`faq_q_${i}`] !== undefined) {
    const q = (form[`faq_q_${i}`] || '').trim();
    const a = (form[`faq_a_${i}`] || '').trim();
    if (q && a) faqs.push({ question: q, answer: a });
    i += 1;
  }
  const update = {
    name: form.name || '',
    description: form.description || '',
    overview: form.overview || '',
    priceOverview: form.priceOverview || '',
    infrastructure: form.infrastructure || '',
    connectivity: form.connectivity || '',
    lifestyle: form.lifestyle || '',
    metaTitle: form.metaTitle || '',
    metaDescription: form.metaDescription || '',
    faqs: form.faqs || faqs,
    updatedAt: nowIso(),
  };
  await Area.updateOne({ id: areaId }, { $set: update });
  res.json({ success: true });
};

exports.deleteArea = async (req, res) => {
  const { areaId } = req.params;
  const socCount = await Society.countDocuments({ areaId });
  if (socCount > 0) {
    return res.status(400).json({ success: false, error: `Cannot delete: area has ${socCount} societies. Remove or reassign them first.` });
  }
  const propCount = await Property.countDocuments({ areaId });
  if (propCount > 0) {
    await Area.updateOne({ id: areaId }, { $set: { isActive: false } });
    return res.json({ success: true, message: `Area has ${propCount} properties. Marked as inactive instead of deleting.` });
  }
  await Area.deleteOne({ id: areaId });
  res.json({ success: true, message: 'Area deleted successfully.' });
};

exports.toggleAreaFeatured = async (req, res) => {
  const area = await Area.findOne({ id: req.params.areaId }, { _id: 0, is_featured: 1 }).lean();
  const newVal = area ? !area.is_featured : true;
  await Area.updateOne({ id: req.params.areaId }, { $set: { is_featured: newVal } });
  res.json({ success: true, is_featured: newVal });
};

// ==================== SOCIETIES ====================
function parsePriceRange(text) {
  if (!text) return [null, null];
  const nums = String(text).match(/[\d.]+/g);
  if (!nums) return [null, null];
  const parsed = nums.map(Number);
  if (parsed.length === 1) return [parsed[0], parsed[0]];
  return [Math.min(...parsed), Math.max(...parsed)];
}

// GET /admin/societies?q=&city=&area=&type=residential|commercial|mixed&status=&featured=true&sort=name|newest|updated&page=&per_page=
// 16k+ societies: paged and sorted in MongoDB. Long text fields are reduced to "filled in?" flags.
exports.listSocietiesAdmin = async (req, res) => {
  const { q = '', area = '', type = '', status = '', featured = '', sort = 'name' } = req.query;
  const { page, perPage } = pageArgs(req);
  const cityId = await resolveCityId(req.query.city);

  const base = { ...activeFilter(status) };
  if (q) {
    const rx = { $regex: esc(q.trim()), $options: 'i' };
    base.$or = [{ name: rx }, { builderName: rx }, { reraNumber: rx }];
  }
  if (cityId) base.cityId = cityId;
  if (area) base.areaId = area;
  if (featured === 'true') base.is_featured = true;
  // Older rows have no project_type and count as residential.
  const typeMatch = type === 'residential' ? { project_type: { $in: ['residential', '', null] } } : type ? { project_type: type } : {};
  const match = { ...base, ...typeMatch };
  const SORTS = { name: { name: 1 }, newest: { createdAt: -1, name: 1 }, updated: { updatedAt: -1, name: 1 } };

  const [total, societies, typeRows] = await Promise.all([
    Society.countDocuments(match),
    Society.aggregate([
      { $match: match },
      { $sort: SORTS[sort] || SORTS.name },
      { $skip: (page - 1) * perPage },
      { $limit: perPage },
      {
        $project: {
          _id: 0, id: 1, name: 1, slug: 1, areaId: 1, cityId: 1, project_type: 1, builderName: 1, reraNumber: 1,
          totalUnits: 1, configuration: 1, priceRange: 1, possessionDate: 1, is_featured: 1, isActive: 1,
          createdAt: 1, updatedAt: 1, metaTitle: 1, metaDescription: 1,
          images: { $slice: [{ $ifNull: ['$images', []] }, 6] },
          imageCount: { $size: { $ifNull: ['$images', []] } },
          amenities: { $slice: [{ $ifNull: ['$amenities', []] }, 12] },
          amenityCount: { $size: { $ifNull: ['$amenities', []] } },
          hasBrochure: hasText('brochureUrl'),
          seo: {
            description: hasText('description'), overview: hasText('overview'), location: hasText('location_advantages'),
            metaTitle: hasText('metaTitle'), metaDescription: hasText('metaDescription'),
          },
          faqCount: { $size: { $ifNull: ['$faqs', []] } },
        },
      },
    ]).allowDiskUse(true),
    Society.aggregate([
      { $match: base },
      { $group: { _id: { $ifNull: ['$project_type', 'residential'] }, count: { $sum: 1 } } },
    ]),
  ]);

  const areaIds = [...new Set(societies.map((s) => s.areaId).filter(Boolean))];
  const [areas, cities, counts] = await Promise.all([
    Area.find({ id: { $in: areaIds } }, { _id: 0, id: 1, name: 1, slug: 1 }).lean(),
    City.find({}, { _id: 0, id: 1, name: 1, slug: 1 }).sort({ name: 1 }).lean(),
    Property.aggregate([
      { $match: { societyId: { $in: societies.map((s) => s.id) } } },
      { $group: { _id: '$societyId', total: { $sum: 1 }, active: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } } } },
    ]),
  ]);
  const areaMap = Object.fromEntries(areas.map((a) => [a.id, a]));
  const cityMap = Object.fromEntries(cities.map((c) => [c.id, c]));
  const countMap = Object.fromEntries(counts.map((c) => [c._id, c]));
  for (const s of societies) {
    s.project_type = s.project_type || 'residential';
    s.areaName = areaMap[s.areaId]?.name || '';
    s.areaSlug = areaMap[s.areaId]?.slug || '';
    s.cityName = cityMap[s.cityId]?.name || '';
    s.citySlug = cityMap[s.cityId]?.slug || '';
    s.propertyCount = countMap[s.id]?.total || 0;
    s.activePropertyCount = countMap[s.id]?.active || 0;
    s.seoScore = Object.values(s.seo).filter(Boolean).length + (s.faqCount > 0 ? 1 : 0); // out of 6
  }
  const typeCounts = {};
  for (const r of typeRows) {
    const k = r._id === '' ? 'residential' : r._id;
    typeCounts[k] = (typeCounts[k] || 0) + r.count;
  }
  typeCounts.all = typeRows.reduce((t, r) => t + r.count, 0);

  res.json({ societies, total, page, perPage, totalPages: Math.ceil(total / perPage) || 1, cities, typeCounts });
};

// POST /admin/societies/set-active/:societyId { active: true|false }
exports.setSocietyActive = async (req, res) => {
  const active = (req.body || {}).active === true;
  const r = await Society.updateOne({ id: req.params.societyId }, { $set: { isActive: active, updatedAt: nowIso() } });
  if (!r.matchedCount) return res.status(404).json({ error: 'Society not found' });
  res.json({ success: true, isActive: active });
};

exports.addSociety = async (req, res) => {
  const { name, areaId, project_type = 'residential', description = '', totalUnits, amenities = '', metaTitle = '', metaDescription = '' } = req.body;
  const trimmed = (name || '').trim();
  if (!trimmed) return res.status(400).json({ error: 'Society name is required' });
  const existing = await Society.findOne({ name: { $regex: `^${esc(trimmed)}$`, $options: 'i' } }).lean();
  if (existing) return res.status(400).json({ error: `Society '${trimmed}' already exists` });
  const areaDoc = await Area.findOne({ id: areaId }, { _id: 0 }).lean();
  if (!areaDoc) return res.status(400).json({ error: 'Invalid area selected' });
  const cityDoc = await City.findOne({ id: areaDoc.cityId }, { _id: 0 }).lean();
  const citySlugVal = cityDoc ? cityDoc.slug : 'ahmedabad';
  const slug = `${generateSlug(trimmed)}-${citySlugVal}`;
  const amenitiesList = String(amenities).split(',').map((a) => a.trim()).filter(Boolean);
  const soc = {
    id: uuidv4(), name: trimmed, slug, areaId, cityId: areaDoc.cityId, project_type, description,
    totalUnits: totalUnits ? parseInt(totalUnits, 10) : null, amenities: amenitiesList, isActive: true,
    metaTitle: metaTitle || `${trimmed} - Properties | AllFlats`,
    metaDescription: metaDescription || `Find properties in ${trimmed}.`,
    createdAt: nowIso(),
  };
  await Society.create(soc);
  res.json({ success: true, society: soc });
};

exports.getSocietyForEdit = async (req, res) => {
  const society = await Society.findOne({ id: req.params.societyId }, { _id: 0 }).lean();
  if (!society) return res.status(404).json({ error: 'Society not found' });
  const [area, city, areasList, allCities] = await Promise.all([
    Area.findOne({ id: society.areaId }, { _id: 0 }).lean(),
    City.findOne({ id: society.cityId }, { _id: 0 }).lean(),
    Area.find({ isActive: true }, { _id: 0 }).lean(),
    City.find({}, { _id: 0 }).lean(),
  ]);
  const citiesMap = Object.fromEntries(allCities.map((c) => [c.id, c.name]));
  for (const a of areasList) a.cityName = citiesMap[a.cityId] || '';
  res.json({ society, area, city, areas: areasList });
};

exports.saveSocietyEdit = async (req, res) => {
  const { societyId } = req.params;
  const form = req.body || {};
  const amenities = String(form.amenities || '').split(',').map((a) => a.trim()).filter(Boolean);
  const faqs = [];
  let i = 0;
  while (form[`faq_q_${i}`] !== undefined) {
    const q = (form[`faq_q_${i}`] || '').trim();
    const a = (form[`faq_a_${i}`] || '').trim();
    if (q && a) faqs.push({ question: q, answer: a });
    i += 1;
  }

  const existingSoc = await Society.findOne({ id: societyId }, { _id: 0 }).lean();
  const existingImages = (existingSoc && existingSoc.images) || [];
  let keptImages = existingImages.filter((_, idx) => form[`keep_image_${idx}`] === '1');
  // req.files.new_images populated by multer.fields()
  if (req.files && req.files.new_images) {
    for (const file of req.files.new_images) {
      const result = await uploadImageToR2(file.buffer, file.originalname, 'societies');
      if (result.success) keptImages.push(result.url);
    }
  }
  if (Array.isArray(form.images)) keptImages = form.images; // JSON API clients may just send final array

  let brochureUrl = (existingSoc && existingSoc.brochureUrl) || '';
  if (form.remove_brochure === '1') brochureUrl = '';
  if (req.files && req.files.brochure_file && req.files.brochure_file[0]) {
    const bf = req.files.brochure_file[0];
    try {
      brochureUrl = await uploadRawToR2(bf.buffer, `brochures/${uuidv4()}.pdf`, 'application/pdf');
    } catch (e) {
      console.error('Brochure upload error:', e);
    }
  }

  const priceRangeText = form.priceRange || '';
  const [parsedMin, parsedMax] = parsePriceRange(priceRangeText);

  const newAreaId = form.areaId || '';
  const newArea = newAreaId ? await Area.findOne({ id: newAreaId }, { _id: 0 }).lean() : null;
  const newCityId = newArea ? newArea.cityId : (existingSoc ? existingSoc.cityId : '');

  const update = {
    name: form.name || '',
    slug: (form.slug || '').trim().toLowerCase().replace(/\s+/g, '-') || generateSlug(form.name || ''),
    project_type: form.project_type || 'residential',
    description: form.description || '',
    overview: form.overview || '',
    builderName: form.builderName || '',
    reraNumber: form.reraNumber || '',
    totalUnits: parseInt(form.totalUnits, 10) || null,
    amenities,
    configuration: form.configuration || '',
    priceRange: priceRangeText,
    min_price: parsedMin,
    max_price: parsedMax,
    possessionDate: form.possessionDate || '',
    metaTitle: form.metaTitle || '',
    metaDescription: form.metaDescription || '',
    location_advantages: form.location_advantages || '',
    facilities_description: form.facilities_description || '',
    faqs: form.faqs || faqs,
    images: keptImages,
    brochureUrl,
    is_featured: form.is_featured === '1' || form.is_featured === true,
    areaId: newAreaId || (existingSoc ? existingSoc.areaId : ''),
    cityId: newCityId,
    updatedAt: nowIso(),
  };

  const customSchema = (form.custom_schema || '').trim();
  if (customSchema) {
    try {
      JSON.parse(customSchema);
      update.custom_schema = customSchema;
    } catch (e) {
      return res.status(400).json({ error: 'Invalid JSON in schema markup' });
    }
  } else {
    update.custom_schema = '';
  }

  await Society.updateOne({ id: societyId }, { $set: update });
  res.json({ success: true });
};

exports.deleteSociety = async (req, res) => {
  const { societyId } = req.params;
  const propCount = await Property.countDocuments({ societyId });
  if (propCount > 0) {
    await Society.updateOne({ id: societyId }, { $set: { isActive: false } });
    return res.json({ success: true, message: `Society has ${propCount} properties. Marked as inactive instead of deleting.` });
  }
  await Society.deleteOne({ id: societyId });
  res.json({ success: true, message: 'Society deleted successfully.' });
};

exports.toggleSocietyFeatured = async (req, res) => {
  const soc = await Society.findOne({ id: req.params.societyId }, { _id: 0, is_featured: 1 }).lean();
  const newVal = soc ? !soc.is_featured : true;
  await Society.updateOne({ id: req.params.societyId }, { $set: { is_featured: newVal } });
  res.json({ success: true, is_featured: newVal });
};

// ==================== CITIES ====================
exports.listCitiesAdmin = async (req, res) => {
  const page = parseInt(req.query.page, 10) || 1;
  const q = req.query.q || '';
  const perPage = 20;
  const query = {};
  if (q) query.name = { $regex: esc(q), $options: 'i' };
  const [total, cities] = await Promise.all([
    City.countDocuments(query),
    City.find(query, { _id: 0 }).sort({ name: 1 }).skip((page - 1) * perPage).limit(perPage).lean(),
  ]);
  const cityIds = cities.map((c) => c.id);
  const [propCounts, areaCounts, socCounts] = await Promise.all([
    Property.aggregate([
      { $match: { cityId: { $in: cityIds } } },
      {
        $group: {
          _id: '$cityId', count: { $sum: 1 },
          active: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } },
          rent: { $sum: { $cond: [{ $and: [{ $eq: ['$status', 'active'] }, { $eq: ['$transactionType', 'rent'] }] }, 1, 0] } },
        },
      },
    ]),
    Area.aggregate([
      { $match: { cityId: { $in: cityIds } } },
      { $group: { _id: '$cityId', count: { $sum: 1 }, featured: { $sum: { $cond: ['$is_featured', 1, 0] } } } },
    ]),
    Society.aggregate([{ $match: { cityId: { $in: cityIds } } }, { $group: { _id: '$cityId', count: { $sum: 1 } } }]),
  ]);
  const propMap = Object.fromEntries(propCounts.map((c) => [c._id, c]));
  const areaMap = Object.fromEntries(areaCounts.map((c) => [c._id, c]));
  const socMap = Object.fromEntries(socCounts.map((c) => [c._id, c.count]));
  for (const c of cities) {
    c.propertyCount = propMap[c.id]?.count || 0;
    c.activePropertyCount = propMap[c.id]?.active || 0;
    c.rentCount = propMap[c.id]?.rent || 0;
    c.areaCount = areaMap[c.id]?.count || 0;
    c.featuredAreaCount = areaMap[c.id]?.featured || 0;
    c.societyCount = socMap[c.id] || 0;
  }
  res.json({ cities, total, page, totalPages: Math.ceil(total / perPage) || 1 });
};

exports.addCity = async (req, res) => {
  const { name, state } = req.body;
  const trimmed = (name || '').trim();
  if (!trimmed) return res.status(400).json({ error: 'City name is required' });
  const existing = await City.findOne({ name: { $regex: `^${esc(trimmed)}$`, $options: 'i' } }).lean();
  if (existing) return res.status(400).json({ error: `City '${trimmed}' already exists` });
  const slug = generateSlug(trimmed);
  const city = { id: uuidv4(), name: trimmed, slug, state: (state || '').trim(), isActive: true, createdAt: nowIso() };
  await City.create(city);
  res.json({ success: true, city });
};

// ==================== INQUIRIES ====================
// Lead follow-up state, set from the admin Inquiries page. Inquiries saved before this field
// existed have none and count as "new".
const INQUIRY_STATUSES = ['new', 'contacted', 'closed'];
const inquiryStatusFilter = (s) => (s === 'new' ? { status: { $nin: ['contacted', 'closed'] } } : { status: s });

// GET /admin/inquiries?q=&status=&range=1d|7d|30d&type=property|general&verified=true|false&page=&per_page=
exports.listInquiries = async (req, res) => {
  const { q = '', status = '', range = '', type = '', verified = '' } = req.query;
  const page = parseInt(req.query.page, 10) || 1;
  const perPage = Math.min(100, Math.max(10, parseInt(req.query.per_page, 10) || 50));

  const base = {};
  if (q) {
    const rx = { $regex: esc(q.trim()), $options: 'i' };
    base.$or = [{ name: rx }, { phone: rx }, { email: rx }, { propertyId: rx }];
  }
  const days = { '1d': 1, '7d': 7, '30d': 30 }[range];
  if (days) base.createdAt = { $gte: new Date(Date.now() - days * DAY).toISOString() };
  if (type === 'property') base.propertyId = { $nin: ['', null] };
  else if (type === 'general') base.propertyId = { $in: ['', null] };
  if (verified === 'true') base.phoneVerified = true;
  else if (verified === 'false') base.phoneVerified = { $ne: true };
  const filters = INQUIRY_STATUSES.includes(status) ? { ...base, ...inquiryStatusFilter(status) } : base;

  const [total, inquiries, statusRows] = await Promise.all([
    Inquiry.countDocuments(filters),
    Inquiry.find(filters, { _id: 0 }).sort({ createdAt: -1 }).skip((page - 1) * perPage).limit(perPage).lean(),
    // Tab counts: every filter except status.
    Inquiry.aggregate([
      { $match: base },
      { $group: { _id: { $cond: [{ $in: ['$status', ['contacted', 'closed']] }, '$status', 'new'] }, count: { $sum: 1 } } },
    ]),
  ]);

  // The property each lead is about, so the team knows what to call back about.
  const propertyIds = [...new Set(inquiries.map((i) => i.propertyId).filter(Boolean))];
  const phones = [...new Set(inquiries.map((i) => i.phone).filter(Boolean))];
  const [properties, phoneRows] = await Promise.all([
    propertyIds.length
      ? Property.find({ propertyId: { $in: propertyIds } }, {
        _id: 0, propertyId: 1, slug: 1, premiseName: 1, propertyType: 1, bhk: 1, sqft: 1, price: 1, category: 1,
        transactionType: 1, areaId: 1, cityId: 1, listingType: 1, status: 1, photos: { $slice: 1 }, contactName: 1, contactPhone: 1,
      }).lean()
      : [],
    // How many inquiries each number has sent in total ("repeat lead").
    phones.length
      ? Inquiry.aggregate([{ $match: { phone: { $in: phones } } }, { $group: { _id: '$phone', count: { $sum: 1 } } }])
      : [],
  ]);
  const [areas, cities] = await Promise.all([
    Area.find({ id: { $in: [...new Set(properties.map((p) => p.areaId).filter(Boolean))] } }, { _id: 0, id: 1, name: 1 }).lean(),
    City.find({ id: { $in: [...new Set(properties.map((p) => p.cityId).filter(Boolean))] } }, { _id: 0, id: 1, name: 1 }).lean(),
  ]);
  const areaMap = Object.fromEntries(areas.map((a) => [a.id, a.name]));
  const cityMap = Object.fromEntries(cities.map((c) => [c.id, c.name]));
  const byId = new Map(properties.map((p) => [p.propertyId, { ...p, areaName: areaMap[p.areaId] || '', cityName: cityMap[p.cityId] || '' }]));
  const phoneCount = Object.fromEntries(phoneRows.map((r) => [r._id, r.count]));

  const statusCounts = Object.fromEntries(statusRows.map((r) => [r._id, r.count]));
  statusCounts.all = statusRows.reduce((s, r) => s + r.count, 0);

  res.json({
    inquiries: inquiries.map((i) => ({
      ...i,
      status: INQUIRY_STATUSES.includes(i.status) ? i.status : 'new',
      property: byId.get(i.propertyId) || null,
      phoneInquiries: phoneCount[i.phone] || 1,
    })),
    total, page, perPage,
    totalPages: Math.ceil(total / perPage) || 1,
    statusCounts,
  });
};

// POST /admin/inquiries/:id/status { status: 'new' | 'contacted' | 'closed' }
exports.setInquiryStatus = async (req, res) => {
  const status = String((req.body || {}).status || '');
  if (!INQUIRY_STATUSES.includes(status)) return res.status(400).json({ error: 'Status must be new, contacted or closed' });
  const r = await Inquiry.updateOne({ id: req.params.id }, { $set: { status, statusUpdatedAt: nowIso() } });
  if (!r.matchedCount) return res.status(404).json({ error: 'Inquiry not found' });
  res.json({ success: true, status });
};

exports.exportInquiries = async (req, res) => {
  const inquiries = await Inquiry.find({}, { _id: 0 }).sort({ createdAt: -1 }).lean();
  const headers = ['Property ID', 'Name', 'Phone', 'Phone verified', 'Email', 'Message', 'Budget', 'Visit Date', 'Status', 'Created At'];
  const rows = inquiries.map((i) => [i.propertyId, i.name, i.phone, i.phoneVerified ? 'yes' : 'no', i.email, i.message, i.budget, i.visitDate, INQUIRY_STATUSES.includes(i.status) ? i.status : 'new', i.createdAt]);
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename=inquiries.csv');
  res.write(`${headers.join(',')}\n`);
  for (const row of rows) {
    res.write(`${row.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')}\n`);
  }
  res.end();
};

// ==================== BULK IMPORT ====================
// On an update these are only overwritten when the incoming record actually carries them
// (any of the listed source keys), so a partial record (e.g. a webhook push) doesn't reset
// views, the original listing date, admin verification or contact details.
const KEEP_UNLESS_SENT = {
  views: ['views'],
  listedDate: ['listedDate', 'createdOn', 'createdAt'],
  isVerified: ['isVerified', 'verifyStatus'],
  amenities: ['amenities'],
  description: ['description'],
  contactName: ['contactName', 'name'],
  contactPhone: ['contactPhone', 'number', 'phone'],
  listingType: ['listingType', 'userType'],
  floorNumber: ['floorNumber', 'floor', 'floors'],
  totalFloors: ['totalFloors', 'totalFloor'],
  bhk: ['bhk'],
  furnishing: ['furnishing', 'furnishedType'],
  familyOrBachelors: ['familyOrBachelors', 'tenant'],
  ageOfProperty: ['ageOfProperty', 'age'],
  photos: ['photos', 'images'],
  images: ['photos', 'images'],
  slug: ['slug'],
};

async function processBulkImport(body, startIdx = 0) {
  let imported = 0, updated = 0, skipped = 0, errors = 0, areasCreated = 0, societiesCreated = 0;
  const errorDetails = [];
  const sampleResults = [];
  // One entry per input record, in order (used by the listings webhook response).
  const results = [];

  const skip = (idx, reason, propertyId) => {
    skipped++;
    results.push({ row: startIdx + idx + 1, propertyId: propertyId || null, action: 'skipped', reason });
    if (errorDetails.length < 50) errorDetails.push(`Row ${startIdx + idx + 1}: skipped -- ${reason}`);
  };

  for (let idx = 0; idx < body.length; idx++) {
    const raw = body[idx] || {};
    try {
      // Accepts both native fields and the CRM export format (see services/importMapper.js).
      const item = normalizeImportRecord(raw);
      const existing = item.propertyId ? await Property.findOne({ propertyId: item.propertyId }, { _id: 0, propertyId: 1, slug: 1 }).lean() : null;

      // A rented/sold/deleted row only matters if we already list it -- then take it down.
      if (item.status !== 'active') {
        if (existing) {
          await Property.updateOne({ propertyId: item.propertyId }, { $set: { status: item.status, updatedAt: nowIso() } });
          updated++;
          results.push({ row: startIdx + idx + 1, propertyId: item.propertyId, action: 'taken_down', status: item.status, slug: existing.slug });
        } else {
          skip(idx, `status is "${item.status}"`, item.propertyId);
        }
        continue;
      }
      const price = item.price;
      if (!price) { skip(idx, 'no price', item.propertyId); continue; }

      const cityName = item.city || 'Ahmedabad';
      const cityDoc = await City.findOne({ name: { $regex: `^${esc(cityName)}$`, $options: 'i' } }, { _id: 0 }).lean();
      // Never guess a city: a wrong one would publish the listing on the wrong city's pages.
      if (!cityDoc) { skip(idx, `unknown city "${cityName}"`, item.propertyId); continue; }
      const resolvedCityId = cityDoc.id;
      const resolvedCitySlug = cityDoc.slug;

      const areaName = item.area || item.areaName || '';
      let areaDoc = null;
      if (areaName) {
        areaDoc = await Area.findOne({ name: { $regex: `^${esc(areaName)}$`, $options: 'i' }, cityId: resolvedCityId }, { _id: 0 }).lean();
        if (!areaDoc) {
          const newAreaSlug = generateSlug(areaName);
          const titled = areaName.replace(/\w\S*/g, (t) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase());
          const newArea = {
            id: uuidv4(), name: titled, slug: newAreaSlug, cityId: resolvedCityId, isActive: true, description: '',
            metaTitle: `Properties in ${titled} | AllFlats`, metaDescription: `Find properties for sale and rent in ${titled}.`,
            createdAt: nowIso(),
          };
          await Area.create(newArea);
          areaDoc = newArea;
          areasCreated++;
        }
      }
      const resolvedAreaId = areaDoc ? areaDoc.id : '';
      const resolvedAreaSlug = areaDoc ? areaDoc.slug : 'unknown';

      const premiseName = item.premiseName || '';
      let societyDoc = null;
      if (premiseName && areaDoc) {
        societyDoc = await Society.findOne({ name: { $regex: `^${esc(premiseName)}$`, $options: 'i' }, areaId: resolvedAreaId }, { _id: 0 }).lean();
        if (!societyDoc) {
          const newSoc = {
            id: uuidv4(), name: premiseName, slug: `${generateSlug(premiseName)}-${resolvedAreaSlug}-${resolvedCitySlug}`,
            areaId: resolvedAreaId, cityId: resolvedCityId, description: '', totalUnits: null, amenities: [], isActive: true,
            metaTitle: `${premiseName} - Properties | AllFlats`, metaDescription: `Find properties in ${premiseName}.`,
            createdAt: nowIso(),
          };
          await Society.create(newSoc);
          societyDoc = newSoc;
          societiesCreated++;
        }
      }
      const resolvedSocietyId = societyDoc ? societyDoc.id : null;
      const propertyId = item.propertyId || generatePropertyId();

      const slug = item.slug || generatePropertySlug({
        propertyType: item.propertyType || 'flat', bhk: item.bhk, areaSlug: resolvedAreaSlug,
        citySlug: resolvedCitySlug, propertyId, transactionType: item.transactionType || 'buy', societyName: premiseName,
      });

      const now = nowIso();
      const doc = {
        id: uuidv4(), propertyId, category: item.category || 'residential',
        transactionType: item.transactionType || 'buy', propertyType: item.propertyType || 'flat',
        // Unknown values are null, not 0 (floorNumber 0 means ground floor), and the tenant
        // preference only applies to residential rentals -- same rules as the Property schema.
        bhk: item.bhk || null, sqft: item.sqft || 0, price, premiseName,
        societyId: resolvedSocietyId, areaId: resolvedAreaId, cityId: resolvedCityId,
        nearby: item.nearby || '', description: item.description || '', amenities: item.amenities || [],
        furnishing: item.furnishing || 'unfurnished',
        familyOrBachelors: item.category === 'residential' && item.transactionType === 'rent' ? (item.familyOrBachelors || 'both') : null,
        ageOfProperty: item.ageOfProperty ?? null,
        floorNumber: item.floorNumber ?? null, totalFloors: item.totalFloors || null, parking: !!item.parking,
        additionalDetails: item.additionalDetails || '', contactName: item.contactName || 'AllFlats',
        contactPhone: item.contactPhone || '0000000000', listingType: item.listingType || 'broker',
        photos: item.photos || [], status: item.status || 'active', source: 'probroker', isApproved: true, isVerified: !!item.isVerified,
        views: item.views || 0, slug,
        // createdAt = when it was added here; listedDate = the sender's listing date, or now.
        listedDate: item.listedDate || now, createdAt: now, updatedAt: now,
      };
      // Same derived fields the admin edit screen writes: SEO title, image objects with alt text, AI copy.
      const names = { areaName: areaDoc ? areaDoc.name : '', cityName: cityDoc.name };
      doc.title = buildPropertyTitle({ ...doc, ...names });
      doc.images = doc.photos.map((url, i) => ({
        url, alt_text: doc.title + (i > 0 ? ` - image ${i + 1}` : ''), title: '', caption: '', order_index: i, is_primary: i === 0,
      }));
      doc.aiDescription = generateAiDescription(doc, names.areaName, names.cityName);

      if (existing) {
        const { id, createdAt, ...rest } = doc;
        for (const [field, keys] of Object.entries(KEEP_UNLESS_SENT)) {
          if (!keys.some((k) => raw[k] !== undefined && raw[k] !== null && raw[k] !== '')) delete rest[field];
        }
        // Keep the old URL resolvable when area/society/BHK changes produce a new slug.
        if (rest.slug && existing.slug && rest.slug !== existing.slug) rest.oldSlug = existing.slug;
        // A raw CRM description replaced the cleaned one: clear the flag so propertyCleaner
        // parses this text again instead of trusting the old extracted fields.
        if (rest.description) rest.descriptionSource = null;
        await Property.updateOne({ propertyId }, { $set: rest });
        updated++;
        results.push({ row: startIdx + idx + 1, propertyId, action: 'updated', slug: rest.slug || existing.slug });
      } else {
        await Property.create(doc);
        imported++;
        results.push({ row: startIdx + idx + 1, propertyId, action: 'created', slug });
      }
      if (sampleResults.length < 5) sampleResults.push(doc);
    } catch (e) {
      errors++;
      errorDetails.push(`Row ${startIdx + idx}: ${e.message}`);
      results.push({ row: startIdx + idx + 1, propertyId: raw.propertyId || null, action: 'error', reason: e.message });
    }
  }

  return {
    imported, updated, skipped, errors, areas_created: areasCreated, societies_created: societiesCreated,
    total_processed: body.length, error_details: errorDetails.slice(0, 20), sample_results: sampleResults.slice(0, 5), results,
  };
}

exports.processBulkImport = processBulkImport;

async function processBulkImportBackground(body, jobId) {
  const BATCH_SIZE = 50;
  let imported = 0, updated = 0, skipped = 0, errors = 0, areasCreated = 0, societiesCreated = 0;
  const errorDetails = [];
  for (let i = 0; i < body.length; i += BATCH_SIZE) {
    const batch = body.slice(i, i + BATCH_SIZE);
    const result = await processBulkImport(batch, i);
    imported += result.imported; updated += result.updated; skipped += result.skipped; errors += result.errors;
    areasCreated += result.areas_created; societiesCreated += result.societies_created;
    errorDetails.push(...result.error_details);
    await ImportJob.updateOne({ job_id: jobId }, { $set: {
      imported, updated, skipped, errors, areas_created: areasCreated, societies_created: societiesCreated,
      processed: Math.min(i + BATCH_SIZE, body.length),
    } });
  }
  await ImportJob.updateOne({ job_id: jobId }, { $set: {
    status: 'completed', imported, updated, skipped, errors, areas_created: areasCreated, societies_created: societiesCreated,
    error_details: errorDetails.slice(0, 50), completed_at: nowIso(),
  } });
}

exports.bulkImport = async (req, res) => {
  const body = req.body;
  if (!Array.isArray(body)) return res.status(400).json({ error: 'Expected a JSON array of property objects' });
  const total = body.length;
  if (total <= 200) {
    const result = await processBulkImport(body);
    return res.json(result);
  }
  const jobId = uuidv4();
  await ImportJob.create({
    job_id: jobId, status: 'processing', total, imported: 0, updated: 0, skipped: 0, errors: 0,
    areas_created: 0, societies_created: 0, started_at: nowIso(),
  });
  processBulkImportBackground(body, jobId).catch((e) => console.error('Background import failed:', e));
  res.json({ success: true, job_id: jobId, message: `Import started for ${total} records. Processing in background.`, total });
};

exports.importStatus = async (req, res) => {
  const job = await ImportJob.findOne({ job_id: req.params.jobId }, { _id: 0 }).lean();
  if (!job) return res.status(404).json({ error: 'Job not found' });
  res.json(job);
};

exports.bulkImportCsv = async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No CSV file provided' });
  try {
    const text = req.file.buffer.toString('utf-8').replace(/^﻿/, '');
    const records = csvParse(text, { columns: true, skip_empty_lines: true, trim: true });
    const rows = records.map((row) => {
      const cleaned = {};
      for (const [k, v] of Object.entries(row)) {
        if (!k) continue;
        cleaned[k.trim()] = typeof v === 'string' ? v.trim() : v;
      }
      for (const numField of ['price', 'rentValue', 'bhk', 'area_sqft', 'builtUpArea', 'carpetArea']) {
        if (cleaned[numField]) {
          const n = Number(String(cleaned[numField]).replace(/,/g, ''));
          if (!Number.isNaN(n)) cleaned[numField] = n;
        }
      }
      return cleaned;
    });
    if (!rows.length) return res.status(400).json({ error: 'CSV file is empty or has no valid rows' });
    if (rows.length <= 200) {
      const result = await processBulkImport(rows);
      return res.json(result);
    }
    const total = rows.length;
    const jobId = uuidv4();
    await ImportJob.create({
      job_id: jobId, status: 'processing', total, imported: 0, updated: 0, skipped: 0, errors: 0,
      areas_created: 0, societies_created: 0, started_at: nowIso(),
    });
    processBulkImportBackground(rows, jobId).catch((e) => console.error('Background CSV import failed:', e));
    res.json({ success: true, job_id: jobId, message: `Import started for ${total} records. Processing in background.`, total });
  } catch (e) {
    res.status(400).json({ error: `CSV parsing error: ${e.message}` });
  }
};

// ==================== EXPORT ====================
async function buildWorkbookSheet(wb, sheetName, headers, rows) {
  const ws = wb.addWorksheet(sheetName);
  ws.addRow(headers);
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A5F' } };
  ws.getRow(1).alignment = { horizontal: 'center' };
  rows.forEach((r) => ws.addRow(r));
  headers.forEach((h, i) => {
    let maxLen = String(h).length;
    rows.slice(0, 100).forEach((r) => { maxLen = Math.max(maxLen, String(r[i] ?? '').length); });
    ws.getColumn(i + 1).width = Math.min(maxLen + 4, 50);
  });
  return ws;
}

exports.exportCollection = async (req, res) => {
  const { collection } = req.params;
  const fmt = req.query.fmt || 'xlsx';
  const today = new Date().toISOString().slice(0, 10);
  let headers, rows, filename;

  if (collection === 'societies') {
    const items = await Society.find({}, { _id: 0 }).sort({ name: 1 }).lean();
    const areaIds = [...new Set(items.map((s) => s.areaId))];
    const cityIds = [...new Set(items.map((s) => s.cityId))];
    const aMap = Object.fromEntries((await Area.find({ id: { $in: areaIds } }, { _id: 0 }).lean()).map((a) => [a.id, a]));
    const cMap = Object.fromEntries((await City.find({ id: { $in: cityIds } }, { _id: 0 }).lean()).map((c) => [c.id, c]));
    headers = ['Name', 'Slug', 'City', 'Area', 'Project Type', 'Description', 'Location Advantages', 'Facilities Description', 'Amenities', 'Price Range', 'Builder Name', 'Total Units', 'Status', 'Featured', 'Created At'];
    rows = items.map((s) => [
      s.name, s.slug, cMap[s.cityId]?.name || '', aMap[s.areaId]?.name || '', s.project_type || '', s.description || '',
      s.location_advantages || '', s.facilities_description || '', Array.isArray(s.amenities) ? s.amenities.join(', ') : (s.amenities || ''),
      s.priceRange || '', s.builderName || '', s.totalUnits || '', s.isActive ? 'Active' : 'Inactive', s.is_featured ? 'Yes' : 'No', s.createdAt || '',
    ]);
    filename = `societies_${today}`;
  } else if (collection === 'properties') {
    const items = await Property.find({}, { _id: 0 }).sort({ createdAt: -1 }).lean();
    const areaIds = [...new Set(items.map((p) => p.areaId))];
    const cityIds = [...new Set(items.map((p) => p.cityId))];
    const aMap = Object.fromEntries((await Area.find({ id: { $in: areaIds } }, { _id: 0 }).lean()).map((a) => [a.id, a]));
    const cMap = Object.fromEntries((await City.find({ id: { $in: cityIds } }, { _id: 0 }).lean()).map((c) => [c.id, c]));
    headers = ['Property ID', 'Title', 'Slug', 'Property Type', 'Category', 'Transaction', 'BHK', 'Price', 'Area (sqft)', 'Furnishing', 'Floor', 'Society', 'Area', 'City', 'Status', 'Approved', 'Contact Name', 'Contact Phone', 'Description', 'Views', 'Created At'];
    rows = items.map((p) => [
      p.propertyId, p.title || '', p.slug, p.propertyType, p.category, p.transactionType,
      p.bhk && p.bhk > 0 ? p.bhk : '', p.price, p.sqft, p.furnishing, p.floorNumber, p.premiseName,
      aMap[p.areaId]?.name || '', cMap[p.cityId]?.name || '', p.status, p.isApproved ? 'Yes' : 'No',
      p.contactName, p.contactPhone, (p.description || p.aiDescription || '').slice(0, 500), p.views || 0, p.createdAt,
    ]);
    filename = `properties_${today}`;
  } else if (collection === 'areas') {
    const items = await Area.find({}, { _id: 0 }).sort({ name: 1 }).lean();
    const cityIds = [...new Set(items.map((a) => a.cityId))];
    const cMap = Object.fromEntries((await City.find({ id: { $in: cityIds } }, { _id: 0 }).lean()).map((c) => [c.id, c]));
    const areaIds = items.map((a) => a.id);
    const counts = Object.fromEntries((await Property.aggregate([
      { $match: { areaId: { $in: areaIds } } }, { $group: { _id: '$areaId', count: { $sum: 1 } } },
    ])).map((c) => [c._id, c.count]));
    headers = ['Name', 'Slug', 'City', 'Property Count', 'Status', 'Featured', 'Meta Title', 'Meta Description', 'Created At'];
    rows = items.map((a) => [
      a.name, a.slug, cMap[a.cityId]?.name || '', counts[a.id] || 0, a.isActive ? 'Active' : 'Inactive',
      a.is_featured ? 'Yes' : 'No', a.metaTitle || '', a.metaDescription || '', a.createdAt || '',
    ]);
    filename = `areas_${today}`;
  } else {
    return res.status(400).json({ error: `Unknown collection: ${collection}` });
  }

  if (fmt === 'csv') {
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=${filename}.csv`);
    res.write(`${headers.join(',')}\n`);
    for (const row of rows) res.write(`${row.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')}\n`);
    return res.end();
  }
  const wb = new ExcelJS.Workbook();
  await buildWorkbookSheet(wb, collection.charAt(0).toUpperCase() + collection.slice(1), headers, rows);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename=${filename}.xlsx`);
  await wb.xlsx.write(res);
  res.end();
};

exports.exportBackup = async (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename=probroker_backup_${today}.zip`);
  const archive = archiver('zip', { zlib: { level: 9 } });
  archive.pipe(res);

  // Properties
  const properties = await Property.find({}, { _id: 0 }).sort({ createdAt: -1 }).lean();
  const aIds = [...new Set(properties.map((p) => p.areaId))];
  const cIds = [...new Set(properties.map((p) => p.cityId))];
  const aMap = Object.fromEntries((await Area.find({ id: { $in: aIds } }, { _id: 0 }).lean()).map((a) => [a.id, a]));
  const cMap = Object.fromEntries((await City.find({ id: { $in: cIds } }, { _id: 0 }).lean()).map((c) => [c.id, c]));
  const pHeaders = ['Property ID', 'Title', 'Property Type', 'Category', 'Transaction', 'BHK', 'Price', 'Area (sqft)', 'Furnishing', 'Society', 'Area', 'City', 'Status', 'Contact', 'Phone', 'Views', 'Created At'];
  const pRows = properties.map((p) => [p.propertyId, p.title || '', p.propertyType, p.category, p.transactionType, p.bhk > 0 ? p.bhk : '', p.price, p.sqft, p.furnishing, p.premiseName, aMap[p.areaId]?.name || '', cMap[p.cityId]?.name || '', p.status, p.contactName, p.contactPhone, p.views || 0, p.createdAt]);
  const wb1 = new ExcelJS.Workbook();
  await buildWorkbookSheet(wb1, 'Properties', pHeaders, pRows);
  archive.append(await wb1.xlsx.writeBuffer(), { name: `properties_${today}.xlsx` });

  // Societies
  const societies = await Society.find({}, { _id: 0 }).sort({ name: 1 }).lean();
  const saIds = [...new Set(societies.map((s) => s.areaId))];
  const scIds = [...new Set(societies.map((s) => s.cityId))];
  const saMap = Object.fromEntries((await Area.find({ id: { $in: saIds } }, { _id: 0 }).lean()).map((a) => [a.id, a]));
  const scMap = Object.fromEntries((await City.find({ id: { $in: scIds } }, { _id: 0 }).lean()).map((c) => [c.id, c]));
  const sHeaders = ['Name', 'Slug', 'City', 'Area', 'Project Type', 'Description', 'Amenities', 'Price Range', 'Total Units', 'Status', 'Featured', 'Created At'];
  const sRows = societies.map((s) => [s.name, s.slug, scMap[s.cityId]?.name || '', saMap[s.areaId]?.name || '', s.project_type || '', s.description || '', Array.isArray(s.amenities) ? s.amenities.join(', ') : (s.amenities || ''), s.priceRange || '', s.totalUnits || '', s.isActive ? 'Active' : 'Inactive', s.is_featured ? 'Yes' : 'No', s.createdAt || '']);
  const wb2 = new ExcelJS.Workbook();
  await buildWorkbookSheet(wb2, 'Societies', sHeaders, sRows);
  archive.append(await wb2.xlsx.writeBuffer(), { name: `societies_${today}.xlsx` });

  // Areas
  const areas = await Area.find({}, { _id: 0 }).sort({ name: 1 }).lean();
  const acIds = [...new Set(areas.map((a) => a.cityId))];
  const acMap = Object.fromEntries((await City.find({ id: { $in: acIds } }, { _id: 0 }).lean()).map((c) => [c.id, c]));
  const aHeaders = ['Name', 'Slug', 'City', 'Status', 'Featured', 'Meta Title', 'Created At'];
  const aRows = areas.map((a) => [a.name, a.slug, acMap[a.cityId]?.name || '', a.isActive ? 'Active' : 'Inactive', a.is_featured ? 'Yes' : 'No', a.metaTitle || '', a.createdAt || '']);
  const wb3 = new ExcelJS.Workbook();
  await buildWorkbookSheet(wb3, 'Areas', aHeaders, aRows);
  archive.append(await wb3.xlsx.writeBuffer(), { name: `areas_${today}.xlsx` });

  // Inquiries
  const inquiries = await Inquiry.find({}, { _id: 0 }).sort({ createdAt: -1 }).lean();
  const iHeaders = ['Property ID', 'Name', 'Phone', 'Email', 'Message', 'Budget', 'Created At'];
  const iRows = inquiries.map((i) => [i.propertyId, i.name, i.phone, i.email, i.message, i.budget, i.createdAt]);
  const wb4 = new ExcelJS.Workbook();
  await buildWorkbookSheet(wb4, 'Inquiries', iHeaders, iRows);
  archive.append(await wb4.xlsx.writeBuffer(), { name: `inquiries_${today}.xlsx` });

  await archive.finalize();
};

// ==================== SETTINGS ====================
exports.getSettings = async (req, res) => {
  const settings = await Setting.findOne({ key: 'site' }, { _id: 0 }).lean() || {};
  const hpSchemaDoc = await Setting.findOne({ key: 'homepage_schema' }, { _id: 0 }).lean();
  res.json({ settings, homepage_schema: hpSchemaDoc ? hpSchemaDoc.schema : '' });
};

exports.saveSiteSettings = async (req, res) => {
  const { site_name = 'AllFlats', contact_phone = '', whatsapp = '', logo_url = '', logo_width = 0 } = req.body;
  await Setting.updateOne({ key: 'site' }, { $set: { key: 'site', site_name, contact_phone, whatsapp, logo_url, logo_width } }, { upsert: true });
  res.json({ success: true });
};

exports.saveHomepageSchema = async (req, res) => {
  const schemaText = (req.body.homepage_schema || '').trim();
  if (schemaText) {
    try { JSON.parse(schemaText); } catch (e) { return res.status(400).json({ error: 'Invalid JSON in homepage schema' }); }
  }
  await Setting.updateOne({ key: 'homepage_schema' }, { $set: { key: 'homepage_schema', schema: schemaText } }, { upsert: true });
  res.json({ success: true });
};

exports.clearHomepageSchema = async (req, res) => {
  await Setting.updateOne({ key: 'homepage_schema' }, { $set: { schema: '' } }, { upsert: true });
  res.json({ success: true });
};

// ==================== SITE PAGES ====================
const SITE_PAGES = [
  { slug: 'about', label: 'About Us', url: '/about/' },
  { slug: 'privacy-policy', label: 'Privacy Policy', url: '/privacy-policy/' },
  { slug: 'terms', label: 'Terms & Conditions', url: '/terms/' },
  { slug: 'contact', label: 'Contact Us', url: '/contact/' },
];

// One query for all site pages. Sends a short plain-text preview and "filled in?" facts, not the HTML.
exports.listPages = async (req, res) => {
  const docs = await Page.find({ slug: { $in: SITE_PAGES.map((p) => p.slug) } }, { _id: 0 }).lean();
  const bySlug = Object.fromEntries(docs.map((d) => [d.slug, d]));
  const pages = SITE_PAGES.map((p) => {
    const d = bySlug[p.slug] || {};
    const text = String(d.content || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
    let schemaType = '';
    try { schemaType = d.custom_schema ? [].concat(JSON.parse(d.custom_schema)).map((s) => s['@type']).filter(Boolean).join(', ') : ''; } catch (e) { schemaType = ''; }
    return {
      ...p,
      saved: !!bySlug[p.slug],
      updated_at: d.updated_at || '',
      page_title: d.page_title || '',
      meta_title: d.meta_title || '',
      meta_description: d.meta_description || '',
      hasSchema: !!(d.custom_schema || '').trim(),
      schemaType,
      words: text ? text.split(' ').length : 0,
      preview: text.slice(0, 420),
    };
  });
  res.json(pages);
};

exports.getPageForEdit = async (req, res) => {
  const pageInfo = SITE_PAGES.find((p) => p.slug === req.params.slug);
  if (!pageInfo) return res.status(404).json({ error: 'Page not found' });
  const pageData = await Page.findOne({ slug: req.params.slug }, { _id: 0 }).lean() || {};
  res.json({ ...pageInfo, page_data: pageData });
};

exports.savePage = async (req, res) => {
  const { slug } = req.params;
  const form = req.body || {};
  const update = {
    slug, page_title: form.page_title || '', content: form.content || '',
    meta_title: form.meta_title || '', meta_description: form.meta_description || '',
    updated_at: new Date().toISOString().slice(0, 16).replace('T', ' '),
  };
  const customSchema = (form.custom_schema || '').trim();
  if (customSchema) {
    try { JSON.parse(customSchema); update.custom_schema = customSchema; } catch (e) {
      return res.status(400).json({ error: 'Invalid JSON in schema markup' });
    }
  } else {
    update.custom_schema = '';
  }
  await Page.updateOne({ slug }, { $set: update }, { upsert: true });
  res.json({ success: true });
};

// ==================== REDIRECTS ====================
function normalizeRedirectUrl(url) {
  let u = (url || '').trim();
  if (!u) return '/';
  if (u.startsWith('http://') || u.startsWith('https://')) {
    try {
      const parsed = new URL(u);
      u = parsed.pathname + (parsed.search || '');
    } catch (e) { /* ignore */ }
  }
  if (!u.startsWith('/')) u = `/${u}`;
  const [pathPart, queryPart] = u.split('?');
  const collapsed = pathPart.replace(/\/+/g, '/');
  return queryPart ? `${collapsed}?${queryPart}` : collapsed;
}

exports.listRedirects = async (req, res) => {
  const redirects = await Redirect.find({}, { _id: 0 }).sort({ createdAt: -1 }).limit(500).lean();
  res.json(redirects);
};

exports.addRedirect = async (req, res) => {
  let { source_url = '', destination_url = '/', redirect_type = '301' } = req.body;
  source_url = source_url.trim();
  if (!source_url) return res.status(400).json({ error: 'Source URL is required' });
  source_url = normalizeRedirectUrl(source_url);
  destination_url = normalizeRedirectUrl(destination_url);
  if (!source_url) return res.status(400).json({ error: 'Invalid source URL' });
  if (source_url === destination_url) return res.status(400).json({ error: 'Source and destination cannot be the same' });

  const existing = await Redirect.findOne({ source_url }).lean();
  if (existing) return res.status(400).json({ error: 'Redirect for this URL already exists' });

  let chainDest = destination_url;
  for (let hop = 0; hop < 10; hop++) {
    const chainRedirect = await Redirect.findOne({ source_url: chainDest, is_active: true }, { _id: 0 }).lean();
    if (!chainRedirect) break;
    chainDest = chainRedirect.destination_url;
    if (chainDest === source_url) return res.status(400).json({ error: 'This would create a redirect loop' });
  }

  const doc = { id: uuidv4(), source_url, destination_url, redirect_type, is_active: true, createdAt: nowIso() };
  await Redirect.create(doc);
  res.json({ success: true, redirect: doc });
};

exports.toggleRedirect = async (req, res) => {
  const redirect = await Redirect.findOne({ id: req.params.redirectId }, { _id: 0 }).lean();
  if (redirect) {
    const newStatus = !redirect.is_active;
    await Redirect.updateOne({ id: req.params.redirectId }, { $set: { is_active: newStatus } });
  }
  res.json({ success: true });
};

exports.deleteRedirect = async (req, res) => {
  await Redirect.deleteOne({ id: req.params.redirectId });
  res.json({ success: true });
};

// ==================== BLOG (admin) ====================
// The list never sends `content`: one post with pasted base64 images was 4.5 MB, and returning it
// made this page take 5–45 s. The word count (for read time) is measured inside MongoDB instead.
exports.listBlogAdmin = async (req, res) => {
  const posts = await BlogPost.aggregate([
    { $sort: { createdAt: -1 } },
    { $limit: 500 },
    {
      $addFields: {
        words: { $size: { $split: [{ $trim: { input: { $ifNull: ['$content', ''] } } }, ' '] } },
      },
    },
    { $project: { _id: 0, content: 0 } },
  ]);
  const statusCounts = { all: posts.length, published: 0, draft: 0 };
  for (const p of posts) {
    p.status = p.status === 'published' ? 'published' : 'draft';
    statusCounts[p.status] += 1;
    p.readTime = Math.max(1, Math.round(p.words / 200));
  }
  res.json({ posts, statusCounts });
};

// POST /admin/blog/status/:postId { status: 'published' | 'draft' }
exports.setBlogStatus = async (req, res) => {
  const status = (req.body || {}).status === 'published' ? 'published' : 'draft';
  const post = await BlogPost.findOne({ id: req.params.postId }, { _id: 0, publishedAt: 1 }).lean();
  if (!post) return res.status(404).json({ error: 'Post not found' });
  const now = nowIso();
  const set = { status, updatedAt: now };
  if (status === 'published' && !post.publishedAt) set.publishedAt = now;
  await BlogPost.updateOne({ id: req.params.postId }, { $set: set });
  res.json({ success: true, status, publishedAt: set.publishedAt || post.publishedAt || '' });
};

exports.getBlogForEdit = async (req, res) => {
  const post = await BlogPost.findOne({ id: req.params.postId }, { _id: 0 }).lean();
  if (!post) return res.status(404).json({ error: 'Post not found' });
  res.json(post);
};

exports.saveBlog = async (req, res) => {
  const form = req.body || {};
  const postId = (form.post_id || '').trim();
  const isNew = !postId;

  let slug = (form.slug || '').trim().toLowerCase().replace(/\s+/g, '-');
  if (!slug) slug = generateSlug(form.title || '');

  const tags = String(form.tags || '').split(',').map((t) => t.trim()).filter(Boolean);

  let featuredImage = '';
  let existingPost = null;
  if (!isNew) {
    existingPost = await BlogPost.findOne({ id: postId }, { _id: 0 }).lean();
    featuredImage = existingPost ? existingPost.featuredImage : '';
  }
  if (req.file) {
    const result = await uploadImageToR2(req.file.buffer, req.file.originalname, 'blog');
    if (result.success) featuredImage = result.url;
  }
  if (form.featured_image_url && form.featured_image_url.trim()) featuredImage = form.featured_image_url.trim();

  const now = nowIso();
  const doc = {
    title: form.title || '', slug, content: form.content || '', excerpt: form.excerpt || '',
    category: form.category || '', tags, metaTitle: form.metaTitle || '', metaDescription: form.metaDescription || '',
    featuredImage, status: form.status || 'draft', updatedAt: now,
  };

  let finalId = postId;
  if (isNew) {
    finalId = uuidv4();
    doc.id = finalId;
    doc.createdAt = now;
    doc.publishedAt = doc.status === 'published' ? now : '';
    doc.author = 'Admin';
    doc.views = 0;
    await BlogPost.create(doc);
  } else {
    if (doc.status === 'published' && existingPost && !existingPost.publishedAt) doc.publishedAt = now;
    await BlogPost.updateOne({ id: postId }, { $set: doc });
  }

  res.json({ success: true, id: finalId });
};

exports.deleteBlog = async (req, res) => {
  await BlogPost.deleteOne({ id: req.params.postId });
  res.json({ success: true });
};

exports.uploadBlogImage = async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  if (req.file.size > 10 * 1024 * 1024) return res.status(400).json({ error: 'File too large (max 10MB)' });
  const result = await uploadImageToR2(req.file.buffer, req.file.originalname, 'blog');
  if (result.success) return res.json({ url: result.url });
  res.status(500).json({ error: result.error || 'Upload failed' });
};

exports.uploadSiteLogo = async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  if (req.file.size > 10 * 1024 * 1024) return res.status(400).json({ error: 'File too large (max 10MB)' });
  const result = await uploadImageToR2(req.file.buffer, req.file.originalname, 'site');
  if (result.success) return res.json({ url: result.url });
  res.status(500).json({ error: result.error || 'Upload failed' });
};

// ==================== SLUG MIGRATION (one-time utility, port of GET /api/admin/migrate-slugs/) ====================
exports.migrateSlugs = async (req, res) => {
  const allAreas = await Area.find({}, { _id: 0 }).lean();
  const areasMap = Object.fromEntries(allAreas.map((a) => [a.id, a]));
  const allCities = await City.find({}, { _id: 0 }).lean();
  const citiesMap = Object.fromEntries(allCities.map((c) => [c.id, c]));

  const allProps = await Property.find({}, { _id: 0 }).lean();
  let updated = 0;
  const ops = [];
  for (const p of allProps) {
    const areaDoc = areasMap[p.areaId];
    const cityDoc = citiesMap[p.cityId];
    const areaSlug = areaDoc ? areaDoc.slug : 'unknown';
    const citySlug = cityDoc ? cityDoc.slug : 'unknown';
    const newSlug = generatePropertySlug({
      propertyType: p.propertyType || 'flat', bhk: p.bhk || 0, areaSlug, citySlug,
      propertyId: p.propertyId, transactionType: p.transactionType || 'buy', societyName: p.premiseName || '',
    });
    if (newSlug !== p.slug) {
      ops.push({ updateOne: { filter: { propertyId: p.propertyId }, update: { $set: { slug: newSlug, oldSlug: p.slug } } } });
      updated++;
    }
  }
  if (ops.length) await Property.bulkWrite(ops);
  res.json({ success: true, total: allProps.length, updated });
};

// ==================== R2 status ====================
exports.r2Status = async (req, res) => {
  const { testR2Connection, getR2Stats } = require('../services/r2Storage');
  const status = await testR2Connection();
  const stats = await getR2Stats();
  res.json({ ...status, ...stats });
};
