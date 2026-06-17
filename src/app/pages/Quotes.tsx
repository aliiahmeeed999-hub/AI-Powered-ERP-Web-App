import { useCallback, useEffect, useMemo, useState } from "react";
import { Search, Plus, FileText, Eye, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Card } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "../components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui/table";
import { useDocuments } from "@/hooks/useDocuments";
import {
  createQuote,
  fetchDocumentStats,
  fetchQuote,
} from "@/services/documentService";
import { CreateDocumentDialog } from "../components/documents/CreateDocumentDialog";
import { DocumentPreviewPanel } from "../components/documents/DocumentPreviewPanel";
import { mapQuoteToDocument } from "@/lib/documentTemplates/mapDocumentData";
import type { Quote } from "@/types/documents";

function formatMad(value: number): string {
  return `${value.toLocaleString("fr-FR")} MAD`;
}

type QuoteDetail = Quote & {
  amountHT?: number | null;
  amountTTC?: number | null;
  clientPhone?: string | null;
  clientIce?: string | null;
  lineItems?: Array<{ description: string; quantity: number; unitPrice: number; total: number }>;
};

export function Quotes() {
  const [searchQuery, setSearchQuery] = useState("");
  const [stats, setStats] = useState<Awaited<ReturnType<typeof fetchDocumentStats>> | null>(null);
  const [viewOpen, setViewOpen] = useState(false);
  const [viewLoading, setViewLoading] = useState(false);
  const [quoteDetail, setQuoteDetail] = useState<QuoteDetail | null>(null);
  const [previewQuote, setPreviewQuote] = useState<QuoteDetail | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const { data: quotes, loading, error, reload } = useDocuments("quotes");

  const loadStats = useCallback(async () => {
    try {
      const data = await fetchDocumentStats();
      setStats(data);
    } catch {
      /* stats are non-blocking */
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const filteredQuotes = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return quotes.filter((quote) => {
      if (!query) return true;
      return (
        quote.id.toLowerCase().includes(query) ||
        quote.client.toLowerCase().includes(query)
      );
    });
  }, [quotes, searchQuery]);

  const firstQuote = filteredQuotes[0] ?? quotes[0];

  useEffect(() => {
    if (!firstQuote) {
      setPreviewQuote(null);
      return;
    }
    fetchQuote(firstQuote.id)
      .then((detail) => setPreviewQuote(detail as QuoteDetail))
      .catch(() => setPreviewQuote(firstQuote as QuoteDetail));
  }, [firstQuote]);

  const handleView = async (id: string) => {
    setViewOpen(true);
    setViewLoading(true);
    setQuoteDetail(null);
    try {
      const detail = await fetchQuote(id);
      setQuoteDetail(detail as QuoteDetail);
      setPreviewQuote(detail as QuoteDetail);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur de chargement");
      setViewOpen(false);
    } finally {
      setViewLoading(false);
    }
  };

  const handleCreate = async (payload: { clientId: string; service: string; amountHT: number }) => {
    const quote = await createQuote(payload);
    toast.success(`Devis ${quote.id} créé`);
    await reload();
    await loadStats();
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center p-6">
        <Loader2 className="h-8 w-8 animate-spin text-[#6D5DFC]" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-end">
        <Button className="bg-[#6D5DFC] hover:bg-[#6D5DFC]/90" onClick={() => setCreateOpen(true)}>
          <Plus className="w-5 h-5 mr-2" />
          Nouveau Devis
        </Button>
      </div>

      <CreateDocumentDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Nouveau Devis"
        onSubmit={handleCreate}
      />

      {error && (
        <Card className="border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</Card>
      )}

      <Card className="p-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Rechercher un devis..."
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
              <TableHead>Numéro</TableHead>
              <TableHead>Client</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Montant TTC</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredQuotes.map((quote) => (
              <TableRow key={quote.id}>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-[#6D5DFC]" />
                    <span className="font-medium">{quote.id}</span>
                    {quote.aiGenerated && (
                      <Badge variant="outline" className="text-[10px] border-[#6366F1] text-[#6366F1]">
                        <Sparkles className="w-3 h-3 mr-1" />
                        IA
                      </Badge>
                    )}
                  </div>
                </TableCell>
                <TableCell>{quote.client}</TableCell>
                <TableCell>{quote.date}</TableCell>
                <TableCell className="font-medium">{quote.amount}</TableCell>
                <TableCell>
                  <Button variant="outline" size="sm" onClick={() => handleView(quote.id)}>
                    <Eye className="w-4 h-4 mr-1" />
                    Voir
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <DocumentPreviewPanel
        title={`Aperçu Devis - ${previewQuote?.id ?? "—"}`}
        data={previewQuote ? mapQuoteToDocument(previewQuote) : null}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="p-6">
          <p className="text-sm text-muted-foreground mb-1">Total Devis</p>
          <p className="text-2xl font-semibold">{stats?.quotes.total ?? quotes.length}</p>
        </Card>
        <Card className="p-6">
          <p className="text-sm text-muted-foreground mb-1">Montant Total</p>
          <p className="text-2xl font-semibold text-[#6D5DFC]">
            {formatMad(stats?.quotes.totalAmount ?? 0)}
          </p>
        </Card>
      </div>

      <Dialog open={viewOpen} onOpenChange={setViewOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Détail du devis</DialogTitle>
          </DialogHeader>
          {viewLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-8 w-8 animate-spin text-[#6D5DFC]" />
            </div>
          ) : quoteDetail ? (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-muted-foreground">Numéro</p>
                  <p className="font-medium">{quoteDetail.id}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Client</p>
                  <p className="font-medium">{quoteDetail.client}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Date</p>
                  <p className="font-medium">{quoteDetail.date}</p>
                </div>
                {quoteDetail.service && (
                  <div className="col-span-2">
                    <p className="text-muted-foreground">Service</p>
                    <p className="font-medium">{quoteDetail.service}</p>
                  </div>
                )}
                <div>
                  <p className="text-muted-foreground">Montant HT</p>
                  <p className="font-medium">
                    {quoteDetail.amountHT != null ? formatMad(quoteDetail.amountHT) : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Montant TTC</p>
                  <p className="font-medium text-[#6D5DFC]">{quoteDetail.amount}</p>
                </div>
              </div>
              {quoteDetail.lineItems && quoteDetail.lineItems.length > 0 && (
                <div>
                  <p className="text-muted-foreground mb-2">Lignes</p>
                  <div className="rounded-lg border divide-y">
                    {quoteDetail.lineItems.map((item, index) => (
                      <div key={index} className="flex justify-between p-3">
                        <span>{item.description}</span>
                        <span className="font-medium">{formatMad(item.total)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
