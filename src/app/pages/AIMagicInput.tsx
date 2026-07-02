import { useRef, useState, useEffect, useCallback, useMemo, type ComponentType, type SVGProps } from "react";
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
  X,
  Send,
  Bot,
  CheckCircle2,
  Pencil,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { Link } from "react-router";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import {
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
import type { AIResponseAction, DocumentCreationPayload } from "@/types/aiDocumentFlow";
import { PendingDocumentEditCard } from "../components/ai/PendingDocumentEditCard";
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
import {
  AI_INPUT_MODES,
  useRegisterAIMagicPageControls,
  type AIMagicInputMode,
} from "@/contexts/AIMagicPageContext";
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

const EXAMPLE_PROMPT =
  "Crée un devis et une facture pour InfoJob — maintenance climatisation — 1 800 MAD HT";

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
  const chatInputRef = useRef<HTMLTextAreaElement>(null);

  const [inputMode, setInputMode] = useState<InputMode>("text");
  const [chatInput, setChatInput] = useState("");
  const [messages, setMessages] = useState<AIChatMessage[]>([]);
  const [stateId, setStateId] = useState<string | null>(null);
  const [chatStep, setChatStep] = useState<AIConversationStep | null>(null);
  const [suggestions, setSuggestions] = useState<AIChatSuggestion[]>([]);
  const [sourceType, setSourceType] = useState<InputSourceType>("text");
  const [sourceFileName, setSourceFileName] = useState<string | undefined>();
  const [isProcessing, setIsProcessing] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [confirmResult, setConfirmResult] = useState<AIChatConfirmResponse | null>(null);
  const [pendingDocument, setPendingDocument] = useState<DocumentCreationPayload | null>(null);
  const [chatAction, setChatAction] = useState<AIResponseAction | null>(null);
  const editCardRef = useRef<HTMLDivElement>(null);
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
    setChatAction(response.action ?? null);
    if (response.action === "reset") {
      setPendingDocument(null);
      setChatStep("conversation");
    } else if (response.pendingDocument) {
      setPendingDocument(response.pendingDocument);
    } else if (response.step === "done" || response.action === "reset") {
      setPendingDocument(null);
    }
    if (response.provider === "local") {
      toast.warning(
        response.fallbackReason ?? "OpenAI indisponible — extraction locale utilisée.",
      );
    }
    if (response.step === "done" && response.session) {
      setPendingDocument(null);
      setChatAction("created");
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
      toast.success(response.assistantMessage);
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
          if (state.pendingDocument) {
            setPendingDocument(state.pendingDocument);
            setChatAction("confirm");
          }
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

  const handleReset = useCallback(async () => {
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
    setPendingDocument(null);
    setChatAction(null);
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
  }, []);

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

  const busy = isProcessing || isTranscribing || isExtracting;
  const aiDisabled = aiStatus?.features?.enabled === false || aiStatus?.settings?.enabled === false;
  const voiceAvailable = !aiDisabled && (aiStatus?.features?.voiceTranscription ?? true);
  const result = confirmResult;

  const switchInputMode = useCallback((mode: InputMode) => {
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
  }, [aiDisabled, voiceAvailable, aiStatus]);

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

  const pageControls = useMemo(
    () => ({
      inputMode: inputMode as AIMagicInputMode,
      switchMode: (mode: AIMagicInputMode) => switchInputMode(mode as InputMode),
      resetConversation: () => {
        void handleReset();
      },
      busy,
      isRecording,
      aiDisabled,
      voiceAvailable,
    }),
    [inputMode, busy, isRecording, aiDisabled, voiceAvailable, switchInputMode, handleReset],
  );

  useRegisterAIMagicPageControls(pageControls);

  const renderModeTabs = (className: string, mobile = false) =>
    AI_INPUT_MODES.map((mode) => {
      const Icon = mode.icon;
      const active = inputMode === mode.id;
      const disabled =
        busy || isRecording || aiDisabled || (mode.id === "voice" && !voiceAvailable);
      return (
        <button
          key={mode.id}
          type="button"
          onClick={() => switchInputMode(mode.id as InputMode)}
          disabled={disabled}
          aria-current={active ? "true" : undefined}
          className={
            mobile
              ? `ai-magic-mobile-tab ${active ? "ai-magic-mobile-tab--active" : ""} ${className}`
              : `ai-magic-mode-item ${active ? "ai-magic-mode-item--active" : ""} ${className}`
          }
        >
          <Icon className={mobile ? "h-5 w-5" : "h-[18px] w-[18px] shrink-0"} strokeWidth={1.75} />
          {mode.label}
        </button>
      );
    });

  const handleMicClick = () => {
    if (inputMode !== "voice") {
      switchInputMode("voice");
      return;
    }
    if (isRecording) stopRecording();
    else void startRecording();
  };

  return (
    <div className="ai-magic-page">
      {aiDisabled && (
        <div className="erp-alert-warning mx-4 mt-3 shrink-0 p-3 text-[13px]">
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
        </div>
      )}

      {aiStatus && !aiStatus.openaiConfigured && (
        <div className="erp-alert-warning mx-4 mt-3 shrink-0 p-3 text-[13px]">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Clé OpenAI non détectée par le serveur. Collez votre clé dans le fichier{" "}
              <code>.env</code> (pas <code>.env.example</code>), ligne{" "}
              <code>OPENAI_API_KEY=sk-...</code>, enregistrez (Ctrl+S), puis redémarrez{" "}
              <code>npm run dev</code>.
            </p>
          </div>
        </div>
      )}

      <div className="ai-magic-chat">
        <div className="ai-magic-chat-column">
          <div className="ai-magic-messages" role="log" aria-live="polite" aria-relevant="additions">
              {messages.map((msg, index) => (
                <ChatBubble key={`${msg.timestamp}-${index}`} message={msg} />
              ))}

              {isProcessing && (
                <div className="flex items-center gap-2 text-[14px] text-[#6B7280]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#5B50D6]" />
                  L&apos;assistant réfléchit...
                </div>
              )}

              {suggestions.length > 0 && !confirmResult && chatStep !== "conversation" && (
                <div className="flex flex-wrap gap-2">
                  {suggestions.map((s) => (
                    <button
                      key={`${s.type}-${s.id}-${s.jobIndex ?? 0}`}
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSendMessage(`Je choisis : ${s.label}`, s)}
                      className="rounded-full border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#5B50D6] transition hover:bg-[#F3F2FE] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#5B50D6]"
                    >
                      {s.type === "client" ? "Client" : "Produit"} : {s.label}
                      {s.meta ? ` (${s.meta})` : ""}
                    </button>
                  ))}
                </div>
              )}

              {pendingDocument && stateId && isConfirmStep(chatStep) && !confirmResult && (
                <div ref={editCardRef} className="w-full">
                  <PendingDocumentEditCard
                    stateId={stateId}
                    document={pendingDocument}
                    disabled={busy}
                    onPatched={setPendingDocument}
                    onCreated={(result) => {
                      setConfirmResult(result);
                      setChatStep("done");
                      setPendingDocument(null);
                      setChatAction("created");
                      setMessages((prev) => [
                        ...prev,
                        {
                          role: "assistant",
                          content: result.assistantMessage,
                          timestamp: new Date().toISOString(),
                        },
                      ]);
                      toast.success(result.assistantMessage);
                    }}
                    onReset={() => {
                      const resetMessage =
                        "Très bien, demande annulée. N'hésitez pas à décrire un nouveau besoin quand vous voulez.";
                      setPendingDocument(null);
                      setChatAction("reset");
                      setChatStep("conversation");
                      setMessages((prev) => [
                        ...prev,
                        {
                          role: "assistant",
                          content: resetMessage,
                          timestamp: new Date().toISOString(),
                        },
                      ]);
                    }}
                  />
                </div>
              )}

              {(chatAction === "cancelled" || chatAction === "clarify") && pendingDocument && (
                <div className="flex flex-wrap gap-2">
                  {chatAction === "cancelled" && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="rounded-full text-xs"
                        onClick={() => editCardRef.current?.scrollIntoView({ behavior: "smooth" })}
                      >
                        <Pencil className="mr-1 h-3.5 w-3.5" />
                        Modifier les informations
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="rounded-full text-xs"
                        onClick={() => void handleSendMessage("annuler complètement")}
                      >
                        Annuler complètement
                      </Button>
                    </>
                  )}
                  {chatAction === "clarify" && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        className="rounded-full bg-[#5B50D6] text-xs hover:bg-[#4f46c8]"
                        onClick={() => void handleSendMessage("oui")}
                      >
                        Oui, créer
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="rounded-full text-xs"
                        onClick={() => editCardRef.current?.scrollIntoView({ behavior: "smooth" })}
                      >
                        Modifier
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="rounded-full text-xs"
                        onClick={() => void handleSendMessage("annuler complètement")}
                      >
                        Annuler
                      </Button>
                    </>
                  )}
                </div>
              )}

              {chatAction === "reset" && (
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs text-[#374151] shadow-sm hover:bg-[#F9FAFB]"
                  onClick={() => {
                    setChatAction(null);
                    chatInputRef.current?.focus();
                  }}
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#5B50D6]" />
                  Nouvelle demande
                </button>
              )}

              {inputMode === "voice" && (
                <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-[#E5E7EB] bg-white p-6">
                  <button
                    type="button"
                    onClick={isRecording ? stopRecording : startRecording}
                    disabled={isTranscribing || isProcessing}
                    aria-label={isRecording ? "Arrêter l'enregistrement" : "Commencer l'enregistrement vocal"}
                    className={`flex h-14 w-14 items-center justify-center rounded-full transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#5B50D6] ${
                      isRecording
                        ? "bg-red-500 text-white animate-pulse"
                        : "bg-[#5B50D6] text-white hover:bg-[#4f46c8] active:scale-[0.97]"
                    }`}
                  >
                    {isRecording ? (
                      <MicOff className="h-6 w-6" strokeWidth={1.75} />
                    ) : (
                      <Mic className="h-6 w-6" strokeWidth={1.75} />
                    )}
                  </button>
                  <p className="text-center text-[13px] text-[#6B7280]">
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
                  className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-[#E5E7EB] bg-white p-6 text-center transition hover:border-[#5B50D6]/40"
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
                    <div className="flex items-center gap-2 text-[13px] text-[#6B7280]">
                      <Loader2 className="h-5 w-5 animate-spin text-[#5B50D6]" />
                      Extraction et envoi au chat...
                    </div>
                  ) : uploadedFileName ? (
                    <div className="flex items-center gap-3">
                      <FileText className="h-5 w-5 text-[#5B50D6]" strokeWidth={1.75} />
                      <span className="text-[14px] font-medium text-[#111827]">{uploadedFileName}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setUploadedFileName(null);
                          setSourceFileName(undefined);
                          if (fileInputRef.current) fileInputRef.current.value = "";
                        }}
                        className="text-[#9CA3AF] hover:text-[#111827] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#5B50D6] rounded"
                        aria-label="Retirer le fichier"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <Upload className="h-7 w-7 text-[#5B50D6]" strokeWidth={1.75} />
                      <p className="text-[14px] text-[#6B7280]">
                        Glissez un fichier ici ou{" "}
                        <button
                          type="button"
                          className="font-medium text-[#5B50D6] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#5B50D6] rounded"
                          onClick={() => fileInputRef.current?.click()}
                        >
                          parcourez
                        </button>
                      </p>
                      <p className="text-[12px] text-[#9CA3AF]">PDF, TXT, CSV, DOC, DOCX — max 10 Mo</p>
                    </>
                  )}
                </div>
              )}

              {result && (
                <div className="space-y-6 border-t border-[#E5E7EB] pt-6">
                  <div className="ai-magic-assistant-card">
                    <p className="text-xs font-medium uppercase tracking-wide text-[#9CA3AF]">
                      Données extraites
                    </p>
                    <div className="mt-3 grid gap-2 text-[14px] text-[#111827] sm:grid-cols-2">
                      <p>
                        <span className="font-medium">Clients:</span> {result.session.extractedData.client}
                      </p>
                      <p>
                        <span className="font-medium">Prestation:</span>{" "}
                        {result.session.extractedData.service}
                      </p>
                      <p>
                        <span className="font-medium">Montant:</span> {result.session.extractedData.amount}
                      </p>
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-[#9CA3AF]">
                      Documents générés
                    </p>
                    <h2 className="mt-1 text-[18px] font-medium text-[#111827]">
                      {result.totalDocuments ?? result.session.documentsGenerated.length} document(s) —{" "}
                      {result.clientCount ?? 1} client(s)
                    </h2>
                  </div>

                  {(result.documentBatches ?? []).length > 0 ? (
                    <div className="space-y-6">
                      {(result.documentBatches ?? []).map((batch: AIDocumentBatch) => (
                        <div key={batch.client} className="space-y-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-[16px] font-medium text-[#111827]">{batch.client}</h3>
                            <Badge
                              variant="secondary"
                              className="font-normal text-[#6B7280]"
                            >
                              {batch.service}
                            </Badge>
                          </div>
                          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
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
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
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
                </div>
              )}

              <div ref={messagesEndRef} />
          </div>

          <footer className="ai-magic-footer">
            {pendingDocument && isConfirmStep(chatStep) && !confirmResult && (
              <p className="mb-3 text-center text-[12px] text-[#6B7280]">
                Vérifiez et modifiez si nécessaire — puis cliquez Confirmer
              </p>
            )}
            {inputMode === "text" && (
              <>
                <button
                  type="button"
                  className="ai-magic-example-chip"
                  disabled={busy || aiDisabled}
                  onClick={() => setChatInput(EXAMPLE_PROMPT)}
                >
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#9CA3AF]" strokeWidth={1.75} />
                  <span className="truncate">{EXAMPLE_PROMPT}</span>
                </button>

                <div className="ai-magic-input-bar">
                  <button
                    type="button"
                    onClick={handleMicClick}
                    disabled={busy || aiDisabled || !voiceAvailable}
                    className="mb-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#6B7280] transition hover:bg-[#F3F2FE] hover:text-[#5B50D6] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#5B50D6] disabled:opacity-40"
                    aria-label="Passer à la saisie vocale"
                  >
                    <Mic className="h-[18px] w-[18px]" strokeWidth={1.75} />
                  </button>
                  <textarea
                    ref={chatInputRef}
                    rows={1}
                    placeholder={
                      pendingDocument && isConfirmStep(chatStep)
                        ? "Oui / Non / ou modifiez directement dans la carte…"
                        : "Décrivez votre demande…"
                    }
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    disabled={busy || isRecording || aiDisabled}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void handleSendMessage(chatInput);
                      }
                    }}
                    aria-label="Message pour l'assistant"
                  />
                  <button
                    type="button"
                    className="ai-magic-send-btn mb-0.5"
                    onClick={() => void handleSendMessage(chatInput)}
                    disabled={busy || isRecording || aiDisabled || !chatInput.trim()}
                    aria-label="Envoyer le message"
                  >
                    {isProcessing ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" strokeWidth={1.75} />
                    )}
                  </button>
                </div>
                <p className="mt-2 text-center text-[12px] text-[#9CA3AF]">
                  Appuyez sur Entrée pour envoyer
                </p>
              </>
            )}

            {sourceType !== "text" && (
              <div className="flex items-center justify-center gap-2 pb-1">
                <span className="rounded-full border border-[#E5E7EB] bg-white px-3 py-1 text-[12px] font-medium text-[#5B50D6]">
                  {sourceType === "voice" ? "Entrée vocale" : `Document: ${sourceFileName ?? "importé"}`}
                </span>
              </div>
            )}

            {error && (
              <div className="erp-alert-error mt-3 flex items-start gap-3 text-[13px]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <p>{error}</p>
              </div>
            )}
          </footer>
        </div>
      </div>

      <nav className="ai-magic-mobile-tabs md:hidden" aria-label="Mode de saisie">
        {renderModeTabs("", true)}
      </nav>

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

  if (isUser) {
    return (
      <div className="ai-magic-user-bubble">
        {parts.map((part, index) =>
          part.startsWith("**") && part.endsWith("**") ? (
            <span key={index} className="font-medium">
              {part.slice(2, -2)}
            </span>
          ) : (
            <span key={index}>{part}</span>
          ),
        )}
      </div>
    );
  }

  return (
    <div className="ai-magic-assistant-card">
      <Bot
        className="mb-2 h-4 w-4 text-[#9CA3AF]"
        strokeWidth={1.75}
        aria-hidden
      />
      {parts.map((part, index) =>
        part.startsWith("**") && part.endsWith("**") ? (
          <span key={index} className="font-medium">
            {part.slice(2, -2)}
          </span>
        ) : (
          <span key={index}>{part}</span>
        ),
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
    <div className="ai-magic-result-card">
      <div
        className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg"
        style={{ backgroundColor: `${color}12` }}
      >
        <Icon className="h-[18px] w-[18px]" style={{ color }} strokeWidth={1.75} />
      </div>
      <h4 className="mb-1 text-[15px] font-medium text-[#111827]">{title}</h4>
      <p className="mb-3 text-[13px] text-[#6B7280]">{number}</p>
      <Badge variant="secondary" className="mb-3 font-normal text-[#6B7280]">
        {status}
      </Badge>
      <Button
        size="sm"
        variant="outline"
        className="w-full rounded-lg border-[#E5E7EB] font-medium focus-visible:ring-2 focus-visible:ring-[#5B50D6]"
        onClick={onView}
      >
        <Eye className="mr-1 h-4 w-4" strokeWidth={1.75} />
        Voir, modifier & exporter
      </Button>
    </div>
  );
}
