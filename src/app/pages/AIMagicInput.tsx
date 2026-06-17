import { useRef, useState, useEffect, type ComponentType, type SVGProps } from "react";
import { useNavigate } from "react-router";
import {
  Sparkles,
  Download,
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
} from "lucide-react";
import { toast } from "sonner";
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
import type { AIGenerateResponse, AIStatus } from "@/types/ai";

type InputMode = InputSourceType;

const DOCUMENT_ROUTES = {
  quote: "/quotes",
  deliveryNote: "/delivery-notes",
  invoice: "/invoices",
} as const;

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
  const navigate = useNavigate();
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
      toast.success(`${response.session.documentsGenerated.length} document(s) généré(s)`);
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
    setSourceType("text");
    setSourceFileName(undefined);
    setUploadedFileName(null);
    setInputMode("text");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const switchMode = (mode: InputMode) => {
    if (mode === "voice" && aiStatus && !aiStatus.features.voiceTranscription) {
      toast.error("La transcription vocale nécessite OPENAI_API_KEY");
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

  return (
    <div className="p-6 space-y-6">
      {aiStatus && !aiStatus.openaiConfigured && (
        <Card className="border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Clé OpenAI non détectée par le serveur. Collez votre clé dans le fichier{" "}
              <code className="rounded bg-amber-100 px-1">.env</code> (pas{" "}
              <code className="rounded bg-amber-100 px-1">.env.example</code>), ligne{" "}
              <code className="rounded bg-amber-100 px-1">OPENAI_API_KEY=sk-...</code>, enregistrez
              (Ctrl+S), puis redémarrez <code className="rounded bg-amber-100 px-1">npm run dev</code>.
            </p>
          </div>
        </Card>
      )}

      <Card className="rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.24em] text-[#8E8EA0]">Chatbot IA</p>
            <h1 className="mt-3 text-3xl font-semibold text-[#1D1D35]">Saisie Magique IA</h1>
            <p className="mt-3 max-w-2xl text-sm text-slate-600">
              Saisissez du texte, dictez à la voix ou importez un document. L&apos;IA extrait les
              informations et génère vos documents commerciaux.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button
              size="lg"
              className="rounded-2xl bg-[#6366F1] hover:bg-[#4F46E5]"
              onClick={handleGenerate}
              disabled={busy || isRecording}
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
                disabled={busy || isRecording}
                className={`flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-[#6366F1] text-white shadow-sm"
                    : "bg-slate-50 text-slate-600 hover:bg-slate-100"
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
          <div className="mt-4 flex flex-col items-center gap-4 rounded-[20px] border border-[#E2E8F0] bg-[#F8FAFF] p-8">
            <button
              type="button"
              onClick={isRecording ? stopRecording : startRecording}
              disabled={isTranscribing || isProcessing}
              className={`flex h-20 w-20 items-center justify-center rounded-full transition ${
                isRecording
                  ? "bg-red-500 text-white animate-pulse shadow-lg shadow-red-200"
                  : "bg-[#6366F1] text-white hover:bg-[#4F46E5] shadow-lg shadow-indigo-200"
              }`}
            >
              {isRecording ? <MicOff className="h-8 w-8" /> : <Mic className="h-8 w-8" />}
            </button>
            <p className="text-sm text-slate-600">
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
            className="mt-4 flex flex-col items-center gap-3 rounded-[20px] border-2 border-dashed border-[#E2E8F0] bg-slate-50 p-8 text-center transition hover:border-[#6366F1]/40"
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
              <div className="flex items-center gap-2 text-sm text-slate-600">
                <Loader2 className="h-5 w-5 animate-spin text-[#6366F1]" />
                Extraction du document en cours...
              </div>
            ) : uploadedFileName ? (
              <div className="flex items-center gap-3">
                <FileText className="h-5 w-5 text-[#6366F1]" />
                <span className="text-sm font-medium">{uploadedFileName}</span>
                <button
                  type="button"
                  onClick={() => {
                    setUploadedFileName(null);
                    setSourceFileName(undefined);
                    setPrompt("");
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <>
                <Upload className="h-8 w-8 text-[#6366F1]" />
                <p className="text-sm text-slate-600">
                  Glissez un fichier ici ou{" "}
                  <button
                    type="button"
                    className="font-medium text-[#6366F1] hover:underline"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    parcourez
                  </button>
                </p>
                <p className="text-xs text-slate-400">PDF, TXT, CSV, DOC, DOCX — max 10 Mo</p>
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
              : "Exemple : Crée un devis, un bon de livraison et une facture pour HLV DAR BOUAZZA, installation de climatisation, 1800 MAD HT."
          }
          className="mt-4 min-h-[200px] bg-slate-50 border-slate-200 text-sm"
          value={prompt}
          onChange={(e) => {
            setPrompt(e.target.value);
            if (sourceType !== "text") setSourceType(inputMode === "voice" ? "voice" : inputMode === "document" ? "document" : "text");
          }}
          disabled={busy || isRecording}
        />

        {sourceType !== "text" && (
          <div className="mt-3 flex items-center gap-2">
            <Badge variant="outline" className="border-[#6366F1] text-[#6366F1]">
              {sourceType === "voice" ? "Entrée vocale" : `Document: ${sourceFileName ?? "importé"}`}
            </Badge>
          </div>
        )}

        {isProcessing && (
          <div className="mt-4 space-y-3 rounded-[20px] border border-[#E2E8F0] bg-[#F8FAFF] p-4 text-sm text-slate-600">
            <div className="flex items-center gap-3">
              <Loader2 className="h-4 w-4 animate-spin text-[#6366F1]" />
              <span>{streamProgress ?? "Analyse OpenAI et création des documents..."}</span>
            </div>
            {streamExtraction && (
              <div className="rounded-xl border border-indigo-100 bg-white/80 px-3 py-2 text-xs text-slate-600">
                <span className="font-medium text-[#6366F1]">Extraction en cours — </span>
                {streamExtraction.client} · {streamExtraction.service} · {streamExtraction.confidence}%
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="mt-4 flex items-start gap-3 rounded-[20px] border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{error}</p>
          </div>
        )}
      </Card>

      {result && (
        <>
          <Card className="rounded-[24px] border border-[#E2E8F0] bg-[#F8FAFF] p-5">
            <p className="text-sm uppercase tracking-[0.24em] text-[#8E8EA0]">Données extraites</p>
            <div className="mt-3 grid gap-2 text-sm text-slate-700 sm:grid-cols-2 lg:grid-cols-4">
              <p><span className="font-medium">Client:</span> {result.session.extractedData.client}</p>
              <p><span className="font-medium">Service:</span> {result.session.extractedData.service}</p>
              <p><span className="font-medium">Montant:</span> {result.session.extractedData.amount}</p>
              <p>
                <span className="font-medium">Confiance:</span>{" "}
                <Badge variant="outline" className="ml-1 border-[#6366F1] text-[#6366F1]">
                  {result.session.confidence}%
                </Badge>
              </p>
            </div>
          </Card>

          <div className="space-y-2">
            <p className="text-sm uppercase tracking-[0.24em] text-[#8E8EA0]">Documents générés</p>
            <h2 className="text-2xl font-semibold text-[#1D1D35]">Résultats disponibles</h2>
          </div>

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
                  onView={() => navigate(DOCUMENT_ROUTES[card.key])}
                />
              );
            })}
          </div>
        </>
      )}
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
      <div className="flex gap-2">
        <Button size="sm" variant="outline" className="flex-1" onClick={onView}>
          <Eye className="w-4 h-4 mr-1" />
          Voir
        </Button>
        <Button size="sm" variant="outline" className="flex-1" disabled>
          <Download className="w-4 h-4 mr-1" />
          PDF
        </Button>
      </div>
    </Card>
  );
}
