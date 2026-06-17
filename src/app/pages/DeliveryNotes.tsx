import { useCallback, useEffect, useMemo, useState } from "react";
import { Search, Plus, Truck, Eye, MapPin, Loader2, Sparkles, History } from "lucide-react";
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
import { mapDeliveryNoteToDocument } from "@/lib/documentTemplates/mapDocumentData";
import { useDocuments } from "@/hooks/useDocuments";
import {
  createDeliveryNote,
  fetchDeliveryNote,
  fetchDocumentStats,
} from "@/services/documentService";
import type { DeliveryNote } from "@/types/documents";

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
  const [viewOpen, setViewOpen] = useState(false);
  const [viewLoading, setViewLoading] = useState(false);
  const [noteDetail, setNoteDetail] = useState<DeliveryNote | null>(null);
  const [previewNote, setPreviewNote] = useState<DeliveryNote | null>(null);
  const [stats, setStats] = useState<Awaited<ReturnType<typeof fetchDocumentStats>> | null>(null);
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

  const firstNote = filteredNotes[0] ?? deliveryNotes[0];

  useEffect(() => {
    if (!firstNote) {
      setPreviewNote(null);
      return;
    }
    fetchDeliveryNote(firstNote.id)
      .then((detail) => setPreviewNote(detail))
      .catch(() => setPreviewNote(firstNote));
  }, [firstNote]);

  const handleView = async (id: string) => {
    setViewOpen(true);
    setViewLoading(true);
    setNoteDetail(null);
    try {
      const detail = await fetchDeliveryNote(id);
      setNoteDetail(detail);
      setPreviewNote(detail);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur de chargement");
      setViewOpen(false);
    } finally {
      setViewLoading(false);
    }
  };

  const handleCreate = async (payload: { clientId: string; service: string; amountHT: number }) => {
    const note = await createDeliveryNote(payload);
    toast.success(`Bon ${note.id} créé`);
    await reload();
    await loadStats();
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center p-6">
        <Loader2 className="h-8 w-8 animate-spin text-[#6D5DFC]" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-end gap-3">
        <Button variant="outline" onClick={() => setHistoryOpen(true)}>
          <History className="w-5 h-5 mr-2" />
          Historique de Livraison
        </Button>
        <Button className="bg-[#6D5DFC] hover:bg-[#6D5DFC]/90" onClick={() => setCreateOpen(true)}>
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
            <DialogTitle>Historique de Livraison</DialogTitle>
          </DialogHeader>
          <div className="space-y-6">
            {deliveryNotes.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucun bon de livraison disponible.</p>
            ) : (
              deliveryNotes.map((note) => (
                <div key={note.id}>
                  <div className="mb-3 flex items-center gap-2">
                    <Truck className="h-4 w-4 text-[#6D5DFC]" />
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
        <Card className="border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</Card>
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
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredNotes.map((note) => (
              <TableRow key={note.id}>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <Truck className="w-4 h-4 text-[#6D5DFC]" />
                    <span className="font-medium">{note.id}</span>
                    {note.aiGenerated && (
                      <Badge variant="outline" className="text-[10px] border-[#6366F1] text-[#6366F1]">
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
                <TableCell>
                  <Button variant="outline" size="sm" onClick={() => handleView(note.id)}>
                    <Eye className="w-4 h-4 mr-1" />
                    Voir
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <DocumentPreviewPanel
        title={`Aperçu Bon de Livraison - ${previewNote?.id ?? "—"}`}
        data={previewNote ? mapDeliveryNoteToDocument(previewNote) : null}
      />

      <Card className="p-6">
        <p className="text-sm text-muted-foreground mb-1">Total Livraisons</p>
        <p className="text-2xl font-semibold">{stats?.deliveries.total ?? deliveryNotes.length}</p>
      </Card>

      <Dialog open={viewOpen} onOpenChange={setViewOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Détail du bon de livraison</DialogTitle>
          </DialogHeader>
          {viewLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-8 w-8 animate-spin text-[#6D5DFC]" />
            </div>
          ) : noteDetail ? (
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-muted-foreground">Numéro</p>
                <p className="font-medium">{noteDetail.id}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Client</p>
                <p className="font-medium">{noteDetail.client}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Date</p>
                <p className="font-medium">{noteDetail.date}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Chauffeur</p>
                <p className="font-medium">{noteDetail.driver}</p>
              </div>
              <div className="col-span-2">
                <p className="text-muted-foreground">Adresse</p>
                <p className="font-medium">{noteDetail.address}</p>
              </div>
              {noteDetail.service && (
                <div className="col-span-2">
                  <p className="text-muted-foreground">Service</p>
                  <p className="font-medium">{noteDetail.service}</p>
                </div>
              )}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
