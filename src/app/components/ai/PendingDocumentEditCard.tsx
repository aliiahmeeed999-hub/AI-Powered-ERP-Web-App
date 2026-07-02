import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Plus, Trash2, CheckCircle2 } from "lucide-react";
import { Button } from "../ui/button";
import { fetchClients } from "@/services/clientService";
import { createFromPendingDocument, patchPendingDocument } from "@/services/aiService";
import type {
  DocumentCreationPayload,
  DocumentFlowType,
  PatchField,
} from "@/types/aiDocumentFlow";
import type { AIChatConfirmResponse } from "@/types/ai";

const TYPE_LABELS: Record<DocumentFlowType, string> = {
  devis: "Devis",
  bl: "Bon de livraison",
  facture: "Facture",
};

const TYPE_COLORS: Record<DocumentFlowType, string> = {
  devis: "#4A86E8",
  bl: "#F59E0B",
  facture: "#10B981",
};

function formatMad(value: number): string {
  return `${value.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MAD`;
}

function recalculateLocal(doc: DocumentCreationPayload): DocumentCreationPayload {
  const totalHT = doc.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  const roundedHT = Math.round(totalHT * 100) / 100;
  const tva = doc.tva ?? 20;
  const totalTTC = Math.round(roundedHT * (1 + tva / 100) * 100) / 100;
  return { ...doc, totalHT: roundedHT, totalTTC };
}

interface PendingDocumentEditCardProps {
  stateId: string;
  document: DocumentCreationPayload;
  onPatched: (doc: DocumentCreationPayload) => void;
  onCreated: (result: AIChatConfirmResponse & { action?: string; message?: string }) => void;
  onReset: () => void;
  disabled?: boolean;
}

export function PendingDocumentEditCard({
  stateId,
  document: initialDoc,
  onPatched,
  onCreated,
  onReset,
  disabled = false,
}: PendingDocumentEditCardProps) {
  const [doc, setDoc] = useState(() => recalculateLocal(initialDoc));
  const [patching, setPatching] = useState(false);
  const [creating, setCreating] = useState(false);
  const [toast, setToast] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [clientQuery, setClientQuery] = useState(initialDoc.clientName);
  const [clientOptions, setClientOptions] = useState<{ id: string; company: string }[]>([]);
  const [showClientList, setShowClientList] = useState(false);
  const clientTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setDoc(recalculateLocal(initialDoc));
    setClientQuery(initialDoc.clientName);
  }, [initialDoc]);

  const vatAmount = useMemo(() => {
    const rate = doc.tva ?? 20;
    return Math.round(doc.totalHT * (rate / 100) * 100) / 100;
  }, [doc.totalHT, doc.tva]);

  const runPatch = useCallback(
    async (field: PatchField, value?: string | number, index?: number) => {
      if (field === "reset") {
        setPatching(true);
        try {
          await patchPendingDocument({ stateId, pendingDocument: doc, field: "reset" });
          onReset();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Erreur de mise à jour");
        } finally {
          setPatching(false);
        }
        return;
      }

      const optimistic = recalculateLocal(
        field === "client"
          ? { ...doc, clientName: String(value ?? ""), clientId: null }
          : field === "tva"
            ? { ...doc, tva: Number(value) }
            : field === "date"
              ? { ...doc, date: String(value ?? doc.date) }
              : field === "notes"
                ? { ...doc, notes: String(value ?? "") }
                : field === "item.description" && index != null
                  ? {
                      ...doc,
                      items: doc.items.map((item, i) =>
                        i === index ? { ...item, description: String(value ?? "") } : item,
                      ),
                    }
                  : field === "item.quantity" && index != null
                    ? {
                        ...doc,
                        items: doc.items.map((item, i) =>
                          i === index ? { ...item, quantity: Math.max(1, Number(value) || 1) } : item,
                        ),
                      }
                    : field === "item.unitPrice" && index != null
                      ? {
                          ...doc,
                          items: doc.items.map((item, i) =>
                            i === index
                              ? { ...item, unitPrice: Math.max(0, Number(value) || 0) }
                              : item,
                          ),
                        }
                      : doc,
      );

      setDoc(optimistic);
      setPatching(true);
      setError(null);
      try {
        const result = await patchPendingDocument({
          stateId,
          pendingDocument: optimistic,
          field,
          value,
          index,
        });
        if (result.action === "patched" && result.pendingDocument) {
          setDoc(recalculateLocal(result.pendingDocument));
          onPatched(result.pendingDocument);
          setToast(true);
          setTimeout(() => setToast(false), 1500);
        } else if (result.action === "reset") {
          onReset();
        }
      } catch (err) {
        setDoc(recalculateLocal(initialDoc));
        setError(err instanceof Error ? err.message : "Erreur de mise à jour");
      } finally {
        setPatching(false);
      }
    },
    [doc, initialDoc, onPatched, onReset, stateId],
  );

  const onClientQueryChange = (value: string) => {
    setClientQuery(value);
    if (clientTimer.current) clearTimeout(clientTimer.current);
    clientTimer.current = setTimeout(async () => {
      if (value.trim().length < 2) {
        setClientOptions([]);
        return;
      }
      try {
        const res = await fetchClients(value.trim());
        setClientOptions(
          res.clients.slice(0, 8).map((c) => ({ id: c.id, company: c.company })),
        );
        setShowClientList(true);
      } catch {
        setClientOptions([]);
      }
    }, 300);
  };

  const handleCreate = async () => {
    setCreating(true);
    setError(null);
    try {
      const result = await createFromPendingDocument({ stateId, pendingDocument: doc });
      onCreated({
        stateId: result.stateId,
        step: "done",
        assistantMessage: result.message,
        session: result.session,
        documents: result.documents,
        documentBatches: result.documentBatches,
        totalDocuments: result.totalDocuments,
        clientCount: result.clientCount,
        productsSynced: result.productsSynced,
        action: result.action,
        message: result.message,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors de la création");
    } finally {
      setCreating(false);
    }
  };

  const showTva = doc.type !== "bl";

  return (
    <div
      className="overflow-hidden rounded-xl border border-[#E0E0E0] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.06)]"
      style={{ borderTopWidth: 4, borderTopColor: TYPE_COLORS[doc.type] }}
    >
      <div className="flex items-center justify-between border-b border-[#E5E7EB] px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="text-base" aria-hidden>
            📄
          </span>
          <h3 className="text-[15px] font-medium text-[#111827]">
            Récapitulatif — {TYPE_LABELS[doc.type]}
          </h3>
        </div>
        <span
          className="rounded-full px-2.5 py-0.5 text-xs font-medium text-white"
          style={{ backgroundColor: TYPE_COLORS[doc.type] }}
        >
          {TYPE_LABELS[doc.type]}
        </span>
      </div>

      <div className="space-y-4 p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-[#374151]">Client</span>
            <div className="relative">
              <input
                className="w-full rounded border border-gray-200 px-2 py-1.5 text-sm focus:ring-2 focus:ring-indigo-400 focus:outline-none"
                value={clientQuery}
                disabled={disabled || patching}
                aria-label="Client"
                onChange={(e) => onClientQueryChange(e.target.value)}
                onBlur={() => {
                  setTimeout(() => setShowClientList(false), 150);
                  void runPatch("client", clientQuery);
                }}
                onFocus={() => clientOptions.length > 0 && setShowClientList(true)}
              />
              {showClientList && clientOptions.length > 0 && (
                <ul className="absolute z-10 mt-1 max-h-40 w-full overflow-auto rounded border border-[#E5E7EB] bg-white shadow-md">
                  {clientOptions.map((option) => (
                    <li key={option.id}>
                      <button
                        type="button"
                        className="w-full px-3 py-2 text-left text-sm hover:bg-[#F3F2FE]"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setClientQuery(option.company);
                          setShowClientList(false);
                          void runPatch("client", option.company);
                        }}
                      >
                        {option.company}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {doc.clientNotFound && (
              <p className="mt-1 text-xs text-amber-600">Client non trouvé — sera créé à la confirmation.</p>
            )}
          </label>

          <label className="block text-sm">
            <span className="mb-1 block font-medium text-[#374151]">Date</span>
            <input
              type="date"
              className="w-full rounded border border-gray-200 px-2 py-1.5 text-sm focus:ring-2 focus:ring-indigo-400 focus:outline-none"
              value={doc.date}
              disabled={disabled || patching}
              aria-label="Date du document"
              onChange={(e) => setDoc((current) => ({ ...current, date: e.target.value }))}
              onBlur={(e) => void runPatch("date", e.target.value)}
            />
          </label>

          {showTva && (
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-[#374151]">TVA (%)</span>
              <input
                type="number"
                min={0}
                className="w-full rounded border border-gray-200 px-2 py-1.5 text-sm focus:ring-2 focus:ring-indigo-400 focus:outline-none"
                value={doc.tva ?? 20}
                disabled={disabled || patching}
                aria-label="Taux de TVA"
                onChange={(e) =>
                  setDoc((current) => recalculateLocal({ ...current, tva: Number(e.target.value) }))
                }
                onBlur={(e) => void runPatch("tva", Number(e.target.value))}
              />
            </label>
          )}
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wide text-[#6B7280]">Articles</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 gap-1 text-xs"
              disabled={disabled || patching}
              onClick={() => void runPatch("item.add")}
            >
              <Plus className="h-3.5 w-3.5" />
              Ajouter ligne
            </Button>
          </div>

          <div className="overflow-x-auto rounded-lg border border-[#E5E7EB]">
            <table className="min-w-full text-sm">
              <thead className="bg-[#F9FAFB] text-left text-xs text-[#6B7280]">
                <tr>
                  <th className="px-2 py-2 font-medium">Description</th>
                  <th className="px-2 py-2 font-medium">Qté</th>
                  <th className="px-2 py-2 font-medium">Prix unit.</th>
                  <th className="px-2 py-2 font-medium">HT</th>
                  <th className="px-2 py-2" />
                </tr>
              </thead>
              <tbody>
                {doc.items.map((item, index) => (
                  <tr key={index} className="border-t border-[#F3F4F6]">
                    <td className="px-2 py-1.5">
                      <input
                        className="w-full min-w-[140px] rounded border border-gray-200 px-2 py-1 text-sm focus:ring-2 focus:ring-indigo-400 focus:outline-none"
                        value={item.description}
                        disabled={disabled || patching}
                        aria-label={`Description ligne ${index + 1}`}
                        onChange={(e) =>
                          setDoc((current) => ({
                            ...current,
                            items: current.items.map((row, i) =>
                              i === index ? { ...row, description: e.target.value } : row,
                            ),
                          }))
                        }
                        onBlur={(e) => void runPatch("item.description", e.target.value, index)}
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="number"
                        min={1}
                        className="w-16 rounded border border-gray-200 px-2 py-1 text-sm focus:ring-2 focus:ring-indigo-400 focus:outline-none"
                        value={item.quantity}
                        disabled={disabled || patching}
                        aria-label={`Quantité ligne ${index + 1}`}
                        onChange={(e) =>
                          setDoc((current) =>
                            recalculateLocal({
                              ...current,
                              items: current.items.map((row, i) =>
                                i === index
                                  ? { ...row, quantity: Math.max(1, Number(e.target.value) || 1) }
                                  : row,
                              ),
                            }),
                          )
                        }
                        onBlur={(e) => void runPatch("item.quantity", Number(e.target.value), index)}
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="number"
                        min={0}
                        className="w-24 rounded border border-gray-200 px-2 py-1 text-sm focus:ring-2 focus:ring-indigo-400 focus:outline-none"
                        value={item.unitPrice}
                        disabled={disabled || patching}
                        aria-label={`Prix unitaire ligne ${index + 1}`}
                        onChange={(e) =>
                          setDoc((current) =>
                            recalculateLocal({
                              ...current,
                              items: current.items.map((row, i) =>
                                i === index
                                  ? { ...row, unitPrice: Math.max(0, Number(e.target.value) || 0) }
                                  : row,
                              ),
                            }),
                          )
                        }
                        onBlur={(e) => void runPatch("item.unitPrice", Number(e.target.value), index)}
                      />
                    </td>
                    <td className="px-2 py-1.5 text-[#374151]">
                      {formatMad(item.quantity * item.unitPrice)}
                    </td>
                    <td className="px-2 py-1.5">
                      <button
                        type="button"
                        className="rounded p-1 text-[#9CA3AF] hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                        disabled={disabled || patching || doc.items.length <= 1}
                        aria-label={`Supprimer la ligne ${index + 1}`}
                        onClick={() => void runPatch("item.remove", undefined, index)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <label className="block text-sm">
          <span className="mb-1 block font-medium text-[#374151]">Notes</span>
          <textarea
            rows={2}
            className="w-full rounded border border-gray-200 px-2 py-1.5 text-sm focus:ring-2 focus:ring-indigo-400 focus:outline-none"
            value={doc.notes ?? ""}
            disabled={disabled || patching}
            aria-label="Notes"
            onChange={(e) => setDoc((current) => ({ ...current, notes: e.target.value }))}
            onBlur={(e) => void runPatch("notes", e.target.value)}
          />
        </label>

        <div className="space-y-1 rounded-lg bg-[#F9FAFB] px-3 py-2 text-sm text-[#374151]">
          <div className="flex justify-between">
            <span>Total HT</span>
            <span className="font-medium">{formatMad(doc.totalHT)}</span>
          </div>
          {showTva && (
            <div className="flex justify-between">
              <span>TVA {doc.tva ?? 20}%</span>
              <span className="font-medium">{formatMad(vatAmount)}</span>
            </div>
          )}
          <div className="flex justify-between border-t border-[#E5E7EB] pt-1 font-medium text-[#111827]">
            <span>Total TTC</span>
            <span>{formatMad(doc.totalTTC)}</span>
          </div>
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3">
          <div className="flex items-center gap-2 text-xs text-[#6B7280]">
            {patching && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {toast && !patching && <span className="text-emerald-600">Mis à jour ✓</span>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled || patching || creating}
              onClick={() => void runPatch("reset")}
            >
              <Trash2 className="mr-1 h-4 w-4" />
              Annuler
            </Button>
            <Button
              type="button"
              size="sm"
              className="bg-[#5B50D6] hover:bg-[#4f46c8]"
              disabled={disabled || patching || creating}
              onClick={() => void handleCreate()}
            >
              {creating ? (
                <Loader2 className="mr-1 h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="mr-1 h-4 w-4" />
              )}
              Confirmer et créer
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
