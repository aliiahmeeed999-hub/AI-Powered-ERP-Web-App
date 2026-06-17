import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Edit, MoreVertical, Trash2 } from "lucide-react";
import { Button } from "../ui/button";

const MENU_WIDTH = 160;

type ClientRowActionsProps = {
  label: string;
  onEdit: () => void;
  onDelete: () => void;
};

export function ClientRowActions({ label, onEdit, onDelete }: ClientRowActionsProps) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const updatePosition = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      setPosition({
        top: rect.bottom + 4,
        left: Math.max(8, rect.right - MENU_WIDTH),
      });
    };

    updatePosition();
    window.addEventListener("scroll", updatePosition, true);
    window.addEventListener("resize", updatePosition);

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };

    document.addEventListener("mousedown", handlePointerDown);

    return () => {
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [open]);

  return (
    <div ref={triggerRef} className="inline-flex">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-8 w-8"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <MoreVertical className="h-4 w-4" />
      </Button>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            className="fixed z-[200] min-w-[10rem] rounded-md border border-border bg-card p-1 text-foreground shadow-lg"
            style={{ top: position.top, left: position.left }}
          >
            <button
              type="button"
              className="flex w-full items-center rounded-sm px-2 py-1.5 text-sm hover:bg-accent"
              onClick={() => {
                setOpen(false);
                onEdit();
              }}
            >
              <Edit className="mr-2 h-4 w-4" />
              Modifier
            </button>
            <button
              type="button"
              className="flex w-full items-center rounded-sm px-2 py-1.5 text-sm text-destructive hover:bg-destructive/10"
              onClick={() => {
                setOpen(false);
                onDelete();
              }}
            >
              <Trash2 className="mr-2 h-4 w-4" />
              Supprimer
            </button>
          </div>,
          document.body,
        )}
    </div>
  );
}
