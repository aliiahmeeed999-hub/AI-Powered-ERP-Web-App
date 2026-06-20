import { useCallback, useEffect } from "react";
import { useSearchParams } from "react-router";
import {
  documentIdCandidates,
  parseDocumentIdParam,
  type CommercialDocumentKind,
} from "@/server/lib/documents/documentIds";

const DOCUMENT_KINDS: CommercialDocumentKind[] = ["quote", "invoice", "delivery_note"];

function resolveDocumentId(raw: string, availableIds: string[]): string | null {
  const id = parseDocumentIdParam(raw);
  if (!id) return null;
  if (availableIds.length === 0) return id;
  if (availableIds.includes(id)) return id;

  const candidates = new Set<string>();
  for (const kind of DOCUMENT_KINDS) {
    for (const candidate of documentIdCandidates(kind, id)) {
      candidates.add(candidate);
    }
  }

  for (const availableId of availableIds) {
    if (candidates.has(availableId)) return availableId;
  }

  return null;
}

export function useDocumentIdFromUrl(
  onSelectId: (id: string) => void,
  availableIds: string[] = [],
  ready = true,
) {
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    if (!ready) return;

    const raw = searchParams.get("id");
    if (!raw?.trim()) return;

    const resolvedId = resolveDocumentId(raw, availableIds);
    if (availableIds.length > 0 && !resolvedId) {
      const params = new URLSearchParams(searchParams);
      params.delete("id");
      setSearchParams(params, { replace: true });
      return;
    }

    if (resolvedId) onSelectId(resolvedId);
  }, [searchParams, onSelectId, availableIds, ready, setSearchParams]);
}

export function useClearDocumentIdFromUrl() {
  const [searchParams, setSearchParams] = useSearchParams();

  return useCallback(() => {
    if (!searchParams.get("id")) return;
    const params = new URLSearchParams(searchParams);
    params.delete("id");
    setSearchParams(params, { replace: true });
  }, [searchParams, setSearchParams]);
}
