const jwt = require('jsonwebtoken');
const { normalizePhone, isValidPhone } = require('../services/otpService');

// Admins are signed out 12 hours after logging in, whatever JWT_EXPIRES_IN says (that setting
// is for website users). Checked against the token's issue time too, so admin tokens issued
// before this limit existed (7-day ones) stop working once they are 12 hours old.
const ADMIN_SESSION_SECONDS = 12 * 60 * 60;

// Mobile numbers allowed into the admin panel (comma-separated ADMIN_PHONES in .env, or the older
// single ADMIN_PHONE that existing servers already have).
// Read on every call so removing a number from .env + restarting revokes that admin.
function adminPhones() {
  return String(process.env.ADMIN_PHONES || process.env.ADMIN_PHONE || '')
    .split(',')
    .map(normalizePhone)
    .filter(isValidPhone);
}

/**
 * Replaces FastAPI SessionMiddleware's request.session["is_admin"] check (check_admin() in server.py)
 * with a JWT stored in an httpOnly cookie, issued by POST /api/v1/admin/login/verify after a
 * mobile OTP. Tokens from the old username/password login (no `via: 'otp'`) are rejected.
 */
function requireAdmin(req, res, next) {
  const token = req.cookies && req.cookies.admin_token;
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  try {
    const payload = jwt.verify(token, process.env.SECRET_KEY);
    const tooOld = !payload.iat || Date.now() / 1000 - payload.iat > ADMIN_SESSION_SECONDS;
    if (tooOld || !payload.isAdmin || payload.via !== 'otp' || !adminPhones().includes(payload.phone)) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    req.admin = payload;
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
}

module.exports = { requireAdmin, adminPhones, ADMIN_SESSION_SECONDS };
