"use client";
import { useEffect, useState } from "react";
import { Wallet, Trade } from "@/lib/types";
import TradeCard from "./TradeCard";
import { api } from "@/lib/api";

const short = (a: string) => `${a.slice(0, 8)}…${a.slice(-6)}`;
const fmtPnl = (n: number) =>
  n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(2)}M`
  : n >= 1_000   ? `$${(n / 1_000).toFixed(0)}K`
  : `$${n.toFixed(0)}`;

export default function WalletModal({ wallet, onClose }: { wallet: Wallet; onClose: () => void }) {
  const [trades,  setTrades]  = useState<Trade[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.recentTrades(168, 100).then((all: any) => {
      setTrades((all as Trade[]).filter(t => t.wallet_address === wallet.address));
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [wallet.address]);

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center p-0 md:p-4"
         style={{ background: "rgba(0,0,0,0.4)" }}
         onClick={onClose}>
      <div
        className="w-full md:max-w-lg max-h-[92vh] flex flex-col bg-rh-white rounded-t-3xl md:rounded-3xl shadow-modal overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Drag handle */}
        <div className="w-10 h-1 rounded-full bg-rh-dim mx-auto mt-3 mb-1 shrink-0 md:hidden" />

        {/* Header */}
        <div className="px-5 py-4 border-b border-rh-border shrink-0">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[18px] font-bold text-rh-text">
                {wallet.label || short(wallet.address)}
              </p>
              {wallet.label && (
                <p className="text-[12px] text-rh-muted font-mono mt-0.5">{short(wallet.address)}</p>
              )}
            </div>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-rh-subtle flex items-center justify-center text-rh-muted text-xl ml-3 shrink-0"
            >
              ×
            </button>
          </div>
        </div>

        {/* Big profit number */}
        {wallet.daily_profit > 0 && (
          <div className="px-5 py-5 border-b border-rh-border shrink-0">
            <p className="text-[11px] font-semibold text-rh-muted uppercase tracking-wider mb-1">
              30-Day Profit
            </p>
            <p className="text-[36px] font-bold text-rh-green leading-none">
              {fmtPnl(wallet.daily_profit)}
            </p>
            <p className="text-[13px] text-rh-muted mt-1">Rank #{wallet.rank}</p>
          </div>
        )}

        {/* Action buttons */}
        <div className="flex gap-3 px-5 py-3 border-b border-rh-border shrink-0">
          {/* Non-/us/ path + new tab = opens in browser (shows full portfolio),
              not the app which can't display other users' profiles */}
          <a href={`https://polymarket.com/profile/${wallet.address}`}
             target="_blank" rel="noopener noreferrer"
             className="flex-1 py-2.5 rounded-xl bg-rh-green text-white text-center text-[13px] font-semibold">
            View Portfolio →
          </a>
          <a href={`https://polygonscan.com/address/${wallet.address}`}
             target="_blank" rel="noopener noreferrer"
             className="flex-1 py-2.5 rounded-xl border border-rh-border text-rh-text text-center text-[13px] font-semibold">
            Polygonscan →
          </a>
        </div>

        {/* Trade history */}
        <div className="flex-1 overflow-y-auto bg-rh-bg">
          {loading ? (
            <div className="flex items-center justify-center h-32">
              <div className="w-8 h-8 rounded-full border-2 border-rh-dim border-t-rh-green animate-spin" />
            </div>
          ) : trades.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-32 gap-1">
              <p className="text-[15px] font-semibold text-rh-text">No recent trades</p>
              <p className="text-[13px] text-rh-muted">Last 7 days</p>
            </div>
          ) : (
            trades.map(t => <TradeCard key={t.id} trade={t} />)
          )}
        </div>
      </div>
    </div>
  );
}
