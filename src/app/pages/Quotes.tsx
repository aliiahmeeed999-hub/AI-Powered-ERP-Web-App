import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Search, Plus, FileText, Loader2, Sparkles, ArrowRightLeft, Truck, Trash2, Eye } from "lucide-react";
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
import { DocumentListPager } from "../components/documents/DocumentListPager";
import { DocumentModeSwitch, type DocumentViewMode } from "../components/documents/DocumentModeSwitch";
import { mapQuoteToDocument } from "@/lib/documentTemplates/mapDocumentData";
import type { DocumentLineItemInput } from "@/types/lineItems";
import type { Quote } from "@/types/documents";
import { MobileRecordCard, MobileRecordRow } from "../components/ui/mobile-record-card";

const PAGE_SIZE = 12;

function formatMad(value: number): string {
  return `${value.toLocaleString("fr-FR")} MAD`;
}

function matchesQuery(quote: Quote, query: string): boolean {
  if (!query) return true;
  return (
    quote.id.toLowerCase().includes(query) ||
    quote.client.toLowerCase().includes(query)
  );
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
  const [mode, setMode] = useState<DocumentViewMode>("list");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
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
    return quotes.filter((quote) => matchesQuery(quote, query));
  }, [quotes, searchQuery]);

  const pageCount = Math.max(1, Math.ceil(filteredQuotes.length / PAGE_SIZE));

  const pagedQuotes = useMemo(
    () => filteredQuotes.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filteredQuotes, page],
  );

  useEffect(() => {
    setPage(1);
  }, [searchQuery]);

  // Deleting the last row of the final page can leave `page` past the end.
  useEffect(() => {
    if (page > pageCount) setPage(pageCount);
  }, [page, pageCount]);

  // Read inside stable callbacks so they stay referentially stable —
  // useDocumentIdFromUrl keeps its callback in an effect dependency list.
  const quotesRef = useRef(quotes);
  useEffect(() => {
    quotesRef.current = quotes;
  }, [quotes]);

  /** Opens a quote in Aperçu mode, pulling its page into view behind it. */
  const openQuote = useCallback((id: string) => {
    setSelectedQuoteId(id);
    setMode("preview");
    const index = quotesRef.current.findIndex((quote) => quote.id === id);
    if (index >= 0) setPage(Math.floor(index / PAGE_SIZE) + 1);
  }, []);

  const showList = useCallback(() => {
    setMode("list");
    // Drop ?id= so returning to the list is not immediately undone by the
    // deep-link effect re-selecting the same document.
    clearDocumentIdFromUrl();
  }, [clearDocumentIdFromUrl]);

  const handleModeChange = (next: DocumentViewMode) => {
    if (next === "list") showList();
    else if (selectedQuoteId) setMode("preview");
  };

  const quoteIds = useMemo(() => quotes.map((quote) => quote.id), [quotes]);
  useDocumentIdFromUrl(openQuote, quoteIds, !loading);

  useEffect(() => {
    if (!selectedQuoteId) {
      setPreviewQuote(null);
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
        const fallback = quotesRef.current.find((quote) => quote.id === selectedQuoteId);
        if (fallback) setPreviewQuote(fallback as QuoteDetail);
        else toast.error(err instanceof Error ? err.message : "Erreur de chargement du devis");
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedQuoteId]);

  const handleCreate = async (payload: { clientId: string; lineItems: Array<{ description: string; quantity: number; unitPrice: number; productId?: string }> }) => {
    const quote = await createQuote(payload);
    toast.success(`Devis ${quote.id} créé`);
    await reload();
    await loadStats();
    openQuote(quote.id);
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
    setSelectedQuoteId(null);
    setPreviewQuote(null);
    showList();
    await reload({ silent: true });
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

  const listSummary = (
    <>
      <span className="font-medium text-foreground">
        {stats?.quotes.total ?? quotes.length}
      </span>{" "}
      devis
      {searchQuery.trim() && filteredQuotes.length !== quotes.length
        ? ` · ${filteredQuotes.length} affiché(s)`
        : ""}{" "}
      · Montant total{" "}
      <span className="font-medium text-foreground">
        {formatMad(stats?.quotes.totalAmount ?? 0)}
      </span>
    </>
  );

  return (
    <div className="erp-page">
      {/* The island — one panel that switches between Devis and Aperçu */}
      <Card className="overflow-hidden p-0">
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <DocumentModeSwitch
              mode={mode}
              onModeChange={handleModeChange}
              listLabel="Devis"
              listIcon={FileText}
              previewIcon={Eye}
              previewDisabled={!selectedQuoteId}
            />
            {mode === "preview" && previewQuote ? (
              <span className="truncate text-sm font-medium text-foreground">
                {previewQuote.id}
              </span>
            ) : null}
          </div>

          <Button
            className="w-full bg-primary hover:bg-primary/90 sm:w-auto"
            onClick={() => setCreateOpen(true)}
          >
            <Plus className="mr-2 h-5 w-5" />
            Nouveau Devis
          </Button>
        </div>

        {mode === "list" ? (
          <>
            <div className="border-b border-border p-4">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder="Rechercher un devis..."
                  className="pl-9 bg-input-background"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>

            {filteredQuotes.length === 0 ? (
              <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">
                Aucun devis trouvé
              </div>
            ) : (
              <>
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
                      {pagedQuotes.map((quote) => (
                        <TableRow
                          key={quote.id}
                          className={`cursor-pointer transition-colors ${
                            selectedQuoteId === quote.id ? "erp-row-selected" : "hover:bg-muted/50"
                          }`}
                          onClick={() => openQuote(quote.id)}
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
                  {pagedQuotes.map((quote) => (
                    <MobileRecordCard
                      key={quote.id}
                      selected={selectedQuoteId === quote.id}
                      onClick={() => openQuote(quote.id)}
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
              </>
            )}

            <DocumentListPager
              page={page}
              pageCount={pageCount}
              summary={listSummary}
              onPageChange={setPage}
            />
          </>
        ) : (
          /* Aperçu — one spaced action strip, document follows below */
          <div className="flex flex-wrap items-center gap-2 p-4">
            <Button
              size="sm"
              className="bg-primary hover:bg-primary/90"
              disabled={!!actionLoading || !previewQuote}
              onClick={() => void handleConvertInvoice()}
            >
              {actionLoading === "invoice" ? (
                <Loader2 className="mr-1 h-4 w-4 animate-spin" />
              ) : (
                <ArrowRightLeft className="mr-1 h-4 w-4" />
              )}
              → Facture
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={!!actionLoading || !previewQuote}
              onClick={() => void handleConvertDeliveryNote()}
            >
              {actionLoading === "delivery_note" ? (
                <Loader2 className="mr-1 h-4 w-4 animate-spin" />
              ) : (
                <Truck className="mr-1 h-4 w-4" />
              )}
              → Bon de livraison
            </Button>

            <Button
              size="sm"
              variant="destructive"
              className="ml-auto"
              disabled={!!actionLoading || !previewQuote}
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 className="mr-1 h-4 w-4" />
              Supprimer
            </Button>
          </div>
        )}
      </Card>

      {error && <Card className="erp-alert-error">{error}</Card>}

      {mode === "preview" ? (
        previewLoading ? (
          <Card className="flex h-64 items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </Card>
        ) : previewQuote ? (
          <>
            <DocumentPreviewPanel
              title=""
              data={mapQuoteToDocument(previewQuote)}
              hideTitle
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
              lineItems={previewQuote.lineItems as DocumentLineItemInput[] | undefined}
              onSaved={handleLineItemsSaved}
              updateLineItems={updateQuoteLineItems}
            />
          </>
        ) : null
      ) : null}

      <CreateDocumentDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Nouveau Devis"
        onSubmit={handleCreate}
      />

      <DocumentDeleteDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        documentLabel="le devis"
        documentId={previewQuote?.id ?? ""}
        onConfirm={handleDelete}
      />
    </div>
  );
}
