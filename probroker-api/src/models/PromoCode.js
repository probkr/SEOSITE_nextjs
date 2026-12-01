const mongoose = require('mongoose');

// Discount code for subscription plans (admin: /admin/subscription, Promo Codes tab).
// plans: SubscriptionPlan.id values it works on; empty = every plan.
// show_in_list: listed under "View all coupons" on checkout; otherwise the code must be typed.
// cities: no longer used (promo codes are pan-India); kept so older documents still load.
const PromoCodeSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  code: { type: String, required: true, unique: true },
  discount_percent: { type: Number, required: true, min: 1, max: 100 },
  plans: { type: [String], default: [] },
  cities: { type: [String], default: [] },
  show_in_list: { type: Boolean, default: false },
  is_active: { type: Boolean, default: true },
  createdAt: { type: String },
  updatedAt: { type: String },
}, { collection: 'promo_codes', versionKey: false, timestamps: false });

module.exports = mongoose.model('PromoCode', PromoCodeSchema);
