const express = require('express');
const router = express.Router();
const Property = require('../models/Property');
const Society = require('../models/Society');
const Area = require('../models/Area');
const City = require('../models/City');
const Page = require('../models/Page');
const BlogPost = require('../models/BlogPost');
const Redirect = require('../models/Redirect');

// Paged so each sitemap file stays well under Google's 50,000-URL limit and the web's fetch
// cache limit. Sorted by _id, so new listings land on the last page and earlier pages stay put.
// ?count=1 returns { total } for the sitemap index.
const LIVE_PROPERTY = { status: 'active', isApproved: true, slug: { $nin: [null, ''] } };
router.get('/properties', async (req, res) => {
  if (req.query.count === '1') return res.json({ total: await Property.countDocuments(LIVE_PROPERTY) });
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 5000, 1), 10000);
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const rows = await Property.find(LIVE_PROPERTY, { _id: 0, slug: 1, updatedAt: 1, createdAt: 1 })
    .sort({ _id: 1 }).skip((page - 1) * limit).limit(limit).lean();
  res.json(rows.map((p) => ({ slug: p.slug, updatedAt: String(p.updatedAt || p.createdAt || '').slice(0, 10) })));
});

// Societies store only areaId/cityId, so the slugs for /city/area/society/ are joined here.
router.get('/societies', async (req, res) => {
  const [societies, areas, cities] = await Promise.all([
    Society.find({ isActive: true }, { _id: 0, slug: 1, areaId: 1, cityId: 1, updatedAt: 1, createdAt: 1 }).lean(),
    Area.find({}, { _id: 0, id: 1, slug: 1, cityId: 1 }).lean(),
    City.find({}, { _id: 0, id: 1, slug: 1 }).lean(),
  ]);
  const citySlug = new Map(cities.map((c) => [c.id, c.slug]));
  const area = new Map(areas.map((a) => [a.id, a]));
  const out = [];
  for (const s of societies) {
    const a = area.get(s.areaId);
    const c = citySlug.get(s.cityId) || (a && citySlug.get(a.cityId));
    if (s.slug && a?.slug && c) out.push({ slug: s.slug, areaSlug: a.slug, citySlug: c, updatedAt: String(s.updatedAt || s.createdAt || '').slice(0, 10) });
  }
  res.json(out);
});

router.get('/areas', async (req, res) => {
  const areas = await Area.find({ isActive: true }, { _id: 0, slug: 1, cityId: 1, updatedAt: 1 }).lean();
  const cities = await City.find({}, { _id: 0, id: 1, slug: 1 }).lean();
  const cityMap = Object.fromEntries(cities.map((c) => [c.id, c.slug]));
  res.json(areas.map((a) => ({ slug: a.slug, citySlug: cityMap[a.cityId] || '', updatedAt: a.updatedAt })));
});

router.get('/pages', async (req, res) => {
  const pages = await Page.find({}, { _id: 0, slug: 1, updated_at: 1 }).lean();
  res.json(pages);
});

router.get('/blogs', async (req, res) => {
  const posts = await BlogPost.find({ status: 'published' }, { _id: 0, slug: 1, updatedAt: 1 }).lean();
  res.json(posts.map((p) => ({ slug: p.slug, updatedAt: p.updatedAt })));
});

router.get('/redirect-lookup', async (req, res) => {
  const path = req.query.path || '';
  const redirect = await Redirect.findOne({ source_url: path, is_active: true }, { _id: 0 }).lean();
  if (!redirect) return res.status(404).json({ found: false });
  res.json({ found: true, destination: redirect.destination_url, type: redirect.redirect_type });
});

module.exports = router;
