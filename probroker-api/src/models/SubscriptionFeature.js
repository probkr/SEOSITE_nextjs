const mongoose = require('mongoose');

// A benefit a subscription plan can include, e.g. "Verified Properties" (admin: /admin/subscription).
// points: the short lines shown when a visitor expands the feature on the /plans page.
const SubscriptionFeatureSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  title: { type: String, required: true },
  points: { type: [String], default: [] },
  sort_order: { type: Number, default: 0 },
  is_active: { type: Boolean, default: true },
  createdAt: { type: String },
  updatedAt: { type: String },
}, { collection: 'subscription_features', versionKey: false, timestamps: false });

module.exports = mongoose.model('SubscriptionFeature', SubscriptionFeatureSchema);
