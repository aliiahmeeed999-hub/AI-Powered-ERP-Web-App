import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "../ui/button";

interface DocumentListPagerProps {
  page: number;
  pageCount: number;
  /** Shown on the left of the bar — totals, counts, whatever fits on one line. */
  summary?: ReactNode;
  onPageChange: (page: number) => void;
}

/**
 * Windowed page list: always keeps the first and last page plus a short run
 * around the current one, so the control stays a fixed width however many
 * pages exist.
 */
export function buildPageWindow(page: number, pageCount: number): Array<number | "ellipsis"> {
  if (pageCount <= 7) {
    return Array.from({ length: pageCount }, (_, i) => i + 1);
  }

  const pages = new Set<number>([1, pageCount, page, page - 1, page + 1]);
  if (page <= 3) [2, 3, 4].forEach((p) => pages.add(p));
  if (page >= pageCount - 2) [pageCount - 3, pageCount - 2, pageCount - 1].forEach((p) => pages.add(p));

  const sorted = [...pages].filter((p) => p >= 1 && p <= pageCount).sort((a, b) => a - b);

  const result: Array<number | "ellipsis"> = [];
  let previous = 0;
  for (const current of sorted) {
    if (previous && current - previous > 1) result.push("ellipsis");
    result.push(current);
    previous = current;
  }
  return result;
}

export function DocumentListPager({
  page,
  pageCount,
  summary,
  onPageChange,
}: DocumentListPagerProps) {
  return (
    <nav
      className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3"
      aria-label="Pagination"
    >
      <p className="text-xs text-muted-foreground">{summary}</p>

      {pageCount > 1 ? (
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            aria-label="Page précédente"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>

          {buildPageWindow(page, pageCount).map((entry, index) =>
            entry === "ellipsis" ? (
              <span
                key={`ellipsis-${index}`}
                className="px-1 text-xs text-muted-foreground"
                aria-hidden
              >
                …
              </span>
            ) : (
              <Button
                key={entry}
                type="button"
                variant={entry === page ? "default" : "ghost"}
                size="icon"
                className="h-8 w-8 text-xs"
                aria-current={entry === page ? "page" : undefined}
                aria-label={`Page ${entry}`}
                onClick={() => onPageChange(entry)}
              >
                {entry}
              </Button>
            ),
          )}

          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            disabled={page >= pageCount}
            onClick={() => onPageChange(page + 1)}
            aria-label="Page suivante"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      ) : null}
    </nav>
  );
}
