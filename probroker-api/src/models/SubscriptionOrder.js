const mongoose = require('mongoose');

// One plan purchase from /plans/checkout, paid through Razorpay.
// status: created (Razorpay order made, not paid yet) -> paid (credits added to the user's wallet)
// or failed. A copy of the plan, price and promo is kept so later admin edits don't change history.
// Amounts are in rupees; Razorpay gets them in paise.
const SubscriptionOrderSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  userId: { type: String, default: '' },
  phone: { type: String, required: true, index: true },
  name: { type: String, default: '' },
  planId: { type: String, required: true },
  planName: { type: String, required: true },
  planCode: { type: String, default: '' },
  pricingId: { type: String, required: true },
  months: { type: Number, required: true },
  credits: { type: Number, required: true },
  mrp: { type: Number, default: 0 },
  price: { type: Number, required: true },
  promoCode: { type: String, default: '' },
  promoPercent: { type: Number, default: 0 },
  amount: { type: Number, required: true },
  currency: { type: String, default: 'INR' },
  razorpayOrderId: { type: String, default: '', index: true },
  razorpayPaymentId: { type: String, default: '' },
  status: { type: String, enum: ['created', 'paid', 'failed'], default: 'created', index: true },
  validTill: { type: String, default: '' },
  paidAt: { type: String, default: '' },
  createdAt: { type: String, index: true },
  updatedAt: { type: String },
}, { collection: 'subscription_orders', versionKey: false, timestamps: false });

module.exports = mongoose.model('SubscriptionOrder', SubscriptionOrderSchema);
