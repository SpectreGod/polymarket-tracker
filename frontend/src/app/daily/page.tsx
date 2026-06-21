import type { Metadata } from "next";

const SITE = "https://copy-whales.vercel.app";
const IMG  = `${SITE}/whale-image`;

export const metadata: Metadata = {
  title: "🐋 Whale of the Day — Polymarket Whale Tracker",
  description: "The biggest bet placed by a top Polymarket trader today. Copy the whales making millions.",
  openGraph: {
    title: "🐋 Whale of the Day",
    description: "The biggest bet from a top Polymarket trader today. Copy the whales.",
    url: `${SITE}/daily`,
    images: [{ url: IMG, width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    title: "🐋 Whale of the Day — Polymarket Whale Tracker",
    description: "The biggest bet from a top Polymarket trader today. Copy the whales.",
    images: [IMG],
  },
};

export default function DailyPage() {
  const tweetText = encodeURIComponent(
    "🐋 The biggest Polymarket whale bet of the day 👇\nCopy the traders making millions:"
  );
  const tweetUrl = `https://twitter.com/intent/tweet?text=${tweetText}&url=${encodeURIComponent(SITE + "/daily")}`;

  return (
    <div style={{
      minHeight: "100vh", background: "#f5f5f5", display: "flex",
      flexDirection: "column", alignItems: "center", justifyContent: "center",
      padding: "24px", fontFamily: "-apple-system, sans-serif",
    }}>
      <div style={{
        background: "#fff", borderRadius: "20px", padding: "20px",
        boxShadow: "0 4px 20px rgba(0,0,0,0.1)", maxWidth: "640px", width: "100%",
      }}>
        {/* The shareable image, rendered live */}
        <img
          src="/whale-image"
          alt="Whale of the Day"
          style={{ width: "100%", borderRadius: "12px", display: "block" }}
        />

        <div style={{ display: "flex", gap: "12px", marginTop: "16px" }}>
          <a href={tweetUrl} target="_blank" rel="noopener noreferrer"
            style={{
              flex: 1, padding: "14px", borderRadius: "12px", background: "#000",
              color: "#fff", fontWeight: 700, fontSize: "15px", textAlign: "center",
              textDecoration: "none",
            }}>
            Share on X →
          </a>
          <a href={SITE}
            style={{
              flex: 1, padding: "14px", borderRadius: "12px", background: "#00C805",
              color: "#fff", fontWeight: 700, fontSize: "15px", textAlign: "center",
              textDecoration: "none",
            }}>
            See Live Whale Feed →
          </a>
        </div>

        <p style={{ fontSize: "12px", color: "#888", textAlign: "center", marginTop: "16px" }}>
          Updates daily · copy-whales.vercel.app
        </p>
      </div>
    </div>
  );
}
