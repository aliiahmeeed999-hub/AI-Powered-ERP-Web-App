import { useState } from "react";
import { Download, FileSpreadsheet, Loader2, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../ui/button";

interface DocumentPrintActionsProps {
  onDownloadPdf?: () => Promise<void>;
  onDownloadExcel?: () => void | Promise<void>;
  onPrint?: () => void;
  downloadDisabled?: boolean;
}

export function DocumentPrintActions({
  onDownloadPdf,
  onDownloadExcel,
  onPrint,
  downloadDisabled = false,
}: DocumentPrintActionsProps) {
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadingExcel, setDownloadingExcel] = useState(false);

  const handlePrint = () => {
    if (onPrint) {
      onPrint();
      return;
    }
    window.print();
  };

  const handleDownloadPdf = async () => {
    if (!onDownloadPdf || downloadingPdf) return;

    setDownloadingPdf(true);
    try {
      await onDownloadPdf();
      toast.success("PDF téléchargé");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Impossible de générer le PDF");
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDownloadExcel = async () => {
    if (!onDownloadExcel || downloadingExcel) return;

    setDownloadingExcel(true);
    try {
      await onDownloadExcel();
      toast.success("Excel téléchargé");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Impossible de générer le fichier Excel");
    } finally {
      setDownloadingExcel(false);
    }
  };

  return (
    <div className="print-hidden flex flex-col gap-2 pt-4 sm:flex-row sm:flex-wrap sm:justify-center sm:gap-3">
      <Button
        variant="outline"
        className="w-full min-h-11 sm:w-auto"
        disabled={downloadDisabled || downloadingPdf || !onDownloadPdf}
        onClick={() => void handleDownloadPdf()}
      >
        {downloadingPdf ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        ) : (
          <Download className="mr-2 h-4 w-4" />
        )}
        {downloadingPdf ? "Génération..." : "Télécharger PDF"}
      </Button>
      <Button
        variant="outline"
        className="w-full min-h-11 sm:w-auto"
        disabled={downloadDisabled || downloadingExcel || !onDownloadExcel}
        onClick={() => void handleDownloadExcel()}
      >
        {downloadingExcel ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        ) : (
          <FileSpreadsheet className="mr-2 h-4 w-4" />
        )}
        {downloadingExcel ? "Export..." : "Télécharger Excel"}
      </Button>
      <Button className="w-full min-h-11 bg-[#4A86E8] hover:bg-[#4A86E8]/90 sm:w-auto" onClick={handlePrint}>
        <Printer className="mr-2 h-4 w-4" />
        Imprimer
      </Button>
    </div>
  );
}
