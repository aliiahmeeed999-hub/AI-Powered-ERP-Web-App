import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import {
  Search,
  Loader2,
  History,
  Download,
  Sparkles,
  Copy,
  Check,
  Mic,
  Upload,
  Type,
  FileText,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Card } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui/table";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "../components/ui/sheet";
import { fetchAIHistory, fetchAIHistoryStats, exportAIHistory, deleteAIHistorySession, clearAIHistory } from "@/services/aiService";
import type { AISession, AIHistoryStats, AISessionStatus } from "@/types/ai";
import { DocumentDeleteDialog } from "../components/documents/DocumentDeleteDialog";
import { MobileRecordCard } from "../components/ui/mobile-record-card";

const STATUS_VARIANT: Record<
  AISessionStatus,
  "default" | "secondary" | "destructive" | "outline"
> = {
  Succès: "default",
  Partiel: "secondary",
  "Révision requise": "secondary",
  Échec: "destructive",
};

function sourceLabel(session: AISession): string {
  const type = session.extractedData?.sourceType ?? "text";
  if (type === "voice") return "Voix";
  if (type === "document") {
    return session.extractedData?.sourceFileName
      ? `Document · ${session.extractedData.sourceFileName}`
      : "Document";
  }
  return "Texte";
}

function SourceIcon({ session }: { session: AISession }) {
  const type = session.extractedData?.sourceType ?? "text";
  if (type === "voice") return <Mic className="h-3.5 w-3.5" />;
  if (type === "document") return <Upload className="h-3.5 w-3.5" />;
  return <Type className="h-3.5 w-3.5" />;
}

function truncate(text: string, max = 120): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max).trim()}…`;
}

function documentRoute(type: "Devis" | "Facture" | "Bon de Livraison", id: string): string | null {
  if (type === "Devis") return `/quotes?id=${encodeURIComponent(id)}`;
  if (type === "Facture") return `/invoices?id=${encodeURIComponent(id)}`;
  if (type === "Bon de Livraison") return `/delivery-notes?id=${encodeURIComponent(id)}`;
  return null;
}

function SessionDocumentLinks({ session }: { session: AISession }) {
  const docs = session.documents;
  const links: { label: string; href: string; id: string }[] = [];
  if (docs?.quote?.id) links.push({ label: "Devis", href: documentRoute("Devis", docs.quote.id)!, id: docs.quote.id });
  if (docs?.invoice?.id) links.push({ label: "Facture", href: documentRoute("Facture", docs.invoice.id)!, id: docs.invoice.id });
  if (docs?.deliveryNote?.id) {
    links.push({
      label: "Bon de Livraison",
      href: documentRoute("Bon de Livraison", docs.deliveryNote.id)!,
      id: docs.deliveryNote.id,
    });
  }

  if (links.length > 0) {
    return (
      <div className="flex flex-wrap gap-2">
        {links.map((link) => (
          <Link key={link.id} to={link.href}>
            <Badge variant="secondary" className="gap-1 cursor-pointer hover:bg-secondary/80">
              <FileText className="h-3 w-3" />
              {link.label} · {link.id}
            </Badge>
          </Link>
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap gap-2">
      {(session.documentsGenerated ?? []).length > 0 ? (
        session.documentsGenerated.map((doc) => (
          <Badge key={doc} variant="secondary" className="gap-1">
            <FileText className="h-3 w-3" />
            {doc}
          </Badge>
        ))
      ) : (
        <span className="text-sm text-muted-foreground">Aucun document</span>
      )}
    </div>
  );
}

export function PromptHistory() {
  const navigate = useNavigate();
  const [sessions, setSessions] = useState<AISession[]>([]);
  const [stats, setStats] = useState<AIHistoryStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<AISessionStatus | "all">("all");
  const [docTypeFilter, setDocTypeFilter] = useState<"all" | "Devis" | "Facture" | "Bon de Livraison">("all");
  const [selected, setSelected] = useState<AISession | null>(null);
  const [copied, setCopied] = useState(false);
  const [sessionToDelete, setSessionToDelete] = useState<AISession | null>(null);
  const [clearAllOpen, setClearAllOpen] = useState(false);

  const loadHistory = async () => {
    const [history, historyStats] = await Promise.all([fetchAIHistory(), fetchAIHistoryStats()]);
    setSessions(history);
    setStats(historyStats);
  };

  useEffect(() => {
    loadHistory()
      .catch((err) => {
        toast.error(err instanceof Error ? err.message : "Erreur de chargement");
      })
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sessions.filter((session) => {
      if (statusFilter !== "all" && session.status !== statusFilter) return false;
      if (docTypeFilter !== "all") {
        const generated = session.documentsGenerated ?? [];
        const hasType =
          generated.includes(docTypeFilter) ||
          (docTypeFilter === "Devis" && Boolean(session.documents?.quote?.id)) ||
          (docTypeFilter === "Facture" && Boolean(session.documents?.invoice?.id)) ||
          (docTypeFilter === "Bon de Livraison" && Boolean(session.documents?.deliveryNote?.id));
        if (!hasType) return false;
      }
      if (!q) return true;
      const haystack = [
        session.prompt,
        session.extractedData?.client,
        session.extractedData?.service,
        session.status,
        ...(session.documentsGenerated ?? []),
        ...(session.extractedData?.jobs?.map((j) => `${j.client} ${j.service}`) ?? []),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [sessions, searchQuery, statusFilter, docTypeFilter]);

  const handleExport = async () => {
    setExporting(true);
    try {
      await exportAIHistory();
      toast.success("Historique exporté");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur d'export");
    } finally {
      setExporting(false);
    }
  };

  const handleCopyPrompt = async (prompt: string) => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      toast.success("Prompt copié");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Impossible de copier le prompt");
    }
  };

  const handleReuse = (prompt: string) => {
    navigate("/ai-magic", { state: { prompt } });
    toast.message("Prompt chargé dans Saisie Magique IA");
  };

  const handleDeleteSession = async () => {
    if (!sessionToDelete) return;
    await deleteAIHistorySession(sessionToDelete.id);
    if (selected?.id === sessionToDelete.id) setSelected(null);
    setSessionToDelete(null);
    await loadHistory();
    toast.success("Entrée supprimée");
  };

  const handleClearAll = async () => {
    await clearAIHistory();
    setSelected(null);
    setClearAllOpen(false);
    await loadHistory();
    toast.success("Historique effacé");
  };

  return (
    <div className="erp-page">
      <div className="erp-page-header">
        <div>
          <p className="text-sm text-muted-foreground">
            {loading
              ? "Chargement…"
              : `${sessions.length} prompt(s) enregistré(s)`}
          </p>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <Button variant="outline" className="w-full sm:w-auto" onClick={() => navigate("/ai-magic")}>
            <Sparkles className="mr-2 h-4 w-4" />
            Nouvelle saisie
          </Button>
          <Button variant="outline" className="w-full sm:w-auto" onClick={() => void handleExport()} disabled={exporting || loading}>
            {exporting ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Download className="mr-2 h-4 w-4" />
            )}
            Exporter JSON
          </Button>
          {sessions.length > 0 && (
            <Button
              variant="outline"
              className="w-full text-destructive hover:text-destructive sm:w-auto"
              onClick={() => setClearAllOpen(true)}
              disabled={loading}
            >
              <Trash2 className="mr-2 h-4 w-4" />
              Tout effacer
            </Button>
          )}
        </div>
      </div>

      {stats && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Card className="p-4">
            <p className="text-sm text-muted-foreground">Sessions</p>
            <p className="mt-1 text-2xl font-semibold text-foreground">{stats.totalSessions}</p>
          </Card>
          <Card className="p-4">
            <p className="text-sm text-muted-foreground">Documents générés</p>
            <p className="mt-1 text-2xl font-semibold text-foreground">{stats.totalDocuments}</p>
          </Card>
          <Card className="p-4">
            <p className="text-sm text-muted-foreground">Taux de succès</p>
            <p className="mt-1 text-2xl font-semibold erp-text-success">{stats.successRate}%</p>
          </Card>
        </div>
      )}

      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Rechercher un prompt, client, service, statut…"
              className="bg-input-background pl-9"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <select
            className="h-10 w-full rounded-md border border-input bg-input-background px-3 text-sm sm:w-auto"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as AISessionStatus | "all")}
          >
            <option value="all">Tous les statuts</option>
            <option value="Succès">Succès</option>
            <option value="Partiel">Partiel</option>
            <option value="Révision requise">Révision requise</option>
            <option value="Échec">Échec</option>
          </select>
          <select
            className="h-10 w-full rounded-md border border-input bg-input-background px-3 text-sm sm:w-auto"
            value={docTypeFilter}
            onChange={(e) =>
              setDocTypeFilter(e.target.value as "all" | "Devis" | "Facture" | "Bon de Livraison")
            }
          >
            <option value="all">Tous les documents</option>
            <option value="Devis">Devis</option>
            <option value="Facture">Facture</option>
            <option value="Bon de Livraison">Bon de livraison</option>
          </select>
        </div>
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <div className="flex h-48 items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex h-48 flex-col items-center justify-center gap-3 px-6 text-center">
            <History className="h-10 w-10 text-muted-foreground/40" />
            <p className="text-sm text-muted-foreground">
              {sessions.length === 0
                ? "Aucun prompt enregistré. Utilisez Saisie Magique IA pour commencer."
                : "Aucun résultat pour cette recherche."}
            </p>
            {sessions.length === 0 && (
              <Button variant="outline" size="sm" onClick={() => navigate("/ai-magic")}>
                Ouvrir Saisie Magique IA
              </Button>
            )}
          </div>
        ) : (
          <>
          <div className="erp-table-scroll hidden md:block">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-muted/40">
                <TableHead className="erp-table-head-cell">Date</TableHead>
                <TableHead className="erp-table-head-cell min-w-[280px]">Prompt</TableHead>
                <TableHead className="erp-table-head-cell">Source</TableHead>
                <TableHead className="erp-table-head-cell">Documents</TableHead>
                <TableHead className="erp-table-head-cell">Statut</TableHead>
                <TableHead className="erp-table-head-cell w-[60px]" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((session) => (
                <TableRow
                  key={session.id}
                  className="cursor-pointer"
                  onClick={() => setSelected(session)}
                >
                  <TableCell className="whitespace-nowrap px-4 py-3 text-sm text-muted-foreground">
                    {session.timestamp}
                  </TableCell>
                  <TableCell className="max-w-md px-4 py-3">
                    <p className="line-clamp-2 text-sm font-medium">{session.prompt}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {session.extractedData?.client}
                      {session.extractedData?.service
                        ? ` · ${truncate(session.extractedData.service, 40)}`
                        : ""}
                    </p>
                  </TableCell>
                  <TableCell className="px-4 py-3">
                    <Badge variant="outline" className="gap-1">
                      <SourceIcon session={session} />
                      {sourceLabel(session)}
                    </Badge>
                  </TableCell>
                  <TableCell className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {(session.documentsGenerated ?? []).map((doc) => (
                        <Badge key={doc} variant="secondary" className="text-[10px]">
                          {doc}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="px-4 py-3">
                    <Badge variant={STATUS_VARIANT[session.status] ?? "outline"}>
                      {session.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      aria-label="Supprimer cette entrée"
                      onClick={() => setSessionToDelete(session)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </div>
          <div className="space-y-3 p-4 md:hidden">
            {filtered.map((session) => (
              <MobileRecordCard key={session.id} onClick={() => setSelected(session)}>
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs text-muted-foreground">{session.timestamp}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="erp-touch-target h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
                    aria-label="Supprimer cette entrée"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSessionToDelete(session);
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
                <p className="mt-2 line-clamp-3 text-sm font-medium">{session.prompt}</p>
                {session.extractedData?.client ? (
                  <p className="mt-1 text-xs text-muted-foreground">{session.extractedData.client}</p>
                ) : null}
                <div className="mt-3 flex flex-wrap gap-2">
                  <Badge variant={STATUS_VARIANT[session.status] ?? "outline"}>{session.status}</Badge>
                  <Badge variant="outline" className="gap-1">
                    <SourceIcon session={session} />
                    {sourceLabel(session)}
                  </Badge>
                </div>
                {(session.documentsGenerated ?? []).length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {(session.documentsGenerated ?? []).map((doc) => (
                      <Badge key={doc} variant="secondary" className="text-[10px]">
                        {doc}
                      </Badge>
                    ))}
                  </div>
                ) : null}
              </MobileRecordCard>
            ))}
          </div>
          </>
        )}
      </Card>

      <Sheet open={!!selected} onOpenChange={(open) => !open && setSelected(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          {selected && (
            <>
              <SheetHeader>
                <SheetTitle>Détail du prompt</SheetTitle>
                <SheetDescription>{selected.timestamp}</SheetDescription>
              </SheetHeader>

              <div className="mt-6 space-y-5 px-1">
                <div className="flex flex-wrap gap-2">
                  <Badge variant={STATUS_VARIANT[selected.status] ?? "outline"}>
                    {selected.status}
                  </Badge>
                  <Badge variant="outline" className="gap-1">
                    <SourceIcon session={selected} />
                    {sourceLabel(selected)}
                  </Badge>
                  {selected.processingTimeMs != null && (
                    <Badge variant="outline">
                      {(selected.processingTimeMs / 1000).toFixed(1)} s
                    </Badge>
                  )}
                </div>

                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Prompt
                  </p>
                  <div className="rounded-xl border border-border bg-muted/30 p-4 text-sm leading-relaxed text-foreground whitespace-pre-wrap">
                    {selected.prompt}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => handleReuse(selected.prompt)}>
                    <Sparkles className="mr-2 h-4 w-4" />
                    Réutiliser
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void handleCopyPrompt(selected.prompt)}
                  >
                    {copied ? (
                      <Check className="mr-2 h-4 w-4" />
                    ) : (
                      <Copy className="mr-2 h-4 w-4" />
                    )}
                    Copier
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-destructive hover:text-destructive"
                    onClick={() => setSessionToDelete(selected)}
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    Supprimer
                  </Button>
                </div>

                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Données extraites
                  </p>
                  <div className="space-y-2 rounded-xl border border-border p-4 text-sm">
                    <p>
                      <span className="font-medium">Client :</span> {selected.extractedData?.client}
                    </p>
                    <p>
                      <span className="font-medium">Prestation :</span>{" "}
                      {selected.extractedData?.service}
                    </p>
                    <p>
                      <span className="font-medium">Montant :</span> {selected.extractedData?.amount}
                    </p>
                  </div>
                </div>

                {selected.extractedData?.jobs && selected.extractedData.jobs.length > 1 && (
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Clients multiples
                    </p>
                    <div className="space-y-2">
                      {selected.extractedData.jobs.map((job) => (
                        <div
                          key={`${job.client}-${job.service}`}
                          className="rounded-lg border border-border bg-card p-3 text-sm"
                        >
                          <p className="font-medium">{job.client}</p>
                          <p className="text-muted-foreground">{job.service}</p>
                          <p className="mt-1 text-xs">{job.amount}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Documents générés
                  </p>
                  <SessionDocumentLinks session={selected} />
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      <DocumentDeleteDialog
        open={!!sessionToDelete}
        onOpenChange={(open) => !open && setSessionToDelete(null)}
        documentLabel="cette entrée de l'historique"
        documentId={sessionToDelete ? truncate(sessionToDelete.prompt, 60) : ""}
        onConfirm={handleDeleteSession}
      />

      <DocumentDeleteDialog
        open={clearAllOpen}
        onOpenChange={setClearAllOpen}
        documentLabel="tout l'historique des prompts"
        documentId={`${sessions.length} entrée(s)`}
        onConfirm={handleClearAll}
      />
    </div>
  );
}
