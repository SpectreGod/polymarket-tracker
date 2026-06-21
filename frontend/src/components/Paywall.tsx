"use client";
import { useState } from "react";
import { startCheckout } from "@/lib/access";

export default function Paywall({ priceLabel }: { priceLabel: string }) {
  const [email, setEmail]   = useState("");
  const [loading, setLoad]  = useState(false);

  async function subscribe() {
    setLoad(true);
    try { await startCheckout(email); }
    catch { setLoad(false); }
  }

  const features = [
    "Live whale bets — any wallet, the moment they fire",
    "Auto-built parlays from top-trader positions",
    "Exact market, price, and outcome to copy",
    "Updates every 30 seconds, 24/7",
  ];

  return (
    <div className="flex flex-col items-center justify-center h-full bg-rh-bg px-6 py-8 overflow-y-auto">
      <div className="w-full max-w-sm bg-rh-card rounded-2xl shadow-card p-6">
        {/* Lock badge */}
        <div className="w-12 h-12 rounded-full bg-rh-greenBg flex items-center justify-center mx-auto mb-4">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <path d="M6 10V8a6 6 0 1112 0v2m-9 0h6m-9 0a2 2 0 00-2 2v6a2 2 0 002 2h12a2 2 0 002-2v-6a2 2 0 00-2-2H6z"
              stroke="#00C805" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </div>

        <h2 className="text-[20px] font-bold text-rh-text text-center">Unlock Whale Signals</h2>
        <p className="text-[13px] text-rh-muted text-center mt-1 mb-5">
          Copy the traders making millions on Polymarket
        </p>

        {/* Price */}
        <div className="text-center mb-5">
          <span className="text-[34px] font-bold text-rh-text">{priceLabel.split("/")[0]}</span>
          <span className="text-[14px] text-rh-muted">/{priceLabel.split("/")[1] || "mo"}</span>
        </div>

        {/* Features */}
        <ul className="space-y-2.5 mb-6">
          {features.map((f) => (
            <li key={f} className="flex items-start gap-2.5">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" className="mt-0.5 shrink-0">
                <path d="M20 6L9 17l-5-5" stroke="#00C805" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              <span className="text-[13px] text-rh-text leading-snug">{f}</span>
            </li>
          ))}
        </ul>

        {/* Email + CTA */}
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="your@email.com"
          className="w-full bg-rh-subtle border border-rh-border rounded-xl px-4 py-3 text-[14px] text-rh-text placeholder-rh-muted focus:outline-none focus:border-rh-green mb-3"
        />
        <button
          onClick={subscribe}
          disabled={loading || !email.includes("@")}
          className="w-full py-3.5 rounded-xl bg-rh-green text-white text-[15px] font-bold disabled:opacity-40"
        >
          {loading ? "Loading…" : `Subscribe — ${priceLabel}`}
        </button>

        <p className="text-[11px] text-rh-muted text-center mt-3">
          Cancel anytime · Secure checkout via Stripe
        </p>
        <p className="text-[10px] text-rh-muted text-center mt-3 leading-relaxed">
          For informational purposes only. Not financial advice.
          Prediction markets carry risk. Trade responsibly.
        </p>
      </div>
    </div>
  );
}
