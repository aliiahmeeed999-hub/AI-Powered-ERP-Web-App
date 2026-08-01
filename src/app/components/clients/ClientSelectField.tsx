import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../ui/button";
import { Label } from "../ui/label";
import { Combobox } from "../ui/combobox";
import { CreateClientDialog } from "./CreateClientDialog";
import { fetchClients } from "@/services/clientService";
import type { Client } from "@/types/clients";

function formatClientLabel(client: Client): string {
  const name = client.name.trim();
  const company = client.company.trim();
  const label =
    company && company !== name ? `${name} — ${company}` : name || company;
  return client.city ? `${label} (${client.city})` : label;
}

interface ClientSelectFieldProps {
  value: string;
  onChange: (clientId: string) => void;
  required?: boolean;
  disabled?: boolean;
}

export function ClientSelectField({
  value,
  onChange,
  required = false,
  disabled = false,
}: ClientSelectFieldProps) {
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const options = useMemo(
    () =>
      clients.map((client) => ({
        value: client.id,
        label: formatClientLabel(client),
        keywords: `${client.name} ${client.company} ${client.city ?? ""} ${client.phone ?? ""} ${client.email ?? ""}`,
      })),
    [clients],
  );

  const loadClients = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchClients();
      setClients(data.clients);
    } catch {
      toast.error("Impossible de charger les clients");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadClients();
  }, [loadClients]);

  const handleClientCreated = (client: Client) => {
    setClients((prev) => {
      if (prev.some((item) => item.id === client.id)) return prev;
      return [client, ...prev];
    });
    onChange(client.id);
    toast.success(`Client ${client.name} ajouté`);
  };

  return (
    <>
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Label>
            Client{required ? " *" : ""}
          </Label>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 text-primary hover:text-primary"
            onClick={() => setCreateOpen(true)}
            disabled={disabled}
          >
            <Plus className="mr-1 h-4 w-4" />
            Nouveau client
          </Button>
        </div>

        {loading ? (
          <div className="flex h-10 items-center justify-center rounded-md border border-border">
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
          </div>
        ) : clients.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
            <p>Aucun client.</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => setCreateOpen(true)}
              disabled={disabled}
            >
              <Plus className="mr-1 h-4 w-4" />
              Ajouter un client
            </Button>
          </div>
        ) : (
          <Combobox
            options={options}
            value={value}
            onChange={onChange}
            disabled={disabled}
            placeholder="Sélectionner un client"
            searchPlaceholder="Rechercher un client..."
            emptyText="Aucun client trouvé."
          />
        )}
      </div>

      <CreateClientDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onSaved={handleClientCreated}
      />
    </>
  );
}
