const mongoose = require('mongoose');

// A subscription plan, e.g. "Connect+" (admin: /admin/subscription).
// code: short unique id the team uses for the plan (CONNECT_PLUS).
// cities: no longer used (plans are pan-India); kept so older documents still load.
// features: SubscriptionFeature.id values, in the order the plan card lists them.
// Prices live in PlanPricing, one row per duration.
const SubscriptionPlanSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  code: { type: String, required: true, unique: true },
  tagline: { type: String, default: '' },
  cities: { type: [String], default: [] },
  features: { type: [String], default: [] },
  is_popular: { type: Boolean, default: false },
  sort_order: { type: Number, default: 0 },
  is_active: { type: Boolean, default: true },
  createdAt: { type: String },
  updatedAt: { type: String },
}, { collection: 'subscription_plans', versionKey: false, timestamps: false });

module.exports = mongoose.model('SubscriptionPlan', SubscriptionPlanSchema);
