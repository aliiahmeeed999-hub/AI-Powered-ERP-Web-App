import { useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { DocumentLineItemsEditor, ensureLineItems } from "./DocumentLineItemsEditor";
import type { DocumentLineItemInput } from "@/types/lineItems";

type DocumentKind = "quote" | "invoice" | "delivery_note";

interface DocumentLineItemsPanelProps {
  documentType: DocumentKind;
  documentId: string | null;
  lineItems?: DocumentLineItemInput[] | null;
  onSaved: (items: DocumentLineItemInput[]) => void;
  updateLineItems: (
    id: string,
    data: {
      lineItems: Array<{
        description: string;
        quantity: number;
        unitPrice: number;
        productId?: string;
      }>;
    },
  ) => Promise<unknown>;
}

export function DocumentLineItemsPanel({
  documentType,
  documentId,
  lineItems,
  onSaved,
  updateLineItems,
}: DocumentLineItemsPanelProps) {
  const [items, setItems] = useState<DocumentLineItemInput[]>([createDefaultItem()]);
  const [saving, setSaving] = useState(false);

  function createDefaultItem(): DocumentLineItemInput {
    return { description: "", quantity: 1, unitPrice: 0, total: 0 };
  }

  useEffect(() => {
    setItems(ensureLineItems(lineItems ?? undefined));
  }, [documentId, lineItems]);

  if (!documentId) return null;

  const handleSave = async () => {
    const payload = items
      .map((item) => ({
        description: item.description.trim(),
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        productId: item.productId,
      }))
      .filter((item) => item.description);

    if (payload.length === 0) {
      toast.error("Ajoutez au moins un article ou service");
      return;
    }

    setSaving(true);
    try {
      await updateLineItems(documentId, { lineItems: payload });
      onSaved(ensureLineItems(payload.map((item) => ({
        ...item,
        total: Math.round(item.quantity * item.unitPrice * 100) / 100,
      }))));
      toast.success("Lignes mises à jour");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur lors de la sauvegarde");
    } finally {
      setSaving(false);
    }
  };

  const title =
    documentType === "quote"
      ? "Articles du devis"
      : documentType === "invoice"
        ? "Articles de la facture"
        : "Articles du bon de livraison";

  return (
    <Card className="p-4 sm:p-6">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h3 className="text-lg font-semibold">{title}</h3>
        <Button
          className="w-full bg-primary hover:bg-primary/90 sm:w-auto"
          size="sm"
          onClick={() => void handleSave()}
          disabled={saving}
        >
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Enregistrer
        </Button>
      </div>
      <DocumentLineItemsEditor
        items={items}
        onChange={setItems}
        disabled={saving}
        hidePrices={documentType === "delivery_note"}
      />
    </Card>
  );
}
