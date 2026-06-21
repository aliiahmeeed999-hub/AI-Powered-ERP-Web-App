import { useRef, useState, useEffect, type ComponentType, type SVGProps } from "react";
import { useLocation } from "react-router";
import {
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
  Send,
  Bot,
  User,
  CheckCircle2,
  Pencil,
} from "lucide-react";
import { toast } from "sonner";
import { Link } from "react-router";
import { Button } from "../components/ui/button";
import { Textarea } from "../components/ui/textarea";
import { Card } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import {
  confirmChatConversation,
  extractDocument,
  fetchAIStatus,
  fetchChatState,
  resetChatConversation,
  sendChatMessage,
  transcribeVoice,
  type InputSourceType,
} from "@/services/aiService";
import type {
  AIChatConfirmResponse,
  AIChatMessage,
  AIChatSuggestion,
  AIChatTurnResponse,
  AIConversationStep,
  AIStatus,
  AIDocumentBatch,
} from "@/types/ai";
import { DocumentViewDialog } from "../components/documents/DocumentViewDialog";
import {
  loadDocumentPreview,
  type DocumentPreviewType,
} from "@/lib/documentTemplates/loadDocumentPreview";
import type { InfoJobDocumentData } from "../components/documents/InfoJobDocumentSheet";
import type { DocumentLineItemInput } from "@/types/lineItems";
import {
  updateDeliveryNoteLineItems,
  updateInvoiceLineItems,
  updateQuoteLineItems,
  fetchQuote,
  fetchInvoice,
  fetchDeliveryNote,
} from "@/services/documentService";
import type { DeliveryNote, Invoice, Quote } from "@/types/documents";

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

const WELCOME_MESSAGE: AIChatMessage = {
  role: "assistant",
  content:
    "Bonjour ! Décrivez vos besoins (devis, facture, bon de livraison…) en français, anglais ou arabe. Je poserai des questions si des informations manquent, puis je vous demanderai confirmation avant de créer les documents.",
  timestamp: new Date().toISOString(),
};

function isConfirmStep(step: AIConversationStep | null): boolean {
  return step === "confirm_summary";
}

export function AIMagicInput() {
  const location = useLocation();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const [inputMode, setInputMode] = useState<InputMode>("text");
  const [chatInput, setChatInput] = useState("");
  const [messages, setMessages] = useState<AIChatMessage[]>([]);
  const [stateId, setStateId] = useState<string | null>(null);
  const [chatStep, setChatStep] = useState<AIConversationStep | null>(null);
  const [suggestions, setSuggestions] = useState<AIChatSuggestion[]>([]);
  const [sourceType, setSourceType] = useState<InputSourceType>("text");
  const [sourceFileName, setSourceFileName] = useState<string | undefined>();
  const [isProcessing, setIsProcessing] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [confirmResult, setConfirmResult] = useState<AIChatConfirmResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aiStatus, setAiStatus] = useState<AIStatus | null>(null);
  const [viewOpen, setViewOpen] = useState(false);
  const [viewLoading, setViewLoading] = useState(false);
  const [viewData, setViewData] = useState<InfoJobDocumentData | null>(null);
  const [viewRecord, setViewRecord] = useState<Quote | Invoice | DeliveryNote | null>(null);
  const [viewTitle, setViewTitle] = useState("");
  const [viewContext, setViewContext] = useState<{ docKey: GeneratedDocKey; docId: string } | null>(
    null,
  );

  const applyChatResponse = (response: AIChatTurnResponse) => {
    setStateId(response.stateId);
    setChatStep(response.step);
    setMessages(response.messages.length > 0 ? response.messages : [WELCOME_MESSAGE]);
    setSuggestions(response.suggestions ?? []);
    if (response.provider === "local") {
      toast.warning(
        response.fallbackReason ?? "OpenAI indisponible — extraction locale utilisée.",
      );
    }
    if (response.step === "done" && response.session) {
      setConfirmResult({
        stateId: response.stateId,
        step: "done",
        assistantMessage: response.assistantMessage,
        session: response.session,
        documents: response.documents ?? {},
        documentBatches: response.documentBatches,
        totalDocuments: response.totalDocuments,
        clientCount: response.clientCount,
        productsSynced: response.productsSynced,
      });
    }
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, chatStep, confirmResult]);

  useEffect(() => {
    const state = location.state as { prompt?: string } | null;
    if (state?.prompt?.trim()) {
      setChatInput(state.prompt.trim());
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

  useEffect(() => {
    fetchChatState()
      .then(({ state }) => {
        if (state && state.messages.length > 0) {
          setStateId(state.stateId);
          setChatStep(state.step);
          setMessages(state.messages);
          if (state.sourceType) setSourceType(state.sourceType as InputSourceType);
          if (state.sourceFileName) setSourceFileName(state.sourceFileName);
        } else {
          setMessages([WELCOME_MESSAGE]);
        }
      })
      .catch(() => {
        setMessages([WELCOME_MESSAGE]);
      });
  }, []);

  const handleSendMessage = async (text: string, selection?: AIChatSuggestion) => {
    if (aiDisabled) {
      toast.error("Le traitement IA est désactivé dans les paramètres");
      return;
    }
    const trimmed = text.trim();
    if (!trimmed && !selection) {
      toast.error("Veuillez saisir un message");
      return;
    }

    setIsProcessing(true);
    setError(null);
    setConfirmResult(null);

    try {
      const response = await sendChatMessage(trimmed || (selection ? `Sélection : ${selection.label}` : ""), {
        sourceType,
        sourceFileName,
        selection: selection
          ? { type: selection.type, id: selection.id, jobIndex: selection.jobIndex }
          : undefined,
      });
      applyChatResponse(response);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erreur de conversation";
      setError(message);
      toast.error(message);
    } finally {
      setIsProcessing(false);
      setChatInput("");
    }
  };

  const handleConfirm = async () => {
    if (!stateId) return;
    setIsConfirming(true);
    setError(null);
    try {
      const response = await confirmChatConversation(stateId);
      setConfirmResult(response);
      setChatStep("done");
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: response.assistantMessage,
          timestamp: new Date().toISOString(),
        },
      ]);
      toast.success(response.assistantMessage);
      const synced = response.productsSynced;
      if (synced && (synced.created > 0 || synced.updated > 0)) {
        const parts: string[] = [];
        if (synced.created > 0) parts.push(`${synced.created} ajouté(s)`);
        if (synced.updated > 0) parts.push(`${synced.updated} mis à jour`);
        toast.success(`Catalogue Produits & Services : ${parts.join(", ")}`);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erreur de confirmation";
      setError(message);
      toast.error(message);
    } finally {
      setIsConfirming(false);
    }
  };

  const handleModify = () => {
    setChatStep("ask_missing_fields");
    void handleSendMessage("Je souhaite modifier certaines informations.");
  };

  const handleReset = async () => {
    try {
      await resetChatConversation();
    } catch {
      /* ignore reset errors */
    }
    setChatInput("");
    setMessages([WELCOME_MESSAGE]);
    setStateId(null);
    setChatStep(null);
    setSuggestions([]);
    setConfirmResult(null);
    setError(null);
    setViewOpen(false);
    setViewData(null);
    setViewRecord(null);
    setViewContext(null);
    setSourceType("text");
    setSourceFileName(undefined);
    setUploadedFileName(null);
    setInputMode("text");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const loadViewRecord = async (docKey: GeneratedDocKey, docId: string) => {
    if (docKey === "quote") return fetchQuote(docId);
    if (docKey === "invoice") return fetchInvoice(docId);
    return fetchDeliveryNote(docId);
  };

  const handleViewDocument = async (docKey: GeneratedDocKey, docId: string, docTitle: string) => {
    setViewOpen(true);
    setViewLoading(true);
    setViewData(null);
    setViewRecord(null);
    setViewContext({ docKey, docId });
    setViewTitle(`${docTitle} ${docId}`);
    try {
      const [data, record] = await Promise.all([
        loadDocumentPreview(DOCUMENT_PREVIEW_TYPES[docKey], docId),
        loadViewRecord(docKey, docId),
      ]);
      setViewData(data);
      setViewRecord(record);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur de chargement du document");
      setViewOpen(false);
      setViewContext(null);
    } finally {
      setViewLoading(false);
    }
  };

  const refreshViewDocument = async (docKey: GeneratedDocKey, docId: string) => {
    const [data, record] = await Promise.all([
      loadDocumentPreview(DOCUMENT_PREVIEW_TYPES[docKey], docId),
      loadViewRecord(docKey, docId),
    ]);
    setViewData(data);
    setViewRecord(record);
    return data;
  };

  const handleDocumentUpdated = async (updated: Quote | Invoice | DeliveryNote) => {
    if (!viewContext) return;
    setViewRecord(updated);
    const activeId = updated.id;
    if (activeId !== viewContext.docId) {
      setViewContext({ docKey: viewContext.docKey, docId: activeId });
      setViewTitle((current) => current.replace(viewContext.docId, activeId));
    }
    try {
      await refreshViewDocument(viewContext.docKey, activeId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur de mise à jour de l'aperçu");
    }
  };

  const handleLineItemsSaved = async (items: DocumentLineItemInput[]) => {
    if (!viewContext) return;
    setViewData((current) => (current ? { ...current, lineItems: items } : current));
    try {
      await refreshViewDocument(viewContext.docKey, viewContext.docId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur de mise à jour de l'aperçu");
    }
  };

  const viewEditable = viewContext
    ? {
        documentType: DOCUMENT_PREVIEW_TYPES[viewContext.docKey],
        documentId: viewContext.docId,
        document: viewRecord,
        lineItems: viewData?.lineItems as DocumentLineItemInput[] | undefined,
        onDocumentUpdated: (document: Quote | Invoice | DeliveryNote) => {
          void handleDocumentUpdated(document);
        },
        onDocumentIdChanged: (newId: string) => {
          setViewContext({ docKey: viewContext.docKey, docId: newId });
          setViewTitle((current) => current.replace(viewContext.docId, newId));
        },
        onSaved: (items: DocumentLineItemInput[]) => {
          void handleLineItemsSaved(items);
        },
        updateLineItems:
          viewContext.docKey === "quote"
            ? updateQuoteLineItems
            : viewContext.docKey === "invoice"
              ? updateInvoiceLineItems
              : updateDeliveryNoteLineItems,
      }
    : null;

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
          setSourceType("voice");
          setSourceFileName(undefined);
          await handleSendMessage(text);
          toast.success("Message vocal envoyé");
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
      setSourceType("document");
      setSourceFileName(fileName);
      setUploadedFileName(fileName);
      await handleSendMessage(
        `[Document importé : ${fileName}]\n\n${text}`,
      );
      toast.success(`Document "${fileName}" analysé et envoyé à l'assistant`);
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
    if (file) void handleFileUpload(file);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFileUpload(file);
  };

  const busy = isProcessing || isTranscribing || isExtracting || isConfirming;
  const aiDisabled = aiStatus?.features?.enabled === false || aiStatus?.settings?.enabled === false;
  const voiceAvailable = !aiDisabled && (aiStatus?.features?.voiceTranscription ?? true);
  const result = confirmResult;

  return (
    <div className="erp-page space-y-6">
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

      <Card className="rounded-[28px] border border-border bg-card p-4 shadow-sm sm:p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.24em] text-muted-foreground">Chatbot IA</p>
            <h1 className="mt-3 text-2xl font-semibold text-foreground sm:text-3xl">Saisie Magique IA</h1>
            <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
              Conversation multi-tours : l&apos;assistant pose des questions, propose des correspondances
              clients/produits, puis demande confirmation avant de créer vos documents.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button
              size="lg"
              variant="outline"
              className="rounded-2xl"
              onClick={() => void handleReset()}
              disabled={busy || isRecording}
            >
              Nouvelle conversation
            </Button>
            <Button size="lg" variant="outline" className="rounded-2xl gap-2" asChild>
              <Link to="/ai-history">
                <History className="h-4 w-4" />
                Historique
              </Link>
            </Button>
          </div>
        </div>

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

        {inputMode === "voice" && (
          <div className="erp-surface-accent mt-4 flex flex-col items-center gap-4 p-6">
            <button
              type="button"
              onClick={isRecording ? stopRecording : startRecording}
              disabled={isTranscribing || isProcessing}
              className={`flex h-16 w-16 items-center justify-center rounded-full transition ${
                isRecording
                  ? "bg-red-500 text-white animate-pulse shadow-lg shadow-red-500/30"
                  : "bg-primary text-primary-foreground hover:bg-primary/90 shadow-lg shadow-primary/25"
              }`}
            >
              {isRecording ? <MicOff className="h-7 w-7" /> : <Mic className="h-7 w-7" />}
            </button>
            <p className="text-sm text-muted-foreground">
              {isTranscribing
                ? "Transcription et envoi en cours..."
                : isRecording
                  ? "Enregistrement... Cliquez pour arrêter et envoyer"
                  : "Dictez votre demande — elle sera envoyée directement dans le chat"}
            </p>
          </div>
        )}

        {inputMode === "document" && (
          <div
            className="mt-4 flex flex-col items-center gap-3 rounded-[20px] border-2 border-dashed border-border bg-muted/40 p-6 text-center transition hover:border-primary/40"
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
                Extraction et envoi au chat...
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

        <div className="mt-6 flex max-h-[min(50vh,420px)] min-h-[220px] flex-col gap-3 overflow-y-auto rounded-[20px] border border-border bg-muted/20 p-3 sm:min-h-[280px] sm:p-4">
          {messages.map((msg, index) => (
            <ChatBubble key={`${msg.timestamp}-${index}`} message={msg} />
          ))}

          {isProcessing && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              L&apos;assistant réfléchit...
            </div>
          )}

          {suggestions.length > 0 && !confirmResult && chatStep !== "conversation" && (
            <div className="flex flex-wrap gap-2 pt-2">
              {suggestions.map((s) => (
                <button
                  key={`${s.type}-${s.id}-${s.jobIndex ?? 0}`}
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSendMessage(`Je choisis : ${s.label}`, s)}
                  className="rounded-full border border-primary/30 bg-primary/5 px-3 py-1.5 text-xs font-medium text-primary hover:bg-primary/10"
                >
                  {s.type === "client" ? "Client" : "Produit"} : {s.label}
                  {s.meta ? ` (${s.meta})` : ""}
                </button>
              ))}
            </div>
          )}

          {isConfirmStep(chatStep) && !confirmResult && (
            <Card className="mt-2 border-primary/20 bg-primary/5 p-4">
              <p className="text-sm font-medium text-foreground">Prêt à créer les documents ?</p>
              <p className="mt-2 text-xs text-muted-foreground">
                Vérifiez le récapitulatif ci-dessus, puis confirmez ou demandez une modification.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button
                  className="rounded-xl bg-[#6366F1] hover:bg-[#4F46E5]"
                  onClick={() => void handleConfirm()}
                  disabled={busy || !stateId}
                >
                  {isConfirming ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="mr-2 h-4 w-4" />
                  )}
                  Confirmer
                </Button>
                <Button variant="outline" className="rounded-xl" onClick={handleModify} disabled={busy}>
                  <Pencil className="mr-2 h-4 w-4" />
                  Modifier
                </Button>
              </div>
            </Card>
          )}

          <div ref={messagesEndRef} />
        </div>

        {inputMode === "text" && (
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <Textarea
              placeholder="Exemple : Crée un devis et une facture pour InfoJob — maintenance climatisation — 1 800 MAD HT"
              className="min-h-[80px] w-full flex-1 border-border bg-muted/30 text-sm"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              disabled={busy || isRecording || aiDisabled}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleSendMessage(chatInput);
                }
              }}
            />
            <Button
              size="lg"
              className="h-11 w-full shrink-0 rounded-2xl bg-[#6366F1] px-4 hover:bg-[#4F46E5] sm:h-auto sm:w-auto sm:self-end"
              onClick={() => void handleSendMessage(chatInput)}
              disabled={busy || isRecording || aiDisabled || !chatInput.trim()}
            >
              {isProcessing ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Send className="h-5 w-5" />
              )}
            </Button>
          </div>
        )}

        {sourceType !== "text" && (
          <div className="mt-3 flex items-center gap-2">
            <Badge variant="outline" className="border-primary text-primary">
              {sourceType === "voice" ? "Entrée vocale" : `Document: ${sourceFileName ?? "importé"}`}
            </Badge>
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
        editable={viewEditable}
      />
    </div>
  );
}

function ChatBubble({ message }: { message: AIChatMessage }) {
  const isUser = message.role === "user";
  const parts = message.content.split(/(\*\*[^*]+\*\*)/g);

  return (
    <div className={`flex gap-3 ${isUser ? "flex-row-reverse" : ""}`}>
      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
          isUser ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
        }`}
      >
        {isUser ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
      </div>
      <div
        className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap ${
          isUser
            ? "bg-primary text-primary-foreground"
            : "border border-border bg-card text-foreground"
        }`}
      >
        {parts.map((part, index) =>
          part.startsWith("**") && part.endsWith("**") ? (
            <strong key={index}>{part.slice(2, -2)}</strong>
          ) : (
            <span key={index}>{part}</span>
          ),
        )}
      </div>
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
        Voir, modifier & exporter
      </Button>
    </Card>
  );
}
