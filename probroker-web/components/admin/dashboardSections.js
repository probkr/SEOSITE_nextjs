// Dashboard sections, in page order. app/admin/page.js gives each section this id, and the
// sidebar (AdminShell) lists them under "Dashboard" as jump links (/admin#id).
export const DASHBOARD_SECTIONS = [
  { id: 'overview', label: 'Overview' },
  { id: 'trends', label: 'Listings vs inquiries' },
  { id: 'quick-actions', label: 'Quick actions' },
  { id: 'approval-queue', label: 'Approval queue' },
  { id: 'recent-properties', label: 'Recent properties' },
  { id: 'recent-inquiries', label: 'Recent inquiries' },
  { id: 'listing-mix', label: 'Listing mix' },
  { id: 'top-cities', label: 'Top cities' },
  { id: 'export', label: 'Export & backup' },
];
