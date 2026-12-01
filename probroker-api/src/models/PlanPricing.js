const mongoose = require('mongoose');

// One price of a plan for one duration (admin: /admin/subscription, Pricing tab).
// price: what the user pays, in rupees. mrp: optional higher price shown struck through.
// credits: contact credits the user gets with this price.
const PlanPricingSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  planId: { type: String, required: true, index: true },
  duration_value: { type: Number, required: true, min: 1 },
  duration_unit: { type: String, enum: ['days', 'months'], default: 'months' },
  price: { type: Number, required: true, min: 0 },
  mrp: { type: Number, default: 0, min: 0 },
  credits: { type: Number, required: true, min: 0 },
  is_active: { type: Boolean, default: true },
  createdAt: { type: String },
  updatedAt: { type: String },
}, { collection: 'plan_pricing', versionKey: false, timestamps: false });

module.exports = mongoose.model('PlanPricing', PlanPricingSchema);
