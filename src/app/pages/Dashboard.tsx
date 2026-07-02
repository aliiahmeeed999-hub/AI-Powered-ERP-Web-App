import { useEffect, useMemo, useState, useCallback } from "react";
import { useNavigate } from "react-router";
import { connectSocket, getSocket, SOCKET_EVENTS } from "@/services/socketService";
import { useTheme } from "next-themes";
import {
  Users,
  FileText,
  Truck,
  Receipt,
  Sparkles,
  Loader2,
} from "lucide-react";
import { Card } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { AppPieChart } from "../components/charts/AppPieChart";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { fetchDashboard } from "@/services/platformService";

type DashboardData = Awaited<ReturnType<typeof fetchDashboard>>;

function formatMad(value: number): string {
  return `${value.toLocaleString("fr-FR")} MAD`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

const TYPE_COLORS = {
  quote: "#6366F1",
  invoice: "#3B82F6",
  delivery: "#F59E0B",
};

export function Dashboard() {
  const navigate = useNavigate();
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const chartGrid = isDark ? "rgba(255,255,255,0.08)" : "#E2E8F0";
  const chartTick = isDark ? "#94A3B8" : "#8E8EA0";
  const tooltipStyle = isDark
    ? {
        borderRadius: 12,
        border: "1px solid rgba(255,255,255,0.1)",
        backgroundColor: "#121826",
        color: "#E8EAF2",
        boxShadow: "0 8px 20px rgba(0,0,0,0.35)",
      }
    : {
        borderRadius: 12,
        border: "1px solid #F1F2F7",
        boxShadow: "0 8px 20px rgba(0,0,0,0.08)",
      };
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<DashboardData | null>(null);

  useEffect(() => {
    const load = () => {
      fetchDashboard()
        .then(setData)
        .catch(() => setData(null))
        .finally(() => setLoading(false));
    };
    load();
    connectSocket();
    const socket = getSocket();
    const onRefresh = () => {
      setLoading(true);
      load();
    };
    socket?.on(SOCKET_EVENTS.DASHBOARD_REFRESH, onRefresh);
    return () => {
      socket?.off(SOCKET_EVENTS.DASHBOARD_REFRESH, onRefresh);
    };
  }, []);

  const statCards = useMemo(() => {
    if (!data) return [];
    const { summary } = data;
    return [
      {
        label: "Clients",
        value: String(summary.clients),
        sub: "Total enregistrés",
        icon: Users,
        color: "#10B981",
        href: "/clients",
      },
      {
        label: "Devis",
        value: String(summary.quotes.count),
        sub: summary.quotes.totalAmount > 0 ? formatMad(summary.quotes.totalAmount) : "Aucun montant",
        icon: FileText,
        color: "#6366F1",
        href: "/quotes",
      },
      {
        label: "Bons de livraison",
        value: String(summary.deliveries.count),
        sub: "Total livraisons",
        icon: Truck,
        color: "#F59E0B",
        href: "/delivery-notes",
      },
      {
        label: "Factures",
        value: String(summary.invoices.count),
        sub: summary.invoices.totalAmount > 0 ? formatMad(summary.invoices.totalAmount) : "Aucun montant",
        icon: Receipt,
        color: "#3B82F6",
        href: "/invoices",
      },
    ];
  }, [data]);

  const breakdownTotal = useMemo(() => {
    if (!data?.documentBreakdown?.length) return 0;
    return data.documentBreakdown.reduce((sum, item) => sum + item.value, 0);
  }, [data]);

  const topBreakdown = data?.documentBreakdown?.[0];

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center erp-page">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex h-64 items-center justify-center erp-page text-sm text-muted-foreground">
        Impossible de charger le tableau de bord
      </div>
    );
  }

  return (
    <div className="erp-page bg-background text-foreground">
      <div>
        <p className="text-xs uppercase tracking-[0.24em] text-muted-foreground sm:text-sm">Vue d&apos;ensemble</p>
        <h1 className="mt-2 text-xl font-semibold sm:text-2xl">Tableau de bord</h1>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <Card
              key={card.label}
              className="cursor-pointer p-5 transition-shadow hover:shadow-md"
              onClick={() => navigate(card.href)}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm text-muted-foreground">{card.label}</p>
                  <p className="mt-2 text-2xl font-semibold sm:text-3xl">{card.value}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{card.sub}</p>
                </div>
                <div
                  className="grid h-10 w-10 place-items-center rounded-xl"
                  style={{ backgroundColor: `${card.color}18`, color: card.color }}
                >
                  <Icon className="h-5 w-5" />
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-4 sm:p-6">
          <p className="text-sm font-medium uppercase tracking-[0.16em] text-muted-foreground">
            Répartition des documents
          </p>
          <div className="mt-6 flex flex-col items-center gap-6 sm:flex-row sm:items-center sm:justify-around">
            {breakdownTotal > 0 ? (
              <AppPieChart
                data={data.documentBreakdown}
                size={200}
                innerRadius={62}
                outerRadius={82}
                showLegend={false}
                centerLabel={
                  <div className="text-center">
                    <p className="text-2xl font-semibold">{breakdownTotal}</p>
                    <p className="text-xs text-muted-foreground">Documents</p>
                  </div>
                }
              />
            ) : (
              <div className="flex h-[200px] w-[200px] items-center justify-center text-sm text-muted-foreground">
                Aucun document
              </div>
            )}
            <div className="w-full max-w-xs space-y-3">
              {data.documentBreakdown.map((item) => (
                <div key={item.name} className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                    <span>{item.name}</span>
                  </div>
                  <span className="font-medium">{item.value}</span>
                </div>
              ))}
              {topBreakdown && breakdownTotal > 0 && (
                <p className="pt-2 text-xs text-muted-foreground">
                  Type le plus fréquent : {topBreakdown.name}
                </p>
              )}
            </div>
          </div>
        </Card>

        <Card className="p-4 sm:p-6">
          <p className="text-sm font-medium uppercase tracking-[0.16em] text-muted-foreground">
            Top clients (CA)
          </p>
          <div className="mt-6 space-y-3">
            {data.topClients.length > 0 ? (
              data.topClients.map((client, index) => (
                <div
                  key={client.name}
                  className="flex items-center justify-between gap-4 border-b border-border pb-3 last:border-0 last:pb-0"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-primary">
                      {index + 1}
                    </span>
                    <span className="truncate font-medium">{client.name}</span>
                  </div>
                  <span className="shrink-0 text-sm font-semibold erp-text-success">
                    {formatMad(client.revenue)}
                  </span>
                </div>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">Aucun client pour le moment</p>
            )}
          </div>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Card className="p-4 sm:p-6">
          <p className="text-sm font-medium uppercase tracking-[0.16em] text-muted-foreground">
            Dernières factures (montant TTC)
          </p>
          <div className="mt-6 h-[300px]">
            {data.invoiceChart.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.invoiceChart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke={chartGrid} vertical={false} strokeDasharray="3 3" />
                  <XAxis
                    dataKey="id"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: chartTick, fontSize: 11 }}
                    interval={0}
                    angle={-20}
                    textAnchor="end"
                    height={50}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: chartTick, fontSize: 12 }}
                    width={48}
                    tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                  />
                  <Tooltip
                    formatter={(value: number) => [formatMad(value), "Montant TTC"]}
                    labelFormatter={(label) => String(label)}
                    contentStyle={tooltipStyle}
                  />
                  <Bar dataKey="amount" fill="#3B82F6" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                Aucune facture enregistrée
              </div>
            )}
          </div>
        </Card>

        <Card className="p-4 sm:p-6">
          <p className="text-sm font-medium uppercase tracking-[0.16em] text-muted-foreground">
            Saisie Magique IA
          </p>
          <div className="mt-6 space-y-4">
            <div className="erp-surface-muted flex items-center gap-3 p-4">
              <div className="grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <p className="text-2xl font-semibold">{data.ai.sessions}</p>
                <p className="text-xs text-muted-foreground">Sessions IA</p>
              </div>
            </div>
            <div className="rounded-xl border border-border p-4">
              <p className="text-2xl font-semibold">{data.ai.documentsGenerated}</p>
              <p className="text-xs text-muted-foreground">Documents générés par l&apos;IA</p>
            </div>
            <button
              type="button"
              className="w-full rounded-xl border border-primary/30 px-4 py-2 text-sm font-medium text-primary hover:bg-primary/10"
              onClick={() => navigate("/ai-magic")}
            >
              Ouvrir Saisie Magique IA
            </button>
          </div>
        </Card>
      </div>

      <Card className="p-4 sm:p-6">
        <p className="text-sm font-medium uppercase tracking-[0.16em] text-muted-foreground">
          Activité récente
        </p>
        <div className="mt-6 overflow-x-auto">
          {data.recentActivity.length > 0 ? (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className="pb-3 pr-4 font-medium">Document</th>
                  <th className="pb-3 pr-4 font-medium">Type</th>
                  <th className="pb-3 pr-4 font-medium">Client</th>
                  <th className="pb-3 pr-4 font-medium">Montant</th>
                  <th className="pb-3 pr-4 font-medium">Date</th>
                  <th className="pb-3 font-medium" />
                </tr>
              </thead>
              <tbody>
                {data.recentActivity.map((item) => (
                  <tr key={`${item.type}-${item.id}`} className="border-b border-border last:border-0">
                    <td className="py-3 pr-4 font-medium">{item.id}</td>
                    <td className="py-3 pr-4">
                      <Badge
                        variant="outline"
                        style={{
                          borderColor: TYPE_COLORS[item.type],
                          color: TYPE_COLORS[item.type],
                        }}
                      >
                        {item.typeLabel}
                      </Badge>
                    </td>
                    <td className="py-3 pr-4">{item.client}</td>
                    <td className="py-3 pr-4">{item.amount ?? "—"}</td>
                    <td className="py-3 pr-4 text-muted-foreground">{formatDate(item.date)}</td>
                    <td className="py-3 text-right">
                      {item.aiGenerated && (
                        <Badge variant="outline" className="border-primary text-primary text-[10px]">
                          IA
                        </Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-sm text-muted-foreground">Aucune activité récente</p>
          )}
        </div>
      </Card>
    </div>
  );
}
