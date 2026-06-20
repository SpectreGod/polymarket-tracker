"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";

const POLL_MS = 30_000;

function timeAgo(ts: string) {
  const s = Math.max(0, (Date.now() - new Date(ts).getTime()) / 1000);
  if (s < 60)   return `${Math.round(s)}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  return `${Math.round(s / 3600)}h ago`;
}

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const fmtUsd = (n: number) =>
  n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(1)}M`
  : n >= 1_000   ? `$${(n / 1_000).toFixed(1)}K`
  : `$${n.toFixed(0)}`;

interface ScanTrade {
  id: string;
  wallet_address: string;
  wallet_label: string | null;
  market_title: string;
  outcome: string;
  side: string;
  size: number;
  price: number;
  usdc_amount: number;
  timestamp: string;
  market_url: string;
  potential_return_pct: number | null;
  ends?: string;
}

function ScannerCard({ trade, isNew }: { trade: ScanTrade; isNew: boolean }) {
  const [open, setOpen] = useState(false);
  const isBuy = trade.side === "BUY";
  const ret   = trade.potential_return_pct;
  const label = trade.wallet_label || short(trade.wallet_address);

  return (
    <div className={`${isNew ? "flash-new" : ""}`}>
      <button
        onClick={() => setOpen(!open)}
        className="w-full text-left bg-rh-card hover:bg-rh-subtle active:bg-rh-subtle transition-colors px-4 py-4 flex items-center gap-3 border-b border-rh-border"
      >
        {/* Circle badge */}
        <div className={`w-11 h-11 rounded-full flex flex-col items-center justify-center text-center shrink-0 ${
          isBuy ? "bg-rh-greenBg" : "bg-rh-redBg"
        }`}>
          <span className={`text-[10px] font-bold leading-none ${isBuy ? "text-rh-green" : "text-rh-red"}`}>
            {trade.side}
          </span>
          <span className={`text-[11px] font-semibold leading-tight mt-0.5 ${isBuy ? "text-rh-green" : "text-rh-red"}`}>
            {trade.outcome}
          </span>
        </div>

        {/* Center */}
        <div className="flex-1 min-w-0">
          <p className="text-[14px] font-medium text-rh-text leading-snug line-clamp-2">
            {trade.market_title}
          </p>
          <p className="text-[12px] text-rh-muted mt-0.5">
            {label} · @ ${trade.price.toFixed(2)} · {timeAgo(trade.timestamp)}
            {trade.ends ? ` · ${trade.ends}` : ""}
          </p>
        </div>

        {/* Right */}
        <div className="text-right shrink-0">
          <p className={`text-[16px] font-bold ${isBuy ? "text-rh-green" : "text-rh-red"}`}>
            {fmtUsd(trade.usdc_amount)}
          </p>
          {ret != null && (
            <p className="text-[11px] text-rh-muted mt-0.5">+{ret.toFixed(0)}% if win</p>
          )}
        </div>

        {isNew && <span className="w-2 h-2 rounded-full bg-rh-green shrink-0" />}
      </button>

      {open && (
        <div className="bg-rh-subtle border-b border-rh-border px-4 pb-4 pt-3 slide-up">
          <div className="grid grid-cols-3 gap-3 mb-4">
            {[
              { label: "Bet Size",  value: fmtUsd(trade.usdc_amount),  color: isBuy ? "text-rh-green" : "text-rh-red" },
              { label: "Price",     value: `$${trade.price.toFixed(3)}`, color: "text-rh-text" },
              { label: "If Correct",value: ret != null ? `+${ret.toFixed(0)}%` : "—", color: "text-rh-text" },
            ].map(({ label, value, color }) => (
              <div key={label} className="bg-rh-card rounded-xl p-3 shadow-card text-center">
                <p className="text-[10px] text-rh-muted uppercase tracking-wide mb-1">{label}</p>
                <p className={`text-[15px] font-bold ${color}`}>{value}</p>
              </div>
            ))}
          </div>

          <div className="bg-rh-card rounded-xl p-3 shadow-card mb-3">
            <p className="text-[11px] text-rh-muted mb-1">Wallet</p>
            <p className="text-[12px] font-mono text-rh-text">{trade.wallet_address}</p>
          </div>

          <div className="bg-rh-subtle rounded-xl p-3 mb-3 border border-rh-border">
            <p className="text-[10px] font-semibold text-rh-muted uppercase tracking-wide mb-1">
              Search in Polymarket app
            </p>
            <p className="text-[13px] font-medium text-rh-text leading-snug">
              "{trade.market_title.slice(0, 80)}"
            </p>
            <p className="text-[11px] text-rh-muted mt-1.5">
              Then tap <strong>{trade.outcome}</strong> → <strong>{trade.side}</strong>
            </p>
          </div>
          <a
            href="https://polymarket.com/us"
            className="block w-full py-3.5 rounded-xl bg-rh-green text-white text-[15px] font-bold text-center shadow-card"
          >
            Open Polymarket App
          </a>
        </div>
      )}
    </div>
  );
}

export default function ScannerFeed({ minUsdc }: { minUsdc: number }) {
  const [trades,   setTrades]   = useState<ScanTrade[]>([]);
  const [newIds,   setNewIds]   = useState<Set<string>>(new Set());
  const [alert,    setAlert]    = useState<ScanTrade | null>(null);
  const [loading,  setLoading]  = useState(true);
  const [lastScan, setLastScan] = useState("");
  const known = useRef<Set<string>>(new Set());

  async function refresh() {
    try {
      const fresh: ScanTrade[] = await api.scannerTrades(minUsdc) as ScanTrade[];
      const freshNew = fresh.filter(t => !known.current.has(t.id));
      freshNew.forEach(t => known.current.add(t.id));

      if (freshNew.length > 0 && trades.length > 0) {
        setNewIds(new Set(freshNew.map(t => t.id)));
        const top = [...freshNew].sort((a, b) => b.usdc_amount - a.usdc_amount)[0];
        setAlert(top);
        setTimeout(() => { setNewIds(new Set()); setAlert(null); }, 12_000);
      } else {
        fresh.forEach(t => known.current.add(t.id));
      }

      setTrades(fresh);
      setLastScan(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    } catch {}
    finally { setLoading(false); }
  }

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, POLL_MS);
    return () => clearInterval(id);
  }, [minUsdc]);

  return (
    <div className="flex flex-col h-full bg-rh-bg">
      {/* Alert banner */}
      {alert && (
        <div className="mx-4 mt-3 rounded-2xl bg-rh-green shadow-card p-4 slide-up flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-[12px] font-bold text-white">New large bet detected</p>
            <p className="text-[13px] text-white/90 truncate">{alert.market_title.slice(0, 55)}</p>
          </div>
          <span className="text-[18px] font-bold text-white shrink-0">{fmtUsd(alert.usdc_amount)}</span>
          <a href="https://polymarket.com/us"
             className="shrink-0 bg-white text-rh-green text-[13px] font-bold px-3 py-2 rounded-xl">
            Open App
          </a>
        </div>
      )}

      {/* Status bar */}
      <div className="flex items-center justify-between px-4 py-3 shrink-0">
        <p className="text-[12px] text-rh-muted">
          Any wallet · ≥${minUsdc} · last 15 min · resolves ≤2 days
        </p>
        <p className="text-[12px] text-rh-muted">
          {loading ? "Scanning…" : lastScan ? `${lastScan}` : ""}
          {!loading && trades.length > 0 && ` · ${trades.length} bets`}
        </p>
      </div>

      {/* Card list */}
      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex flex-col items-center justify-center h-full gap-3">
            <div className="w-8 h-8 rounded-full border-2 border-rh-dim border-t-rh-green animate-spin" />
            <p className="text-[13px] text-rh-muted">Scanning Polymarket…</p>
          </div>
        ) : trades.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full gap-2">
            <p className="text-[16px] font-semibold text-rh-text">No large bets right now</p>
            <p className="text-[13px] text-rh-muted">Refreshes every 30 seconds</p>
          </div>
        ) : (
          trades.map(t => (
            <ScannerCard key={t.id} trade={t} isNew={newIds.has(t.id)} />
          ))
        )}
      </div>
    </div>
  );
}
