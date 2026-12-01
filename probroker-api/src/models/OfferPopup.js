const mongoose = require('mongoose');

// An offer popup (Admin > Subscription > Offer Popups). Two types:
//
// type 'timer' -- "Just for you" on /plans/checkout. Shows once per visit when the user goes back
//   (on_back) or closes the payment window (on_payment_close). "Claim & Pay" applies promoId's
//   coupon and opens Razorpay. With several active, the biggest discount on the plan wins.
//
// type 'spin' -- "Spin & Win" prize wheel. show_on picks the moments: 'plans_back' (back on /plans),
//   'checkout_back' (back on Review & Pay), 'payment_close' (payment window closed). At most once
//   every repeat_days per browser. The server picks one of `slots` (weight = chance) and the won
//   coupon is applied at checkout. The newest active spin popup is used. On checkout, a spin set for
//   that moment shows instead of the timer offer.
const OfferPopupSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  type: { type: String, enum: ['timer', 'spin'], default: 'timer' },
  name: { type: String, required: true }, // admin-only label, e.g. "Diwali offer"
  // timer
  promoId: { type: String, default: '' },
  on_back: { type: Boolean, default: true },
  on_payment_close: { type: Boolean, default: true },
  timer_seconds: { type: Number, default: 60 },
  badge: { type: String, default: 'Extra' },
  decline_text: { type: String, default: 'Maybe later' },
  // spin
  slots: {
    type: [new mongoose.Schema({ promoId: String, weight: Number }, { _id: false })],
    default: [],
  },
  points: { type: [String], default: [] },
  repeat_days: { type: Number, default: 7 }, // 0 = every visit
  // Older spin popups have no show_on: they mean ['plans_back', 'checkout_back'].
  show_on: { type: [String], default: undefined },
  // both
  heading: { type: String, default: 'A special price for you' },
  subheading: { type: String, default: 'Unlock an extra discount before the timer runs out' },
  claim_text: { type: String, default: 'Unlock & Pay' },
  theme: { type: String, default: 'berry' },
  is_active: { type: Boolean, default: true },
  createdAt: { type: String },
  updatedAt: { type: String },
}, { collection: 'offer_popups', versionKey: false, timestamps: false });

module.exports = mongoose.model('OfferPopup', OfferPopupSchema);
