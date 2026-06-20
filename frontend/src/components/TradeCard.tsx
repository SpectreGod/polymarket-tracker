"use client";
import { useState } from "react";
import { Trade } from "@/lib/types";

interface Props { trade: Trade; isNew?: boolean; }

function timeAgo(ts: string) {
  const s = Math.max(0, (Date.now() - new Date(ts).getTime()) / 1000);
  if (s < 60)    return `${Math.round(s)}s ago`;
  if (s < 3600)  return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

const fmtUsd = (n: number) =>
  n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(1)}M`
  : n >= 1_000   ? `$${(n / 1_000).toFixed(1)}K`
  : `$${n.toFixed(0)}`;

export default function TradeCard({ trade, isNew }: Props) {
  const [open, setOpen] = useState(isNew ?? false);
  const isBuy = trade.side === "BUY";
  const ret   = trade.potential_return_pct;
  const label = trade.wallet_label
    ? `${trade.wallet_label}${trade.wallet_rank ? ` · #${trade.wallet_rank}` : ""}`
    : trade.wallet_rank ? `Rank #${trade.wallet_rank}` : short(trade.wallet_address);

  return (
    <div className={`${isNew ? "flash-new" : ""}`}>
      <button
        onClick={() => setOpen(!open)}
        className="w-full text-left bg-rh-card hover:bg-rh-subtle active:bg-rh-subtle transition-colors px-4 py-4 flex items-center gap-3 border-b border-rh-border"
      >
        {/* Circle badge */}
        <div className={`w-11 h-11 rounded-full flex-col items-center justify-center text-center shrink-0 flex ${
          isBuy ? "bg-rh-greenBg" : "bg-rh-redBg"
        }`}>
          <span className={`text-[10px] font-bold leading-none ${isBuy ? "text-rh-green" : "text-rh-red"}`}>
            {trade.side}
          </span>
          <span className={`text-[11px] font-semibold leading-tight mt-0.5 ${isBuy ? "text-rh-green" : "text-rh-red"}`}>
            {trade.outcome}
          </span>
        </div>

        {/* Center text */}
        <div className="flex-1 min-w-0 text-left">
          <p className="text-[14px] font-medium text-rh-text leading-snug line-clamp-2">
            {trade.market_title}
          </p>
          <p className="text-[12px] text-rh-muted mt-0.5">
            {label} · {timeAgo(trade.timestamp)}
          </p>
        </div>

        {/* Right: amount + return */}
        <div className="text-right shrink-0">
          <p className={`text-[16px] font-bold ${isBuy ? "text-rh-green" : "text-rh-red"}`}>
            {fmtUsd(trade.usdc_amount)}
          </p>
          {ret != null && (
            <p className="text-[11px] text-rh-muted mt-0.5">
              +{ret.toFixed(0)}% if win
            </p>
          )}
        </div>

        {isNew && (
          <span className="w-2 h-2 rounded-full bg-rh-green shrink-0" />
        )}
      </button>

      {/* Expanded detail */}
      {open && (
        <div className="bg-rh-subtle border-b border-rh-border px-4 pb-4 pt-3 slide-up">
          {/* Stat pills */}
          <div className="grid grid-cols-3 gap-3 mb-4">
            {[
              { label: "Bet Size",  value: fmtUsd(trade.usdc_amount),   color: isBuy ? "text-rh-green" : "text-rh-red" },
              { label: "Price",     value: `$${trade.price.toFixed(3)}`,  color: "text-rh-text" },
              { label: "If Correct",value: ret != null ? `+${ret.toFixed(0)}%` : "—", color: "text-rh-text" },
            ].map(({ label, value, color }) => (
              <div key={label} className="bg-rh-card rounded-xl p-3 shadow-card text-center">
                <p className="text-[10px] text-rh-muted uppercase tracking-wide mb-1">{label}</p>
                <p className={`text-[15px] font-bold ${color}`}>{value}</p>
              </div>
            ))}
          </div>

          {/* CTA */}
          {/* Search tip */}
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
