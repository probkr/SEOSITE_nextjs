const express = require('express');
const multer = require('multer');
const router = express.Router();
const auth = require('../controllers/authController');
const webAuth = require('../controllers/webAuthController');
const pub = require('../controllers/publicController');
const contact = require('../controllers/contactController');
const subs = require('../controllers/subscriptionController');
const { requireAdmin } = require('../middleware/adminAuth');
const { requireUser } = require('../middleware/userAuth');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

// Express 4 doesn't forward rejected promises to the error handler -- route them there explicitly.
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

router.post('/otp/send', wrap(auth.otpSend));
router.post('/otp/verify', wrap(auth.otpVerify));
router.get('/auth/me', wrap(auth.me));
router.post('/auth/logout', auth.logout);

// WebUser accounts (/auth/signup and /auth/login pages on the site)
router.post('/auth/signup/send-otp', wrap(webAuth.signupSendOtp));
router.post('/auth/signup/verify', wrap(webAuth.signupVerify));
router.post('/auth/login/send-otp', wrap(webAuth.loginSendOtp));
router.post('/auth/login/verify', wrap(webAuth.loginVerify));
router.post('/auth/profile', requireUser, wrap(webAuth.updateProfile));

// "Get Contact" on a property page: spends one credit from the user's PaidUsers wallet
router.post('/properties/contact', requireUser, wrap(contact.getContact));
router.get('/my-contacts', requireUser, wrap(contact.myContacts));

// /plans/checkout: Razorpay order for the chosen plan, then signature check that adds the credits
router.post('/subscription/order', requireUser, wrap(subs.createOrder));
router.post('/subscription/verify', requireUser, wrap(subs.verifyPayment));
router.get('/my-subscription', requireUser, wrap(subs.mySubscription));

router.post('/admin/login/send-otp', wrap(auth.adminSendOtp));
router.post('/admin/login/verify', wrap(auth.adminVerifyOtp));
router.get('/admin/me', requireAdmin, auth.adminMe);
router.post('/admin/logout', auth.adminLogout);

router.get('/my-properties', wrap(auth.myProperties));
router.get('/my-properties/:propertyId', wrap(auth.getMyProperty));
router.get('/my-inquiries', auth.myInquiries);
router.get('/my-requirements', wrap(auth.myRequirements));
router.post('/my-requirements/:id/edit', wrap(auth.editMyRequirement));
router.post('/my-requirements/:id/delete', wrap(auth.deleteMyRequirement));
router.post('/my-properties/:propertyId/status', wrap(auth.updateMyPropertyStatus));
router.post('/my-properties/:propertyId/delete', wrap(auth.deleteMyProperty));
router.post('/my-properties/:propertyId/edit', wrap(auth.editMyProperty));
router.post('/my-properties/:propertyId/photos', upload.array('images', 10), wrap(auth.addMyPropertyPhotos));
router.post('/my-properties/:propertyId/photos/remove', wrap(auth.removeMyPropertyPhoto));

router.post('/save-partial-property', auth.savePartialProperty);
router.post('/upload-property-photo', upload.single('file'), auth.uploadPropertyPhoto);

// save-first-then-photos submission that also accepts multipart photos[] uploads
router.post('/post-property', upload.array('photos'), pub.createProperty);

module.exports = router;
