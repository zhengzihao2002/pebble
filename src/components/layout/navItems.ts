import { LayoutDashboard, Wallet, Receipt, BarChart3, LineChart, Lightbulb, PiggyBank, Target, CalendarClock, Settings as SettingsIcon } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Dictionary } from '@/lib/i18n';

/**
 * Carries a KEY, not a label.
 *
 * This module has no 'use client' and is imported by both Sidebar and
 * BottomNav, so it cannot call a hook - there is nowhere here to read the
 * locale from. Each consumer holds the dictionary already (it renders the
 * text) and resolves d.nav[item.labelKey] itself.
 *
 * Typed against the dictionary rather than as a plain string so a key that
 * does not exist is a compile error. `import type` erases at build time, so
 * naming the Dictionary here pulls no strings into the bundle.
 */
export interface NavItem {
  href: string;
  labelKey: keyof Dictionary['nav'];
  icon: LucideIcon;
}

export const navItems: NavItem[] = [
  { href: '/dashboard', labelKey: 'dashboard', icon: LayoutDashboard },
  { href: '/accounts', labelKey: 'accounts', icon: Wallet },
  { href: '/transactions', labelKey: 'transactions', icon: Receipt },
  { href: '/reports', labelKey: 'reports', icon: BarChart3 },
  { href: '/analysis', labelKey: 'analysis', icon: LineChart },
  { href: '/insights', labelKey: 'insights', icon: Lightbulb },
  { href: '/budgets', labelKey: 'budgets', icon: PiggyBank },
  { href: '/goals', labelKey: 'goals', icon: Target },
  { href: '/scheduled', labelKey: 'scheduled', icon: CalendarClock },
  { href: '/settings', labelKey: 'settings', icon: SettingsIcon },
];

/**
 * The three that stay visible in the mobile bar; the rest live behind "More".
 * The bar's centre slot is the add button (BottomNav), which is why there
 * are three rather than four: Settings moved behind More to make room.
 *
 * WHY A FIXED FOUR. The bar used to hold all eight with overflow-x: auto, so
 * reaching the later items meant swiping horizontally at the very bottom edge
 * of the screen - which on iOS is the app-switcher gesture. Users ended up in
 * another app instead of another page. Nothing scrolls now, so nothing
 * competes with the OS.
 *
 * Order here is the order in the bar. Changing which four are primary is a
 * one-line edit; nothing else reads this.
 */
export const PRIMARY_NAV_HREFS: readonly string[] = [
  '/dashboard',
  '/transactions',
  '/accounts',
];

// In PRIMARY_NAV_HREFS order, NOT the order of navItems: the bar's order is
// its own (Accounts is second in the sidebar but third here).
export const primaryNavItems = PRIMARY_NAV_HREFS
  .map((href) => navItems.find((i) => i.href === href))
  .filter((i): i is NavItem => i !== undefined);
export const secondaryNavItems = navItems.filter((i) => !PRIMARY_NAV_HREFS.includes(i.href));

/**
 * Settings stays lit while the user is in the Better Auth account views.
 * /account/* renders inside AppShell and is only reachable from the Settings
 * page, so exact-match highlighting left the nav looking broken there.
 *
 * Shared by NavButton and BottomNav so the sidebar and the mobile bar cannot
 * disagree about which item is active.
 */
export function isNavItemActive(pathname: string, href: string): boolean {
  if (href === '/budgets') return pathname === href || pathname.startsWith('/budgets/');
  if (href === '/settings') {
    return pathname === '/settings' || pathname.startsWith('/account/');
  }
  return pathname === href;
}

/**
 * How the desktop sidebar groups the pages. Display only: navItems keeps its
 * order (the palette's Pages group and the phone's More sheet derive from
 * it), and every href here must exist there. Settings is in no group - the
 * sidebar pins it above the account block, where preferences usually live.
 *
 * `labelKey` names a caption in d.ux.shell, resolved by the sidebar.
 */
export interface NavGroup {
  id: 'overview' | 'understand' | 'plan';
  labelKey: 'groupOverview' | 'groupUnderstand' | 'groupPlan';
  hrefs: readonly string[];
}

export const NAV_GROUPS: readonly NavGroup[] = [
  { id: 'overview', labelKey: 'groupOverview', hrefs: ['/dashboard', '/accounts', '/transactions'] },
  { id: 'understand', labelKey: 'groupUnderstand', hrefs: ['/reports', '/analysis', '/insights'] },
  { id: 'plan', labelKey: 'groupPlan', hrefs: ['/budgets', '/goals', '/scheduled'] },
];

/** The nav entry whose page is showing (Settings on /account/*), if any. */
export function currentNavItem(pathname: string): NavItem | undefined {
  return navItems.find((i) => isNavItemActive(pathname, i.href));
}
