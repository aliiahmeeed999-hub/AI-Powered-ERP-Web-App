import { useCallback, useEffect, useMemo, useState } from "react";
import { Search, Plus, Receipt, Loader2, Sparkles, Trash2 } from "lucide-react";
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
  createInvoice,
  fetchDocumentStats,
  fetchInvoice,
  updateInvoiceLineItems,
  deleteInvoice,
} from "@/services/documentService";
import { CreateDocumentDialog } from "../components/documents/CreateDocumentDialog";
import { DocumentPreviewPanel } from "../components/documents/DocumentPreviewPanel";
import { DocumentLineItemsPanel } from "../components/documents/DocumentLineItemsPanel";
import { DocumentDeleteDialog } from "../components/documents/DocumentDeleteDialog";
import { DocumentDetailsPanel } from "../components/documents/DocumentDetailsPanel";
import { mapInvoiceToDocument } from "@/lib/documentTemplates/mapDocumentData";
import type { DocumentLineItemInput } from "@/types/lineItems";
import { MobileRecordCard, MobileRecordRow } from "../components/ui/mobile-record-card";

function formatMad(value: number): string {
  return `${value.toLocaleString("fr-FR")} MAD`;
}

type InvoiceDetail = {
  id: string;
  client: string;
  date: string;
  dueDate: string;
  amount: string;
  total: number;
  amountHT?: number;
  amountTTC?: number;
  vatRate?: number;
  service?: string;
  clientPhone?: string | null;
  clientEmail?: string | null;
  clientIce?: string | null;
  lineItems?: Array<{ description: string; quantity: number; unitPrice: number; total: number }>;
};

export function Invoices() {
  const [searchQuery, setSearchQuery] = useState("");
  const [stats, setStats] = useState<Awaited<ReturnType<typeof fetchDocumentStats>> | null>(null);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewInvoice, setPreviewInvoice] = useState<InvoiceDetail | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const { data: invoices, loading, error, reload } = useDocuments("invoices");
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

  const filteredInvoices = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return invoices;
    return invoices.filter(
      (invoice) =>
        invoice.id.toLowerCase().includes(query) ||
        invoice.client.toLowerCase().includes(query),
    );
  }, [invoices, searchQuery]);

  useEffect(() => {
    if (filteredInvoices.length === 0) {
      setSelectedInvoiceId(null);
      setPreviewInvoice(null);
      return;
    }

    const stillVisible = filteredInvoices.some((invoice) => invoice.id === selectedInvoiceId);
    if (!selectedInvoiceId || !stillVisible) {
      setSelectedInvoiceId(filteredInvoices[0].id);
    }
  }, [filteredInvoices, selectedInvoiceId]);

  useEffect(() => {
    if (!selectedInvoiceId || loading) {
      if (!selectedInvoiceId) setPreviewInvoice(null);
      return;
    }

    if (!filteredInvoices.some((invoice) => invoice.id === selectedInvoiceId)) {
      return;
    }

    let cancelled = false;
    setPreviewLoading(true);

    fetchInvoice(selectedInvoiceId)
      .then((detail) => {
        if (!cancelled) setPreviewInvoice(detail as InvoiceDetail);
      })
      .catch((err) => {
        if (cancelled) return;
        const fallback = filteredInvoices.find((invoice) => invoice.id === selectedInvoiceId);
        if (fallback) setPreviewInvoice(fallback as InvoiceDetail);
        else toast.error(err instanceof Error ? err.message : "Erreur de chargement de la facture");
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedInvoiceId, filteredInvoices, loading]);

  const handleSelectInvoice = (id: string) => {
    setSelectedInvoiceId(id);
  };

  const invoiceIds = useMemo(() => invoices.map((invoice) => invoice.id), [invoices]);
  useDocumentIdFromUrl(handleSelectInvoice, invoiceIds, !loading);

  const totalAmount = stats?.invoices.totalAmount ?? 0;

  const handleCreate = async (payload: { clientId: string; lineItems: Array<{ description: string; quantity: number; unitPrice: number; productId?: string }> }) => {
    const invoice = await createInvoice(payload);
    toast.success(`Facture ${invoice.id} créée`);
    setSelectedInvoiceId(invoice.id);
    await reload();
    await loadStats();
  };

  const handleLineItemsSaved = (items: DocumentLineItemInput[]) => {
    if (!previewInvoice) return;
    const amountHT = Math.round(items.reduce((sum, item) => sum + item.total, 0) * 100) / 100;
    const vatRate = previewInvoice.vatRate ?? 0.2;
    const total = Math.round(amountHT * (1 + vatRate) * 100) / 100;
    setPreviewInvoice({
      ...previewInvoice,
      lineItems: items,
      amountHT,
      amountTTC: total,
      total,
      amount: `${total.toLocaleString("fr-FR")} MAD`,
      service: items.map((item) => item.description).join(", "),
    });
    void reload();
    void loadStats();
  };

  const handleDelete = async () => {
    if (!selectedInvoiceId) return;
    await deleteInvoice(selectedInvoiceId);
    clearDocumentIdFromUrl();
    setPreviewInvoice(null);
    const fresh = await reload({ silent: true });
    const query = searchQuery.trim().toLowerCase();
    const visible = fresh?.filter(
      (invoice) =>
        !query ||
        invoice.id.toLowerCase().includes(query) ||
        invoice.client.toLowerCase().includes(query),
    );
    setSelectedInvoiceId(visible?.[0]?.id ?? null);
    toast.success("Facture supprimée");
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
          Nouvelle Facture
        </Button>
      </div>

      <CreateDocumentDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Nouvelle Facture"
        onSubmit={handleCreate}
      />

      {error && (
        <Card className="erp-alert-error">{error}</Card>
      )}

      <Card className="p-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Rechercher une facture..."
            className="pl-9 bg-input-background"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="p-6">
          <p className="text-sm text-muted-foreground mb-1">Total Factures</p>
          <p className="text-2xl font-semibold">{stats?.invoices.total ?? invoices.length}</p>
        </Card>
        <Card className="p-6">
          <p className="text-sm text-muted-foreground mb-1">CA Facturé</p>
          <p className="text-2xl font-semibold text-primary">{formatMad(totalAmount)}</p>
        </Card>
      </div>

      <Card>
        <div className="erp-table-scroll hidden md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Numéro</TableHead>
              <TableHead>Client</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Échéance</TableHead>
              <TableHead>Montant TTC</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredInvoices.map((invoice) => (
              <TableRow
                key={invoice.id}
                className={`cursor-pointer transition-colors ${
                  selectedInvoiceId === invoice.id ? "erp-row-selected" : "hover:bg-muted/50"
                }`}
                onClick={() => handleSelectInvoice(invoice.id)}
              >
                <TableCell>
                  <div className="flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-primary" />
                    <span className="font-medium">{invoice.id}</span>
                    {invoice.aiGenerated && (
                      <Badge variant="outline" className="text-[10px] border-primary text-primary">
                        <Sparkles className="w-3 h-3 mr-1" />
                        IA
                      </Badge>
                    )}
                  </div>
                </TableCell>
                <TableCell>{invoice.client}</TableCell>
                <TableCell>{invoice.date}</TableCell>
                <TableCell>{invoice.dueDate}</TableCell>
                <TableCell className="font-medium">{invoice.amount}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        </div>
        <div className="space-y-3 p-4 md:hidden">
          {filteredInvoices.map((invoice) => (
            <MobileRecordCard
              key={invoice.id}
              selected={selectedInvoiceId === invoice.id}
              onClick={() => handleSelectInvoice(invoice.id)}
            >
              <div className="flex items-center gap-2">
                <Receipt className="h-4 w-4 text-primary" />
                <span className="font-semibold">{invoice.id}</span>
              </div>
              <div className="mt-3 space-y-2">
                <MobileRecordRow label="Client" value={invoice.client} />
                <MobileRecordRow label="Date" value={invoice.date} />
                <MobileRecordRow label="Échéance" value={invoice.dueDate} />
                <MobileRecordRow label="Montant" value={invoice.amount} />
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
          {previewInvoice ? (
            <Card className="flex flex-wrap items-center gap-2 p-4">
              <Button
                size="sm"
                variant="destructive"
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
            documentLabel="la facture"
            documentId={previewInvoice?.id ?? ""}
            onConfirm={handleDelete}
          />
          <DocumentPreviewPanel
            title={`Aperçu Facture - ${previewInvoice?.id ?? "—"}`}
            data={previewInvoice ? mapInvoiceToDocument(previewInvoice) : null}
          />
          <DocumentDetailsPanel
            documentType="invoice"
            document={previewInvoice as InvoiceDetail | null}
            onUpdated={(updated) => {
              setPreviewInvoice(updated as InvoiceDetail);
              void reload();
              void loadStats();
            }}
            onIdChanged={(newId) => setSelectedInvoiceId(newId)}
          />
          <DocumentLineItemsPanel
            documentType="invoice"
            documentId={selectedInvoiceId}
            lineItems={previewInvoice?.lineItems as DocumentLineItemInput[] | undefined}
            onSaved={handleLineItemsSaved}
            updateLineItems={updateInvoiceLineItems}
          />
        </>
      )}
    </div>
  );
}
