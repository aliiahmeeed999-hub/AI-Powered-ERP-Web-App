import type { ReactNode } from "react";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import { filterChartSlices, type ChartSlice } from "@/lib/chartUtils";

export type { ChartSlice };
export { filterChartSlices };

interface AppPieChartProps {
  data: ChartSlice[];
  size?: number;
  innerRadius?: number;
  outerRadius?: number;
  centerLabel?: ReactNode;
  showLegend?: boolean;
  formatLegend?: (item: ChartSlice, total: number) => string;
  formatTooltip?: (value: number, name: string) => string;
}

export function AppPieChart({
  data,
  size = 220,
  innerRadius = 0,
  outerRadius,
  centerLabel,
  showLegend = true,
  formatLegend,
  formatTooltip,
}: AppPieChartProps) {
  const slices = filterChartSlices(data);
  if (slices.length === 0) return null;

  const total = slices.reduce((sum, item) => sum + item.value, 0);
  const multiSlice = slices.length > 1;
  const resolvedOuter = outerRadius ?? (innerRadius > 0 ? size * 0.41 : size * 0.36);
  const resolvedInner = innerRadius > 0 ? innerRadius : undefined;

  return (
    <div className="w-full">
      <div className="relative mx-auto" style={{ width: size, height: size }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
            <Pie
              data={slices}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={resolvedInner}
              outerRadius={resolvedOuter}
              startAngle={90}
              endAngle={-270}
              paddingAngle={multiSlice ? 2 : 0}
              cornerRadius={multiSlice ? 3 : 0}
              stroke="none"
              isAnimationActive={false}
            >
              {slices.map((entry) => (
                <Cell key={entry.name} fill={entry.color} stroke="none" />
              ))}
            </Pie>
            <Tooltip
              formatter={(value: number, name: string) => [
                formatTooltip ? formatTooltip(value, name) : value,
                name,
              ]}
              contentStyle={{
                borderRadius: 12,
                border: "1px solid hsl(var(--border))",
                backgroundColor: "hsl(var(--card))",
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        {centerLabel && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            {centerLabel}
          </div>
        )}
      </div>

      {showLegend && (
        <ul className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-2">
          {slices.map((item) => {
            const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
            const label = formatLegend
              ? formatLegend(item, total)
              : `${item.name} (${pct}%)`;
            return (
              <li key={item.name} className="flex items-center gap-2 text-xs text-muted-foreground">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
                <span>{label}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
