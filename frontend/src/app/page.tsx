"use client";
import { useCallback, useEffect, useState } from "react";
import { Wallet, Trade, Stats } from "@/lib/types";
import { api } from "@/lib/api";
import Leaderboard from "@/components/Leaderboard";
import LiveFeed from "@/components/LiveFeed";
import ScannerFeed from "@/components/ScannerFeed";
import ParlayTab from "@/components/ParlayTab";
import WalletModal from "@/components/WalletModal";
import Paywall from "@/components/Paywall";
import { getToken, activateFromUrl, getBillingConfig } from "@/lib/access";

type Tab = "scanner" | "whales" | "high-return" | "parlay";
const PREMIUM_TABS: Tab[] = ["scanner", "parlay"];

export default function HomePage() {
  const [wallets,  setWallets]  = useState<Wallet[]>([]);
  const [trades,   setTrades]   = useState<Trade[]>([]);
  const [stats,    setStats]    = useState<Stats | null>(null);
  const [selected, setSelected] = useState<Wallet | null>(null);
  const [tab,      setTab]      = useState<Tab>("scanner");
  const [offline,  setOffline]  = useState(false);
  const [sideOpen, setSideOpen] = useState(false);

  // Billing / access state
  const [billingOn,  setBillingOn]  = useState(false);
  const [hasAccess,  setHasAccess]  = useState(true);   // true until we learn billing is on
  const [priceLabel, setPriceLabel] = useState("$29/mo");

  useEffect(() => {
    (async () => {
      // 1. If returning from Stripe, exchange session for an access token
      await activateFromUrl();
      // 2. Learn whether the paywall is active
      const cfg = await getBillingConfig();
      setBillingOn(cfg.enabled);
      setPriceLabel(cfg.price_label);
      // 3. Access = billing off (free) OR we hold a token
      setHasAccess(!cfg.enabled || !!getToken());
    })();
  }, []);

  const locked = (t: Tab) => billingOn && !hasAccess && PREMIUM_TABS.includes(t);

  const load = useCallback(async () => {
    try {
      const [w, t, s] = await Promise.all([
        api.leaderboard(50)      as Promise<Wallet[]>,
        api.recentTrades(6, 200) as Promise<Trade[]>,
        api.stats()              as Promise<Stats>,
      ]);
      setWallets(w); setTrades(t); setStats(s); setOffline(false);
    } catch { setOffline(true); }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 60_000);
    return () => clearInterval(id);
  }, [load]);

  const hrCount = trades.filter(t => (t.potential_return_pct ?? 0) > 100).length;

  const tabs: { key: Tab; label: string }[] = [
    { key: "scanner",     label: "Large Bets" },
    { key: "parlay",      label: "Parlay" },
    { key: "whales",      label: "Top Wallets" },
    { key: "high-return", label: hrCount ? `High Return (${hrCount})` : "High Return" },
  ];

  return (
    <div className="flex flex-col h-screen bg-rh-bg overflow-hidden">
      {/* ── Top nav ── */}
      <header className="bg-rh-white border-b border-rh-border shrink-0 px-4 py-3 flex items-center justify-between shadow-card">
        <div className="flex items-center gap-3">
          <button
            className="md:hidden flex flex-col gap-1.5 p-1"
            onClick={() => setSideOpen(true)}
          >
            <span className="block w-5 h-0.5 bg-rh-text rounded" />
            <span className="block w-5 h-0.5 bg-rh-text rounded" />
            <span className="block w-4 h-0.5 bg-rh-text rounded" />
          </button>
          <div>
            <p className="text-[16px] font-bold text-rh-text leading-tight">Polymarket Tracker</p>
            {offline
              ? <p className="text-[11px] text-rh-red">● Offline</p>
              : stats && <p className="text-[11px] text-rh-muted">{stats.tracked_wallets} wallets · {stats.trades_1h} trades/hr</p>
            }
          </div>
        </div>

        {/* Live dot */}
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-rh-green animate-pulse" />
          <span className="text-[12px] text-rh-muted font-medium">Live</span>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* ── Desktop sidebar ── */}
        <aside className="hidden md:flex w-64 bg-rh-white border-r border-rh-border flex-col shrink-0 overflow-hidden">
          <Leaderboard
            wallets={wallets}
            selected={selected?.address ?? null}
            onSelect={setSelected}
            onRefresh={load}
          />
        </aside>

        {/* ── Mobile drawer ── */}
        {sideOpen && (
          <div className="fixed inset-0 z-40 md:hidden" onClick={() => setSideOpen(false)}>
            <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
            <div
              className="absolute left-0 top-0 bottom-0 w-72 bg-rh-white shadow-modal flex flex-col"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-4 py-4 border-b border-rh-border">
                <p className="text-[16px] font-bold text-rh-text">Top Traders</p>
                <button onClick={() => setSideOpen(false)}
                  className="w-8 h-8 rounded-full bg-rh-subtle flex items-center justify-center text-rh-muted text-xl">
                  ×
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">
                <Leaderboard
                  wallets={wallets}
                  selected={selected?.address ?? null}
                  onSelect={w => { setSelected(w); setSideOpen(false); }}
                  onRefresh={load}
                />
              </div>
            </div>
          </div>
        )}

        {/* ── Main feed ── */}
        <main className="flex-1 flex flex-col overflow-hidden">
          {/* Tab bar */}
          <div className="bg-rh-white border-b border-rh-border shrink-0 flex">
            {tabs.map(t => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`flex-1 py-3.5 text-[13px] font-semibold transition-colors border-b-2 ${
                  tab === t.key
                    ? "border-rh-green text-rh-green bg-rh-greenBg/30"
                    : "border-transparent text-rh-muted hover:text-rh-text"
                }`}
              >
                <span className="inline-flex items-center gap-1">
                  {t.label}
                  {locked(t.key) && (
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none">
                      <path d="M6 10V8a6 6 0 1112 0v2m-9 0h6m-9 0a2 2 0 00-2 2v6a2 2 0 002 2h12a2 2 0 002-2v-6a2 2 0 00-2-2H6z"
                        stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                  )}
                </span>
              </button>
            ))}
          </div>

          {/* Feed */}
          <div className="flex-1 overflow-hidden">
            {locked(tab) ? (
              <Paywall priceLabel={priceLabel} />
            ) : (
              <>
                {tab === "scanner"     && <ScannerFeed minUsdc={100} />}
                {tab === "parlay"      && <ParlayTab />}
                {tab === "whales"      && <LiveFeed initialTrades={trades} filter="all" />}
                {tab === "high-return" && <LiveFeed initialTrades={trades} filter="high-return" />}
              </>
            )}
          </div>
        </main>
      </div>

      {/* Wallet modal */}
      {selected && (
        <WalletModal wallet={selected} onClose={() => setSelected(null)} />
      )}
    </div>
  );
}
