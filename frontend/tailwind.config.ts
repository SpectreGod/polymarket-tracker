import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        rh: {
          bg:       "#f5f5f5",
          white:    "#ffffff",
          card:     "#ffffff",
          border:   "#e8e8e8",
          subtle:   "#f0f0f0",
          muted:    "#888888",
          dim:      "#d0d0d0",
          text:     "#1a1a1a",
          subtext:  "#555555",
          green:    "#00C805",
          greenBg:  "#e8f9e8",
          red:      "#FF5000",
          redBg:    "#fff0eb",
          gold:     "#D4AC0D",
          goldBg:   "#fdf8e8",
          blue:     "#5AC8FA",
          purple:   "#7B61FF",
        },
      },
      boxShadow: {
        card: "0 1px 3px rgba(0,0,0,0.08), 0 1px 2px rgba(0,0,0,0.04)",
        "card-hover": "0 4px 12px rgba(0,0,0,0.1), 0 2px 4px rgba(0,0,0,0.06)",
        modal: "0 20px 60px rgba(0,0,0,0.15)",
      },
    },
  },
  plugins: [],
};
export default config;
