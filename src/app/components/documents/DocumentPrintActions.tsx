import { useState } from "react";
import { Download, Loader2, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../ui/button";

interface DocumentPrintActionsProps {
  onDownload?: () => Promise<void>;
  onPrint?: () => void;
  downloadDisabled?: boolean;
}

export function DocumentPrintActions({
  onDownload,
  onPrint,
  downloadDisabled = false,
}: DocumentPrintActionsProps) {
  const [downloading, setDownloading] = useState(false);

  const handlePrint = () => {
    if (onPrint) {
      onPrint();
      return;
    }
    window.print();
  };

  const handleDownload = async () => {
    if (!onDownload || downloading) return;

    setDownloading(true);
    try {
      await onDownload();
      toast.success("PDF téléchargé");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Impossible de générer le PDF");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="print-hidden flex justify-center gap-3 pt-4">
      <Button
        variant="outline"
        disabled={downloadDisabled || downloading || !onDownload}
        onClick={() => void handleDownload()}
      >
        {downloading ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        ) : (
          <Download className="mr-2 h-4 w-4" />
        )}
        {downloading ? "Génération..." : "Télécharger PDF"}
      </Button>
      <Button className="bg-[#4A86E8] hover:bg-[#4A86E8]/90" onClick={handlePrint}>
        <Printer className="mr-2 h-4 w-4" />
        Imprimer
      </Button>
    </div>
  );
}
