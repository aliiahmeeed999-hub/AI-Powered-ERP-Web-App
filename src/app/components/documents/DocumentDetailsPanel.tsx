import { useEffect, useMemo, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import { ClientSelectField } from "../clients/ClientSelectField";
import type { DeliveryNote, Invoice, Quote } from "@/types/documents";
import {
  updateDeliveryNote,
  updateInvoice,
  updateQuote,
  type UpdateDocumentDetailsInput,
} from "@/services/documentService";

type DocumentKind = "quote" | "invoice" | "delivery_note";
type EditableDocument = Quote | Invoice | DeliveryNote;

const QUOTE_STATUSES = ["Brouillon", "Accepté", "Refusé"] as const;
const INVOICE_STATUSES = ["Payée", "En attente", "En retard", "Partiellement payée"] as const;
const DELIVERY_STATUSES = ["En préparation", "En transit", "Livré", "Retardé"] as const;

const NUMBER_PLACEHOLDERS: Record<DocumentKind, string> = {
  quote: "DEVIS 0001-26",
  invoice: "FA 0001-26",
  delivery_note: "BL 0001-26",
};

interface DocumentDetailsPanelProps {
  documentType: DocumentKind;
  document: EditableDocument | null;
  onUpdated: (document: EditableDocument) => void;
  onIdChanged?: (newId: string) => void;
}

function getClientId(document: EditableDocument | null): string {
  return (document as { clientId?: string } | null)?.clientId ?? "";
}

function getClientIce(document: EditableDocument | null): string {
  return (document as { clientIce?: string | null } | null)?.clientIce ?? "";
}

function buildFormState(documentType: DocumentKind, document: EditableDocument) {
  const invoice = documentType === "invoice" ? (document as Invoice) : null;
  const delivery = documentType === "delivery_note" ? (document as DeliveryNote) : null;
  const quote = documentType === "quote" ? (document as Quote) : null;

  return {
    documentNumber: document.id,
    date: document.date ?? "",
    clientId: getClientId(document),
    clientName: document.client ?? "",
    clientIce: getClientIce(document),
    service: document.service ?? "",
    status: document.status ?? "",
    dueDate: invoice?.dueDate ?? "",
    vatRatePercent: invoice?.vatRate != null ? String(Math.round(invoice.vatRate * 1000) / 10) : "20",
    amountHT: quote?.amountHT ?? invoice?.amountHT ?? "",
    amountTTC: quote?.amountTTC ?? invoice?.amountTTC ?? invoice?.total ?? "",
    driver: delivery?.driver ?? "",
    address: delivery?.address ?? "",
  };
}

export function DocumentDetailsPanel({
  documentType,
  document,
  onUpdated,
  onIdChanged,
}: DocumentDetailsPanelProps) {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(() => (document ? buildFormState(documentType, document) : null));

  useEffect(() => {
    if (!document) {
      setForm(null);
      return;
    }
    setForm(buildFormState(documentType, document));
  }, [document, documentType]);

  const statusOptions = useMemo(() => {
    if (documentType === "invoice") return INVOICE_STATUSES;
    if (documentType === "delivery_note") return DELIVERY_STATUSES;
    return QUOTE_STATUSES;
  }, [documentType]);

  if (!document || !form) return null;

  const patchField = <K extends keyof NonNullable<typeof form>>(key: K, value: NonNullable<typeof form>[K]) => {
    setForm((current) => (current ? { ...current, [key]: value } : current));
  };

  const handleSave = async () => {
    if (!document) return;

    const payload: UpdateDocumentDetailsInput = {
      date: form.date.trim() || undefined,
      clientId: form.clientId || undefined,
      client: form.clientName.trim() || undefined,
      clientIce: form.clientIce.trim(),
      service: form.service.trim() || undefined,
      status: form.status || undefined,
    };

    const trimmedNumber = form.documentNumber.trim();
    if (trimmedNumber && trimmedNumber !== document.id) {
      payload.newId = trimmedNumber;
    }

    if (documentType === "invoice") {
      payload.dueDate = form.dueDate.trim() || undefined;
      const vat = Number.parseFloat(form.vatRatePercent.replace(",", "."));
      if (!Number.isNaN(vat)) payload.vatRate = vat / 100;
    }

    if (documentType !== "delivery_note") {
      const amountHT = Number.parseFloat(String(form.amountHT).replace(",", "."));
      const amountTTC = Number.parseFloat(String(form.amountTTC).replace(",", "."));
      if (!Number.isNaN(amountHT)) payload.amountHT = amountHT;
      if (!Number.isNaN(amountTTC)) payload.amountTTC = amountTTC;
    }

    if (documentType === "delivery_note") {
      payload.driver = form.driver.trim();
      payload.address = form.address.trim();
    }

    setSaving(true);
    try {
      const updated =
        documentType === "quote"
          ? await updateQuote(document.id, payload)
          : documentType === "invoice"
            ? await updateInvoice(document.id, payload)
            : await updateDeliveryNote(document.id, payload);

      onUpdated(updated);
      if (payload.newId && payload.newId !== document.id) {
        onIdChanged?.(payload.newId);
      }
      toast.success("Document mis à jour");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur lors de la mise à jour");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="p-4 sm:p-6">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h3 className="text-lg font-semibold">Informations du document</h3>
        <Button
          size="sm"
          className="w-full bg-primary hover:bg-primary/90 sm:w-auto"
          disabled={saving}
          onClick={() => void handleSave()}
        >
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Enregistrer
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <div className="space-y-2">
          <Label htmlFor="doc-number">Numéro du document</Label>
          <Input
            id="doc-number"
            value={form.documentNumber}
            placeholder={NUMBER_PLACEHOLDERS[documentType]}
            onChange={(e) => patchField("documentNumber", e.target.value)}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="doc-date">Date</Label>
          <Input
            id="doc-date"
            value={form.date}
            placeholder="jj/mm/aaaa"
            onChange={(e) => patchField("date", e.target.value)}
          />
        </div>

        {documentType === "invoice" ? (
          <div className="space-y-2">
            <Label htmlFor="doc-due-date">Échéance</Label>
            <Input
              id="doc-due-date"
              value={form.dueDate}
              placeholder="jj/mm/aaaa"
              onChange={(e) => patchField("dueDate", e.target.value)}
            />
          </div>
        ) : null}

        <div className="space-y-2 md:col-span-2 xl:col-span-1">
          <ClientSelectField
            value={form.clientId}
            onChange={(clientId) => patchField("clientId", clientId)}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="doc-client-name">Nom client sur le document</Label>
          <Input
            id="doc-client-name"
            value={form.clientName}
            onChange={(e) => patchField("clientName", e.target.value)}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="doc-client-ice">ICE client</Label>
          <Input
            id="doc-client-ice"
            value={form.clientIce}
            onChange={(e) => patchField("clientIce", e.target.value)}
          />
        </div>

        <div className="space-y-2">
          <Label>Statut</Label>
          <Select value={form.status} onValueChange={(value) => patchField("status", value)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {statusOptions.map((status) => (
                <SelectItem key={status} value={status}>
                  {status}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {documentType === "invoice" ? (
          <div className="space-y-2">
            <Label htmlFor="doc-vat">TVA (%)</Label>
            <Input
              id="doc-vat"
              value={form.vatRatePercent}
              onChange={(e) => patchField("vatRatePercent", e.target.value)}
            />
          </div>
        ) : null}

        {documentType !== "delivery_note" ? (
          <>
            <div className="space-y-2">
              <Label htmlFor="doc-amount-ht">Montant HT</Label>
              <Input
                id="doc-amount-ht"
                value={form.amountHT}
                onChange={(e) => patchField("amountHT", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="doc-amount-ttc">Montant TTC</Label>
              <Input
                id="doc-amount-ttc"
                value={form.amountTTC}
                onChange={(e) => patchField("amountTTC", e.target.value)}
              />
            </div>
          </>
        ) : null}

        {documentType === "delivery_note" ? (
          <>
            <div className="space-y-2">
              <Label htmlFor="doc-driver">Chauffeur</Label>
              <Input
                id="doc-driver"
                value={form.driver}
                onChange={(e) => patchField("driver", e.target.value)}
              />
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="doc-address">Adresse de livraison</Label>
              <Input
                id="doc-address"
                value={form.address}
                onChange={(e) => patchField("address", e.target.value)}
              />
            </div>
          </>
        ) : null}

        <div className="space-y-2 md:col-span-2 xl:col-span-3">
          <Label htmlFor="doc-service">Service / description</Label>
          <Textarea
            id="doc-service"
            value={form.service}
            rows={2}
            onChange={(e) => patchField("service", e.target.value)}
          />
        </div>
      </div>
    </Card>
  );
}
