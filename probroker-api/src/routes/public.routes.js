const express = require('express');
const router = express.Router();
const pub = require('../controllers/publicController');
const auth = require('../controllers/authController');
const ads = require('../controllers/adsController');
const subs = require('../controllers/subscriptionController');

router.get('/ads', ads.publicAds);
router.post('/ads/:adId/click', ads.countAdClick);

router.get('/subscription/plans', subs.publicPlans);
router.post('/subscription/promo', subs.checkPromo);
router.get('/subscription/coupons', subs.publicCoupons);
router.get('/subscription/exit-offer', subs.exitOffer);
router.get('/subscription/spin-offer', subs.spinOffer);
router.post('/subscription/spin', subs.spin);

router.get('/cities', pub.listCities);
router.get('/site-settings', pub.getSiteSettings);
router.get('/cities/:slug', pub.getCityBySlug);

router.get('/areas', pub.listAreas);
router.get('/areas/:slug', pub.getAreaBySlug);

router.get('/societies', pub.listSocieties);
router.get('/societies/:slug', pub.getSocietyBySlug);

router.get('/properties/latest', pub.latestProperties);
router.get('/properties/similar', pub.similarProperties);
router.get('/properties', pub.listProperties);
router.get('/properties/:slug', pub.getPropertyBySlug);
router.post('/properties/saved', pub.savedProperties);
router.post('/properties', pub.createProperty);
// Owner edits go through the same field whitelist as POST /my-properties/:propertyId/edit.
router.patch('/properties/:id', (req, res, next) => Promise.resolve(auth.editMyProperty(req, res)).catch(next));
router.delete('/properties/:id', pub.deleteProperty);

router.post('/inquiries', pub.createInquiry);
router.post('/requirements', pub.createRequirement);

router.get('/search', pub.search);
router.get('/search-suggestions', pub.searchSuggestions);
router.get('/stats/:citySlug', pub.cityStats);

router.get('/blog', pub.listBlogPosts);
router.get('/blog/latest', pub.latestBlogPosts);
router.get('/blog/:slug', pub.getBlogPostBySlug);

router.get('/societies-featured/popular', pub.popularSocieties);
router.get('/societies-featured/top', pub.topSocieties);
router.get('/areas-featured/top', pub.topAreas);

module.exports = router;
