"use client";
import { useState } from "react";
import { Wallet } from "@/lib/types";
import { api } from "@/lib/api";

const fmtPnl = (n: number) =>
  n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(1)}M`
  : n >= 1_000   ? `$${(n / 1_000).toFixed(0)}K`
  : `$${n.toFixed(0)}`;

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

interface Props {
  wallets: Wallet[];
  selected: string | null;
  onSelect: (w: Wallet) => void;
  onRefresh: () => void;
}

export default function Leaderboard({ wallets, selected, onSelect, onRefresh }: Props) {
  const [addAddr,  setAddAddr]  = useState("");
  const [addOpen,  setAddOpen]  = useState(false);
  const [adding,   setAdding]   = useState(false);
  const [err,      setErr]      = useState("");

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!addAddr.startsWith("0x")) { setErr("Must start with 0x"); return; }
    setAdding(true); setErr("");
    try {
      await api.addWallet(addAddr.trim());
      setAddAddr(""); setAddOpen(false); onRefresh();
    } catch { setErr("Invalid or not found"); }
    finally { setAdding(false); }
  }

  return (
    <div className="flex flex-col h-full bg-rh-white">
      {/* Header */}
      <div className="px-4 pt-4 pb-2 border-b border-rh-border">
        <div className="flex items-center justify-between mb-3">
          <p className="text-[11px] font-semibold text-rh-muted uppercase tracking-widest">
            Top Traders · 30-day
          </p>
          <button onClick={() => setAddOpen(!addOpen)}
            className="text-[13px] font-semibold text-rh-green">
            + Add
          </button>
        </div>

        {addOpen && (
          <form onSubmit={handleAdd} className="mb-2 space-y-2">
            <input
              value={addAddr}
              onChange={e => setAddAddr(e.target.value)}
              placeholder="0x… wallet address"
              className="w-full bg-rh-subtle border border-rh-border rounded-xl px-3 py-2.5 text-[13px] text-rh-text placeholder-rh-muted focus:outline-none focus:border-rh-green font-mono"
            />
            {err && <p className="text-[11px] text-rh-red">{err}</p>}
            <button type="submit" disabled={adding || !addAddr}
              className="w-full py-2.5 rounded-xl bg-rh-green text-white text-[13px] font-bold disabled:opacity-40">
              {adding ? "Adding…" : "Track Wallet"}
            </button>
          </form>
        )}
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto">
        {wallets.length === 0 ? (
          <div className="p-6 text-center text-rh-muted text-[13px]">Loading traders…</div>
        ) : (
          wallets.map(w => (
            <button
              key={w.address}
              onClick={() => onSelect(w)}
              className={`w-full text-left px-4 py-3 flex items-center gap-3 border-b border-rh-border transition-colors hover:bg-rh-subtle ${
                selected === w.address ? "bg-rh-subtle" : "bg-rh-white"
              }`}
            >
              {/* Rank badge */}
              <div className={`w-9 h-9 rounded-full flex items-center justify-center text-[12px] font-bold shrink-0 ${
                w.rank <= 3  ? "bg-rh-goldBg text-rh-gold"
                : w.rank <= 10 ? "bg-rh-greenBg text-rh-green"
                : "bg-rh-subtle text-rh-muted"
              }`}>
                {w.rank === 9999 ? "★" : w.rank}
              </div>

              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-semibold text-rh-text truncate">
                  {w.label || short(w.address)}
                </p>
                {w.label && (
                  <p className="text-[11px] text-rh-muted font-mono">{short(w.address)}</p>
                )}
              </div>

              {w.daily_profit > 0 && (
                <p className="text-[13px] font-bold text-rh-green shrink-0">
                  {fmtPnl(w.daily_profit)}
                </p>
              )}
            </button>
          ))
        )}
      </div>
    </div>
  );
}
