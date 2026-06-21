// Subscription access management — stores the access token from Stripe checkout
// in localStorage and attaches it to premium API requests.

const TOKEN_KEY = "cw_access_token";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(TOKEN_KEY);
}

// Fetch wrapper that adds the access token header for premium endpoints.
export async function authGet<T>(path: string): Promise<T> {
  const token = getToken();
  const res = await fetch(path, {
    cache: "no-store",
    headers: token ? { "X-Access-Token": token } : {},
  });
  if (res.status === 402) {
    const err: any = new Error("subscription_required");
    err.code = 402;
    throw err;
  }
  if (!res.ok) throw new Error(`${path} → ${res.status}`);
  return res.json();
}

export interface BillingConfig {
  enabled: boolean;
  price_label: string;
}

export async function getBillingConfig(): Promise<BillingConfig> {
  try {
    const res = await fetch("/api/billing/config", { cache: "no-store" });
    return await res.json();
  } catch {
    return { enabled: false, price_label: "$29/mo" };
  }
}

export async function startCheckout(email: string): Promise<void> {
  const res = await fetch("/api/billing/checkout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  const data = await res.json();
  if (data.url) window.location.href = data.url;
}

// On return from Stripe, the URL has ?session_id=... — exchange it for a token.
// Also supports ?access=TOKEN for owner/comp grant links.
export async function activateFromUrl(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const params = new URLSearchParams(window.location.search);

  // Direct token grant (owner comp access)
  const granted = params.get("access");
  if (granted) {
    setToken(granted);
    window.history.replaceState({}, "", window.location.pathname);
    return true;
  }

  const sessionId = params.get("session_id");
  if (!sessionId) return false;
  try {
    const res = await fetch(`/api/billing/activate?session_id=${sessionId}`);
    if (!res.ok) return false;
    const data = await res.json();
    if (data.access_token) {
      setToken(data.access_token);
      // Clean the URL
      window.history.replaceState({}, "", window.location.pathname);
      return true;
    }
  } catch {}
  return false;
}
