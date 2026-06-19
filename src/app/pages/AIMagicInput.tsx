import { useRef, useState, useEffect, type ComponentType, type SVGProps } from "react";
import { useLocation } from "react-router";
import {
  Sparkles,
  Eye,
  FileText,
  Truck,
  Receipt,
  AlertCircle,
  Loader2,
  Mic,
  MicOff,
  Upload,
  Type,
  X,
  History,
} from "lucide-react";
import { toast } from "sonner";
import { Link } from "react-router";
import { Button } from "../components/ui/button";
import { Textarea } from "../components/ui/textarea";
import { Card } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import {
  extractDocument,
  fetchAIStatus,
  generateDocumentsStream,
  transcribeVoice,
  type AIStreamExtraction,
  type InputSourceType,
} from "@/services/aiService";
import type { AIGenerateResponse, AIStatus, AIDocumentBatch } from "@/types/ai";
import { DocumentViewDialog } from "../components/documents/DocumentViewDialog";
import {
  loadDocumentPreview,
  type DocumentPreviewType,
} from "@/lib/documentTemplates/loadDocumentPreview";
import type { InfoJobDocumentData } from "../components/documents/InfoJobDocumentSheet";

type InputMode = InputSourceType;

type GeneratedDocKey = "quote" | "deliveryNote" | "invoice";

const DOCUMENT_PREVIEW_TYPES: Record<GeneratedDocKey, DocumentPreviewType> = {
  quote: "quote",
  deliveryNote: "delivery_note",
  invoice: "invoice",
};

const RESULT_CARDS = [
  { key: "quote" as const, title: "Devis", icon: FileText, color: "#6366F1" },
  { key: "deliveryNote" as const, title: "Bon de Livraison", icon: Truck, color: "#F59E0B" },
  { key: "invoice" as const, title: "Facture", icon: Receipt, color: "#3B82F6" },
];

const INPUT_MODES: { id: InputMode; label: string; icon: typeof Type }[] = [
  { id: "text", label: "Texte", icon: Type },
  { id: "voice", label: "Voix", icon: Mic },
  { id: "document", label: "Document", icon: Upload },
];

export function AIMagicInput() {
  const location = useLocation();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const [inputMode, setInputMode] = useState<InputMode>("text");
  const [prompt, setPrompt] = useState("");
  const [sourceType, setSourceType] = useState<InputSourceType>("text");
  const [sourceFileName, setSourceFileName] = useState<string | undefined>();
  const [isProcessing, setIsProcessing] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [result, setResult] = useState<AIGenerateResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aiStatus, setAiStatus] = useState<AIStatus | null>(null);
  const [streamProgress, setStreamProgress] = useState<string | null>(null);
  const [streamExtraction, setStreamExtraction] = useState<AIStreamExtraction | null>(null);
  const [viewOpen, setViewOpen] = useState(false);
  const [viewLoading, setViewLoading] = useState(false);
  const [viewData, setViewData] = useState<InfoJobDocumentData | null>(null);
  const [viewTitle, setViewTitle] = useState("");

  useEffect(() => {
    const state = location.state as { prompt?: string } | null;
    if (state?.prompt?.trim()) {
      setPrompt(state.prompt.trim());
      setSourceType("text");
      setInputMode("text");
      window.history.replaceState({}, document.title);
    }
  }, [location.state]);

  useEffect(() => {
    const loadStatus = () => {
      fetchAIStatus(true)
        .then(setAiStatus)
        .catch(() => setAiStatus(null));
    };
    loadStatus();
    window.addEventListener("focus", loadStatus);
    return () => window.removeEventListener("focus", loadStatus);
  }, []);

  const handleGenerate = async () => {
    if (aiDisabled) {
      toast.error("Le traitement IA est désactivé dans les paramètres");
      return;
    }
    if (!prompt.trim()) {
      toast.error("Veuillez saisir ou fournir une demande");
      return;
    }

    setIsProcessing(true);
    setError(null);
    setResult(null);
    setStreamProgress(null);
    setStreamExtraction(null);

    try {
      const response = await generateDocumentsStream(
        prompt.trim(),
        { sourceType, sourceFileName },
        {
          onProgress: (data) => setStreamProgress(data.message),
          onExtraction: (data) => setStreamExtraction(data),
        },
      );
      setResult(response);
      if (response.provider === "local") {
        toast.warning(
          response.fallbackReason ??
            "OpenAI indisponible — extraction locale utilisée.",
        );
      }
      toast.success(
        `${response.totalDocuments ?? response.session.documentsGenerated.length} document(s) généré(s) pour ${response.clientCount ?? 1} client(s)`,
      );
      const synced = response.productsSynced;
      if (synced && (synced.created > 0 || synced.updated > 0)) {
        const parts: string[] = [];
        if (synced.created > 0) parts.push(`${synced.created} ajouté(s)`);
        if (synced.updated > 0) parts.push(`${synced.updated} mis à jour`);
        toast.success(`Catalogue Produits & Services : ${parts.join(", ")}`);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erreur de génération";
      setError(message);
      toast.error(message);
    } finally {
      setIsProcessing(false);
      setStreamProgress(null);
    }
  };

  const handleReset = () => {
    setPrompt("");
    setResult(null);
    setError(null);
    setStreamExtraction(null);
    setStreamProgress(null);
    setViewOpen(false);
    setViewData(null);
    setSourceType("text");
    setSourceFileName(undefined);
    setUploadedFileName(null);
    setInputMode("text");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleViewDocument = async (docKey: GeneratedDocKey, docId: string, docTitle: string) => {
    setViewOpen(true);
    setViewLoading(true);
    setViewData(null);
    setViewTitle(`${docTitle} ${docId}`);
    try {
      const data = await loadDocumentPreview(DOCUMENT_PREVIEW_TYPES[docKey], docId);
      setViewData(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur de chargement du document");
      setViewOpen(false);
    } finally {
      setViewLoading(false);
    }
  };

  const switchMode = (mode: InputMode) => {
    if (aiDisabled) {
      toast.error("Le traitement IA est désactivé dans les paramètres");
      return;
    }
    if (mode === "voice" && !voiceAvailable) {
      if (aiStatus && !aiStatus.openaiConfigured) {
        toast.error("La transcription vocale nécessite OPENAI_API_KEY");
      } else {
        toast.error("La reconnaissance vocale est désactivée dans Paramètres → Configuration IA");
      }
      return;
    }
    setInputMode(mode);
    if (mode === "text") {
      setSourceType("text");
      setSourceFileName(undefined);
      setUploadedFileName(null);
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        setIsTranscribing(true);
        try {
          const { text } = await transcribeVoice(blob);
          setPrompt(text);
          setSourceType("voice");
          setSourceFileName(undefined);
          toast.success("Transcription vocale terminée");
        } catch (err) {
          toast.error(err instanceof Error ? err.message : "Erreur de transcription");
        } finally {
          setIsTranscribing(false);
        }
      };

      recorder.start();
      setIsRecording(true);
    } catch {
      toast.error("Microphone inaccessible. Vérifiez les permissions du navigateur.");
    }
  };

  const stopRecording = () => {
    mediaRecorderRef.current?.stop();
    setIsRecording(false);
  };

  const handleFileUpload = async (file: File) => {
    setIsExtracting(true);
    setError(null);
    try {
      const { text, fileName } = await extractDocument(file);
      setPrompt(text);
      setSourceType("document");
      setSourceFileName(fileName);
      setUploadedFileName(fileName);
      toast.success(`Document "${fileName}" analysé`);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erreur d'extraction";
      setError(message);
      toast.error(message);
    } finally {
      setIsExtracting(false);
    }
  };

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFileUpload(file);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) handleFileUpload(file);
  };

  const busy = isProcessing || isTranscribing || isExtracting;
  const aiDisabled = aiStatus?.features?.enabled === false || aiStatus?.settings?.enabled === false;
  const voiceAvailable = !aiDisabled && (aiStatus?.features?.voiceTranscription ?? true);

  return (
    <div className="p-6 space-y-6">
      {aiDisabled && (
        <Card className="erp-alert-warning p-4">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Le traitement IA est désactivé. Activez-le dans{" "}
              <Link to="/settings" className="font-medium underline">
                Paramètres → Configuration IA
              </Link>
              .
            </p>
          </div>
        </Card>
      )}

      {aiStatus && !aiStatus.openaiConfigured && (
        <Card className="erp-alert-warning p-4">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Clé OpenAI non détectée par le serveur. Collez votre clé dans le fichier{" "}
              <code>.env</code> (pas <code>.env.example</code>), ligne{" "}
              <code>OPENAI_API_KEY=sk-...</code>, enregistrez (Ctrl+S), puis redémarrez{" "}
              <code>npm run dev</code>.
            </p>
          </div>
        </Card>
      )}

      <Card className="rounded-[28px] border border-border bg-card p-6 shadow-sm">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.24em] text-muted-foreground">Chatbot IA</p>
            <h1 className="mt-3 text-3xl font-semibold text-foreground">Saisie Magique IA</h1>
            <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
              Saisissez du texte, dictez à la voix ou importez un document. L&apos;IA extrait les
              informations et génère vos documents commerciaux.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button
              size="lg"
              className="rounded-2xl bg-[#6366F1] hover:bg-[#4F46E5]"
              onClick={handleGenerate}
              disabled={busy || isRecording || aiDisabled}
            >
              {isProcessing ? (
                <Loader2 className="w-5 h-5 mr-2 animate-spin" />
              ) : (
                <Sparkles className="w-5 h-5 mr-2" />
              )}
              {isProcessing ? "Génération..." : "Générer"}
            </Button>
            <Button size="lg" variant="outline" className="rounded-2xl" onClick={handleReset} disabled={busy}>
              Réinitialiser
            </Button>
            <Button size="lg" variant="outline" className="rounded-2xl gap-2" asChild>
              <Link to="/ai-history">
                <History className="h-4 w-4" />
                Historique
              </Link>
            </Button>
          </div>
        </div>

        {/* Input mode selector */}
        <div className="mt-6 flex flex-wrap gap-2">
          {INPUT_MODES.map((mode) => {
            const Icon = mode.icon;
            const active = inputMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => switchMode(mode.id)}
                disabled={busy || isRecording || aiDisabled || (mode.id === "voice" && !voiceAvailable)}
                className={`flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "bg-muted text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                }`}
              >
                <Icon className="h-4 w-4" />
                {mode.label}
              </button>
            );
          })}
        </div>

        {/* Voice input */}
        {inputMode === "voice" && (
          <div className="erp-surface-accent mt-4 flex flex-col items-center gap-4 p-8">
            <button
              type="button"
              onClick={isRecording ? stopRecording : startRecording}
              disabled={isTranscribing || isProcessing}
              className={`flex h-20 w-20 items-center justify-center rounded-full transition ${
                isRecording
                  ? "bg-red-500 text-white animate-pulse shadow-lg shadow-red-500/30"
                  : "bg-primary text-primary-foreground hover:bg-primary/90 shadow-lg shadow-primary/25"
              }`}
            >
              {isRecording ? <MicOff className="h-8 w-8" /> : <Mic className="h-8 w-8" />}
            </button>
            <p className="text-sm text-muted-foreground">
              {isTranscribing
                ? "Transcription en cours via OpenAI Whisper..."
                : isRecording
                ? "Enregistrement... Cliquez pour arrêter"
                : "Cliquez sur le micro et décrivez votre besoin"}
            </p>
          </div>
        )}

        {/* Document upload */}
        {inputMode === "document" && (
          <div
            className="mt-4 flex flex-col items-center gap-3 rounded-[20px] border-2 border-dashed border-border bg-muted/40 p-8 text-center transition hover:border-primary/40"
            onDragOver={(e) => e.preventDefault()}
            onDrop={onDrop}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.txt,.csv,.doc,.docx"
              className="hidden"
              onChange={onFileChange}
            />
            {isExtracting ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
                Extraction du document en cours...
              </div>
            ) : uploadedFileName ? (
              <div className="flex items-center gap-3">
                <FileText className="h-5 w-5 text-primary" />
                <span className="text-sm font-medium">{uploadedFileName}</span>
                <button
                  type="button"
                  onClick={() => {
                    setUploadedFileName(null);
                    setSourceFileName(undefined);
                    setPrompt("");
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <>
                <Upload className="h-8 w-8 text-primary" />
                <p className="text-sm text-muted-foreground">
                  Glissez un fichier ici ou{" "}
                  <button
                    type="button"
                    className="font-medium text-primary hover:underline"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    parcourez
                  </button>
                </p>
                <p className="text-xs text-muted-foreground/80">PDF, TXT, CSV, DOC, DOCX — max 10 Mo</p>
              </>
            )}
          </div>
        )}

        {/* Shared text area (editable transcript / extracted content) */}
        <Textarea
          placeholder={
            inputMode === "voice"
              ? "La transcription vocale apparaîtra ici. Vous pouvez la modifier avant de générer."
              : inputMode === "document"
              ? "Le contenu extrait du document apparaîtra ici. Vous pouvez le modifier avant de générer."
              : "Exemple : Crée un devis, un bon de livraison et une facture pour un client, avec le détail des prestations et montants HT."
          }
          className="mt-4 min-h-[200px] border-border bg-muted/30 text-sm"
          value={prompt}
          onChange={(e) => {
            setPrompt(e.target.value);
            if (sourceType !== "text") setSourceType(inputMode === "voice" ? "voice" : inputMode === "document" ? "document" : "text");
          }}
          disabled={busy || isRecording}
        />

        {sourceType !== "text" && (
          <div className="mt-3 flex items-center gap-2">
            <Badge variant="outline" className="border-primary text-primary">
              {sourceType === "voice" ? "Entrée vocale" : `Document: ${sourceFileName ?? "importé"}`}
            </Badge>
          </div>
        )}

        {isProcessing && (
          <div className="erp-surface-accent mt-4 space-y-3 p-4 text-sm text-muted-foreground">
            <div className="flex items-center gap-3">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              <span>{streamProgress ?? "Analyse OpenAI et création des documents..."}</span>
            </div>
            {streamExtraction && (
              <div className="rounded-xl border border-border bg-card/80 px-3 py-2 text-xs text-muted-foreground">
                <span className="font-medium text-primary">Extraction — </span>
                {streamExtraction.clientCount > 1
                  ? `${streamExtraction.clientCount} clients détectés`
                  : `${streamExtraction.jobs[0]?.client ?? ""} · ${streamExtraction.jobs[0]?.service ?? ""}`}
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="erp-alert-error mt-4 flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{error}</p>
          </div>
        )}
      </Card>

      {result && (
        <>
          <Card className="erp-surface-accent rounded-[24px] p-5">
            <p className="text-sm uppercase tracking-[0.24em] text-muted-foreground">Données extraites</p>
            <div className="mt-3 grid gap-2 text-sm text-foreground sm:grid-cols-2 lg:grid-cols-3">
              <p><span className="font-medium">Clients:</span> {result.session.extractedData.client}</p>
              <p><span className="font-medium">Prestation:</span> {result.session.extractedData.service}</p>
              <p><span className="font-medium">Montant:</span> {result.session.extractedData.amount}</p>
            </div>
            {result.session.extractedData.jobs && result.session.extractedData.jobs.length > 1 && (
              <div className="mt-4 overflow-x-auto rounded-xl border border-border bg-card">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-muted/50 text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-medium">Client</th>
                      <th className="px-3 py-2 font-medium">Service</th>
                      <th className="px-3 py-2 font-medium">TTC</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.session.extractedData.jobs.map((job) => (
                      <tr key={job.client} className="border-b last:border-0">
                        <td className="px-3 py-2">{job.client}</td>
                        <td className="px-3 py-2">{job.service}</td>
                        <td className="px-3 py-2">{job.amount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <div className="space-y-2">
            <p className="text-sm uppercase tracking-[0.24em] text-muted-foreground">Documents générés</p>
            <h2 className="text-2xl font-semibold text-foreground">
              {result.totalDocuments ?? result.session.documentsGenerated.length} document(s) —{" "}
              {result.clientCount ?? 1} client(s)
            </h2>
          </div>

          {(result.documentBatches ?? []).length > 0 ? (
            <div className="space-y-6">
              {(result.documentBatches ?? []).map((batch: AIDocumentBatch) => (
                <div key={batch.client} className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-semibold text-foreground">{batch.client}</h3>
                    <Badge variant="secondary">{batch.service}</Badge>
                  </div>
                  <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                    {RESULT_CARDS.map((card) => {
                      const doc = batch.documents[card.key];
                      if (!doc) return null;
                      return (
                        <DocumentCard
                          key={`${batch.client}-${card.key}`}
                          title={card.title}
                          number={doc.id}
                          icon={card.icon}
                          color={card.color}
                          status="Prêt"
                          onView={() => void handleViewDocument(card.key, doc.id, card.title)}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
              {RESULT_CARDS.map((card) => {
                const doc = result.documents[card.key];
                if (!doc) return null;
                return (
                  <DocumentCard
                    key={card.key}
                    title={card.title}
                    number={doc.id}
                    icon={card.icon}
                    color={card.color}
                    status="Prêt"
                    onView={() => void handleViewDocument(card.key, doc.id, card.title)}
                  />
                );
              })}
            </div>
          )}
        </>
      )}

      <DocumentViewDialog
        open={viewOpen}
        onOpenChange={setViewOpen}
        title={viewTitle}
        loading={viewLoading}
        data={viewData}
      />
    </div>
  );
}

interface DocumentCardProps {
  title: string;
  number: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  color: string;
  status: string;
  onView: () => void;
}

function DocumentCard({ title, number, icon: Icon, color, status, onView }: DocumentCardProps) {
  return (
    <Card className="p-6 hover:shadow-lg transition-shadow">
      <div
        className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg"
        style={{ backgroundColor: `${color}15` }}
      >
        <Icon className="w-5 h-5" style={{ color }} />
      </div>
      <h4 className="font-semibold mb-1">{title}</h4>
      <p className="text-sm text-muted-foreground mb-4">{number}</p>
      <Badge variant="secondary" className="mb-4">
        {status}
      </Badge>
      <Button size="sm" variant="outline" className="w-full" onClick={onView}>
        <Eye className="w-4 h-4 mr-1" />
        Aperçu & PDF
      </Button>
    </Card>
  );
}
