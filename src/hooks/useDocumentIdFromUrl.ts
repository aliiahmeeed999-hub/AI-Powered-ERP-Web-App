import { useEffect } from "react";
import { useSearchParams } from "react-router";

export function useDocumentIdFromUrl(onSelectId: (id: string) => void) {
  const [searchParams] = useSearchParams();

  useEffect(() => {
    const id = searchParams.get("id")?.trim();
    if (id) onSelectId(id);
  }, [searchParams, onSelectId]);
}
