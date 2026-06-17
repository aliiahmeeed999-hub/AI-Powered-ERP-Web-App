import { useMemo, useState } from "react";
import { Search, Sparkles, FileText, Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Card } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui/table";
import { AppPieChart } from "../components/charts/AppPieChart";
import { useAIHistory } from "@/hooks/useAIHistory";
import { exportAIHistory } from "@/services/platformService";

export function AIHistory() {
  const [searchQuery, setSearchQuery] = useState("");
  const [exporting, setExporting] = useState(false);
  const { history, stats, loading, error } = useAIHistory();

  const handleExport = async () => {
    setExporting(true);
    try {
      await exportAIHistory();
      toast.success("Historique exporté");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Export échoué");
    } finally {
      setExporting(false);
    }
  };

  const filteredHistory = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return history;

    return history.filter(
      (entry) =>
        entry.prompt.toLowerCase().includes(query) ||
        entry.extractedData.client.toLowerCase().includes(query) ||
        entry.extractedData.service.toLowerCase().includes(query) ||
        entry.documentsGenerated.some((doc) => doc.toLowerCase().includes(query)),
    );
  }, [history, searchQuery]);

  const successData = stats?.statusBreakdown ?? [];
  const documentTypes = stats?.documentTypeBreakdown ?? [];

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center p-6">
        <Loader2 className="h-8 w-8 animate-spin text-[#6D5DFC]" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Historique complet des conversations avec le chatbot Saisie Magique IA
        </p>
        <Button
          variant="outline"
          disabled={history.length === 0 || exporting}
          onClick={handleExport}
        >
          {exporting ? (
            <Loader2 className="w-5 h-5 mr-2 animate-spin" />
          ) : (
            <Download className="w-5 h-5 mr-2" />
          )}
          Exporter
        </Button>
      </div>

      {error && (
        <Card className="border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6">
          <h3 className="text-lg font-semibold mb-4">Taux de Réussite IA</h3>
          {history.length === 0 ? (
            <p className="text-sm text-muted-foreground py-16 text-center">
              Aucune session IA pour le moment. Utilisez Saisie Magique IA pour commencer.
            </p>
          ) : (
            <>
              <AppPieChart
                data={successData}
                size={220}
                formatLegend={(item, total) =>
                  `${item.name} ${total > 0 ? Math.round((item.value / total) * 100) : 0}%`
                }
                formatTooltip={(value, name) =>
                  `${name}: ${value} session${value > 1 ? "s" : ""}`
                }
              />
              <div className="text-center mt-4">
                <p className="text-2xl font-semibold text-[#10B981]">{stats?.successRate ?? 0}%</p>
                <p className="text-sm text-muted-foreground">Taux de succès global</p>
              </div>
            </>
          )}
        </Card>

        <Card className="p-6">
          <h3 className="text-lg font-semibold mb-4">Documents Générés par Type</h3>
          {history.length === 0 ? (
            <p className="text-sm text-muted-foreground py-16 text-center">
              Les statistiques apparaîtront après vos premières générations.
            </p>
          ) : (
            <AppPieChart
              data={documentTypes}
              size={220}
              formatLegend={(item) => `${item.name}: ${item.value}`}
              formatTooltip={(value, name) => `${name}: ${value}`}
            />
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <Card className="p-6">
          <div className="flex items-center gap-3 mb-2">
            <Sparkles className="w-5 h-5 text-[#6D5DFC]" />
            <p className="text-sm text-muted-foreground">Traitements IA</p>
          </div>
          <p className="text-2xl font-semibold">{stats?.totalSessions ?? 0}</p>
        </Card>
        <Card className="p-6">
          <div className="flex items-center gap-3 mb-2">
            <FileText className="w-5 h-5 text-[#10B981]" />
            <p className="text-sm text-muted-foreground">Documents créés</p>
          </div>
          <p className="text-2xl font-semibold">{stats?.totalDocuments ?? 0}</p>
        </Card>
        <Card className="p-6">
          <p className="text-sm text-muted-foreground mb-2">Confiance moyenne</p>
          <p className="text-2xl font-semibold text-[#6D5DFC]">
            {stats?.averageConfidence ?? 0}%
          </p>
        </Card>
        <Card className="p-6">
          <p className="text-sm text-muted-foreground mb-2">Temps moyen</p>
          <p className="text-2xl font-semibold">
            {stats?.averageProcessingTimeMs
              ? `${(stats.averageProcessingTimeMs / 1000).toFixed(1)}s`
              : "—"}
          </p>
        </Card>
      </div>

      <Card className="p-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Rechercher dans l'historique..."
            className="pl-9 bg-input-background"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </Card>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date & Heure</TableHead>
              <TableHead>Prompt / Source</TableHead>
              <TableHead>Données Extraites</TableHead>
              <TableHead>Confiance</TableHead>
              <TableHead>Documents</TableHead>
              <TableHead>Statut</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredHistory.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-12 text-center text-muted-foreground">
                  {history.length === 0
                    ? "Aucun historique. Générez des documents via Saisie Magique IA."
                    : "Aucun résultat pour cette recherche."}
                </TableCell>
              </TableRow>
            ) : (
              filteredHistory.map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell className="text-sm">{entry.timestamp}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      {entry.extractedData.sourceType === "voice" && (
                        <Badge variant="outline" className="text-[10px] shrink-0">Voix</Badge>
                      )}
                      {entry.extractedData.sourceType === "document" && (
                        <Badge variant="outline" className="text-[10px] shrink-0">Document</Badge>
                      )}
                      <p className="text-sm max-w-xs truncate" title={entry.prompt}>
                        {entry.prompt}
                      </p>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="space-y-1">
                      <p className="text-sm">
                        <span className="font-medium">Client:</span> {entry.extractedData.client}
                      </p>
                      <p className="text-sm">
                        <span className="font-medium">Service:</span> {entry.extractedData.service}
                      </p>
                      <p className="text-sm">
                        <span className="font-medium">Montant:</span> {entry.extractedData.amount}
                      </p>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={`${
                        entry.confidence >= 95
                          ? "border-[#10B981] text-[#10B981]"
                          : entry.confidence >= 85
                          ? "border-[#F59E0B] text-[#F59E0B]"
                          : "border-[#EF4444] text-[#EF4444]"
                      }`}
                    >
                      {entry.confidence}%
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {entry.documentsGenerated.map((doc, idx) => (
                        <Badge key={idx} variant="secondary" className="text-xs">
                          {doc}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge
                      className={
                        entry.status === "Succès"
                          ? "bg-[#10B981] text-white"
                          : entry.status === "Partiel"
                          ? "bg-[#F59E0B] text-white"
                          : "bg-[#EF4444] text-white"
                      }
                    >
                      {entry.status}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
