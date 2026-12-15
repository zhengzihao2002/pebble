interface TransferRoute {
  from: string;
  to: string;
  count: number;
  recentWeight: number;
  lastUsed: number;
}

const KEY_PREFIX = 'pebble-transfer-routes:v1:';
const HALF_LIFE = 45 * 24 * 60 * 60 * 1000;

function readRoutes(userId: string): TransferRoute[] {
  try {
    const routes: unknown = JSON.parse(window.localStorage.getItem(KEY_PREFIX + userId) ?? '[]');
    if (!Array.isArray(routes)) return [];
    return routes.filter((route): route is TransferRoute =>
      route && typeof route.from === 'string' && typeof route.to === 'string' && route.from !== route.to
      && Number.isSafeInteger(route.count) && route.count > 0
      && Number.isFinite(route.recentWeight) && route.recentWeight > 0
      && Number.isFinite(route.lastUsed) && route.lastUsed > 0);
  } catch {
    return [];
  }
}

function recentScore(route: TransferRoute, now: number) {
  return route.recentWeight * 2 ** (-Math.max(0, now - route.lastUsed) / HALF_LIFE);
}

/** Count confirmed transfers by direction. Use the time recorded on this device,
 * so entering a backdated transfer still reflects a choice made today. */
export function rememberTransferDestination(userId: string | null, from: string, to: string, now = Date.now()) {
  if (!userId || !from || !to || from === to) return;
  const routes = readRoutes(userId);
  const previous = routes.find(route => route.from === from && route.to === to);
  const updated: TransferRoute = {
    from, to,
    count: (previous?.count ?? 0) + 1,
    recentWeight: (previous ? recentScore(previous, now) : 0) + 1,
    lastUsed: Math.max(previous?.lastUsed ?? now, now),
  };
  try {
    window.localStorage.setItem(KEY_PREFIX + userId, JSON.stringify([
      ...routes.filter(route => route.from !== from || route.to !== to),
      updated,
    ]));
  } catch { /* Storage is optional. */ }
}

/** Recent choices decay gradually. Lifetime frequency gives familiar routes
 * a small boost, capped so a long-abandoned habit cannot beat a fresh choice. */
export function suggestTransferDestination(userId: string | null, from: string, eligible: ReadonlySet<string>, now = Date.now()) {
  if (!userId || !from) return undefined;
  let best: TransferRoute | undefined;
  let bestScore = -Infinity;
  for (const route of readRoutes(userId)) {
    if (route.from !== from || route.to === from || !eligible.has(route.to)) continue;
    const score = recentScore(route, now) + Math.min(0.5, 0.1 * Math.log2(route.count + 1));
    if (score > bestScore || (score === bestScore && best && route.lastUsed > best.lastUsed)) {
      best = route;
      bestScore = score;
    }
  }
  return best?.to;
}
