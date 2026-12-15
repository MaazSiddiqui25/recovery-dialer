export type NavItem = { to: string; label: string; end?: boolean }

// Admin menu shown under the admin header.
// Same rule as routes.tsx: each person only ADDS their own lines.
export const adminNav: NavItem[] = [
  { to: '/admin', label: 'Home', end: true },
  // ---- Admin pages (Maaz) ----
  { to: '/admin/upload', label: 'Upload' },
  { to: '/admin/assign', label: 'Assign' },
    { to: '/admin/repo', label: 'Repo' },
    { to: '/admin/reports', label: 'Reports' },
    { to: '/admin/stats', label: 'Stats' },
    { to: '/admin/checks', label: 'Checks' },
      // ---- Admin pages (Yousuf) ----
  { to: '/admin/templates', label: 'Templates' },
]