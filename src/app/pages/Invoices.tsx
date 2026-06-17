import { useCallback, useEffect, useMemo, useState } from "react";
import { Search, Plus, Receipt, Eye, Loader2, Sparkles } from "lucide-react";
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
import {
  createInvoice,
  fetchDocumentStats,
  fetchInvoice,
} from "@/services/documentService";
import { CreateDocumentDialog } from "../components/documents/CreateDocumentDialog";
import { DocumentPreviewPanel } from "../components/documents/DocumentPreviewPanel";
import { mapInvoiceToDocument } from "@/lib/documentTemplates/mapDocumentData";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "../components/ui/dialog";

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
  service?: string;
  clientPhone?: string | null;
  clientIce?: string | null;
  lineItems?: Array<{ description: string; quantity: number; unitPrice: number; total: number }>;
};

export function Invoices() {
  const [searchQuery, setSearchQuery] = useState("");
  const [stats, setStats] = useState<Awaited<ReturnType<typeof fetchDocumentStats>> | null>(null);
  const [previewInvoice, setPreviewInvoice] = useState<InvoiceDetail | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [viewOpen, setViewOpen] = useState(false);
  const [viewLoading, setViewLoading] = useState(false);
  const [viewInvoice, setViewInvoice] = useState<InvoiceDetail | null>(null);
  const { data: invoices, loading, error, reload } = useDocuments("invoices");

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

  const firstInvoice = filteredInvoices[0] ?? invoices[0];

  useEffect(() => {
    if (!firstInvoice) {
      setPreviewInvoice(null);
      return;
    }
    fetchInvoice(firstInvoice.id)
      .then((detail) => setPreviewInvoice(detail as InvoiceDetail))
      .catch(() => setPreviewInvoice(firstInvoice as InvoiceDetail));
  }, [firstInvoice]);

  const totalAmount = stats?.invoices.totalAmount ?? 0;

  const handleView = async (id: string) => {
    setViewOpen(true);
    setViewLoading(true);
    setViewInvoice(null);
    try {
      const detail = await fetchInvoice(id);
      setViewInvoice(detail as InvoiceDetail);
      setPreviewInvoice(detail as InvoiceDetail);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur de chargement");
      setViewOpen(false);
    } finally {
      setViewLoading(false);
    }
  };

  const handleCreate = async (payload: { clientId: string; service: string; amountHT: number }) => {
    const invoice = await createInvoice(payload);
    toast.success(`Facture ${invoice.id} créée`);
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
        <Card className="border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</Card>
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
          <p className="text-2xl font-semibold text-[#6D5DFC]">{formatMad(totalAmount)}</p>
        </Card>
      </div>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Numéro</TableHead>
              <TableHead>Client</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Échéance</TableHead>
              <TableHead>Montant TTC</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredInvoices.map((invoice) => (
              <TableRow key={invoice.id}>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-[#6D5DFC]" />
                    <span className="font-medium">{invoice.id}</span>
                    {invoice.aiGenerated && (
                      <Badge variant="outline" className="text-[10px] border-[#6366F1] text-[#6366F1]">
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
                <TableCell>
                  <Button variant="outline" size="sm" onClick={() => handleView(invoice.id)}>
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
        title={`Aperçu Facture - ${previewInvoice?.id ?? "—"}`}
        data={previewInvoice ? mapInvoiceToDocument(previewInvoice) : null}
      />

      <Dialog open={viewOpen} onOpenChange={setViewOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Détail de la facture</DialogTitle>
          </DialogHeader>
          {viewLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-8 w-8 animate-spin text-[#6D5DFC]" />
            </div>
          ) : viewInvoice ? (
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-muted-foreground">Numéro</p>
                <p className="font-medium">{viewInvoice.id}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Client</p>
                <p className="font-medium">{viewInvoice.client}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Date</p>
                <p className="font-medium">{viewInvoice.date}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Échéance</p>
                <p className="font-medium">{viewInvoice.dueDate}</p>
              </div>
              <div className="col-span-2">
                <p className="text-muted-foreground">Total TTC</p>
                <p className="font-medium text-[#6D5DFC]">{formatMad(viewInvoice.total)}</p>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
