// All requests use relative URLs — Next.js proxies /api/* to the FastAPI backend.
// This means the frontend and backend share the same origin, so it works on
// any device (phone, tablet) without changing any configuration.

async function get<T>(path: string): Promise<T> {
  const res = await fetch(path, { cache: "no-store" });
  if (!res.ok) throw new Error(`${path} → ${res.status}`);
  return res.json();
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${path} → ${res.status}`);
  return res.json();
}

export const api = {
  leaderboard:   (limit = 50)           => get(`/api/leaderboard?limit=${limit}`),
  liveTrades:    ()                      => get(`/api/trades/live`),
  recentTrades:  (hours = 6, limit = 200) => get(`/api/trades/recent?hours=${hours}&limit=${limit}&min_usdc=10`),
  stats:         ()                      => get(`/api/stats`),
  scannerTrades: (min_usdc = 100)        => get(`/api/scanner/recent?min_usdc=${min_usdc}`),
  addWallet:     (address: string, label?: string) => post(`/api/wallets/add`, { address, label }),
};
