import { useEffect, useMemo, useState } from "react";
import { Card } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
} from "recharts";
import { TrendingUp, DollarSign, Users, FileText, Sparkles, Loader2 } from "lucide-react";
import { fetchAnalytics } from "@/services/platformService";

function formatMad(value: number): string {
  return `${value.toLocaleString("fr-FR")} MAD`;
}

function formatMonthLabel(month: string): string {
  const [, m] = month.split("-");
  const labels = ["Jan", "Fév", "Mar", "Avr", "Mai", "Juin", "Juil", "Août", "Sep", "Oct", "Nov", "Déc"];
  return labels[Number(m) - 1] ?? month;
}

export function Analytics() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<Awaited<ReturnType<typeof fetchAnalytics>> | null>(null);

  useEffect(() => {
    fetchAnalytics()
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  const revenueData = useMemo(() => {
    if (!data?.monthlyRevenue?.length) return [];
    return data.monthlyRevenue.map((row, i, arr) => ({
      month: formatMonthLabel(row.month),
      revenue: row.revenue,
      forecast: i < arr.length - 1 ? row.revenue : Math.round(row.revenue * 1.08),
    }));
  }, [data]);

  const customerGrowthData = useMemo(() => {
    if (!data?.customerGrowth?.length) return [];
    let cumulative = 0;
    return data.customerGrowth.map((row) => {
      cumulative += row.count;
      return {
        month: formatMonthLabel(row.month),
        nouveaux: row.count,
        actifs: cumulative,
      };
    });
  }, [data]);

  const documentVolumeData = useMemo(() => {
    if (!data?.documentVolume) return [];
    const vol = data.documentVolume;
    return [
      { category: "Devis", count: vol.devis ?? 0 },
      { category: "Factures", count: vol.factures ?? 0 },
      { category: "Livraisons", count: vol.livraisons ?? 0 },
    ];
  }, [data]);

  const aiAccuracyData = useMemo(() => {
    if (!data?.aiStats) return [];
    const stats = data.aiStats;
    const items = [
      { metric: "Confiance", score: stats.averageConfidence ?? 0 },
      { metric: "Succès", score: stats.successRate ?? 0 },
    ];
    if (stats.statusBreakdown?.length) {
      for (const item of stats.statusBreakdown) {
        items.push({ metric: item.name, score: item.value });
      }
    }
    if (stats.documentTypeBreakdown?.length) {
      const maxDoc = Math.max(...stats.documentTypeBreakdown.map((d) => d.value), 1);
      for (const item of stats.documentTypeBreakdown) {
        items.push({ metric: item.name, score: Math.round((item.value / maxDoc) * 100) });
      }
    }
    return items.slice(0, 5);
  }, [data]);

  const topServices = useMemo(() => {
    if (!data?.topServices?.length) return [];
    return data.topServices.map((s) => ({
      name: s.name,
      revenue: formatMad(s.revenue ?? 0),
      count: s.count,
      growth: 0,
    }));
  }, [data]);

  const heatmapLookup = useMemo(() => {
    const map = new Map<string, number>();
    for (const cell of data?.heatmap ?? []) {
      map.set(`${cell.day}-${cell.hour}`, cell.value);
    }
    return map;
  }, [data]);

  const weekdayRows = [
    { label: "Lun", day: 1 },
    { label: "Mar", day: 2 },
    { label: "Mer", day: 3 },
    { label: "Jeu", day: 4 },
    { label: "Ven", day: 5 },
  ];
  const hourCols = [8, 10, 12, 14, 16, 18];

  const kpis = data?.kpis;

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center p-6">
        <Loader2 className="h-8 w-8 animate-spin text-[#6D5DFC]" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      {/* Key Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6">
        <Card className="p-6">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-lg bg-[#10B981]/10 flex items-center justify-center">
              <DollarSign className="w-5 h-5 text-[#10B981]" />
            </div>
            <p className="text-sm text-muted-foreground">CA Prévisionnel</p>
          </div>
          <p className="text-2xl font-semibold">{formatMad(kpis?.monthlyRevenue ?? 0)}</p>
          <p className="text-xs text-[#10B981] mt-1">+{kpis?.revenueGrowth ?? 0}% encaissement</p>
        </Card>

        <Card className="p-6">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-lg bg-[#6D5DFC]/10 flex items-center justify-center">
              <TrendingUp className="w-5 h-5 text-[#6D5DFC]" />
            </div>
            <p className="text-sm text-muted-foreground">Croissance</p>
          </div>
          <p className="text-2xl font-semibold">+{kpis?.revenueGrowth ?? 0}%</p>
          <p className="text-xs text-[#10B981] mt-1">Sur 6 mois</p>
        </Card>

        <Card className="p-6">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-lg bg-[#3B82F6]/10 flex items-center justify-center">
              <Users className="w-5 h-5 text-[#3B82F6]" />
            </div>
            <p className="text-sm text-muted-foreground">Rétention</p>
          </div>
          <p className="text-2xl font-semibold">{kpis?.activeClients ?? 0}</p>
          <p className="text-xs text-[#10B981] mt-1">{kpis?.clientGrowth ?? 0} clients actifs</p>
        </Card>

        <Card className="p-6">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-lg bg-[#F59E0B]/10 flex items-center justify-center">
              <FileText className="w-5 h-5 text-[#F59E0B]" />
            </div>
            <p className="text-sm text-muted-foreground">Conversion</p>
          </div>
          <p className="text-2xl font-semibold">{kpis?.conversionRate ?? 0}%</p>
          <p className="text-xs text-[#10B981] mt-1">Devis acceptés</p>
        </Card>

        <Card className="p-6">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-lg bg-[#8B5CF6]/10 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-[#8B5CF6]" />
            </div>
            <p className="text-sm text-muted-foreground">IA Précision</p>
          </div>
          <p className="text-2xl font-semibold">{kpis?.aiAccuracy ?? 0}%</p>
          <p className="text-xs text-[#10B981] mt-1">{kpis?.processingTime ?? "—"} traitement</p>
        </Card>
      </div>

      {/* Revenue Forecast */}
      <Card className="p-6">
        <h3 className="text-lg font-semibold mb-4">Chiffre d'Affaires & Prévisions</h3>
        {revenueData.length > 0 ? (
          <ResponsiveContainer width="100%" height={350}>
            <AreaChart data={revenueData}>
              <defs>
                <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6D5DFC" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#6D5DFC" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="colorForecast" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10B981" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
              <XAxis dataKey="month" stroke="#64748B" />
              <YAxis stroke="#64748B" />
              <Tooltip />
              <Legend />
              <Area
                type="monotone"
                dataKey="revenue"
                stroke="#6D5DFC"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#colorRevenue)"
                name="CA Réel"
              />
              <Area
                type="monotone"
                dataKey="forecast"
                stroke="#10B981"
                strokeWidth={2}
                strokeDasharray="5 5"
                fillOpacity={1}
                fill="url(#colorForecast)"
                name="Prévision"
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <p className="text-sm text-muted-foreground py-12 text-center">Aucune donnée de revenus</p>
        )}
      </Card>

      {/* Customer Growth & Document Volume */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6">
          <h3 className="text-lg font-semibold mb-4">Croissance Clients</h3>
          {customerGrowthData.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={customerGrowthData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="month" stroke="#64748B" />
                <YAxis stroke="#64748B" />
                <Tooltip />
                <Legend />
                <Bar dataKey="nouveaux" fill="#6D5DFC" radius={[8, 8, 0, 0]} name="Nouveaux" />
                <Bar dataKey="actifs" fill="#10B981" radius={[8, 8, 0, 0]} name="Actifs" />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-sm text-muted-foreground py-12 text-center">Aucune donnée clients</p>
          )}
        </Card>

        <Card className="p-6">
          <h3 className="text-lg font-semibold mb-4">Volume de Documents</h3>
          {documentVolumeData.some((d) => d.count > 0) ? (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={documentVolumeData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis type="number" stroke="#64748B" />
                <YAxis dataKey="category" type="category" stroke="#64748B" />
                <Tooltip />
                <Bar dataKey="count" fill="#6D5DFC" radius={[0, 8, 8, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-sm text-muted-foreground py-12 text-center">Aucun document</p>
          )}
        </Card>
      </div>

      {/* AI Accuracy Radar */}
      <Card className="p-6">
        <h3 className="text-lg font-semibold mb-4">Précision de l'IA par Catégorie</h3>
        {aiAccuracyData.length > 0 ? (
          <ResponsiveContainer width="100%" height={400}>
            <RadarChart data={aiAccuracyData}>
              <PolarGrid stroke="#e5e7eb" />
              <PolarAngleAxis dataKey="metric" stroke="#64748B" />
              <PolarRadiusAxis angle={90} domain={[0, 100]} stroke="#64748B" />
              <Radar
                name="Score de précision"
                dataKey="score"
                stroke="#6D5DFC"
                fill="#6D5DFC"
                fillOpacity={0.3}
                strokeWidth={2}
              />
              <Tooltip />
            </RadarChart>
          </ResponsiveContainer>
        ) : (
          <p className="text-sm text-muted-foreground py-12 text-center">Aucune session IA</p>
        )}
      </Card>

      {/* Top Services */}
      <Card className="p-6">
        <h3 className="text-lg font-semibold mb-4">Services les Plus Performants</h3>
        <div className="space-y-4">
          {topServices.length > 0 ? (
            topServices.map((service, index) => (
              <div key={index} className="flex items-center justify-between p-4 bg-muted/30 rounded-lg">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-1">
                    <span className="text-lg font-semibold text-muted-foreground">#{index + 1}</span>
                    <span className="font-medium">{service.name}</span>
                    {service.growth > 0 && (
                      <Badge className="bg-[#10B981] text-white">+{service.growth}%</Badge>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground">{service.count} devis</p>
                </div>
                <div className="text-right">
                  <p className="text-lg font-semibold text-[#10B981]">{service.revenue}</p>
                </div>
              </div>
            ))
          ) : (
            <p className="text-sm text-muted-foreground">Aucun service</p>
          )}
        </div>
      </Card>

      {/* Activity Heatmap */}
      <Card className="p-6">
        <h3 className="text-lg font-semibold mb-4">Heatmap d'Activité par Jour et Heure</h3>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr>
                <th className="text-left p-2 text-sm font-medium text-muted-foreground">Jour</th>
                <th className="p-2 text-sm font-medium text-muted-foreground">8h</th>
                <th className="p-2 text-sm font-medium text-muted-foreground">10h</th>
                <th className="p-2 text-sm font-medium text-muted-foreground">12h</th>
                <th className="p-2 text-sm font-medium text-muted-foreground">14h</th>
                <th className="p-2 text-sm font-medium text-muted-foreground">16h</th>
                <th className="p-2 text-sm font-medium text-muted-foreground">18h</th>
              </tr>
            </thead>
            <tbody>
              {weekdayRows.map(({ label, day }) => (
                <tr key={label}>
                  <td className="p-2 font-medium">{label}</td>
                  {hourCols.map((hour) => {
                    const value = heatmapLookup.get(`${day}-${hour}`) ?? 0;
                    return (
                      <td key={hour} className="p-2">
                        <div
                          className="w-16 h-12 rounded flex items-center justify-center font-medium"
                          style={{
                            backgroundColor: `rgba(109, 93, 252, ${Math.min(value / 10, 1)})`,
                            color: value > 5 ? "white" : "#64748B",
                          }}
                        >
                          {value}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-muted-foreground mt-4">
          Nombre de documents générés par tranche horaire
        </p>
      </Card>
    </div>
  );
}
