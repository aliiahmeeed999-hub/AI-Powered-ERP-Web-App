import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { DocumentPreviewPanel } from "./DocumentPreviewPanel";
import type { InfoJobDocumentData } from "./InfoJobDocumentSheet";

interface DocumentViewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  loading?: boolean;
  data: InfoJobDocumentData | null;
}

export function DocumentViewDialog({
  open,
  onOpenChange,
  title,
  loading = false,
  data,
}: DocumentViewDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-6xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : data ? (
          <DocumentPreviewPanel title="" data={data} hideTitle />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
