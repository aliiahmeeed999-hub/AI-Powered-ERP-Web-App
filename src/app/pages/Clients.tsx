import { useCallback, useEffect, useState } from "react";
import { Search, Plus, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Card } from "../components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui/table";
import { CreateClientDialog } from "../components/clients/CreateClientDialog";
import { ClientRowActions } from "../components/clients/ClientRowActions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../components/ui/alert-dialog";
import type { Client } from "@/types/clients";
import { deleteClient, fetchClients } from "@/services/clientService";
import { MobileRecordCard, MobileRecordRow } from "../components/ui/mobile-record-card";

export function Clients() {
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [clients, setClients] = useState<Client[]>([]);
  const [stats, setStats] = useState({ total: 0, active: 0, averageRevenue: "0 MAD" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Client | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Client | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchQuery), 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const loadClients = useCallback(async (search?: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchClients(search || undefined);
      setClients(data.clients);
      setStats(data.stats);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erreur lors du chargement";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadClients(debouncedSearch);
  }, [debouncedSearch, loadClients]);

  const handleClientSaved = async () => {
    setEditTarget(null);
    toast.success("Client enregistré");
    await loadClients(debouncedSearch);
  };

  const openEdit = (client: Client) => {
    setEditTarget(client);
    setDialogOpen(true);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteClient(deleteTarget.id);
      toast.success(`Client « ${deleteTarget.name} » supprimé`);
      setDeleteTarget(null);
      await loadClients(debouncedSearch);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erreur lors de la suppression";
      setError(message);
      toast.error(message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="erp-page">
      <div className="erp-page-header">
        <div className="min-w-0" />
        <Button
          className="w-full bg-primary hover:bg-primary/90 sm:w-auto"
          onClick={() => {
            setEditTarget(null);
            setDialogOpen(true);
          }}
        >
          <Plus className="mr-2 h-5 w-5" />
          Nouveau Client
        </Button>
      </div>

      {error && (
        <Card className="erp-alert-error">{error}</Card>
      )}

      {/* Filters */}
      <Card className="p-4">
        <div className="flex flex-col md:flex-row gap-4">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Rechercher par nom, entreprise, email..."
              className="pl-9 bg-input-background"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>
      </Card>

      {/* Table */}
      <Card>
        {loading ? (
          <div className="flex h-48 items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : clients.length === 0 ? (
          <div className="flex h-48 items-center justify-center text-sm text-muted-foreground">
            Aucun client trouvé
          </div>
        ) : (
          <>
            <div className="erp-table-scroll hidden md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nom</TableHead>
                <TableHead>Entreprise</TableHead>
                <TableHead>Téléphone</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Ville</TableHead>
                <TableHead>CA Total</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {clients.map((client) => (
                <TableRow key={client.id}>
                  <TableCell className="font-medium">{client.name}</TableCell>
                  <TableCell>{client.company}</TableCell>
                  <TableCell>{client.phone}</TableCell>
                  <TableCell>{client.email}</TableCell>
                  <TableCell>{client.city}</TableCell>
                  <TableCell className="font-medium erp-text-success">
                    {client.revenue}
                  </TableCell>
                  <TableCell className="w-12 text-right">
                    <ClientRowActions
                      label={`Actions pour ${client.name}`}
                      onEdit={() => openEdit(client)}
                      onDelete={() => setDeleteTarget(client)}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
            </div>
            <div className="space-y-3 p-4 md:hidden">
              {clients.map((client) => (
                <MobileRecordCard key={client.id}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground">{client.name}</p>
                      <p className="text-sm text-muted-foreground">{client.company}</p>
                    </div>
                    <ClientRowActions
                      label={`Actions pour ${client.name}`}
                      onEdit={() => openEdit(client)}
                      onDelete={() => setDeleteTarget(client)}
                    />
                  </div>
                  <div className="mt-3 space-y-2 border-t border-border pt-3">
                    <MobileRecordRow label="Téléphone" value={client.phone || "—"} />
                    <MobileRecordRow label="Email" value={client.email || "—"} />
                    <MobileRecordRow label="Ville" value={client.city || "—"} />
                    <MobileRecordRow label="CA" value={client.revenue} />
                  </div>
                </MobileRecordCard>
              ))}
            </div>
          </>
        )}
      </Card>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="p-6">
          <p className="text-sm text-muted-foreground mb-1">Total Clients</p>
          <p className="text-2xl font-semibold">{stats.total}</p>
        </Card>
        <Card className="p-6">
          <p className="text-sm text-muted-foreground mb-1">CA Moyen</p>
          <p className="text-2xl font-semibold">{stats.averageRevenue}</p>
        </Card>
      </div>

      <CreateClientDialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setEditTarget(null);
        }}
        client={editTarget}
        onSaved={() => void handleClientSaved()}
      />

      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && !deleting && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer le client</AlertDialogTitle>
            <AlertDialogDescription>
              Êtes-vous sûr de vouloir supprimer {deleteTarget?.name} ({deleteTarget?.company}) ?
              Cette action est irréversible.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Annuler</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                void handleDelete();
              }}
              disabled={deleting}
            >
              {deleting ? "Suppression..." : "Supprimer"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
