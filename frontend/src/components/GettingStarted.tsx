"use client";
import { ExternalLink } from "lucide-react";

export default function GettingStarted() {
  return (
    <div className="bg-bg-card border border-neon-purple/30 rounded-xl p-6 space-y-5">
      <div className="flex items-center gap-3">
        <span className="text-3xl">🐋</span>
        <div>
          <h2 className="text-lg font-bold text-white">Start Tracking Whales</h2>
          <p className="text-sm text-gray-500">3 steps to copy profitable traders</p>
        </div>
      </div>

      <div className="space-y-4">
        {/* Step 1 */}
        <div className="flex gap-4">
          <div className="w-8 h-8 rounded-full bg-neon-purple/20 border border-neon-purple/40 flex items-center justify-center text-sm font-bold text-neon-purple shrink-0">
            1
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Find whale wallets on Polymarket</p>
            <p className="text-xs text-gray-500 mt-1">
              Go to the Polymarket leaderboard → copy an address → paste it into{" "}
              <span className="text-neon-purple">"Track Wallet"</span> in the left panel.
            </p>
            <a
              href="https://polymarket.com/leaderboard"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 mt-1.5 text-xs text-neon-blue hover:underline"
            >
              polymarket.com/leaderboard <ExternalLink size={10} />
            </a>
          </div>
        </div>

        {/* Step 2 */}
        <div className="flex gap-4">
          <div className="w-8 h-8 rounded-full bg-neon-green/20 border border-neon-green/40 flex items-center justify-center text-sm font-bold text-neon-green shrink-0">
            2
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Set up SMS/WhatsApp alerts</p>
            <p className="text-xs text-gray-500 mt-1">
              Add your Twilio keys to <code className="text-neon-purple">backend/.env</code> and enter
              your phone number in the <span className="text-neon-yellow">Trade Alerts</span> section below.
            </p>
            <a
              href="https://console.twilio.com"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 mt-1.5 text-xs text-neon-blue hover:underline"
            >
              Get free Twilio account <ExternalLink size={10} />
            </a>
          </div>
        </div>

        {/* Step 3 */}
        <div className="flex gap-4">
          <div className="w-8 h-8 rounded-full bg-neon-yellow/20 border border-neon-yellow/40 flex items-center justify-center text-sm font-bold text-neon-yellow shrink-0">
            3
          </div>
          <div>
            <p className="text-sm font-semibold text-white">
              (Optional) Enable auto-discovery
            </p>
            <p className="text-xs text-gray-500 mt-1">
              Add a free Alchemy Polygon key to{" "}
              <code className="text-neon-purple">ALCHEMY_API_KEY</code> in{" "}
              <code className="text-neon-purple">backend/.env</code> — the tracker will then
              automatically find the top 50 wallets from on-chain exchange events.
            </p>
            <a
              href="https://alchemy.com"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 mt-1.5 text-xs text-neon-blue hover:underline"
            >
              Free Alchemy account → Polygon Mainnet <ExternalLink size={10} />
            </a>
          </div>
        </div>
      </div>

      <div className="bg-bg-elevated rounded-lg p-3 border border-bg-border text-xs text-gray-500">
        <span className="text-neon-green font-semibold">Tip:</span> Some Polymarket whales are making
        $10k–$100k/day. The tracker polls their wallets every 30 seconds and texts you the moment they
        place a trade — giving you the same entry price.
      </div>
    </div>
  );
}
