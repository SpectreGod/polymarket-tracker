"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const POLL_MS = 30_000;

interface Leg {
  market_title: string;
  outcome: string;
  side: string;
  price: number;
  usdc_amount: number;
  wallet_label: string | null;
  wallet_rank: number | null;
  timestamp: string;
  ends?: string;
}

interface Parlay {
  legs: Leg[];
  n_legs: number;
  combined_prob: number;
  roll_multiplier: number;
  label: string;
}

function timeAgo(ts: string) {
  const s = Math.max(0, (Date.now() - new Date(ts).getTime()) / 1000);
  if (s < 60)   return `${Math.round(s)}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  return `${Math.round(s / 3600)}h ago`;
}

function ParlayCard({ parlay, betAmount }: { parlay: Parlay; betAmount: number }) {
  const [copied, setCopied] = useState(false);
  const rollPayout = Math.round(betAmount * parlay.roll_multiplier);
  const rollProfit = rollPayout - betAmount;

  function copyAll() {
    const lines = [
      `WHALE PARLAY — ${parlay.label} (${parlay.n_legs} legs)`,
      `Start with $${betAmount} → roll winnings into each next bet`,
      `If all ${parlay.n_legs} hit: $${betAmount} → $${rollPayout} (+${Math.round((rollPayout / betAmount - 1) * 100)}%)`,
      `Combined probability: ${parlay.combined_prob}%`,
      ``,
      ...parlay.legs.map((leg, i) => {
        const payout = (betAmount / leg.price).toFixed(2);
        return `Leg ${i + 1}: Search "${leg.market_title}" → BUY ${leg.outcome} @ $${leg.price.toFixed(2)}`;
      }),
    ].join("\n");
    navigator.clipboard.writeText(lines).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    });
  }

  return (
    <div className="bg-rh-card rounded-2xl shadow-card overflow-hidden mb-4 mx-4">
      {/* Header */}
      <div className="px-4 pt-4 pb-3 border-b border-rh-border">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[11px] font-bold uppercase tracking-widest text-rh-muted">
                {parlay.label} Parlay
              </span>
              <span className="text-[11px] bg-rh-greenBg text-rh-green font-semibold px-2 py-0.5 rounded-full">
                {parlay.n_legs} legs
              </span>
            </div>
            <p className="text-[32px] font-bold text-rh-text leading-none">
              {parlay.roll_multiplier}×
            </p>
            <p className="text-[13px] text-rh-muted mt-1">
              Bet <strong className="text-rh-text">${betAmount}</strong> → if all hit →{" "}
              <strong className="text-rh-green">${rollPayout}</strong>
            </p>
          </div>
          <div className="text-right shrink-0">
            <p className="text-[11px] text-rh-muted mb-1">Chance all hit</p>
            <p className="text-[22px] font-bold text-rh-text">{parlay.combined_prob}%</p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 mt-4">
          {[
            { label: "Legs",    value: parlay.n_legs.toString() },
            { label: "Return",  value: `${parlay.roll_multiplier}×` },
            { label: "Profit",  value: `+$${rollProfit}` },
          ].map(({ label, value }) => (
            <div key={label} className="bg-rh-subtle rounded-xl p-3 text-center">
              <p className="text-[10px] text-rh-muted mb-0.5">{label}</p>
              <p className="text-[15px] font-bold text-rh-text">{value}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Step-by-step instructions */}
      <div className="px-4 py-3 border-b border-rh-border">
        <p className="text-[11px] font-bold uppercase tracking-widest text-rh-muted mb-3">
          Trades to place — in order
        </p>
        <div className="space-y-3">
          {parlay.legs.map((leg, i) => {
            const legPayout = (betAmount / leg.price).toFixed(0);
            const trader = leg.wallet_label || (leg.wallet_rank ? `#${leg.wallet_rank}` : "Whale");
            const prob = Math.round(leg.price * 100);
            return (
              <div key={i} className="flex gap-3 items-start">
                {/* Number */}
                <div className="w-7 h-7 rounded-full bg-rh-green flex items-center justify-center shrink-0 mt-0.5">
                  <span className="text-[12px] font-bold text-white">{i + 1}</span>
                </div>
                <div className="flex-1 min-w-0">
                  {/* Search term */}
                  <p className="text-[12px] font-semibold text-rh-muted uppercase tracking-wide mb-0.5">
                    Search in Polymarket:
                  </p>
                  <p className="text-[13px] font-medium text-rh-text leading-snug">
                    "{leg.market_title}"
                  </p>
                  {/* Action */}
                  <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                    <span className="text-[12px] font-bold text-rh-green bg-rh-greenBg px-2 py-0.5 rounded-lg">
                      BUY {leg.outcome}
                    </span>
                    <span className="text-[12px] text-rh-muted">@ ${leg.price.toFixed(2)}</span>
                    <span className="text-[12px] text-rh-muted">· {prob}% odds</span>
                  </div>
                  {/* Payout chain */}
                  <p className="text-[11px] text-rh-muted mt-1">
                    Bet ${i === 0 ? betAmount : "winnings from leg " + i} → collect ~${legPayout} · {trader} · {timeAgo(leg.timestamp)}
                  </p>
                  {leg.ends && (
                    <p className="text-[11px] text-rh-green font-medium mt-0.5">{leg.ends}</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* How it works */}
      <div className="px-4 py-3 border-b border-rh-border bg-rh-subtle">
        <p className="text-[11px] font-bold text-rh-muted uppercase tracking-widest mb-1">How to execute</p>
        <p className="text-[12px] text-rh-subtext leading-relaxed">
          Open Polymarket app → search the market name → BUY {parlay.legs[0]?.outcome}.
          When leg 1 resolves, collect winnings → search leg 2 → bet all → repeat.
          All markets resolve today or tomorrow.
        </p>
      </div>

      {/* Actions */}
      <div className="p-4 flex gap-3">
        <a
          href="https://polymarket.com/us"
          className="flex-1 py-3 rounded-xl bg-rh-green text-white text-[14px] font-bold text-center"
        >
          Open Polymarket App
        </a>
        <button
          onClick={copyAll}
          className="px-5 py-3 rounded-xl border border-rh-border text-rh-text text-[13px] font-semibold"
        >
          {copied ? "Copied ✓" : "Copy All"}
        </button>
      </div>
    </div>
  );
}

export default function ParlayTab() {
  const [parlays,  setParlays]  = useState<Parlay[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [betAmt,   setBetAmt]   = useState(25);
  const [selected, setSelected] = useState("Power");

  async function load() {
    try {
      const data = await api.parlay();
      const list: Parlay[] = Array.isArray(data) ? data : [];
      setParlays(list);
      if (list.length && !list.find(p => p.label === selected)) {
        setSelected(list[0].label);
      }
    } catch {
      setParlays([]);
    }
    finally { setLoading(false); }
  }

  useEffect(() => {
    load();
    const id = setInterval(load, POLL_MS);
    return () => clearInterval(id);
  }, []);

  const active = parlays.find(p => p.label === selected) ?? parlays[0];

  return (
    <div className="flex flex-col h-full bg-rh-bg overflow-y-auto">
      {/* Controls */}
      <div className="bg-rh-white border-b border-rh-border px-4 py-4 shrink-0">
        {/* Bet size */}
        <p className="text-[11px] font-semibold text-rh-muted uppercase tracking-widest mb-2">
          Starting bet (roll winnings through each leg)
        </p>
        <div className="flex gap-2 mb-4 flex-wrap">
          {[5, 10, 25, 50, 100].map(amt => (
            <button
              key={amt}
              onClick={() => setBetAmt(amt)}
              className={`px-4 py-2 rounded-xl text-[13px] font-semibold border transition-colors ${
                betAmt === amt
                  ? "bg-rh-green text-white border-rh-green"
                  : "border-rh-border text-rh-text bg-rh-white"
              }`}
            >
              ${amt}
            </button>
          ))}
        </div>

        {/* Size selector */}
        {parlays.length > 0 && (
          <>
            <p className="text-[11px] font-semibold text-rh-muted uppercase tracking-widest mb-2">
              Parlay size
            </p>
            <div className="flex gap-2">
              {parlays.map(p => (
                <button
                  key={p.label}
                  onClick={() => setSelected(p.label)}
                  className={`flex-1 py-2.5 rounded-xl text-[12px] font-semibold border transition-colors ${
                    selected === p.label
                      ? "bg-rh-text text-white border-rh-text"
                      : "border-rh-border text-rh-subtext bg-rh-white"
                  }`}
                >
                  {p.label}
                  <span className="block text-[10px] font-normal opacity-60">
                    {p.n_legs} legs · {p.roll_multiplier}×
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Card */}
      <div className="pt-4 pb-8">
        {loading ? (
          <div className="flex flex-col items-center justify-center h-64 gap-3">
            <div className="w-8 h-8 rounded-full border-2 border-rh-dim border-t-rh-green animate-spin" />
            <p className="text-[13px] text-rh-muted">Building parlay from whale trades…</p>
          </div>
        ) : !active ? (
          <div className="flex flex-col items-center justify-center h-64 gap-2 px-6 text-center">
            <p className="text-[16px] font-semibold text-rh-text">No parlay available yet</p>
            <p className="text-[13px] text-rh-muted">
              Not enough whale BUY trades with good odds right now. Check back soon.
            </p>
            <button onClick={load}
              className="mt-3 px-6 py-2.5 rounded-xl bg-rh-green text-white text-[13px] font-bold">
              Refresh
            </button>
          </div>
        ) : (
          <ParlayCard parlay={active} betAmount={betAmt} />
        )}
      </div>
    </div>
  );
}
