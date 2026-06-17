import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { ClientSelectField } from "../clients/ClientSelectField";

export interface CreateDocumentPayload {
  clientId: string;
  service: string;
  amountHT: number;
}

interface CreateDocumentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  onSubmit: (payload: CreateDocumentPayload) => Promise<void>;
}

const emptyForm = { clientId: "", service: "", amountHT: "" };

export function CreateDocumentDialog({
  open,
  onOpenChange,
  title,
  onSubmit,
}: CreateDocumentDialogProps) {
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) setForm(emptyForm);
  }, [open]);

  const handleSubmit = async () => {
    if (!form.clientId || !form.service.trim() || !form.amountHT) {
      toast.error("Client, service et montant HT requis");
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({
        clientId: form.clientId,
        service: form.service.trim(),
        amountHT: Number(form.amountHT),
      });
      setForm(emptyForm);
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur lors de la création");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 py-2">
          <ClientSelectField
            value={form.clientId}
            onChange={(clientId) => setForm((prev) => ({ ...prev, clientId }))}
            required
            disabled={submitting}
          />
          <div className="space-y-2">
            <Label htmlFor="doc-service">Service *</Label>
            <Input
              id="doc-service"
              value={form.service}
              onChange={(e) => setForm({ ...form, service: e.target.value })}
              placeholder="Description du service"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="doc-amount">Montant HT (MAD) *</Label>
            <Input
              id="doc-amount"
              type="number"
              min={0}
              value={form.amountHT}
              onChange={(e) => setForm({ ...form, amountHT: e.target.value })}
              placeholder="0"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
            Annuler
          </Button>
          <Button
            className="bg-[#6D5DFC] hover:bg-[#6D5DFC]/90"
            onClick={() => void handleSubmit()}
            disabled={submitting || !form.clientId}
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Créer"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
