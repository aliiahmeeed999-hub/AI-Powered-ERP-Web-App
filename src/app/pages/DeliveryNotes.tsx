import { useCallback, useEffect, useMemo, useState } from "react";
import { Search, Plus, Truck, MapPin, Loader2, Sparkles, History, Trash2, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Card } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "../components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui/table";
import { CreateDocumentDialog } from "../components/documents/CreateDocumentDialog";
import { DocumentPreviewPanel } from "../components/documents/DocumentPreviewPanel";
import { DocumentLineItemsPanel } from "../components/documents/DocumentLineItemsPanel";
import { DocumentDeleteDialog } from "../components/documents/DocumentDeleteDialog";
import { mapDeliveryNoteToDocument } from "@/lib/documentTemplates/mapDocumentData";
import type { DocumentLineItemInput } from "@/types/lineItems";
import { useDocuments } from "@/hooks/useDocuments";
import { useDocumentIdFromUrl } from "@/hooks/useDocumentIdFromUrl";
import {
  createDeliveryNote,
  fetchDeliveryNote,
  fetchDocumentStats,
  updateDeliveryNoteLineItems,
  updateDeliveryNote,
  deleteDeliveryNote,
} from "@/services/documentService";
import type { DeliveryNote, DeliveryNoteStatus } from "@/types/documents";

const DELIVERY_STATUSES: DeliveryNoteStatus[] = ["En préparation", "En transit", "Livré", "Retardé"];

function buildDeliveryHistory(note: DeliveryNote) {
  return [
    { time: note.date, event: "Bon de livraison créé", location: note.address },
    ...(note.service ? [{ time: note.date, event: note.service, location: note.client }] : []),
  ];
}

export function DeliveryNotes() {
  const [searchQuery, setSearchQuery] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewNote, setPreviewNote] = useState<DeliveryNote | null>(null);
  const [stats, setStats] = useState<Awaited<ReturnType<typeof fetchDocumentStats>> | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [savingMeta, setSavingMeta] = useState(false);
  const [editDriver, setEditDriver] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editStatus, setEditStatus] = useState<DeliveryNoteStatus>("En préparation");
  const { data: deliveryNotes, loading, error, reload } = useDocuments("deliveryNotes");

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

  const filteredNotes = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return deliveryNotes;
    return deliveryNotes.filter(
      (note) =>
        note.id.toLowerCase().includes(query) ||
        note.client.toLowerCase().includes(query) ||
        note.driver.toLowerCase().includes(query),
    );
  }, [deliveryNotes, searchQuery]);

  useEffect(() => {
    if (filteredNotes.length === 0) {
      setSelectedNoteId(null);
      setPreviewNote(null);
      return;
    }

    const stillVisible = filteredNotes.some((note) => note.id === selectedNoteId);
    if (!selectedNoteId || !stillVisible) {
      setSelectedNoteId(filteredNotes[0].id);
    }
  }, [filteredNotes, selectedNoteId]);

  useEffect(() => {
    if (!selectedNoteId) {
      setPreviewNote(null);
      return;
    }

    const fallback = filteredNotes.find((note) => note.id === selectedNoteId);
    setPreviewLoading(true);

    fetchDeliveryNote(selectedNoteId)
      .then((detail) => setPreviewNote(detail))
      .catch(() => {
        if (fallback) setPreviewNote(fallback);
        else toast.error("Erreur de chargement du bon de livraison");
      })
      .finally(() => setPreviewLoading(false));
  }, [selectedNoteId, filteredNotes]);

  useEffect(() => {
    if (!previewNote) return;
    setEditDriver(previewNote.driver ?? "");
    setEditAddress(previewNote.address ?? "");
    setEditStatus(previewNote.status ?? "En préparation");
  }, [previewNote]);

  const handleSelectNote = (id: string) => {
    setSelectedNoteId(id);
  };

  useDocumentIdFromUrl(handleSelectNote);

  const handleCreate = async (payload: { clientId: string; lineItems: Array<{ description: string; quantity: number; unitPrice: number; productId?: string }> }) => {
    const note = await createDeliveryNote(payload);
    toast.success(`Bon ${note.id} créé`);
    setSelectedNoteId(note.id);
    await reload();
    await loadStats();
  };

  const handleLineItemsSaved = (items: DocumentLineItemInput[]) => {
    if (!previewNote) return;
    setPreviewNote({
      ...previewNote,
      lineItems: items,
      service: items.map((item) => item.description).join(", "),
    });
    void reload();
  };

  const handleSaveMetadata = async () => {
    if (!selectedNoteId) return;
    setSavingMeta(true);
    try {
      const updated = await updateDeliveryNote(selectedNoteId, {
        driver: editDriver,
        address: editAddress,
        status: editStatus,
      });
      setPreviewNote(updated);
      toast.success("Bon de livraison mis à jour");
      await reload();
      await loadStats();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur lors de la mise à jour");
    } finally {
      setSavingMeta(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedNoteId) return;
    await deleteDeliveryNote(selectedNoteId);
    toast.success("Bon de livraison supprimé");
    setSelectedNoteId(null);
    setPreviewNote(null);
    await reload();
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
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-end gap-3">
        <Button variant="outline" onClick={() => setHistoryOpen(true)}>
          <History className="w-5 h-5 mr-2" />
          Résumé du bon
        </Button>
        <Button className="bg-primary hover:bg-primary/90" onClick={() => setCreateOpen(true)}>
          <Plus className="w-5 h-5 mr-2" />
          Nouveau Bon
        </Button>
      </div>

      <CreateDocumentDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Nouveau Bon de Livraison"
        onSubmit={handleCreate}
      />

      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Résumé du bon de livraison</DialogTitle>
            <p className="text-sm text-muted-foreground">
              Informations enregistrées sur ce bon (date, client, prestation).
            </p>
          </DialogHeader>
          <div className="space-y-6">
            {deliveryNotes.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucun bon de livraison disponible.</p>
            ) : (
              deliveryNotes.map((note) => (
                <div key={note.id}>
                  <div className="mb-3 flex items-center gap-2">
                    <Truck className="h-4 w-4 text-primary" />
                    <p className="text-sm font-semibold">{note.id}</p>
                  </div>
                  <div className="space-y-3 pl-1">
                    {buildDeliveryHistory(note).map((item, index) => (
                      <div key={index} className="flex gap-3 border-b border-border pb-3 last:border-0">
                        <div className="w-16 shrink-0 text-sm font-medium text-muted-foreground">{item.time}</div>
                        <div className="flex-1">
                          <p className="text-sm font-medium">{item.event}</p>
                          <p className="text-xs text-muted-foreground">{item.location}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>

      {error && (
        <Card className="erp-alert-error">{error}</Card>
      )}

      <Card className="p-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Rechercher un bon de livraison..."
            className="pl-9 bg-input-background"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </Card>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Numéro</TableHead>
              <TableHead>Client</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Chauffeur</TableHead>
              <TableHead>Adresse de Livraison</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredNotes.map((note) => (
              <TableRow
                key={note.id}
                className={`cursor-pointer transition-colors ${
                  selectedNoteId === note.id ? "erp-row-selected" : "hover:bg-muted/50"
                }`}
                onClick={() => handleSelectNote(note.id)}
              >
                <TableCell>
                  <div className="flex items-center gap-2">
                    <Truck className="w-4 h-4 text-primary" />
                    <span className="font-medium">{note.id}</span>
                    {note.aiGenerated && (
                      <Badge variant="outline" className="text-[10px] border-primary text-primary">
                        <Sparkles className="w-3 h-3 mr-1" />
                        IA
                      </Badge>
                    )}
                  </div>
                </TableCell>
                <TableCell>{note.client}</TableCell>
                <TableCell>{note.date}</TableCell>
                <TableCell>{note.driver}</TableCell>
                <TableCell>
                  <div className="flex items-center gap-1">
                    <MapPin className="w-4 h-4 text-muted-foreground" />
                    <span className="text-sm">{note.address}</span>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      {previewLoading ? (
        <Card className="flex h-48 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </Card>
      ) : (
        <>
          {previewNote ? (
            <Card className="space-y-4 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => setDeleteOpen(true)}
                >
                  <Trash2 className="h-4 w-4 mr-1" />
                  Supprimer
                </Button>
              </div>
              <div className="grid gap-4 md:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="bl-driver">Chauffeur</Label>
                  <Input
                    id="bl-driver"
                    value={editDriver}
                    onChange={(e) => setEditDriver(e.target.value)}
                  />
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="bl-address">Adresse de livraison</Label>
                  <Input
                    id="bl-address"
                    value={editAddress}
                    onChange={(e) => setEditAddress(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Statut</Label>
                  <Select value={editStatus} onValueChange={(v) => setEditStatus(v as DeliveryNoteStatus)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {DELIVERY_STATUSES.map((status) => (
                        <SelectItem key={status} value={status}>
                          {status}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex justify-end">
                <Button
                  size="sm"
                  className="bg-primary hover:bg-primary/90"
                  disabled={savingMeta}
                  onClick={() => void handleSaveMetadata()}
                >
                  {savingMeta ? (
                    <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4 mr-1" />
                  )}
                  Enregistrer les modifications
                </Button>
              </div>
            </Card>
          ) : null}
          <DocumentDeleteDialog
            open={deleteOpen}
            onOpenChange={setDeleteOpen}
            documentLabel="le bon de livraison"
            documentId={previewNote?.id ?? ""}
            onConfirm={handleDelete}
          />
          <DocumentPreviewPanel
            title={`Aperçu Bon de Livraison - ${previewNote?.id ?? "—"}`}
            data={previewNote ? mapDeliveryNoteToDocument(previewNote) : null}
          />
          <DocumentLineItemsPanel
            documentType="delivery_note"
            documentId={selectedNoteId}
            lineItems={previewNote?.lineItems as DocumentLineItemInput[] | undefined}
            onSaved={handleLineItemsSaved}
            updateLineItems={updateDeliveryNoteLineItems}
          />
        </>
      )}

      <Card className="p-6">
        <p className="text-sm text-muted-foreground mb-1">Total Livraisons</p>
        <p className="text-2xl font-semibold">{stats?.deliveries.total ?? deliveryNotes.length}</p>
      </Card>
    </div>
  );
}
