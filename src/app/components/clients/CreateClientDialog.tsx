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
import { createClient, updateClient } from "@/services/clientService";
import type { Client } from "@/types/clients";

const emptyForm = {
  name: "",
  company: "",
  phone: "",
  email: "",
  ice: "",
  city: "",
  address: "",
};

interface CreateClientDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (client: Client) => void;
  client?: Client | null;
}

export function CreateClientDialog({
  open,
  onOpenChange,
  onSaved,
  client,
}: CreateClientDialogProps) {
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (client) {
      setForm({
        name: client.name,
        company: client.company,
        phone: client.phone ?? "",
        email: client.email ?? "",
        ice: client.ice ?? "",
        city: client.city ?? "",
        address: client.address ?? "",
      });
    } else {
      setForm(emptyForm);
    }
  }, [open, client]);

  const handleSubmit = async () => {
    if (!form.name.trim() || !form.company.trim()) {
      setError("Nom et entreprise requis");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const payload = {
        name: form.name.trim(),
        company: form.company.trim(),
        phone: form.phone.trim() || undefined,
        email: form.email.trim() || undefined,
        ice: form.ice.trim() || undefined,
        city: form.city.trim() || undefined,
        address: form.address.trim() || undefined,
        status: "Actif" as const,
      };

      const saved = client
        ? await updateClient(client.id, payload)
        : await createClient(payload);

      onSaved(saved);
      onOpenChange(false);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erreur lors de l'enregistrement";
      setError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{client ? "Modifier Client" : "Nouveau Client"}</DialogTitle>
        </DialogHeader>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="grid gap-4 py-2">
          <div className="space-y-2">
            <Label htmlFor="client-name">Nom *</Label>
            <Input
              id="client-name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Nom du contact"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="client-company">Entreprise *</Label>
            <Input
              id="client-company"
              value={form.company}
              onChange={(e) => setForm({ ...form, company: e.target.value })}
              placeholder="Nom de l'entreprise"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="client-phone">Téléphone</Label>
            <Input
              id="client-phone"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="0674 96 45 45"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="client-email">Email</Label>
            <Input
              id="client-email"
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="client-ice">ICE</Label>
            <Input
              id="client-ice"
              value={form.ice}
              onChange={(e) => setForm({ ...form, ice: e.target.value })}
              placeholder="Identifiant Commun de l'Entreprise"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="client-city">Ville</Label>
            <Input
              id="client-city"
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              placeholder="Casablanca"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="client-address">Adresse</Label>
            <Input
              id="client-address"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
            Annuler
          </Button>
          <Button
            className="bg-primary hover:bg-primary/90"
            onClick={() => void handleSubmit()}
            disabled={submitting}
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : client ? (
              "Enregistrer"
            ) : (
              "Créer"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
