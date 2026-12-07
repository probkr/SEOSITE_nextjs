const { v4: uuidv4 } = require('uuid');
const SubscriptionPlan = require('../models/SubscriptionPlan');
const SubscriptionFeature = require('../models/SubscriptionFeature');
const PlanPricing = require('../models/PlanPricing');
const PromoCode = require('../models/PromoCode');
const SubscriptionOrder = require('../models/SubscriptionOrder');
const PaidUser = require('../models/PaidUser');
const WebUser = require('../models/WebUser');
const Property = require('../models/Property');
const City = require('../models/City');
const Requirement = require('../models/Requirement');
const { ensureWallet, creditBalance, planCredits } = require('../services/creditService');
const Subscription = require('../models/Subscription');
const razorpay = require('../services/razorpay');
const Setting = require('../models/Setting');
const OfferPopup = require('../models/OfferPopup');

// Subscription plans, their features, prices and promo codes. Everything is pan-India (no city
// limits) and month-wise (every price is for a number of months).
// Admin: /admin/subscription (tabs Plans, Features, Pricing, Promo Codes).
// Site: /plans lists the plans; "Continue" opens a checkout panel (plan, coupon, total) and pays
// through Razorpay. A paid order adds the plan's contact credits to the user's PaidUser wallet.

const nowIso = () => new Date().toISOString();
const CODE_RE = /^[A-Z0-9_-]{2,30}$/;
const MAX_MONTHS = 60;

const str = (v, max) => String(v ?? '').trim().slice(0, max);
const idList = (v) => [...new Set((Array.isArray(v) ? v : []).map((s) => String(s).trim()).filter((s) => s && s.length <= 64))];
const int = (v, min, max) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
};
const upperCode = (v) => String(v || '').trim().toUpperCase().replace(/\s+/g, '_');

const durationLabel = (p) => {
  const n = p.duration_value;
  const unit = p.duration_unit === 'days' ? 'day' : 'month';
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
};
const discounted = (price, percent) => Math.max(0, Math.round(price * (100 - percent) / 100));

// ---------- cleaners: each returns { doc } or { error } ----------

async function cleanFeature(body) {
  const title = str(body.title, 80);
  if (!title) return { error: 'Feature name is required' };
  const raw = Array.isArray(body.points) ? body.points : String(body.points || '').split('\n');
  const points = raw.map((p) => str(p, 200)).filter(Boolean).slice(0, 10);
  return {
    doc: {
      title,
      points,
      sort_order: int(body.sort_order, -999, 999) ?? 0,
      is_active: body.is_active !== false,
    },
  };
}

async function cleanPlan(body) {
  const name = str(body.name, 60);
  if (!name) return { error: 'Plan name is required' };
  const code = upperCode(body.code);
  if (!CODE_RE.test(code)) return { error: 'Code must be 2-30 letters, numbers, _ or - (e.g. CONNECT_PLUS)' };
  const taken = await SubscriptionPlan.findOne({ code, id: { $ne: String(body.id || '') } }, { _id: 1 }).lean();
  if (taken) return { error: `Another plan already uses the code ${code}` };

  const features = await SubscriptionFeature.find({ id: { $in: idList(body.features) } }, { _id: 0, id: 1 }).lean();
  const featureIds = new Set(features.map((f) => f.id));
  return {
    doc: {
      name,
      code,
      tagline: str(body.tagline, 120),
      cities: [], // pan-India; clears any cities saved before
      // Keep the order the admin picked them in.
      features: idList(body.features).filter((id) => featureIds.has(id)),
      is_popular: body.is_popular === true,
      sort_order: int(body.sort_order, -999, 999) ?? 0,
      is_active: body.is_active !== false,
    },
  };
}

async function cleanPricing(body) {
  const planId = str(body.planId, 64);
  if (!planId || !(await SubscriptionPlan.exists({ id: planId }))) return { error: 'Choose a plan' };
  const duration_value = int(body.duration_value, 1, MAX_MONTHS);
  if (duration_value === null) return { error: `Months must be a whole number from 1 to ${MAX_MONTHS}` };
  const duration_unit = 'months'; // prices are month-wise only (an older "days" price becomes months when edited)
  const price = int(body.price, 0, 10000000);
  if (price === null) return { error: 'Enter a valid price' };
  const mrp = body.mrp === '' || body.mrp === undefined || body.mrp === null ? 0 : int(body.mrp, 0, 10000000);
  if (mrp === null) return { error: 'Enter a valid original price, or leave it empty' };
  if (mrp && mrp <= price) return { error: 'Original price must be more than the price (or leave it empty)' };
  const credits = int(body.credits, 0, 100000);
  if (credits === null) return { error: 'Enter how many contact credits this gives' };

  const clash = await PlanPricing.findOne({
    planId, duration_value, duration_unit, id: { $ne: String(body.id || '') },
  }, { _id: 1 }).lean();
  if (clash) return { error: 'This plan already has a price for that many months. Edit that one instead.' };

  return { doc: { planId, duration_value, duration_unit, price, mrp, credits, is_active: body.is_active !== false } };
}

async function cleanPromo(body) {
  const code = upperCode(body.code);
  if (!CODE_RE.test(code)) return { error: 'Promo code must be 2-30 letters, numbers, _ or - (e.g. WELCOME20)' };
  const taken = await PromoCode.findOne({ code, id: { $ne: String(body.id || '') } }, { _id: 1 }).lean();
  if (taken) return { error: `Promo code ${code} already exists` };
  const discount_percent = int(body.discount_percent, 1, 100);
  if (discount_percent === null) return { error: 'Discount must be between 1 and 100 %' };

  const plans = await SubscriptionPlan.find({ id: { $in: idList(body.plans) } }, { _id: 0, id: 1 }).lean();
  return {
    doc: {
      code,
      discount_percent,
      plans: plans.map((p) => p.id),
      cities: [], // pan-India; clears any cities saved before
      show_in_list: body.show_in_list === true,
      is_active: body.is_active !== false,
    },
  };
}

const OFFER_THEMES = ['berry', 'sunset', 'ocean', 'emerald'];
const OFFER_DEFAULTS = {
  on_back: true,
  on_payment_close: true,
  timer_seconds: 60,
  heading: 'A special price for you',
  badge: 'Extra',
  subheading: 'Unlock an extra discount before the timer runs out',
  claim_text: 'Unlock & Pay',
  decline_text: 'Maybe later',
  theme: 'berry',
};

const SPIN_PLACES = ['plans_back', 'checkout_back', 'payment_close'];
const SPIN_DEFAULTS = {
  heading: 'Spin & Win',
  subheading: 'Win an instant discount on AllFlats plans',
  claim_text: 'Spin now',
  points: ['Unlock savings', 'Contact owners directly'],
  repeat_days: 7,
};

async function cleanOffer(body) {
  const text = (v, max, fallback) => str(v, max) || fallback;
  const theme = OFFER_THEMES.includes(body.theme) ? body.theme : OFFER_DEFAULTS.theme;
  const is_active = body.is_active !== false;

  if (body.type === 'spin') {
    const rows = (Array.isArray(body.slots) ? body.slots : [])
      .map((r) => ({ promoId: str(r?.promoId, 64), weight: int(r?.weight, 0, 1000) ?? 0 }))
      .filter((r) => r.promoId);
    const found = await PromoCode.find({ id: { $in: rows.map((r) => r.promoId) } }, { _id: 0, id: 1 }).lean();
    const ok = new Set(found.map((p) => p.id));
    const slots = rows.filter((r) => ok.has(r.promoId)).slice(0, 6);
    if (slots.length < 2) return { error: 'Add at least 2 spin options, each with a coupon' };
    if (!slots.some((r) => r.weight > 0)) return { error: 'Give at least one option a chance above 0' };
    const raw = Array.isArray(body.points) ? body.points : String(body.points || '').split('\n');
    const heading = text(body.heading, 40, SPIN_DEFAULTS.heading);
    const show_on = [...new Set((Array.isArray(body.show_on) ? body.show_on : []).filter((v) => SPIN_PLACES.includes(v)))];
    if (!show_on.length) return { error: 'Pick at least one place to show the spin' };
    return {
      doc: {
        type: 'spin',
        name: text(body.name, 60, heading),
        slots,
        points: raw.map((p) => str(p, 60)).filter(Boolean).slice(0, 4),
        repeat_days: int(body.repeat_days, 0, 90) ?? SPIN_DEFAULTS.repeat_days, // 0 = every visit
        show_on,
        heading,
        subheading: text(body.subheading, 80, SPIN_DEFAULTS.subheading),
        claim_text: text(body.claim_text, 30, SPIN_DEFAULTS.claim_text),
        theme,
        is_active,
      },
    };
  }

  const promoId = str(body.promoId, 64);
  if (!promoId || !(await PromoCode.exists({ id: promoId }))) return { error: 'Choose the coupon the popup gives' };
  const on_back = body.on_back !== false;
  const on_payment_close = body.on_payment_close !== false;
  if (!on_back && !on_payment_close) return { error: 'Pick at least one moment to show the popup' };
  const heading = text(body.heading, 40, OFFER_DEFAULTS.heading);
  return {
    doc: {
      type: 'timer',
      name: text(body.name, 60, heading),
      promoId,
      on_back,
      on_payment_close,
      timer_seconds: int(body.timer_seconds, 10, 300) ?? OFFER_DEFAULTS.timer_seconds,
      heading,
      badge: str(body.badge, 12),
      subheading: text(body.subheading, 80, OFFER_DEFAULTS.subheading),
      claim_text: text(body.claim_text, 30, OFFER_DEFAULTS.claim_text),
      decline_text: text(body.decline_text, 50, OFFER_DEFAULTS.decline_text),
      theme,
      is_active,
    },
  };
}

// One-time move: the single popup that was saved under settings key "offer_popup" becomes the
// first Offer Popup card, so nothing set up before is lost.
async function migrateOfferSetting() {
  const old = await Setting.findOne({ key: 'offer_popup' }, { _id: 0 }).lean();
  if (!old) return;
  if (old.promoId && !(await OfferPopup.exists({}))) {
    const { doc } = await cleanOffer({ ...old, name: old.heading || 'Offer popup', is_active: old.enabled === true });
    if (doc) await OfferPopup.create({ id: uuidv4(), ...doc, createdAt: nowIso(), updatedAt: nowIso() });
  }
  await Setting.deleteOne({ key: 'offer_popup' });
}

const KINDS = {
  features: { Model: SubscriptionFeature, clean: cleanFeature, label: 'Feature' },
  plans: { Model: SubscriptionPlan, clean: cleanPlan, label: 'Plan' },
  pricing: { Model: PlanPricing, clean: cleanPricing, label: 'Price' },
  promos: { Model: PromoCode, clean: cleanPromo, label: 'Promo code' },
  offers: { Model: OfferPopup, clean: cleanOffer, label: 'Offer popup' },
};

function kindOf(req, res) {
  const kind = KINDS[req.params.kind];
  if (!kind) res.status(404).json({ error: 'Unknown section' });
  return kind;
}

// ==================== ADMIN ====================

// GET /admin/subscription -> everything the four tabs need, in one call.
exports.overview = async (req, res) => {
  await migrateOfferSetting();
  const [plans, features, pricing, promos, offers] = await Promise.all([
    SubscriptionPlan.find({}, { _id: 0 }).sort({ sort_order: 1, createdAt: 1 }).lean(),
    SubscriptionFeature.find({}, { _id: 0 }).sort({ sort_order: 1, createdAt: 1 }).lean(),
    PlanPricing.find({}, { _id: 0 }).sort({ duration_unit: 1, duration_value: 1, price: 1 }).lean(),
    PromoCode.find({}, { _id: 0 }).sort({ createdAt: -1 }).lean(),
    OfferPopup.find({}, { _id: 0 }).sort({ is_active: -1, createdAt: -1 }).lean(),
  ]);
  res.json({ plans, features, pricing, promos, offers });
};

// POST /admin/subscription/:kind/save -> creates, or updates when body.id is set.
exports.save = async (req, res) => {
  const kind = kindOf(req, res);
  if (!kind) return;
  const body = req.body || {};
  const { doc, error } = await kind.clean(body);
  if (error) return res.status(400).json({ error });

  const id = body.id ? String(body.id) : '';
  if (id) {
    const result = await kind.Model.updateOne({ id }, { $set: { ...doc, updatedAt: nowIso() } });
    if (!result.matchedCount) return res.status(404).json({ error: `${kind.label} not found` });
    return res.json({ success: true, item: { id, ...doc } });
  }
  const item = { id: uuidv4(), ...doc, createdAt: nowIso(), updatedAt: nowIso() };
  await kind.Model.create(item);
  res.json({ success: true, item });
};

// POST /admin/subscription/:kind/:id/toggle -> Active <-> Inactive.
exports.toggle = async (req, res) => {
  const kind = kindOf(req, res);
  if (!kind) return;
  const item = await kind.Model.findOne({ id: req.params.id }, { _id: 0, is_active: 1 }).lean();
  if (!item) return res.status(404).json({ error: `${kind.label} not found` });
  await kind.Model.updateOne({ id: req.params.id }, { $set: { is_active: !item.is_active, updatedAt: nowIso() } });
  res.json({ success: true, is_active: !item.is_active });
};

// POST /admin/subscription/:kind/:id/delete -> also removes what pointed at it.
exports.remove = async (req, res) => {
  const kind = kindOf(req, res);
  if (!kind) return;
  const { id } = req.params;
  await kind.Model.deleteOne({ id });
  if (req.params.kind === 'features') {
    await SubscriptionPlan.updateMany({ features: id }, { $pull: { features: id } });
  } else if (req.params.kind === 'plans') {
    await Promise.all([
      PlanPricing.deleteMany({ planId: id }),
      PromoCode.updateMany({ plans: id }, { $pull: { plans: id } }),
    ]);
  }
  res.json({ success: true });
};

// ==================== PUBLIC ====================

// GET /subscription/plans -> every active plan (pan-India) with its active features and its
// month-wise prices. Older prices saved in days are left out.
exports.publicPlans = async (req, res) => {
  const [plans, features, pricing] = await Promise.all([
    SubscriptionPlan.find({ is_active: true }, { _id: 0, createdAt: 0, updatedAt: 0 }).sort({ sort_order: 1, createdAt: 1 }).lean(),
    SubscriptionFeature.find({ is_active: true }, { _id: 0, id: 1, title: 1, points: 1 }).lean(),
    PlanPricing.find({ is_active: true }, { _id: 0, createdAt: 0, updatedAt: 0, is_active: 0 }).lean(),
  ]);
  const featureById = new Map(features.map((f) => [f.id, f]));

  const data = plans
    .map((p) => ({
      id: p.id,
      name: p.name,
      code: p.code,
      tagline: p.tagline,
      is_popular: p.is_popular,
      features: p.features.map((id) => featureById.get(id)).filter(Boolean),
      pricing: pricing
        .filter((pr) => pr.planId === p.id && pr.duration_unit !== 'days')
        .map((pr) => ({ ...pr, label: durationLabel(pr) }))
        .sort((a, b) => a.price - b.price),
    }))
    .filter((p) => p.pricing.length);

  res.set('Cache-Control', 'public, max-age=60');
  res.json({ data });
};

// Finds an active promo that works on planId (any plan when planId is empty).
// Returns { promo } or { error }.
async function findPromo(codeRaw, planId) {
  const code = upperCode(codeRaw);
  if (!CODE_RE.test(code)) return { error: 'Enter a valid promo code' };
  const promo = await PromoCode.findOne({ code, is_active: true }, { _id: 0 }).lean();
  if (!promo) return { error: 'This promo code is not valid or has expired' };
  if (planId && promo.plans.length && !promo.plans.includes(planId)) return { error: 'This promo code does not work on this plan' };
  return { promo };
}

// POST /subscription/promo { code, planId? } -> { code, discount_percent, plans }
// plans: the plan ids it works on; empty = every plan. /subscription/order checks the code again.
exports.checkPromo = async (req, res) => {
  const { code, planId } = req.body || {};
  const { promo, error } = await findPromo(code, typeof planId === 'string' && planId ? planId : null);
  if (error) return res.status(400).json({ error });
  res.json({ success: true, code: promo.code, discount_percent: promo.discount_percent, plans: promo.plans });
};

const planMatch = (planId) => (planId ? [{ plans: { $size: 0 } }, { plans: planId }] : [{}]);

// GET /subscription/coupons?planId= -> the active coupons the admin chose to list under
// "View all coupons" for that plan, biggest first. Other codes work only when typed.
exports.publicCoupons = async (req, res) => {
  const planId = typeof req.query.planId === 'string' ? req.query.planId.slice(0, 64) : '';
  const promos = await PromoCode.find({ is_active: true, show_in_list: true, $or: planMatch(planId) }, { _id: 0, code: 1, discount_percent: 1 })
    .sort({ discount_percent: -1, createdAt: -1 }).limit(20).lean();
  res.set('Cache-Control', 'no-store');
  res.json({ data: promos });
};

// GET /subscription/exit-offer?planId= -> { data: { code, discount_percent, ...popup texts } | null }
// Picks, among active Offer Popups whose coupon is active and works on this plan, the one with the
// biggest discount (newest first on a tie). null when none fits.
exports.exitOffer = async (req, res) => {
  const planId = typeof req.query.planId === 'string' ? req.query.planId.slice(0, 64) : '';
  res.set('Cache-Control', 'no-store');
  await migrateOfferSetting();
  const offers = await OfferPopup.find({ is_active: true, type: { $ne: 'spin' } }, { _id: 0, createdAt: 0, updatedAt: 0, is_active: 0, slots: 0, points: 0, repeat_days: 0 }).sort({ createdAt: -1 }).lean();
  if (!offers.length) return res.json({ data: null });
  const promos = await PromoCode.find({ id: { $in: offers.map((o) => o.promoId) }, is_active: true, $or: planMatch(planId) }, { _id: 0, id: 1, code: 1, discount_percent: 1 }).lean();
  const byId = new Map(promos.map((p) => [p.id, p]));
  let best = null;
  for (const o of offers) {
    const p = byId.get(o.promoId);
    if (p && (!best || p.discount_percent > best.discount_percent)) best = { ...o, code: p.code, discount_percent: p.discount_percent };
  }
  if (!best) return res.json({ data: null });
  const { id, name, promoId, type, ...display } = best;
  res.json({ data: display });
};

// The newest active spin popup with at least 2 usable options (active coupon), or null.
async function activeSpin() {
  const offer = await OfferPopup.findOne({ is_active: true, type: 'spin' }, { _id: 0 }).sort({ createdAt: -1 }).lean();
  if (!offer) return null;
  const promos = await PromoCode.find({ id: { $in: offer.slots.map((s) => s.promoId) }, is_active: true }, { _id: 0, id: 1, code: 1, discount_percent: 1 }).lean();
  const byId = new Map(promos.map((p) => [p.id, p]));
  const slots = offer.slots.map((s) => ({ ...s, promo: byId.get(s.promoId) })).filter((s) => s.promo);
  if (slots.length < 2 || !slots.some((s) => s.weight > 0)) return null;
  return { offer, slots };
}

// GET /subscription/spin-offer -> { data: { id, heading, ..., options: [percent, ...] } | null }
// The codes are not sent: the browser only learns the one it wins from /subscription/spin.
exports.spinOffer = async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const spin = await activeSpin();
  if (!spin) return res.json({ data: null });
  const { offer, slots } = spin;
  res.json({
    data: {
      id: offer.id,
      heading: offer.heading,
      subheading: offer.subheading,
      claim_text: offer.claim_text,
      points: offer.points,
      repeat_days: offer.repeat_days,
      // Older spin popups saved no places: plans page + Review & Pay.
      show_on: offer.show_on?.length ? offer.show_on : ['plans_back', 'checkout_back'],
      theme: offer.theme,
      options: slots.map((s) => s.promo.discount_percent),
    },
  });
};

// POST /subscription/spin { id } -> { index, code, discount_percent }
// The server picks the prize by the admin's chances, so the page can't choose its own result.
exports.spin = async (req, res) => {
  const spin = await activeSpin();
  if (!spin || spin.offer.id !== String(req.body?.id || '')) return res.status(404).json({ error: 'This offer has ended' });
  const total = spin.slots.reduce((n, s) => n + Math.max(0, s.weight), 0);
  let roll = Math.random() * total;
  let index = spin.slots.findIndex((s) => (roll -= Math.max(0, s.weight)) < 0);
  if (index < 0) index = spin.slots.length - 1;
  const { promo } = spin.slots[index];
  res.json({ index, code: promo.code, discount_percent: promo.discount_percent });
};

// ---------- checkout (Razorpay) ----------

function addMonths(date, months) {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d.toISOString();
}

// Works out what the user pays for this price + promo. Returns { plan, pricing, promo, amount }
// or { error, status }.
async function quote(pricingId, promoCode) {
  if (typeof pricingId !== 'string' || !pricingId) return { error: 'Choose a plan', status: 400 };
  const pricing = await PlanPricing.findOne({ id: pricingId, is_active: true }, { _id: 0 }).lean();
  const plan = pricing && pricing.duration_unit !== 'days'
    && await SubscriptionPlan.findOne({ id: pricing.planId, is_active: true }, { _id: 0 }).lean();
  if (!plan) return { error: 'This plan is no longer available. Please refresh the page.', status: 404 };

  let promo = null;
  if (promoCode) {
    const found = await findPromo(promoCode, plan.id);
    if (found.error) return { error: found.error, status: 400 };
    promo = found.promo;
  }
  const amount = promo ? discounted(pricing.price, promo.discount_percent) : pricing.price;
  return { plan, pricing, promo, amount };
}

// Makes the Subscription for a paid order: starts now, ends `months` later, with the plan's
// contacts and a copy of its feature names. orderId is unique, so it can only be made once.
async function createSubscription(order, now) {
  const plan = await SubscriptionPlan.findOne({ id: order.planId }, { _id: 0, features: 1 }).lean();
  const feats = plan?.features?.length
    ? await SubscriptionFeature.find({ id: { $in: plan.features } }, { _id: 0, id: 1, title: 1 }).lean()
    : [];
  const titleById = new Map(feats.map((f) => [f.id, f.title]));
  const doc = {
    id: uuidv4(),
    orderId: order.id,
    userId: order.userId,
    phone: order.phone,
    name: order.name,
    planId: order.planId,
    planName: order.planName,
    planCode: order.planCode,
    months: order.months,
    features: (plan?.features || []).map((id) => titleById.get(id)).filter(Boolean),
    credits: order.credits,
    credits_left: order.credits,
    credits_used: 0,
    amount: order.amount,
    price: order.price,
    promoCode: order.promoCode,
    promoPercent: order.promoPercent,
    razorpayPaymentId: order.razorpayPaymentId || '',
    start_at: now.toISOString(),
    expires_at: addMonths(now, order.months),
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
  try {
    await Subscription.create(doc);
  } catch (e) {
    if (e.code !== 11000) throw e; // already made by a parallel call (Checkout + webhook)
  }
  return doc;
}

// Marks the order paid and starts its Subscription, exactly once: only the call that moves the
// order out of "created" does it, so the Checkout callback and the webhook can both run.
async function activate(orderId, paymentId) {
  const now = new Date();
  const order = await SubscriptionOrder.findOneAndUpdate(
    { id: orderId, status: 'created' },
    { $set: { status: 'paid', razorpayPaymentId: paymentId || '', paidAt: now.toISOString(), updatedAt: now.toISOString() } },
    { new: true, projection: { _id: 0 } },
  ).lean();
  if (!order) {
    const existing = await SubscriptionOrder.findOne({ id: orderId }, { _id: 0 }).lean();
    const wallet = existing && await PaidUser.findOne({ phone: existing.phone }, { _id: 0 }).lean();
    return { order: existing, freeCredits: wallet ? await creditBalance(wallet) : undefined, already: true };
  }
  const sub = await createSubscription(order, now);
  await SubscriptionOrder.updateOne({ id: order.id }, { $set: { validTill: sub.expires_at } });
  const wallet = await ensureWallet({ userId: order.userId, phone: order.phone, name: order.name });
  return { order: { ...order, validTill: sub.expires_at }, freeCredits: await creditBalance(wallet), already: false };
}

const paidReply = ({ order, freeCredits }) => ({
  success: true,
  status: 'paid',
  plan: order.planName,
  months: order.months,
  credits: order.credits,
  amount: order.amount,
  // For the "Payment successful" popup on the site: plan price, coupon, payment ID and dates.
  price: order.price,
  promoCode: order.promoCode || '',
  promoPercent: order.promoPercent || 0,
  paymentId: order.razorpayPaymentId || '',
  orderId: order.id,
  startAt: order.paidAt,
  validTill: order.validTill,
  freeCredits,
});

// ---------- subscriptions: status, the user's own plan, Admin > Paid Users ----------

const DAY_MS = 24 * 60 * 60 * 1000;
// Adds status ('active' | 'expired') and days_left, worked out from the dates.
function withStatus(sub, now = Date.now()) {
  const left = new Date(sub.expires_at).getTime() - now;
  return { ...sub, status: left > 0 ? 'active' : 'expired', days_left: left > 0 ? Math.ceil(left / DAY_MS) : 0 };
}

// Paid orders from before subscriptions existed get one, marked legacy. Their contacts were already
// added to the free coins back then, so the legacy one carries none (no double contacts).
async function backfillSubscriptions() {
  const done = await Subscription.distinct('orderId');
  const orders = await SubscriptionOrder.find({ status: 'paid', id: { $nin: done } }, { _id: 0 }).limit(500).lean();
  for (const o of orders) {
    const start = new Date(o.paidAt || o.createdAt || Date.now());
    try {
      await Subscription.create({
        id: uuidv4(), orderId: o.id, userId: o.userId, phone: o.phone, name: o.name,
        planId: o.planId, planName: o.planName, planCode: o.planCode, months: o.months, features: [],
        credits: o.credits, credits_left: 0, credits_used: 0, amount: o.amount, price: o.price,
        promoCode: o.promoCode, promoPercent: o.promoPercent, razorpayPaymentId: o.razorpayPaymentId || '',
        start_at: start.toISOString(), expires_at: o.validTill || addMonths(start, o.months),
        legacy: true, createdAt: nowIso(), updatedAt: nowIso(),
      });
    } catch (e) {
      if (e.code !== 11000) throw e;
    }
  }
}

// GET /my-subscription (logged in) -> the user's plans (active first) and their contact balance.
exports.mySubscription = async (req, res) => {
  const { phone } = req.user;
  const [subs, wallet] = await Promise.all([
    Subscription.find({ phone }, { _id: 0, userId: 0, razorpayPaymentId: 0 }).sort({ expires_at: -1 }).limit(50).lean(),
    ensureWallet(req.user),
  ]);
  const list = subs.map((x) => withStatus(x));
  const plan = await planCredits(phone);
  res.json({
    active: list.filter((x) => x.status === 'active'),
    history: list.filter((x) => x.status === 'expired'),
    credits: { free: wallet.freeCredits || 0, plan, total: (wallet.freeCredits || 0) + plan },
  });
};

const esc = (v) => String(v).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ---------- Admin > Paid Users: one row per paying user (by phone) ----------
// A user's stage comes from the end date of their latest plan:
//   active    plan running, more than EXPIRING_DAYS left
//   expiring  plan running, EXPIRING_DAYS or fewer left ("upcoming expiry")
//   grace     no running plan, ended GRACE_DAYS or fewer ago (time to win them back)
//   expired   ended GRACE_DAYS..CHURN_DAYS ago
//   churned   ended more than CHURN_DAYS ago without buying again
const EXPIRING_DAYS = 7;
const GRACE_DAYS = 7;
const CHURN_DAYS = 30;
const STAGES = ['active', 'expiring', 'grace', 'expired', 'churned'];

function stageOf(expiresAt, now) {
  const left = (new Date(expiresAt).getTime() - now) / DAY_MS;
  if (left > EXPIRING_DAYS) return 'active';
  if (left > 0) return 'expiring';
  if (left > -GRACE_DAYS) return 'grace';
  if (left > -CHURN_DAYS) return 'expired';
  return 'churned';
}

// A paying user's city. Accounts store none, so it is read from what they did: the city most of
// the properties they unlocked contacts for are in, else the city of their latest requirement.
// Returns Map(phone -> city name); users with neither are left out ("Unknown").
async function userCities(phones) {
  const out = new Map();
  if (!phones.length) return out;
  const [wallets, cities] = await Promise.all([
    PaidUser.find({ phone: { $in: phones } }, { _id: 0, phone: 1, 'unlockedProperties.propertyId': 1 }).lean(),
    City.find({}, { _id: 0, id: 1, name: 1 }).lean(),
  ]);
  const cityName = Object.fromEntries(cities.map((c) => [c.id, c.name]));
  const ids = [...new Set(wallets.flatMap((w) => (w.unlockedProperties || []).map((u) => u.propertyId)))];
  const props = ids.length ? await Property.find({ propertyId: { $in: ids } }, { _id: 0, propertyId: 1, cityId: 1 }).lean() : [];
  const propCity = Object.fromEntries(props.map((p) => [p.propertyId, cityName[p.cityId]]));
  for (const w of wallets) {
    const tally = {};
    for (const u of w.unlockedProperties || []) {
      const c = propCity[u.propertyId];
      if (c) tally[c] = (tally[c] || 0) + 1;
    }
    const top = Object.entries(tally).sort((a, b) => b[1] - a[1])[0];
    if (top) out.set(w.phone, top[0]);
  }
  const rest = phones.filter((p) => !out.has(p));
  if (rest.length) {
    const reqs = await Requirement.find({ phone: { $in: rest }, city: { $gt: '' } }, { _id: 0, phone: 1, city: 1, createdAt: 1 }).sort({ createdAt: -1 }).lean();
    for (const r of reqs) {
      if (!out.has(r.phone)) out.set(r.phone, cityName[r.city] || r.city.charAt(0).toUpperCase() + r.city.slice(1));
    }
  }
  return out;
}

const dayStart = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d || '') ? `${d}T00:00:00.000Z` : '');
const dayEnd = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d || '') ? `${d}T23:59:59.999Z` : '');

// GET /admin/paid-users?stage=&q=&plan=&created_from=&created_to=&expires_from=&expires_to=&sort=&page=
// created_* filter on the user's first purchase, expires_* on their latest plan's end date.
// sort: recent (latest purchase) | expiring (soonest end first) | spent | oldest.
exports.paidUsers = async (req, res) => {
  await backfillSubscriptions();
  const now = Date.now();
  const perPage = 25;
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const stage = STAGES.includes(req.query.stage) ? req.query.stage : '';
  const q = str(req.query.q, 60).toLowerCase();
  const plan = str(req.query.plan, 64);
  const cFrom = dayStart(req.query.created_from); const cTo = dayEnd(req.query.created_to);
  const eFrom = dayStart(req.query.expires_from); const eTo = dayEnd(req.query.expires_to);

  // Every user with their purchases summed up (a few thousand at most, so filtered in memory).
  const grouped = await Subscription.aggregate([
    { $sort: { start_at: -1 } },
    {
      $group: {
        _id: '$phone',
        name: { $first: '$name' },
        userId: { $first: '$userId' },
        plans: { $sum: 1 },
        months: { $sum: '$months' },
        spent: { $sum: '$amount' },
        firstPurchase: { $min: '$start_at' },
        lastPurchase: { $max: '$start_at' },
        expiresAt: { $max: '$expires_at' },
        planList: { $addToSet: { id: '$planId', name: '$planName' } },
        latestPlan: { $first: '$planName' },
        creditsLeft: { $sum: { $cond: [{ $gt: ['$expires_at', new Date(now).toISOString()] }, '$credits_left', 0] } },
      },
    },
  ]);

  const cityMap = await userCities(grouped.map((g) => g._id));
  const city = str(req.query.city, 60);
  const counts = { all: grouped.length, active: 0, expiring: 0, grace: 0, expired: 0, churned: 0 };
  const plansSeen = new Map();
  let rows = grouped.map((g) => {
    const s = stageOf(g.expiresAt, now);
    counts[s] += 1;
    g.planList.forEach((p) => plansSeen.set(p.id, p.name));
    return {
      phone: g._id, name: g.name || '', userId: g.userId || '', plans: g.plans, months: g.months, spent: g.spent,
      firstPurchase: g.firstPurchase, lastPurchase: g.lastPurchase, expiresAt: g.expiresAt, latestPlan: g.latestPlan,
      planIds: g.planList.map((p) => p.id), creditsLeft: g.creditsLeft, stage: s, city: cityMap.get(g._id) || '',
      daysLeft: Math.ceil((new Date(g.expiresAt).getTime() - now) / DAY_MS),
    };
  });

  rows = rows.filter((r) => (!stage || r.stage === stage)
    && (!plan || r.planIds.includes(plan))
    && (!city || (city === 'unknown' ? !r.city : r.city === city))
    && (!q || `${r.name} ${r.phone} ${r.latestPlan}`.toLowerCase().includes(q))
    && (!cFrom || r.firstPurchase >= cFrom) && (!cTo || r.firstPurchase <= cTo)
    && (!eFrom || r.expiresAt >= eFrom) && (!eTo || r.expiresAt <= eTo));
  const SORTS = {
    recent: (a, b) => b.lastPurchase.localeCompare(a.lastPurchase),
    oldest: (a, b) => a.firstPurchase.localeCompare(b.firstPurchase),
    expiring: (a, b) => a.expiresAt.localeCompare(b.expiresAt),
    spent: (a, b) => b.spent - a.spent || b.lastPurchase.localeCompare(a.lastPurchase),
  };
  rows.sort(SORTS[req.query.sort] || SORTS.recent);

  const total = rows.length;
  const items = rows.slice((page - 1) * perPage, page * perPage);
  const phones = items.map((r) => r.phone);
  const users = await WebUser.find({ phone: { $in: phones } }, { _id: 0, phone: 1, email: 1, createdAt: 1, lastLogin: 1, status: 1 }).lean();
  const userMap = Object.fromEntries(users.map((u) => [u.phone, u]));
  for (const r of items) {
    const u = userMap[r.phone] || {};
    r.email = u.email || '';
    r.joinedAt = u.createdAt || '';
    r.lastLogin = u.lastLogin || '';
    r.blocked = u.status === 'blocked';
    delete r.planIds;
  }

  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const [revenue, revenueMonth] = await Promise.all([
    Subscription.aggregate([{ $group: { _id: null, sum: { $sum: '$amount' } } }]),
    Subscription.aggregate([{ $match: { start_at: { $gte: monthStart.toISOString() } } }, { $group: { _id: null, sum: { $sum: '$amount' } } }]),
  ]);

  res.json({
    items, total, page, perPage, pages: Math.max(1, Math.ceil(total / perPage)), counts,
    plans: [...plansSeen].map(([id, name]) => ({ id, name })).filter((p) => p.id).sort((a, b) => a.name.localeCompare(b.name)),
    cities: [...new Set(cityMap.values())].sort(),
    stats: { revenue: revenue[0]?.sum || 0, revenueMonth: revenueMonth[0]?.sum || 0 },
    rules: { expiringDays: EXPIRING_DAYS, graceDays: GRACE_DAYS, churnDays: CHURN_DAYS },
  });
};

// GET /admin/paid-users/dashboard?from=YYYY-MM-DD&to=YYYY-MM-DD&plan=<planId>&city=<name|unknown>
// Days are India time. Range figures cover purchases made in [from, to]; "now" figures (stages,
// expiring list) are about today, limited by plan and city only. Default range: the last 30 days.
const IST_MS = 5.5 * 60 * 60 * 1000;
const istDay = (ms) => new Date(ms + IST_MS).toISOString().slice(0, 10);
const istStart = (d) => Date.parse(`${d}T00:00:00+05:30`);

exports.paidUsersDashboard = async (req, res) => {
  await backfillSubscriptions();
  const now = Date.now();
  const plan = str(req.query.plan, 64);
  const city = str(req.query.city, 60);

  const all = await Subscription.find({}, {
    _id: 0, id: 1, phone: 1, name: 1, planId: 1, planName: 1, months: 1, amount: 1, price: 1,
    promoCode: 1, start_at: 1, expires_at: 1, credits: 1, credits_used: 1,
  }).sort({ start_at: 1 }).lean();
  const cityMap = await userCities([...new Set(all.map((s) => s.phone))]);
  const cityOf = (phone) => cityMap.get(phone) || '';

  const firstPurchase = all.length ? Date.parse(all[0].start_at) : now;
  const isDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
  const to = isDay(req.query.to) ? req.query.to : istDay(now);
  const from = req.query.range === 'all' ? istDay(firstPurchase) : isDay(req.query.from) ? req.query.from : istDay(istStart(to) - 29 * DAY_MS);
  const fromMs = istStart(from);
  const toMs = istStart(to) + DAY_MS;
  const spanDays = Math.max(1, Math.round((toMs - fromMs) / DAY_MS));

  const scope = all.filter((s) => (!plan || s.planId === plan) && (!city || (city === 'unknown' ? !cityOf(s.phone) : cityOf(s.phone) === city)));
  const inRange = (s, a, b) => { const t = Date.parse(s.start_at); return t >= a && t < b; };
  const range = scope.filter((s) => inRange(s, fromMs, toMs));
  const prev = scope.filter((s) => inRange(s, fromMs - spanDays * DAY_MS, fromMs));

  // First purchase per phone over all time (to tell new customers from renewals).
  const firstOf = new Map();
  for (const s of all) if (!firstOf.has(s.phone)) firstOf.set(s.phone, s.id);
  const sum = (list, f) => list.reduce((t, x) => t + (Number(f(x)) || 0), 0);
  const kpis = (list) => {
    const buyers = new Set(list.map((s) => s.phone));
    const fresh = list.filter((s) => firstOf.get(s.phone) === s.id).length;
    const revenue = sum(list, (s) => s.amount);
    return {
      revenue, plans: list.length, buyers: buyers.size, newCustomers: fresh, renewals: list.length - fresh,
      avgOrder: list.length ? Math.round(revenue / list.length) : 0,
      months: sum(list, (s) => s.months), promoDiscount: sum(list, (s) => Math.max(0, (s.price || 0) - (s.amount || 0))),
    };
  };

  // Revenue over time: days up to ~2 months, weeks up to a year, months beyond.
  const unit = spanDays <= 62 ? 'day' : spanDays <= 370 ? 'week' : 'month';
  const keyOf = (ms) => {
    const d = istDay(ms);
    if (unit === 'day') return d;
    if (unit === 'month') return `${d.slice(0, 7)}-01`;
    const dt = new Date(`${d}T00:00:00Z`);
    dt.setUTCDate(dt.getUTCDate() - ((dt.getUTCDay() + 6) % 7)); // Monday
    return dt.toISOString().slice(0, 10);
  };
  const buckets = new Map();
  for (let t = fromMs; t < toMs; t += DAY_MS) {
    const k = keyOf(t);
    if (!buckets.has(k)) buckets.set(k, { date: k, revenue: 0, plans: 0 });
  }
  for (const s of range) {
    const b = buckets.get(keyOf(Date.parse(s.start_at)));
    if (b) { b.revenue += s.amount || 0; b.plans += 1; }
  }

  const groupBy = (list, keyFn) => {
    const m = new Map();
    for (const s of list) {
      const k = keyFn(s);
      const g = m.get(k) || { key: k, plans: 0, revenue: 0, users: new Set() };
      g.plans += 1; g.revenue += s.amount || 0; g.users.add(s.phone);
      m.set(k, g);
    }
    return [...m.values()].map((g) => ({ ...g, users: g.users.size })).sort((a, b) => b.revenue - a.revenue || b.plans - a.plans);
  };

  // Now: each user's stage from their latest plan (within plan / city scope).
  const latest = new Map();
  for (const s of scope) if (!latest.has(s.phone) || s.expires_at > latest.get(s.phone).expires_at) latest.set(s.phone, s);
  const stages = { active: 0, expiring: 0, grace: 0, expired: 0, churned: 0 };
  for (const s of latest.values()) stages[stageOf(s.expires_at, now)] += 1;
  const person = (s) => ({ phone: s.phone, name: s.name || '', planName: s.planName, city: cityOf(s.phone), expiresAt: s.expires_at, amount: s.amount, startAt: s.start_at, daysLeft: Math.ceil((Date.parse(s.expires_at) - now) / DAY_MS) });
  const latestList = [...latest.values()];

  res.json({
    range: { from, to, days: spanDays, unit },
    kpis: kpis(range),
    previous: kpis(prev),
    now: {
      stages,
      running: scope.filter((s) => Date.parse(s.expires_at) > now).length,
      expiringSoon: latestList.filter((s) => stageOf(s.expires_at, now) === 'expiring').sort((a, b) => a.expires_at.localeCompare(b.expires_at)).slice(0, 8).map(person),
      grace: latestList.filter((s) => stageOf(s.expires_at, now) === 'grace').sort((a, b) => b.expires_at.localeCompare(a.expires_at)).slice(0, 8).map(person),
    },
    series: [...buckets.values()],
    byPlan: groupBy(range, (s) => s.planName),
    byCity: groupBy(range, (s) => cityOf(s.phone) || 'Unknown'),
    byMonths: groupBy(range, (s) => s.months).sort((a, b) => a.key - b.key),
    byPromo: groupBy(range.filter((s) => s.promoCode), (s) => s.promoCode).slice(0, 8),
    recent: range.slice(-8).reverse().map(person),
    filters: {
      plans: [...new Map(all.map((s) => [s.planId, s.planName])).entries()].filter(([id]) => id).map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)),
      cities: [...new Set(cityMap.values())].sort(),
      hasUnknownCity: all.some((s) => !cityOf(s.phone)),
      firstDay: istDay(firstPurchase),
    },
    rules: { expiringDays: EXPIRING_DAYS, graceDays: GRACE_DAYS, churnDays: CHURN_DAYS },
  });
};

// GET /admin/paid-users/user/:phone -> the user's profile, wallet and every plan they bought
// (newest first), each with its order's prices and Razorpay ids.
exports.paidUserDetail = async (req, res) => {
  const phone = str(req.params.phone, 20);
  const now = Date.now();
  const [subs, user, wallet] = await Promise.all([
    Subscription.find({ phone }, { _id: 0 }).sort({ start_at: -1 }).lean(),
    WebUser.findOne({ phone }, { _id: 0, name: 1, email: 1, createdAt: 1, lastLogin: 1, status: 1 }).lean(),
    PaidUser.findOne({ phone }, { _id: 0, freeCredits: 1, unlockedProperties: 1 }).lean(),
  ]);
  if (!subs.length) return res.status(404).json({ error: 'No plans found for this user' });
  const orders = await SubscriptionOrder.find({ id: { $in: subs.map((s) => s.orderId) } }, { _id: 0, id: 1, mrp: 1, price: 1, amount: 1, razorpayOrderId: 1, createdAt: 1 }).lean();
  const orderMap = Object.fromEntries(orders.map((o) => [o.id, o]));
  const plans = subs.map((s) => {
    const o = orderMap[s.orderId] || {};
    const original = o.mrp || s.price || s.amount;
    return {
      ...withStatus(s, now),
      original,
      discount: Math.max(0, original - s.amount),
      razorpayOrderId: o.razorpayOrderId || '',
    };
  });
  const latest = subs.reduce((m, s) => (s.expires_at > m ? s.expires_at : m), '');
  res.json({
    user: {
      phone,
      name: user?.name || subs[0].name || '',
      email: user?.email || '',
      joinedAt: user?.createdAt || '',
      lastLogin: user?.lastLogin || '',
      blocked: user?.status === 'blocked',
      stage: stageOf(latest, now),
      expiresAt: latest,
      freeCredits: wallet?.freeCredits || 0,
      unlocked: wallet?.unlockedProperties?.length || 0,
    },
    summary: {
      plans: plans.length,
      months: plans.reduce((t, p) => t + (p.months || 0), 0),
      spent: plans.reduce((t, p) => t + (p.amount || 0), 0),
      saved: plans.reduce((t, p) => t + p.discount, 0),
      creditsLeft: plans.filter((p) => p.status === 'active').reduce((t, p) => t + (p.credits_left || 0), 0),
    },
    plans,
  });
};

// POST /admin/paid-users/:id/expire -> ends the plan now (its contacts stop working).
exports.expireSubscription = async (req, res) => {
  const now = nowIso();
  const r = await Subscription.updateOne({ id: req.params.id, expires_at: { $gt: now } }, { $set: { expires_at: now, ended_early: true, updatedAt: now } });
  if (!r.matchedCount) return res.status(400).json({ error: 'This plan is not active' });
  res.json({ success: true });
};

// POST /admin/paid-users/:id/extend { months } -> adds months: from the end date if still active,
// from today if it already expired.
exports.extendSubscription = async (req, res) => {
  const months = int(req.body?.months, 1, 24);
  if (months === null) return res.status(400).json({ error: 'Months must be 1 to 24' });
  const sub = await Subscription.findOne({ id: req.params.id }, { _id: 0, expires_at: 1 }).lean();
  if (!sub) return res.status(404).json({ error: 'Subscription not found' });
  const from = Math.max(Date.now(), new Date(sub.expires_at).getTime());
  const expires_at = addMonths(new Date(from), months);
  await Subscription.updateOne({ id: req.params.id }, { $set: { expires_at, ended_early: false, updatedAt: nowIso() } });
  res.json({ success: true, expires_at });
};

// POST /subscription/order { pricingId, promoCode } (logged in) -> Razorpay order to open
// Checkout with. A plan that comes to Rs 0 after the coupon is activated straight away.
exports.createOrder = async (req, res) => {
  const { pricingId, promoCode } = req.body || {};
  const q = await quote(pricingId, promoCode);
  if (q.error) return res.status(q.status).json({ error: q.error });
  const { plan, pricing, promo, amount } = q;
  const { userId, phone, name, email } = req.user;

  const order = {
    id: uuidv4(),
    userId: userId || '',
    phone,
    name: name || '',
    planId: plan.id,
    planName: plan.name,
    planCode: plan.code,
    pricingId: pricing.id,
    months: pricing.duration_value,
    credits: pricing.credits,
    mrp: pricing.mrp || 0,
    price: pricing.price,
    promoCode: promo ? promo.code : '',
    promoPercent: promo ? promo.discount_percent : 0,
    amount,
    currency: 'INR',
    status: 'created',
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };

  if (amount === 0) {
    await SubscriptionOrder.create(order);
    return res.json({ ...paidReply(await activate(order.id, '')), free: true });
  }

  // Throws 503 before anything is saved when the Razorpay keys are missing.
  const { keyId } = razorpay.keys();
  const rzp = await razorpay.createOrder({
    amountPaise: amount * 100,
    receipt: order.id, // 36 characters; Razorpay allows 40
    notes: { orderId: order.id, plan: plan.code, months: String(order.months), phone },
  });
  order.razorpayOrderId = rzp.id;
  await SubscriptionOrder.create(order);

  res.json({
    success: true,
    orderId: order.id,
    razorpayOrderId: rzp.id,
    amount: rzp.amount, // paise
    currency: rzp.currency,
    keyId,
    description: `${plan.name} - ${order.months} month${order.months === 1 ? '' : 's'} - ${order.credits} contacts`,
    prefill: { name: name || '', contact: phone ? `+91${phone}` : '', email: email || '' },
  });
};

// POST /subscription/verify { razorpay_order_id, razorpay_payment_id, razorpay_signature }
// (logged in) -> checks Checkout's signature and the payment itself, then adds the credits.
exports.verifyPayment = async (req, res) => {
  const { razorpay_order_id: rzpOrderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = req.body || {};
  if (![rzpOrderId, paymentId, signature].every((v) => typeof v === 'string' && v && v.length <= 200)) {
    return res.status(400).json({ error: 'Payment details are missing' });
  }
  const order = await SubscriptionOrder.findOne({ razorpayOrderId: rzpOrderId, phone: req.user.phone }, { _id: 0 }).lean();
  if (!order) return res.status(404).json({ error: 'Order not found' });
  if (!razorpay.verifyCheckoutSignature(rzpOrderId, paymentId, signature)) {
    return res.status(400).json({ error: 'Payment could not be verified. If money was deducted, contact support.' });
  }
  if (order.status === 'paid') return res.json(paidReply(await activate(order.id, paymentId)));

  // The signature proves Razorpay sent it; the payment itself confirms the amount was taken.
  let payment = await razorpay.fetchPayment(paymentId);
  if (payment.order_id !== rzpOrderId || payment.amount !== order.amount * 100) {
    console.error('[subscription] payment does not match order', order.id, paymentId);
    return res.status(400).json({ error: 'Payment does not match this order. Contact support.' });
  }
  if (payment.status === 'authorized') payment = await razorpay.capturePayment(paymentId, payment.amount);
  if (payment.status !== 'captured') {
    return res.status(402).json({ error: 'Payment is not complete yet. If money was deducted, it will be refunded automatically.' });
  }
  res.json(paidReply(await activate(order.id, paymentId)));
};

// POST /subscription/razorpay-webhook (Razorpay -> server, raw JSON body). A backup for when the
// browser closes before /subscription/verify runs. Set it up in the Razorpay dashboard with the
// events payment.captured and order.paid, and RAZORPAY_WEBHOOK_SECRET in the API .env.
exports.razorpayWebhook = async (req, res) => {
  const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
  if (!razorpay.verifyWebhookSignature(raw, req.get('x-razorpay-signature'))) {
    return res.status(400).json({ error: 'Bad signature' });
  }
  let event;
  try {
    event = JSON.parse(raw.toString('utf8'));
  } catch (e) {
    return res.status(400).json({ error: 'Bad JSON' });
  }
  if (event.event === 'payment.captured' || event.event === 'order.paid') {
    const payment = event.payload?.payment?.entity || {};
    const rzpOrderId = payment.order_id || event.payload?.order?.entity?.id;
    const order = rzpOrderId && await SubscriptionOrder.findOne({ razorpayOrderId: rzpOrderId }, { _id: 0, id: 1, amount: 1 }).lean();
    if (order && payment.status === 'captured' && payment.amount === order.amount * 100) {
      await activate(order.id, payment.id);
    }
  }
  res.json({ ok: true });
};
