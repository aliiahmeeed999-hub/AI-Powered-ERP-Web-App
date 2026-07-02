import type {
  AIChatConfirmResponse,
  AIChatStateResponse,
  AIChatTurnResponse,
  AIGenerateResponse,
  AIHistoryStats,
  AISession,
  AIStatus,
} from "@/types/ai";
import { apiFetch, getToken } from "./api";

const API_BASE = "/api";

async function uploadFetch<T>(path: string, formData: FormData): Promise<T> {
  const token = getToken();
  const response = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });

  if (!response.ok) {
    let message = "Une erreur est survenue";
    try {
      const body = await response.json();
      message = body.error ?? body.message ?? message;
    } catch {
      message = response.statusText || message;
    }
    throw new Error(message);
  }

  return response.json() as Promise<T>;
}

export type InputSourceType = "text" | "voice" | "document";

export interface AIStreamProgress {
  step: string;
  message: string;
}

export interface AIStreamExtraction {
  clientCount: number;
  clients: string[];
  jobs: { client: string; service: string; amount: string }[];
  confidence: number;
  provider: string;
  model: string;
}

function parseSSEBlock(
  block: string,
  handlers: {
    onProgress?: (data: AIStreamProgress) => void;
    onExtraction?: (data: AIStreamExtraction) => void;
    onComplete?: (data: AIGenerateResponse) => void;
    onError?: (message: string) => void;
  },
): void {
  const lines = block.split("\n");
  let event = "message";
  let dataLine = "";

  for (const line of lines) {
    if (line.startsWith("event: ")) event = line.slice(7).trim();
    if (line.startsWith("data: ")) dataLine = line.slice(6);
  }

  if (!dataLine) return;
  const data = JSON.parse(dataLine) as Record<string, unknown>;

  if (event === "progress") handlers.onProgress?.(data as AIStreamProgress);
  if (event === "extraction") handlers.onExtraction?.(data as AIStreamExtraction);
  if (event === "complete") handlers.onComplete?.(data as AIGenerateResponse);
  if (event === "error") handlers.onError?.(String(data.message ?? "Erreur de génération"));
}

export async function generateDocumentsStream(
  prompt: string,
  options?: { clientId?: string; sourceType?: InputSourceType; sourceFileName?: string },
  handlers?: {
    onProgress?: (data: AIStreamProgress) => void;
    onExtraction?: (data: AIStreamExtraction) => void;
  },
): Promise<AIGenerateResponse> {
  const token = getToken();
  const response = await fetch(`${API_BASE}/ai/generate/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      prompt,
      clientId: options?.clientId,
      sourceType: options?.sourceType ?? "text",
      sourceFileName: options?.sourceFileName,
    }),
  });

  if (!response.ok) {
    let message = "Une erreur est survenue";
    try {
      const body = await response.json();
      message = body.error ?? body.message ?? message;
    } catch {
      message = response.statusText || message;
    }
    throw new Error(message);
  }

  const reader = response.body?.getReader();
  if (!reader) throw new Error("Streaming non supporté par le navigateur");

  const decoder = new TextDecoder();
  let buffer = "";
  let result: AIGenerateResponse | null = null;
  let streamError: string | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let boundary = buffer.indexOf("\n\n");
    while (boundary !== -1) {
      const block = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      parseSSEBlock(block, {
        ...handlers,
        onComplete: (data) => {
          result = data;
        },
        onError: (message) => {
          streamError = message;
        },
      });
      boundary = buffer.indexOf("\n\n");
    }
  }

  if (streamError) throw new Error(streamError);
  if (!result) throw new Error("Réponse incomplète du serveur");
  return result;
}

export async function generateDocuments(
  prompt: string,
  options?: { clientId?: string; sourceType?: InputSourceType; sourceFileName?: string },
): Promise<AIGenerateResponse> {
  return apiFetch<AIGenerateResponse>("/ai/generate", {
    method: "POST",
    body: JSON.stringify({
      prompt,
      clientId: options?.clientId,
      sourceType: options?.sourceType ?? "text",
      sourceFileName: options?.sourceFileName,
    }),
  });
}

export async function transcribeVoice(audioBlob: Blob): Promise<{ text: string }> {
  const formData = new FormData();
  formData.append("audio", audioBlob, "recording.webm");
  return uploadFetch<{ text: string }>("/ai/transcribe", formData);
}

export async function extractDocument(file: File): Promise<{ text: string; fileName: string }> {
  const formData = new FormData();
  formData.append("document", file);
  return uploadFetch<{ text: string; fileName: string }>("/ai/extract-document", formData);
}

export async function fetchAIHistory(): Promise<AISession[]> {
  return apiFetch<AISession[]>("/ai/history");
}

export async function fetchAIHistoryStats(): Promise<AIHistoryStats> {
  return apiFetch<AIHistoryStats>("/ai/history/stats");
}

export async function deleteAIHistorySession(id: string): Promise<void> {
  await apiFetch(`/ai/history/${id}`, { method: "DELETE" });
}

export async function clearAIHistory(): Promise<{ deleted: number }> {
  return apiFetch<{ deleted: number }>("/ai/history", { method: "DELETE" });
}

export async function exportAIHistory(): Promise<void> {
  const token = getToken();
  const response = await fetch(`${API_BASE}/ai/history/export`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!response.ok) {
    let message = "Erreur d'export";
    try {
      const body = await response.json();
      message = body.error ?? body.message ?? message;
    } catch {
      message = response.statusText || message;
    }
    throw new Error(message);
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `historique-prompts-${new Date().toISOString().slice(0, 10)}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export async function fetchAIStatus(refresh = false): Promise<AIStatus> {
  const query = refresh ? "?refresh=1" : "";
  return apiFetch<AIStatus>(`/ai/status${query}`);
}

export async function fetchChatState(): Promise<AIChatStateResponse> {
  return apiFetch<AIChatStateResponse>("/ai/chat");
}

export async function sendChatMessage(
  message: string,
  options?: {
    clientId?: string;
    selection?: { type: "client" | "product"; id: string; jobIndex?: number };
    sourceType?: InputSourceType;
    sourceFileName?: string;
  },
): Promise<AIChatTurnResponse> {
  return apiFetch<AIChatTurnResponse>("/ai/chat", {
    method: "POST",
    body: JSON.stringify({
      message,
      clientId: options?.clientId,
      selection: options?.selection,
      sourceType: options?.sourceType,
      sourceFileName: options?.sourceFileName,
    }),
  });
}

export async function confirmChatConversation(stateId: string): Promise<AIChatConfirmResponse> {
  return apiFetch<AIChatConfirmResponse>("/ai/chat/confirm", {
    method: "POST",
    body: JSON.stringify({ stateId }),
  });
}

export async function resetChatConversation(): Promise<{ reset: boolean; stateId: string | null }> {
  return apiFetch<{ reset: boolean; stateId: string | null }>("/ai/chat/reset", {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function patchPendingDocument(
  body: import("@/types/aiDocumentFlow").PatchRequest,
): Promise<import("@/types/aiDocumentFlow").PatchResponse | import("@/types/aiDocumentFlow").StructuredAIResponse> {
  return apiFetch("/ai/patch", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function createFromPendingDocument(
  body: import("@/types/aiDocumentFlow").CreateFromPendingRequest,
): Promise<
  import("@/types/aiDocumentFlow").StructuredAIResponse & {
    stateId: string;
    session: AIChatConfirmResponse["session"];
    documents: AIChatConfirmResponse["documents"];
    documentBatches?: AIChatConfirmResponse["documentBatches"];
    totalDocuments?: number;
    clientCount?: number;
    productsSynced?: AIChatConfirmResponse["productsSynced"];
  }
> {
  return apiFetch("/ai/create", {
    method: "POST",
    body: JSON.stringify(body),
  });
}
