const PaidUser = require('../models/PaidUser');
const UserByContact = require('../models/UserByContact');
const Subscription = require('../models/Subscription');

const FREE_CREDITS = 3; // free coins for a new number (once per phone)

// False for listings that can't be contacted, so nobody spends a credit on them: bulk imports
// store '0000000000' when a row has no number, and sold/unapproved listings keep theirs.
function hasContact(prop) {
  return prop.status === 'active' && prop.isApproved !== false && /[1-9]/.test(prop.contactPhone || '');
}

// Returns the wallet, creating it the first time a phone is seen. $setOnInsert means the free
// credits are granted once per number, however many times that user logs in.
async function ensureWallet({ userId, phone, name }) {
  const nowIso = new Date().toISOString();
  const upsert = () => PaidUser.findOneAndUpdate(
    { phone },
    { $setOnInsert: { userId, name: name || '', freeCredits: FREE_CREDITS, createdAt: nowIso, updatedAt: nowIso } },
    { new: true, upsert: true, projection: { _id: 0 } },
  ).lean();
  try {
    return await upsert();
  } catch (e) {
    if (e.code !== 11000) throw e;
    return upsert(); // lost the insert race to a parallel request, so the wallet exists now
  }
}

// Plans the user can still spend contacts from: not expired and with contacts left.
const usablePlans = (phone, nowIso) => ({ phone, expires_at: { $gt: nowIso }, credits_left: { $gt: 0 } });

// Contacts left on active plans. Expired plans don't count: their contacts end with the plan.
async function planCredits(phone) {
  const subs = await Subscription.find(usablePlans(phone, new Date().toISOString()), { _id: 0, credits_left: 1 }).lean();
  return subs.reduce((n, s) => n + s.credits_left, 0);
}

// What the site shows as the user's balance ("freeCredits" in API replies): free coins + plan contacts.
async function creditBalance(wallet) {
  if (!wallet) return 0;
  return (wallet.freeCredits || 0) + await planCredits(wallet.phone);
}

// Takes one credit for opening propertyId: from the active plan that expires first, otherwise from
// the free coins. Returns the wallet, or null when nothing was charged (no credits left, or it was
// already unlocked). Charging comes first and the unlock second; if a parallel request (double
// click, two tabs) recorded the unlock in between, this one's credit is given back, so a property
// is never paid for twice and never opened without paying.
async function spendCredit(phone, propertyId) {
  const nowIso = new Date().toISOString();
  if (await PaidUser.exists({ phone, 'unlockedProperties.propertyId': propertyId })) return null;

  let refund;
  const sub = await Subscription.findOneAndUpdate(
    usablePlans(phone, nowIso),
    { $inc: { credits_left: -1, credits_used: 1 }, $set: { updatedAt: nowIso } },
    { sort: { expires_at: 1 }, projection: { _id: 0, id: 1 } },
  ).lean();
  if (sub) {
    refund = () => Subscription.updateOne({ id: sub.id }, { $inc: { credits_left: 1, credits_used: -1 } });
  } else {
    const paid = await PaidUser.findOneAndUpdate({ phone, freeCredits: { $gt: 0 } }, { $inc: { freeCredits: -1 } }, { projection: { _id: 1 } }).lean();
    if (!paid) return null;
    refund = () => PaidUser.updateOne({ phone }, { $inc: { freeCredits: 1 } });
  }

  const wallet = await PaidUser.findOneAndUpdate(
    { phone, 'unlockedProperties.propertyId': { $ne: propertyId } },
    { $push: { unlockedProperties: { propertyId, unlockedAt: nowIso } }, $set: { updatedAt: nowIso } },
    { new: true, projection: { _id: 0 } },
  ).lean();
  if (!wallet) {
    await refund();
    return null;
  }
  return wallet;
}

// Adds properties to the user's My Contacts list. $addToSet keeps each one in the list once.
async function saveContacts(userId, propertyIds) {
  const nowIso = new Date().toISOString();
  const save = () => UserByContact.updateOne(
    { userId },
    { $addToSet: { propertyIds: { $each: propertyIds } }, $set: { updatedAt: nowIso }, $setOnInsert: { createdAt: nowIso } },
    { upsert: true },
  );
  try {
    await save();
  } catch (e) {
    if (e.code !== 11000) throw e;
    await save(); // lost the insert race to a parallel request, so the document exists now
  }
}

module.exports = { FREE_CREDITS, hasContact, ensureWallet, spendCredit, saveContacts, planCredits, creditBalance };
