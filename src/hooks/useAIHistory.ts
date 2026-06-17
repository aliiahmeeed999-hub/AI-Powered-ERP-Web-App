import { useCallback, useEffect, useState } from "react";
import type { AIHistoryStats, AISession } from "@/types/ai";
import { fetchAIHistory, fetchAIHistoryStats } from "@/services/aiService";

export function useAIHistory() {
  const [history, setHistory] = useState<AISession[]>([]);
  const [stats, setStats] = useState<AIHistoryStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sessions, historyStats] = await Promise.all([
        fetchAIHistory(),
        fetchAIHistoryStats(),
      ]);
      setHistory(sessions);
      setStats(historyStats);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur de chargement");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return { history, stats, loading, error, reload: load };
}
