'use client';

// The coupon a visitor won in "Spin & Win" on /plans, kept in this browser so /plans/checkout can
// apply it. It is an ordinary promo code: the API checks it again at checkout and at payment.
const KEY = 'pb_spin_win';
const SEEN_KEY = 'pb_spin_seen';
const KEEP_MS = 48 * 60 * 60 * 1000; // a win is offered at checkout for 2 days
export const SPIN_WIN_EVENT = 'pb:spin-win';

export function readSpinWin() {
  try {
    const win = JSON.parse(localStorage.getItem(KEY));
    if (win && win.code && Date.now() - win.at < KEEP_MS) return win;
  } catch {}
  return null;
}

export function saveSpinWin(code, percent) {
  const win = { code, percent, at: Date.now() };
  try { localStorage.setItem(KEY, JSON.stringify(win)); } catch {}
  window.dispatchEvent(new CustomEvent(SPIN_WIN_EVENT, { detail: win }));
}

export function clearSpinWin() {
  try { localStorage.removeItem(KEY); } catch {}
  window.dispatchEvent(new CustomEvent(SPIN_WIN_EVENT, { detail: null }));
}

// The spin popup shows at most once every `days` days in a browser.
export function spinAllowed(days) {
  try {
    const at = Number(localStorage.getItem(SEEN_KEY)) || 0;
    return Date.now() - at > days * 24 * 60 * 60 * 1000;
  } catch {
    return true;
  }
}

export function markSpinSeen() {
  try { localStorage.setItem(SEEN_KEY, String(Date.now())); } catch {}
}
