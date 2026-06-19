import { useEffect, useState } from "react";

import { Loader2 } from "lucide-react";

import { toast } from "sonner";

import { Button } from "../ui/button";

import {

  Dialog,

  DialogContent,

  DialogFooter,

  DialogHeader,

  DialogTitle,

} from "../ui/dialog";

import { ClientSelectField } from "../clients/ClientSelectField";

import { DocumentLineItemsEditor, ensureLineItems } from "./DocumentLineItemsEditor";

import { createEmptyLineItem, type DocumentLineItemInput } from "@/types/lineItems";



export interface CreateDocumentPayload {

  clientId: string;

  lineItems: Array<{

    description: string;

    quantity: number;

    unitPrice: number;

    productId?: string;

  }>;

}



interface CreateDocumentDialogProps {

  open: boolean;

  onOpenChange: (open: boolean) => void;

  title: string;

  onSubmit: (payload: CreateDocumentPayload) => Promise<void>;

}



export function CreateDocumentDialog({

  open,

  onOpenChange,

  title,

  onSubmit,

}: CreateDocumentDialogProps) {

  const [clientId, setClientId] = useState("");

  const [lineItems, setLineItems] = useState<DocumentLineItemInput[]>([createEmptyLineItem()]);

  const [submitting, setSubmitting] = useState(false);



  useEffect(() => {

    if (open) {

      setClientId("");

      setLineItems([createEmptyLineItem()]);

    }

  }, [open]);



  const handleSubmit = async () => {

    const payloadItems = lineItems

      .map((item) => ({

        description: item.description.trim(),

        quantity: item.quantity,

        unitPrice: item.unitPrice,

        productId: item.productId,

      }))

      .filter((item) => item.description);



    if (!clientId || payloadItems.length === 0) {

      toast.error("Client et au moins un article/service requis");

      return;

    }



    setSubmitting(true);

    try {

      await onSubmit({ clientId, lineItems: payloadItems });

      onOpenChange(false);

    } catch (err) {

      toast.error(err instanceof Error ? err.message : "Erreur lors de la création");

    } finally {

      setSubmitting(false);

    }

  };



  return (

    <Dialog open={open} onOpenChange={onOpenChange}>

      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">

        <DialogHeader>

          <DialogTitle>{title}</DialogTitle>

        </DialogHeader>

        <div className="grid gap-4 py-2">

          <ClientSelectField

            value={clientId}

            onChange={setClientId}

            required

            disabled={submitting}

          />

          <DocumentLineItemsEditor

            items={ensureLineItems(lineItems)}

            onChange={setLineItems}

            disabled={submitting}

          />

        </div>

        <DialogFooter>

          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>

            Annuler

          </Button>

          <Button

            className="bg-primary hover:bg-primary/90"

            onClick={() => void handleSubmit()}

            disabled={submitting || !clientId}

          >

            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Créer"}

          </Button>

        </DialogFooter>

      </DialogContent>

    </Dialog>

  );

}

