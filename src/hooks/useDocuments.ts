import { useCallback, useEffect, useState } from "react";
import type { DeliveryNote, Invoice, Quote } from "@/types/documents";
import {
  fetchDeliveryNotes,
  fetchInvoices,
  fetchQuotes,
} from "@/services/documentService";

type DocumentMap = {
  quotes: Quote[];
  deliveryNotes: DeliveryNote[];
  invoices: Invoice[];
};

const fetchers = {
  quotes: fetchQuotes,
  deliveryNotes: fetchDeliveryNotes,
  invoices: fetchInvoices,
};

export function useDocuments<K extends keyof DocumentMap>(type: K) {
  const [data, setData] = useState<DocumentMap[K]>([] as DocumentMap[K]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (options?: { silent?: boolean }) => {
    if (!options?.silent) setLoading(true);
    setError(null);
    try {
      const result = await fetchers[type]();
      setData(result as DocumentMap[K]);
      return result as DocumentMap[K];
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur de chargement");
      return null;
    } finally {
      if (!options?.silent) setLoading(false);
    }
  }, [type]);

  useEffect(() => {
    load();
  }, [load]);

  return { data, loading, error, reload: load };
}
