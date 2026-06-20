"use client";
import { useEffect, useRef, useState } from "react";
import { Trade } from "@/lib/types";
import TradeCard from "./TradeCard";
import { api } from "@/lib/api";

const POLL_MS = 15_000;

const fmtUsd = (n: number) =>
  n >= 1_000 ? `$${(n / 1_000).toFixed(1)}K` : `$${n.toFixed(0)}`;

interface Props { initialTrades: Trade[]; filter: "all" | "high-return"; }

export default function LiveFeed({ initialTrades, filter }: Props) {
  const [trades, setTrades] = useState<Trade[]>(initialTrades);
  const [newIds, setNewIds] = useState<Set<string>>(new Set());
  const [alert,  setAlert]  = useState<Trade | null>(null);
  const known = useRef(new Set(initialTrades.map(t => t.id)));

  async function refresh() {
    try {
      const fresh: Trade[] = await api.recentTrades(6, 200);
      const freshNew = fresh.filter(t => !known.current.has(t.id));
      freshNew.forEach(t => known.current.add(t.id));
      if (freshNew.length > 0 && trades.length > 0) {
        setNewIds(new Set(freshNew.map(t => t.id)));
        const top = [...freshNew].sort((a, b) => (b.usdc_amount || 0) - (a.usdc_amount || 0))[0];
        setAlert(top);
        setTimeout(() => { setNewIds(new Set()); setAlert(null); }, 10_000);
      } else {
        fresh.forEach(t => known.current.add(t.id));
      }
      setTrades(fresh);
    } catch {}
  }

  useEffect(() => {
    const id = setInterval(refresh, POLL_MS);
    return () => clearInterval(id);
  }, []);

  const displayed = filter === "high-return"
    ? trades.filter(t => (t.potential_return_pct ?? 0) > 100)
    : trades;

  return (
    <div className="flex flex-col h-full bg-rh-bg">
      {alert && (
        <div className="mx-4 mt-3 rounded-2xl bg-rh-green shadow-card p-4 slide-up flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-[12px] font-bold text-white">
              {alert.wallet_label || `Rank #${alert.wallet_rank}`} just traded
            </p>
            <p className="text-[13px] text-white/90 truncate">{alert.market_title.slice(0, 55)}</p>
          </div>
          <span className="text-[18px] font-bold text-white shrink-0">{fmtUsd(alert.usdc_amount)}</span>
          <a href="https://polymarket.com/us"
             className="shrink-0 bg-white text-rh-green text-[13px] font-bold px-3 py-2 rounded-xl">
            Open App
          </a>
        </div>
      )}

      <div className="flex-1 overflow-y-auto">
        {displayed.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full gap-2">
            <p className="text-[16px] font-semibold text-rh-text">No trades yet</p>
            <p className="text-[13px] text-rh-muted">Checking every {POLL_MS / 1000}s</p>
          </div>
        ) : (
          displayed.map(t => <TradeCard key={t.id} trade={t} isNew={newIds.has(t.id)} />)
        )}
      </div>
    </div>
  );
}
