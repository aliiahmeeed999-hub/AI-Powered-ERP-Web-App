import { useCallback, useEffect, useMemo, useState } from "react";
import { Search, Plus, FileText, Loader2, Sparkles, ArrowRightLeft, Truck, Trash2 } from "lucide-react";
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
import { useDocuments } from "@/hooks/useDocuments";
import { useClearDocumentIdFromUrl, useDocumentIdFromUrl } from "@/hooks/useDocumentIdFromUrl";
import {
  createQuote,
  fetchDocumentStats,
  fetchQuote,
  updateQuoteLineItems,
  convertQuote,
  deleteQuote,
} from "@/services/documentService";
import { CreateDocumentDialog } from "../components/documents/CreateDocumentDialog";
import { DocumentPreviewPanel } from "../components/documents/DocumentPreviewPanel";
import { DocumentLineItemsPanel } from "../components/documents/DocumentLineItemsPanel";
import { DocumentDeleteDialog } from "../components/documents/DocumentDeleteDialog";
import { DocumentDetailsPanel } from "../components/documents/DocumentDetailsPanel";
import { mapQuoteToDocument } from "@/lib/documentTemplates/mapDocumentData";
import type { DocumentLineItemInput } from "@/types/lineItems";
import type { Quote } from "@/types/documents";
import { MobileRecordCard, MobileRecordRow } from "../components/ui/mobile-record-card";

function formatMad(value: number): string {
  return `${value.toLocaleString("fr-FR")} MAD`;
}

type QuoteDetail = Quote & {
  amountHT?: number | null;
  amountTTC?: number | null;
  clientPhone?: string | null;
  clientEmail?: string | null;
  clientIce?: string | null;
  lineItems?: Array<{ description: string; quantity: number; unitPrice: number; total: number }>;
};

export function Quotes() {
  const [searchQuery, setSearchQuery] = useState("");
  const [stats, setStats] = useState<Awaited<ReturnType<typeof fetchDocumentStats>> | null>(null);
  const [selectedQuoteId, setSelectedQuoteId] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewQuote, setPreviewQuote] = useState<QuoteDetail | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const { data: quotes, loading, error, reload } = useDocuments("quotes");
  const clearDocumentIdFromUrl = useClearDocumentIdFromUrl();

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

  useEffect(() => {
    if (filteredQuotes.length === 0) {
      setSelectedQuoteId(null);
      setPreviewQuote(null);
      return;
    }

    const stillVisible = filteredQuotes.some((quote) => quote.id === selectedQuoteId);
    if (!selectedQuoteId || !stillVisible) {
      setSelectedQuoteId(filteredQuotes[0].id);
    }
  }, [filteredQuotes, selectedQuoteId]);

  useEffect(() => {
    if (!selectedQuoteId || loading) {
      if (!selectedQuoteId) setPreviewQuote(null);
      return;
    }

    if (!filteredQuotes.some((quote) => quote.id === selectedQuoteId)) {
      return;
    }

    let cancelled = false;
    setPreviewLoading(true);

    fetchQuote(selectedQuoteId)
      .then((detail) => {
        if (!cancelled) setPreviewQuote(detail as QuoteDetail);
      })
      .catch((err) => {
        if (cancelled) return;
        const fallback = filteredQuotes.find((quote) => quote.id === selectedQuoteId);
        if (fallback) setPreviewQuote(fallback as QuoteDetail);
        else toast.error(err instanceof Error ? err.message : "Erreur de chargement du devis");
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedQuoteId, filteredQuotes, loading]);

  const handleSelectQuote = (id: string) => {
    setSelectedQuoteId(id);
  };

  const quoteIds = useMemo(() => quotes.map((quote) => quote.id), [quotes]);
  useDocumentIdFromUrl(handleSelectQuote, quoteIds, !loading);

  const handleCreate = async (payload: { clientId: string; lineItems: Array<{ description: string; quantity: number; unitPrice: number; productId?: string }> }) => {
    const quote = await createQuote(payload);
    toast.success(`Devis ${quote.id} créé`);
    setSelectedQuoteId(quote.id);
    await reload();
    await loadStats();
  };

  const handleLineItemsSaved = (items: DocumentLineItemInput[]) => {
    if (!previewQuote) return;
    const amountHT = items.reduce((sum, item) => sum + item.total, 0);
    const amountTTC = Math.round(amountHT * 1.2);
    setPreviewQuote({
      ...previewQuote,
      lineItems: items,
      amountHT,
      amountTTC,
      amount: `${amountTTC.toLocaleString("fr-FR")} MAD`,
      service: items.map((item) => item.description).join(", "),
    });
    void reload();
    void loadStats();
  };

  const refreshPreview = async () => {
    if (!selectedQuoteId) return;
    const detail = await fetchQuote(selectedQuoteId);
    setPreviewQuote(detail as QuoteDetail);
    await reload();
    await loadStats();
  };

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setActionLoading(key);
    try {
      await fn();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur");
    } finally {
      setActionLoading(null);
    }
  };

  const handleConvertInvoice = () =>
    runAction("invoice", async () => {
      if (!selectedQuoteId) return;
      const invoice = await convertQuote(selectedQuoteId, "invoice");
      toast.success(`Facture ${invoice.id} créée`);
      await refreshPreview();
    });

  const handleConvertDeliveryNote = () =>
    runAction("delivery_note", async () => {
      if (!selectedQuoteId) return;
      const deliveryNote = await convertQuote(selectedQuoteId, "delivery_note");
      toast.success(`Bon de livraison ${deliveryNote.id} créé`);
      await refreshPreview();
    });

  const handleDelete = async () => {
    if (!selectedQuoteId) return;
    await deleteQuote(selectedQuoteId);
    clearDocumentIdFromUrl();
    setPreviewQuote(null);
    const fresh = await reload({ silent: true });
    const query = searchQuery.trim().toLowerCase();
    const visible = fresh?.filter(
      (quote) =>
        !query ||
        quote.id.toLowerCase().includes(query) ||
        quote.client.toLowerCase().includes(query),
    );
    setSelectedQuoteId(visible?.[0]?.id ?? null);
    toast.success("Devis supprimé");
    await loadStats();
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center p-6">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="erp-page">
      <div className="erp-page-header">
        <div />
        <Button className="w-full bg-primary hover:bg-primary/90 sm:w-auto" onClick={() => setCreateOpen(true)}>
          <Plus className="mr-2 h-5 w-5" />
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
        <Card className="erp-alert-error">{error}</Card>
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
        <div className="erp-table-scroll hidden md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Numéro</TableHead>
              <TableHead>Client</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Montant TTC</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredQuotes.map((quote) => (
              <TableRow
                key={quote.id}
                className={`cursor-pointer transition-colors ${
                  selectedQuoteId === quote.id ? "erp-row-selected" : "hover:bg-muted/50"
                }`}
                onClick={() => handleSelectQuote(quote.id)}
              >
                <TableCell>
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-primary" />
                    <span className="font-medium">{quote.id}</span>
                    {quote.aiGenerated && (
                      <Badge variant="outline" className="text-[10px] border-primary text-primary">
                        <Sparkles className="w-3 h-3 mr-1" />
                        IA
                      </Badge>
                    )}
                  </div>
                </TableCell>
                <TableCell>{quote.client}</TableCell>
                <TableCell>{quote.date}</TableCell>
                <TableCell className="font-medium">{quote.amount}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        </div>
        <div className="space-y-3 p-4 md:hidden">
          {filteredQuotes.map((quote) => (
            <MobileRecordCard
              key={quote.id}
              selected={selectedQuoteId === quote.id}
              onClick={() => handleSelectQuote(quote.id)}
            >
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 shrink-0 text-primary" />
                <span className="font-semibold">{quote.id}</span>
                {quote.aiGenerated && (
                  <Badge variant="outline" className="text-[10px] border-primary text-primary">
                    IA
                  </Badge>
                )}
              </div>
              <div className="mt-3 space-y-2">
                <MobileRecordRow label="Client" value={quote.client} />
                <MobileRecordRow label="Date" value={quote.date} />
                <MobileRecordRow label="Montant" value={quote.amount} />
              </div>
            </MobileRecordCard>
          ))}
        </div>
      </Card>

      {previewLoading ? (
        <Card className="flex h-48 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </Card>
      ) : (
        <>
          {previewQuote ? (
            <Card className="flex flex-wrap items-center gap-2 p-4">
              <Button
                size="sm"
                className="bg-primary hover:bg-primary/90"
                disabled={!!actionLoading}
                onClick={() => void handleConvertInvoice()}
              >
                {actionLoading === "invoice" ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRightLeft className="h-4 w-4 mr-1" />}
                → Facture
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={!!actionLoading}
                onClick={() => void handleConvertDeliveryNote()}
              >
                {actionLoading === "delivery_note" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Truck className="h-4 w-4 mr-1" />}
                → Bon de livraison
              </Button>
              <Button
                size="sm"
                variant="destructive"
                disabled={!!actionLoading}
                onClick={() => setDeleteOpen(true)}
              >
                <Trash2 className="h-4 w-4 mr-1" />
                Supprimer
              </Button>
            </Card>
          ) : null}
          <DocumentDeleteDialog
            open={deleteOpen}
            onOpenChange={setDeleteOpen}
            documentLabel="le devis"
            documentId={previewQuote?.id ?? ""}
            onConfirm={handleDelete}
          />
          <DocumentPreviewPanel
            title={`Aperçu Devis - ${previewQuote?.id ?? "—"}`}
            data={previewQuote ? mapQuoteToDocument(previewQuote) : null}
          />
          <DocumentDetailsPanel
            documentType="quote"
            document={previewQuote}
            onUpdated={(updated) => {
              setPreviewQuote(updated as QuoteDetail);
              void reload();
              void loadStats();
            }}
            onIdChanged={(newId) => setSelectedQuoteId(newId)}
          />
          <DocumentLineItemsPanel
            documentType="quote"
            documentId={selectedQuoteId}
            lineItems={previewQuote?.lineItems as DocumentLineItemInput[] | undefined}
            onSaved={handleLineItemsSaved}
            updateLineItems={updateQuoteLineItems}
          />
        </>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="p-6">
          <p className="text-sm text-muted-foreground mb-1">Total Devis</p>
          <p className="text-2xl font-semibold">{stats?.quotes.total ?? quotes.length}</p>
        </Card>
        <Card className="p-6">
          <p className="text-sm text-muted-foreground mb-1">Montant Total</p>
          <p className="text-2xl font-semibold text-primary">
            {formatMad(stats?.quotes.totalAmount ?? 0)}
          </p>
        </Card>
      </div>
    </div>
  );
}
