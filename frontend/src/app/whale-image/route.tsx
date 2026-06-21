import { ImageResponse } from "next/og";

export const runtime = "edge";

const BACKEND = process.env.BACKEND_URL || "http://localhost:8001";

const fmtUsd = (n: number) =>
  n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(1)}M`
  : n >= 1_000   ? `$${(n / 1_000).toFixed(1)}K`
  : `$${n.toFixed(0)}`;

export async function GET() {
  let data: any = { available: false };
  try {
    const res = await fetch(`${BACKEND}/api/whale-of-day`, { cache: "no-store" });
    data = await res.json();
  } catch {}

  const isBuy = data.side === "BUY";
  const accent = isBuy ? "#00C805" : "#FF5000";

  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "column",
          background: "#000000",
          padding: "64px",
          fontFamily: "sans-serif",
        }}
      >
        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", gap: "16px", marginBottom: "16px" }}>
          <div style={{ fontSize: "44px" }}>🐋</div>
          <div style={{ fontSize: "30px", fontWeight: 800, color: "#888", letterSpacing: "4px" }}>
            WHALE OF THE DAY
          </div>
        </div>

        {data.available ? (
          <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center" }}>
            {/* Trader */}
            <div style={{ display: "flex", alignItems: "center", gap: "16px", marginBottom: "20px" }}>
              <div style={{ fontSize: "34px", fontWeight: 700, color: "#fff" }}>{data.trader}</div>
              {data.trader_profit > 0 && (
                <div style={{ fontSize: "26px", color: "#00C805", fontWeight: 600 }}>
                  +{fmtUsd(data.trader_profit)}/30d
                </div>
              )}
            </div>

            {/* Action line */}
            <div style={{ display: "flex", alignItems: "center", gap: "20px", marginBottom: "28px" }}>
              <div style={{
                fontSize: "30px", fontWeight: 800, color: "#000", background: accent,
                padding: "8px 24px", borderRadius: "12px",
              }}>
                {data.side} {data.outcome}
              </div>
              <div style={{ fontSize: "30px", color: "#aaa" }}>@ ${Number(data.price).toFixed(2)}</div>
            </div>

            {/* Market */}
            <div style={{ fontSize: "40px", fontWeight: 700, color: "#fff", lineHeight: 1.2, marginBottom: "36px", maxWidth: "1050px" }}>
              {String(data.market_title).slice(0, 90)}
            </div>

            {/* Big numbers */}
            <div style={{ display: "flex", gap: "64px" }}>
              <div style={{ display: "flex", flexDirection: "column" }}>
                <div style={{ fontSize: "22px", color: "#888" }}>BET SIZE</div>
                <div style={{ fontSize: "64px", fontWeight: 800, color: accent }}>
                  {fmtUsd(data.usdc_amount)}
                </div>
              </div>
              {data.potential_return_pct != null && (
                <div style={{ display: "flex", flexDirection: "column" }}>
                  <div style={{ fontSize: "22px", color: "#888" }}>IF CORRECT</div>
                  <div style={{ fontSize: "64px", fontWeight: 800, color: "#fff" }}>
                    +{Math.round(data.potential_return_pct)}%
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "center", fontSize: "40px", color: "#fff" }}>
            Tracking whales… check back soon
          </div>
        )}

        {/* Footer */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "2px solid #222", paddingTop: "24px" }}>
          <div style={{ fontSize: "28px", fontWeight: 700, color: "#fff" }}>copy-whales.vercel.app</div>
          <div style={{ fontSize: "24px", color: "#888" }}>Copy top Polymarket traders</div>
        </div>
      </div>
    ),
    { width: 1200, height: 630 }
  );
}
