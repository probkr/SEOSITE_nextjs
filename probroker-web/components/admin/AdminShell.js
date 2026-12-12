'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { clientFetch } from '@/lib/api';
import NavigationProgress from '@/components/NavigationProgress';
import AdminIcon from '@/components/admin/AdminIcon';
import { DASHBOARD_SECTIONS } from '@/components/admin/dashboardSections';

const NAV = [
  {
    section: 'Overview',
    items: [
      { href: '/admin', label: 'Dashboard', icon: 'dashboard', exact: true, children: DASHBOARD_SECTIONS },
      { href: '/admin/listings', label: 'Properties', icon: 'building' },
      { href: '/admin/owner-listings', label: 'Pending Approval', icon: 'hourglass' },
      { href: '/admin/inquiries', label: 'Inquiries', icon: 'inbox' },
    ],
  },
  {
    section: 'Paid Users',
    items: [
      { href: '/admin/paid-users/dashboard', label: 'Dashboard', title: 'Paid Users · Dashboard', icon: 'trendUp' },
      { href: '/admin/paid-users', label: 'Users list', title: 'Paid Users · Users list', icon: 'crown', exact: true },
      { href: '/admin/subscription', label: 'Subscription', icon: 'diamond' },
    ],
  },
  {
    section: 'Locations',
    items: [
      { href: '/admin/cities', label: 'Cities', icon: 'city' },
      { href: '/admin/areas', label: 'Areas', icon: 'pin' },
      { href: '/admin/societies', label: 'Societies', icon: 'society' },
      { href: '/admin/import', label: 'Bulk Import', icon: 'upload' },
    ],
  },
  {
    section: 'Content',
    items: [
      { href: '/admin/blog', label: 'Blog Posts', icon: 'blog' },
      { href: '/admin/pages', label: 'Pages', icon: 'page' },
      { href: '/admin/redirects', label: 'Redirects', icon: 'redirect' },
      { href: '/admin/ads', label: 'Ads', icon: 'megaphone' },
    ],
  },
  {
    section: 'System',
    items: [
      { href: '/admin/settings', label: 'Settings', icon: 'settings' },
    ],
  },
];

const ALL_ITEMS = NAV.flatMap((g) => g.items);
const isActive = (item, pathname) => (item.exact ? pathname === item.href : pathname.startsWith(item.match || item.href));

export default function AdminShell({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const isLogin = pathname === '/admin/login';
  const [admin, setAdmin] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const onDashboard = pathname === '/admin';
  const [dashOpen, setDashOpen] = useState(onDashboard);
  const [activeSection, setActiveSection] = useState('');
  // Items with sub-pages (links) start open while one of their pages is showing.
  const [subOpen, setSubOpen] = useState(() => Object.fromEntries(ALL_ITEMS.filter((i) => i.links).map((i) => [i.href, isActive(i, pathname)])));

  // Close the mobile drawer whenever the page changes; open the Dashboard sub-list on the dashboard.
  useEffect(() => {
    setMenuOpen(false);
    if (onDashboard) setDashOpen(true);
    setSubOpen((m) => ({ ...m, ...Object.fromEntries(ALL_ITEMS.filter((i) => i.links && isActive(i, pathname)).map((i) => [i.href, true])) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Scroll-spy: highlights the dashboard section currently in view.
  useEffect(() => {
    if (!onDashboard || typeof IntersectionObserver === 'undefined') return undefined;
    const els = DASHBOARD_SECTIONS.map((s) => document.getElementById(s.id)).filter(Boolean);
    const obs = new IntersectionObserver(
      (entries) => {
        const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (top) setActiveSection(top.target.id);
      },
      { rootMargin: '-80px 0px -55% 0px' },
    );
    els.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, [onDashboard]);

  // On the dashboard, jump links scroll smoothly instead of jumping.
  function goToSection(e, id) {
    const el = onDashboard && document.getElementById(id);
    if (!el) return; // other pages: let /admin#id load normally
    e.preventDefault();
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.history.replaceState(null, '', `#${id}`);
    setActiveSection(id);
    setMenuOpen(false);
  }

  // Shows who is signed in, and sends the browser back to login if the API no longer accepts
  // the session (expired, or the number was removed from ADMIN_PHONES).
  useEffect(() => {
    if (isLogin) return undefined;
    let alive = true;
    clientFetch('/admin/me', { cache: 'no-store' })
      .then(async (res) => {
        if (res.status === 401) {
          router.replace(`/admin/login?next=${encodeURIComponent(pathname)}`);
          return;
        }
        const data = await res.json().catch(() => null);
        if (alive && data) setAdmin(data);
      })
      .catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLogin]);

  // Admin sessions last 12 hours. Sign out when that time is up, even if the tab stays open.
  // Also checks when the tab comes back into view, since timers in sleeping tabs can fire late.
  const expiresAt = admin?.expiresAt;
  useEffect(() => {
    if (isLogin || !expiresAt) return undefined;
    let done = false;
    const expire = () => {
      if (done || Date.now() < expiresAt) return;
      done = true;
      clientFetch('/admin/logout', { method: 'POST' }).catch(() => {})
        .finally(() => router.replace(`/admin/login?next=${encodeURIComponent(window.location.pathname)}`));
    };
    const timer = setTimeout(expire, Math.max(0, expiresAt - Date.now()) + 1000);
    const onVisible = () => { if (document.visibilityState === 'visible') expire(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', onVisible); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLogin, expiresAt]);

  if (isLogin) {
    return <>{children}</>;
  }

  async function handleLogout() {
    try {
      await clientFetch('/admin/logout', { method: 'POST' });
    } catch (e) {
      // ignore network errors, still redirect to login
    }
    router.push('/admin/login');
  }

  const current = ALL_ITEMS.filter((i) => isActive(i, pathname)).sort((a, b) => b.href.length - a.href.length)[0];
  const subPage = current?.links?.find((l) => (l.exact ? pathname === l.href : pathname.startsWith(l.href)));
  const title = current ? (subPage ? `${current.label} · ${subPage.label}` : current.title || current.label) : 'Admin';
  const phone = admin ? `+91 ${admin.username}` : 'Admin';

  return (
    <div className="min-h-screen bg-slate-50">
      {menuOpen && <div className="fixed inset-0 bg-slate-900/40 z-40 lg:hidden" onClick={() => setMenuOpen(false)} />}

      <aside className={`fixed top-0 left-0 w-64 h-screen bg-sidebar text-white flex flex-col z-50 transition-transform duration-200 lg:translate-x-0 ${menuOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex items-center gap-3 px-5 h-16 border-b border-white/[0.06] shrink-0">
          <span className="grid place-items-center w-9 h-9 rounded-xl bg-primary text-white font-bold text-base">A</span>
          <div className="leading-tight">
            <div className="font-bold text-[15px]">AllFlats</div>
            <div className="text-[11px] text-white/45">Admin Panel</div>
          </div>
          <button onClick={() => setMenuOpen(false)} className="ml-auto lg:hidden text-white/60 hover:text-white" aria-label="Close menu">
            <AdminIcon name="close" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {NAV.map((group) => (
            <div key={group.section}>
              <div className="px-3 mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-white/35">{group.section}</div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const active = isActive(item, pathname);
                  const link = (
                    <a
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      className={`group flex flex-1 items-center gap-3 px-3 py-2 rounded-lg text-[13.5px] transition-colors ${
                        active ? 'bg-white/[0.07] text-white' : 'text-white/60 hover:bg-white/[0.04] hover:text-white'
                      }`}
                    >
                      <span className={active ? 'text-white/90' : 'text-white/40 group-hover:text-white/70'}>
                        <AdminIcon name={item.icon} className="w-[18px] h-[18px]" />
                      </span>
                      {item.label}
                    </a>
                  );
                  if (item.links) {
                    const open = !!subOpen[item.href];
                    return (
                      <div key={item.href}>
                        <div className="flex items-center gap-1">
                          {link}
                          <button
                            type="button"
                            onClick={() => setSubOpen((m) => ({ ...m, [item.href]: !open }))}
                            aria-expanded={open}
                            aria-label={open ? `Hide ${item.label} pages` : `Show ${item.label} pages`}
                            className="p-2 rounded-lg text-white/40 hover:text-white hover:bg-white/[0.04]"
                          >
                            <AdminIcon name="chevronDown" className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
                          </button>
                        </div>
                        {open && (
                          <div className="mt-0.5 mb-1 ml-[21px] pl-3 border-l border-white/10 space-y-px">
                            {item.links.map((l) => {
                              const on = l.exact ? pathname === l.href : pathname.startsWith(l.href);
                              return (
                                <a key={l.href} href={l.href} aria-current={on ? 'page' : undefined}
                                  className={`block px-3 py-1.5 rounded-md text-[12.5px] transition-colors ${on ? 'text-white bg-white/[0.06]' : 'text-white/50 hover:text-white'}`}>
                                  {l.label}
                                </a>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  }
                  if (!item.children) return <div key={item.href} className="flex">{link}</div>;
                  return (
                    <div key={item.href}>
                      <div className="flex items-center gap-1">
                        {link}
                        <button
                          type="button"
                          onClick={() => setDashOpen((v) => !v)}
                          aria-expanded={dashOpen}
                          aria-label={dashOpen ? 'Hide dashboard sections' : 'Show dashboard sections'}
                          className="p-2 rounded-lg text-white/40 hover:text-white hover:bg-white/[0.04]"
                        >
                          <AdminIcon name="chevronDown" className={`w-4 h-4 transition-transform ${dashOpen ? 'rotate-180' : ''}`} />
                        </button>
                      </div>
                      {dashOpen && (
                        <div className="mt-0.5 mb-1 ml-[21px] pl-3 border-l border-white/10 space-y-px">
                          {item.children.map((s) => {
                            const on = onDashboard && activeSection === s.id;
                            return (
                              <a
                                key={s.id}
                                href={`/admin#${s.id}`}
                                onClick={(e) => goToSection(e, s.id)}
                                className={`block px-3 py-1.5 rounded-md text-[12.5px] transition-colors ${
                                  on ? 'text-white bg-white/[0.06]' : 'text-white/50 hover:text-white'
                                }`}
                              >
                                {s.label}
                              </a>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-white/[0.06] shrink-0">
          <div className="flex items-center gap-3 rounded-xl bg-white/[0.04] px-3 py-2.5">
            <span className="grid place-items-center w-8 h-8 rounded-full bg-white/10 text-white/80 text-xs font-bold">AD</span>
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-medium truncate">{phone}</div>
              <div className="text-[11px] text-white/40">Administrator</div>
            </div>
            <button onClick={handleLogout} title="Log out" aria-label="Log out" className="text-white/50 hover:text-red-400">
              <AdminIcon name="logout" className="w-[18px] h-[18px]" />
            </button>
          </div>
        </div>
      </aside>

      <header className="fixed top-0 left-0 lg:left-64 right-0 h-16 bg-white/85 backdrop-blur border-b border-slate-200 z-30 flex items-center justify-between gap-3 px-4 lg:px-8">
        <div className="flex items-center gap-3 min-w-0">
          <button onClick={() => setMenuOpen(true)} className="lg:hidden text-slate-600 hover:text-slate-900" aria-label="Open menu">
            <AdminIcon name="menu" />
          </button>
          <div className="min-w-0">
            <div className="text-[11px] text-slate-400 leading-none mb-1">Admin</div>
            <div className="font-semibold text-[17px] text-slate-900 leading-none truncate">{title}</div>
          </div>
        </div>
        <a href="/" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-slate-700 border border-slate-200 rounded-lg px-3.5 py-2 hover:border-slate-300 hover:bg-slate-50">
          View site <AdminIcon name="external" className="w-4 h-4" />
        </a>
      </header>

      <NavigationProgress />
      <main className="lg:ml-64 pt-16 min-h-screen">
        <div className="p-3 sm:p-5 lg:p-6 max-w-[1600px] mx-auto">{children}</div>
      </main>
    </div>
  );
}
