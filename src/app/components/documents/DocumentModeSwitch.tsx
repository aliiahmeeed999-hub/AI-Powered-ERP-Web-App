import type { ComponentType, SVGProps } from "react";

export type DocumentViewMode = "list" | "preview";

interface DocumentModeSwitchProps {
  mode: DocumentViewMode;
  onModeChange: (mode: DocumentViewMode) => void;
  /** Label for the list side, e.g. "Devis". */
  listLabel: string;
  listIcon: ComponentType<SVGProps<SVGSVGElement>>;
  previewIcon: ComponentType<SVGProps<SVGSVGElement>>;
  /** Aperçu is unavailable until a document is selected. */
  previewDisabled?: boolean;
}

/**
 * Segmented control that swaps the page between the list and the document view.
 * The two modes replace each other rather than sitting side by side, which
 * keeps the full content width available for the A4 sheet.
 */
export function DocumentModeSwitch({
  mode,
  onModeChange,
  listLabel,
  listIcon: ListIcon,
  previewIcon: PreviewIcon,
  previewDisabled = false,
}: DocumentModeSwitchProps) {
  const base =
    "inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-40";
  const active = "bg-background text-foreground shadow-sm";
  const inactive = "text-muted-foreground hover:text-foreground";

  return (
    <div
      role="tablist"
      aria-label="Mode d'affichage"
      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border bg-muted/50 p-1"
    >
      <button
        type="button"
        role="tab"
        aria-selected={mode === "list"}
        className={`${base} ${mode === "list" ? active : inactive}`}
        onClick={() => onModeChange("list")}
      >
        <ListIcon className="h-4 w-4" strokeWidth={1.75} />
        {listLabel}
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={mode === "preview"}
        disabled={previewDisabled}
        title={previewDisabled ? "Sélectionnez d'abord un document" : undefined}
        className={`${base} ${mode === "preview" ? active : inactive}`}
        onClick={() => onModeChange("preview")}
      >
        <PreviewIcon className="h-4 w-4" strokeWidth={1.75} />
        Aperçu
      </button>
    </div>
  );
}
