"use client";
import { Stats } from "@/lib/types";
import { Activity, Bell, TrendingUp, Users, Zap } from "lucide-react";

interface Props {
  stats: Stats | null;
}

export default function StatsBar({ stats }: Props) {
  const items = [
    {
      icon: <Users size={14} />,
      label: "Whales Tracked",
      value: stats?.tracked_wallets ?? "—",
      color: "text-neon-blue",
    },
    {
      icon: <Activity size={14} />,
      label: "Trades / 1h",
      value: stats?.trades_1h ?? "—",
      color: "text-neon-green",
    },
    {
      icon: <TrendingUp size={14} />,
      label: "Trades / 24h",
      value: stats?.trades_24h ?? "—",
      color: "text-neon-yellow",
    },
    {
      icon: <Zap size={14} />,
      label: "Poll Interval",
      value: stats ? `${stats.poll_interval}s` : "—",
      color: "text-neon-purple",
    },
    {
      icon: <Bell size={14} />,
      label: "Alerts",
      value: stats?.alerts_configured ? "Active" : "Off",
      color: stats?.alerts_configured ? "text-neon-green" : "text-gray-500",
    },
  ];

  return (
    <div className="flex items-center gap-6 flex-wrap">
      {items.map((item) => (
        <div key={item.label} className="flex items-center gap-2">
          <span className={`${item.color} opacity-70`}>{item.icon}</span>
          <span className="text-gray-500 text-xs">{item.label}:</span>
          <span className={`${item.color} text-sm font-semibold`}>{item.value}</span>
        </div>
      ))}
    </div>
  );
}
