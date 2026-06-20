import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { DocumentDetailsPanel } from "./DocumentDetailsPanel";
import { DocumentLineItemsPanel } from "./DocumentLineItemsPanel";
import { DocumentPreviewPanel } from "./DocumentPreviewPanel";
import type { InfoJobDocumentData } from "./InfoJobDocumentSheet";
import type { DeliveryNote, Invoice, Quote } from "@/types/documents";
import type { DocumentLineItemInput } from "@/types/lineItems";

type DocumentKind = "quote" | "invoice" | "delivery_note";
type EditableDocument = Quote | Invoice | DeliveryNote;

interface DocumentViewDialogEditableProps {
  documentType: DocumentKind;
  documentId: string;
  document?: EditableDocument | null;
  lineItems?: DocumentLineItemInput[] | null;
  onDocumentUpdated?: (document: EditableDocument) => void;
  onDocumentIdChanged?: (newId: string) => void;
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

interface DocumentViewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  loading?: boolean;
  data: InfoJobDocumentData | null;
  editable?: DocumentViewDialogEditableProps | null;
}

export function DocumentViewDialog({
  open,
  onOpenChange,
  title,
  loading = false,
  data,
  editable,
}: DocumentViewDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-6xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : data ? (
          <div className="space-y-6">
            <DocumentPreviewPanel title="" data={data} hideTitle />
            {editable?.document ? (
              <DocumentDetailsPanel
                documentType={editable.documentType}
                document={editable.document}
                onUpdated={(updated) => editable.onDocumentUpdated?.(updated)}
                onIdChanged={editable.onDocumentIdChanged}
              />
            ) : null}
            {editable ? (
              <DocumentLineItemsPanel
                documentType={editable.documentType}
                documentId={editable.documentId}
                lineItems={editable.lineItems}
                onSaved={editable.onSaved}
                updateLineItems={editable.updateLineItems}
              />
            ) : null}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
