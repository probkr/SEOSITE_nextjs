const crypto = require('crypto');
const axios = require('axios');

// Razorpay Orders API (https://razorpay.com/docs/api/orders/). Keys come from the API .env:
// RAZORPAY_KEY_ID (also sent to the browser to open Checkout) and RAZORPAY_KEY_SECRET (server only).
const BASE = 'https://api.razorpay.com/v1';

function keys() {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  if (!keyId || !keySecret) {
    const err = new Error('Online payment is not set up yet (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET missing in the API .env)');
    err.status = 503;
    throw err;
  }
  return { keyId, keySecret };
}

function client() {
  const { keyId, keySecret } = keys();
  return axios.create({ baseURL: BASE, auth: { username: keyId, password: keySecret }, timeout: 15000 });
}

// Razorpay's own error text ("Authentication failed", ...) is safe to log, never the keys.
function wrap(e, what) {
  const detail = e.response?.data?.error?.description || e.message;
  console.error(`[razorpay] ${what} failed:`, detail);
  const err = new Error('Payment service error. Please try again in a minute.');
  err.status = 502;
  return err;
}

async function createOrder({ amountPaise, receipt, notes }) {
  try {
    const { data } = await client().post('/orders', { amount: amountPaise, currency: 'INR', receipt, notes });
    return data; // { id: 'order_...', amount, currency, status: 'created', ... }
  } catch (e) {
    // Our own "keys missing" error (no HTTP response) passes through; anything from Razorpay
    // (axios sets e.status too, e.g. 429 when rate-limited) gets the friendly message.
    if (e.status && !e.response) throw e;
    throw wrap(e, 'create order');
  }
}

async function fetchPayment(paymentId) {
  try {
    const { data } = await client().get(`/payments/${encodeURIComponent(paymentId)}`);
    return data; // { id, order_id, amount, status: 'authorized' | 'captured' | 'failed', ... }
  } catch (e) {
    throw wrap(e, 'fetch payment');
  }
}

// Only needed when automatic capture is off in the Razorpay dashboard: an authorized payment that
// isn't captured is refunded to the customer after a few days.
async function capturePayment(paymentId, amountPaise) {
  try {
    const { data } = await client().post(`/payments/${encodeURIComponent(paymentId)}/capture`, { amount: amountPaise, currency: 'INR' });
    return data;
  } catch (e) {
    throw wrap(e, 'capture payment');
  }
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// Checkout's handler gets razorpay_signature = HMAC-SHA256(order_id + "|" + payment_id, key secret).
function verifyCheckoutSignature(orderId, paymentId, signature) {
  const { keySecret } = keys();
  const expected = crypto.createHmac('sha256', keySecret).update(`${orderId}|${paymentId}`).digest('hex');
  return safeEqual(expected, signature);
}

// Webhooks carry X-Razorpay-Signature = HMAC-SHA256(raw body, webhook secret).
function verifyWebhookSignature(rawBody, signature) {
  const secret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  if (!secret) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  return safeEqual(expected, signature);
}

module.exports = { keys, createOrder, fetchPayment, capturePayment, verifyCheckoutSignature, verifyWebhookSignature };
