import { useRef } from "react";
import { Card } from "../ui/card";
import { DocumentPrintActions } from "./DocumentPrintActions";
import { InfoJobDocumentSheet, type InfoJobDocumentData } from "./InfoJobDocumentSheet";
import {
  buildDocumentFilename,
  downloadDocumentPdf,
} from "@/lib/documentTemplates/downloadDocumentPdf";

interface DocumentPreviewPanelProps {
  title: string;
  data: InfoJobDocumentData | null;
}

export function DocumentPreviewPanel({ title, data }: DocumentPreviewPanelProps) {
  const sheetRef = useRef<HTMLDivElement>(null);

  const handleDownload = async () => {
    if (!data || !sheetRef.current) {
      throw new Error("Document introuvable");
    }

    const sheet = sheetRef.current.querySelector<HTMLElement>(".info-job-document");
    if (!sheet) {
      throw new Error("Aperçu du document introuvable");
    }

    await downloadDocumentPdf(sheet, buildDocumentFilename(data));
  };

  if (!data) return null;

  return (
    <Card className="overflow-hidden p-6 print:border-none print:bg-white print:shadow-none">
      <h3 className="mb-4 text-lg font-semibold print-hidden">{title}</h3>
      <div
        ref={sheetRef}
        className="overflow-x-auto rounded-lg border border-border bg-slate-100 p-4 print:border-none print:bg-white print:p-0"
      >
        <InfoJobDocumentSheet data={data} />
      </div>
      <DocumentPrintActions onDownload={handleDownload} />
    </Card>
  );
}
