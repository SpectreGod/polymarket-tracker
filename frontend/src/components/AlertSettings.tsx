"use client";
import { useState } from "react";
import { Bell, BellOff, MessageCircle, Phone } from "lucide-react";
import { api } from "@/lib/api";

export default function AlertSettings() {
  const [phone, setPhone] = useState("");
  const [minSize, setMinSize] = useState(100);
  const [maxRank, setMaxRank] = useState(20);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [expanded, setExpanded] = useState(false);

  async function save() {
    if (!phone) return;
    setStatus("saving");
    try {
      await api.subscribeAlerts(phone, minSize, maxRank);
      setStatus("saved");
      setTimeout(() => setStatus("idle"), 3000);
    } catch {
      setStatus("error");
      setTimeout(() => setStatus("idle"), 3000);
    }
  }

  return (
    <div className="bg-bg-card border border-bg-border rounded-xl overflow-hidden">
      <button
        className="w-full flex items-center justify-between px-4 py-3"
        onClick={() => setExpanded(!expanded)}
      >
        <div className="flex items-center gap-2">
          <Bell size={15} className="text-neon-yellow" />
          <span className="text-sm font-semibold text-gray-200">Trade Alerts</span>
          <span className="text-xs text-gray-600">SMS &amp; WhatsApp</span>
        </div>
        <span className="text-xs text-gray-500">{expanded ? "▲" : "▼"}</span>
      </button>

      {expanded && (
        <div className="border-t border-bg-border px-4 pb-4 pt-3 space-y-4">
          {/* How it works */}
          <div className="text-xs text-gray-500 bg-bg-elevated rounded-lg p-3 border border-bg-border">
            <p className="font-semibold text-gray-400 mb-1">How alerts work:</p>
            <p>When a top whale places a trade ≥ your min size, you get a text message with exactly what to copy and a direct link to the market. Powered by Twilio — add keys to <code className="text-neon-purple">.env</code> to activate.</p>
          </div>

          {/* Inputs */}
          <div className="space-y-3">
            <div>
              <label className="block text-xs text-gray-500 mb-1">
                <Phone size={11} className="inline mr-1" />
                Your phone number (E.164 format, e.g. +15551234567)
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+15551234567"
                className="w-full bg-bg-elevated border border-bg-border rounded-lg px-3 py-2 text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-neon-yellow"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-gray-500 mb-1">
                  Min trade size (USDC)
                </label>
                <input
                  type="number"
                  value={minSize}
                  onChange={(e) => setMinSize(Number(e.target.value))}
                  min={0}
                  className="w-full bg-bg-elevated border border-bg-border rounded-lg px-3 py-2 text-sm text-gray-200 focus:outline-none focus:border-neon-yellow"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">
                  Only alert top N wallets
                </label>
                <input
                  type="number"
                  value={maxRank}
                  onChange={(e) => setMaxRank(Number(e.target.value))}
                  min={1}
                  max={50}
                  className="w-full bg-bg-elevated border border-bg-border rounded-lg px-3 py-2 text-sm text-gray-200 focus:outline-none focus:border-neon-yellow"
                />
              </div>
            </div>
          </div>

          <button
            onClick={save}
            disabled={!phone || status === "saving"}
            className={`w-full py-2.5 rounded-lg text-sm font-semibold transition-all ${
              status === "saved"
                ? "bg-neon-green/20 text-neon-green border border-neon-green/40"
                : status === "error"
                ? "bg-neon-red/20 text-neon-red border border-neon-red/40"
                : "bg-neon-yellow/10 text-neon-yellow border border-neon-yellow/30 hover:bg-neon-yellow/20 disabled:opacity-40"
            }`}
          >
            {status === "saving" ? "Saving…" : status === "saved" ? "✓ Alerts Saved!" : status === "error" ? "Error — check backend" : "Save Alert Settings"}
          </button>

          <div className="flex gap-4 text-xs text-gray-600">
            <span className="flex items-center gap-1"><MessageCircle size={11} /> WhatsApp (recommended)</span>
            <span className="flex items-center gap-1"><Phone size={11} /> SMS fallback</span>
          </div>
        </div>
      )}
    </div>
  );
}
