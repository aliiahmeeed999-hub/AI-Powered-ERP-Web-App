import { LucideIcon, TrendingUp, TrendingDown } from "lucide-react";
import { Card } from "../ui/card";

interface KPICardProps {
  title: string;
  value: string;
  trend: number;
  icon: LucideIcon;
  color: string;
}

export function KPICard({ title, value, trend, icon: Icon, color }: KPICardProps) {
  const isPositive = trend >= 0;

  return (
    <Card className="p-6 hover:shadow-lg transition-shadow">
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <p className="text-sm text-muted-foreground mb-1">{title}</p>
          <h3 className="text-2xl font-semibold mb-2">{value}</h3>
          <div className="flex items-center gap-1">
            {isPositive ? (
              <TrendingUp className="w-4 h-4 erp-text-success" />
            ) : (
              <TrendingDown className="w-4 h-4 erp-text-danger" />
            )}
            <span
              className={`text-sm font-medium ${
                isPositive ? "erp-text-success" : "erp-text-danger"
              }`}
            >
              {isPositive ? "+" : ""}
              {trend}%
            </span>
            <span className="text-sm text-muted-foreground">vs mois dernier</span>
          </div>
        </div>
        <div
          className="w-10 h-10 rounded-lg flex items-center justify-center"
          style={{ backgroundColor: `${color}15` }}
        >
          <Icon className="w-5 h-5" style={{ color }} />
        </div>
      </div>
    </Card>
  );
}
