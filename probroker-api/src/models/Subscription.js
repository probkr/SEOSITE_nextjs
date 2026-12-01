const mongoose = require('mongoose');

// One bought plan (Admin > Paid Users, site /my-plan). Made when a SubscriptionOrder is paid.
// start_at = payment time, expires_at = start_at + months. Active while expires_at is in the future;
// after that its contacts can no longer be used. Admin can end it early or extend it.
// features: the plan's feature titles when it was bought, so later plan edits don't change it.
// Contacts: credits = given, credits_left / credits_used = what's left and spent. Plan contacts
// are used before the free coins in PaidUsers (creditService.spendCredit).
// legacy: bought before plans had their own contacts (those went into the free coins).
const SubscriptionSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  orderId: { type: String, required: true, unique: true },
  userId: { type: String, default: '' },
  phone: { type: String, required: true, index: true },
  name: { type: String, default: '' },
  planId: { type: String, default: '' },
  planName: { type: String, required: true },
  planCode: { type: String, default: '' },
  months: { type: Number, required: true },
  features: { type: [String], default: [] },
  credits: { type: Number, default: 0 },
  credits_left: { type: Number, default: 0 },
  credits_used: { type: Number, default: 0 },
  amount: { type: Number, default: 0 },
  price: { type: Number, default: 0 },
  promoCode: { type: String, default: '' },
  promoPercent: { type: Number, default: 0 },
  razorpayPaymentId: { type: String, default: '' },
  start_at: { type: String, required: true },
  expires_at: { type: String, required: true, index: true },
  ended_early: { type: Boolean, default: false },
  legacy: { type: Boolean, default: false },
  createdAt: { type: String },
  updatedAt: { type: String },
}, { collection: 'subscriptions', versionKey: false, timestamps: false });

module.exports = mongoose.model('Subscription', SubscriptionSchema);
