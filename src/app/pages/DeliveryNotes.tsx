import { useCallback, useEffect, useMemo, useState } from "react";
import { Search, Plus, Truck, MapPin, Loader2, Sparkles, History, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Card } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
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
import { DocumentDetailsPanel } from "../components/documents/DocumentDetailsPanel";
import { mapDeliveryNoteToDocument } from "@/lib/documentTemplates/mapDocumentData";
import type { DocumentLineItemInput } from "@/types/lineItems";
import { useDocuments } from "@/hooks/useDocuments";
import { useClearDocumentIdFromUrl, useDocumentIdFromUrl } from "@/hooks/useDocumentIdFromUrl";
import {
  createDeliveryNote,
  fetchDeliveryNote,
  fetchDocumentStats,
  updateDeliveryNoteLineItems,
  deleteDeliveryNote,
} from "@/services/documentService";
import type { DeliveryNote } from "@/types/documents";
import { MobileRecordCard, MobileRecordRow } from "../components/ui/mobile-record-card";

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
  const { data: deliveryNotes, loading, error, reload } = useDocuments("deliveryNotes");
  const clearDocumentIdFromUrl = useClearDocumentIdFromUrl();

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
    if (!selectedNoteId || loading) {
      if (!selectedNoteId) setPreviewNote(null);
      return;
    }

    if (!filteredNotes.some((note) => note.id === selectedNoteId)) {
      return;
    }

    let cancelled = false;
    setPreviewLoading(true);

    fetchDeliveryNote(selectedNoteId)
      .then((detail) => {
        if (!cancelled) setPreviewNote(detail);
      })
      .catch((err) => {
        if (cancelled) return;
        const fallback = filteredNotes.find((note) => note.id === selectedNoteId);
        if (fallback) setPreviewNote(fallback);
        else {
          const message = err instanceof Error ? err.message : "Erreur de chargement du bon de livraison";
          toast.error(message);
        }
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedNoteId, filteredNotes, loading]);

  const handleSelectNote = (id: string) => {
    setSelectedNoteId(id);
  };

  const noteIds = useMemo(() => deliveryNotes.map((note) => note.id), [deliveryNotes]);
  useDocumentIdFromUrl(handleSelectNote, noteIds, !loading);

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

  const handleDelete = async () => {
    if (!selectedNoteId) return;
    await deleteDeliveryNote(selectedNoteId);
    clearDocumentIdFromUrl();
    setPreviewNote(null);
    const fresh = await reload({ silent: true });
    const query = searchQuery.trim().toLowerCase();
    const visible = fresh?.filter(
      (note) =>
        !query ||
        note.id.toLowerCase().includes(query) ||
        note.client.toLowerCase().includes(query) ||
        note.driver.toLowerCase().includes(query),
    );
    setSelectedNoteId(visible?.[0]?.id ?? null);
    toast.success("Bon de livraison supprimé");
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
    <div className="erp-page">
      <div className="erp-page-header flex-wrap gap-2">
        <Button variant="outline" className="w-full sm:w-auto" onClick={() => setHistoryOpen(true)}>
          <History className="mr-2 h-5 w-5" />
          Résumé du bon
        </Button>
        <Button className="w-full bg-primary hover:bg-primary/90 sm:w-auto" onClick={() => setCreateOpen(true)}>
          <Plus className="mr-2 h-5 w-5" />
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
        <div className="erp-table-scroll hidden md:block">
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
                    <MapPin className="w-4 h-4 text-muted-foreground shrink-0" />
                    <span className="text-sm">{note.address}</span>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        </div>
        <div className="space-y-3 p-4 md:hidden">
          {filteredNotes.map((note) => (
            <MobileRecordCard
              key={note.id}
              selected={selectedNoteId === note.id}
              onClick={() => handleSelectNote(note.id)}
            >
              <div className="flex items-center gap-2">
                <Truck className="h-4 w-4 text-primary" />
                <span className="font-semibold">{note.id}</span>
              </div>
              <div className="mt-3 space-y-2">
                <MobileRecordRow label="Client" value={note.client} />
                <MobileRecordRow label="Date" value={note.date} />
                <MobileRecordRow label="Chauffeur" value={note.driver} />
                <MobileRecordRow label="Adresse" value={note.address} />
              </div>
            </MobileRecordCard>
          ))}
        </div>
      </Card>

      {previewLoading ? (
        <Card className="flex h-48 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </Card>
      ) : (
        <>
          {previewNote ? (
            <Card className="flex flex-wrap items-center gap-2 p-4">
              <Button
                size="sm"
                variant="destructive"
                onClick={() => setDeleteOpen(true)}
              >
                <Trash2 className="h-4 w-4 mr-1" />
                Supprimer
              </Button>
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
          <DocumentDetailsPanel
            documentType="delivery_note"
            document={previewNote}
            onUpdated={(updated) => {
              setPreviewNote(updated);
              void reload();
              void loadStats();
            }}
            onIdChanged={(newId) => setSelectedNoteId(newId)}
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
