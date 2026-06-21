import type { ReactNode } from "react";
import { cn } from "./utils";

interface MobileRecordCardProps {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
  selected?: boolean;
}

export function MobileRecordCard({
  children,
  className,
  onClick,
  selected,
}: MobileRecordCardProps) {
  const Component = onClick ? "button" : "div";

  return (
    <Component
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cn(
        "w-full rounded-xl border border-border bg-card p-4 text-left transition-colors",
        onClick && "active:bg-muted/60",
        selected && "border-primary/40 bg-primary/5 ring-1 ring-primary/20",
        className,
      )}
    >
      {children}
    </Component>
  );
}

interface MobileRecordRowProps {
  label: string;
  value: ReactNode;
  className?: string;
}

export function MobileRecordRow({ label, value, className }: MobileRecordRowProps) {
  return (
    <div className={cn("flex items-start justify-between gap-3 text-sm", className)}>
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0 text-right font-medium text-foreground break-words">{value}</span>
    </div>
  );
}
