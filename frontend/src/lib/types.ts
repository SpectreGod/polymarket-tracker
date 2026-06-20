export interface Wallet {
  address: string;
  rank: number;
  daily_profit: number;
  trade_count_24h: number;
  is_custom: boolean;
  label: string | null;
  last_updated: string | null;
}

export interface Trade {
  id: string;
  wallet_address: string;
  wallet_rank: number | null;
  wallet_daily_profit: number | null;
  wallet_label: string | null;
  market_title: string;
  outcome: string;
  side: string;
  size: number;
  price: number;
  usdc_amount: number;
  timestamp: string;
  market_url: string;
  potential_return_pct: number | null;
  is_new?: boolean;
}

export interface Stats {
  tracked_wallets: number;
  total_trades: number;
  trades_1h: number;
  trades_24h: number;
  poll_interval: number;
}
