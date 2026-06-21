import { useEffect, useRef, useState } from "react";
import { Card } from "../ui/card";
import { DocumentPrintActions } from "./DocumentPrintActions";
import { InfoJobDocumentSheet, type InfoJobDocumentData } from "./InfoJobDocumentSheet";
import {
  buildDocumentFilename,
  downloadDocumentPdf,
} from "@/lib/documentTemplates/downloadDocumentPdf";
import { downloadDocumentExcel } from "@/lib/documentTemplates/downloadDocumentExcel";
import { companyFromSettings, EMPTY_COMPANY, type CompanyProfile } from "@/lib/documentTemplates/constants";
import { fetchSettings } from "@/services/platformService";

interface DocumentPreviewPanelProps {
  title: string;
  data: InfoJobDocumentData | null;
  hideTitle?: boolean;
}

export function DocumentPreviewPanel({ title, data, hideTitle = false }: DocumentPreviewPanelProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [company, setCompany] = useState<CompanyProfile>(EMPTY_COMPANY);

  useEffect(() => {
    fetchSettings()
      .then((settings) => setCompany(companyFromSettings(settings)))
      .catch(() => setCompany(companyFromSettings({})));
  }, []);

  const handleDownloadPdf = async () => {
    if (!data || !sheetRef.current) {
      throw new Error("Document introuvable");
    }

    const sheet = sheetRef.current.querySelector<HTMLElement>(".info-job-document");
    if (!sheet) {
      throw new Error("Aperçu du document introuvable");
    }

    await downloadDocumentPdf(sheet, buildDocumentFilename(data));
  };

  const handleDownloadExcel = async () => {
    if (!data) {
      throw new Error("Document introuvable");
    }
    await downloadDocumentExcel(data, company);
  };

  if (!data) return null;

  return (
    <Card className="overflow-hidden p-4 sm:p-6 print:border-none print:bg-white print:shadow-none">
      {!hideTitle && title ? (
        <h3 className="mb-4 text-lg font-semibold print-hidden">{title}</h3>
      ) : null}
      <div
        ref={sheetRef}
        className="erp-doc-preview-shell print:border-none print:bg-white print:p-0"
      >
        <InfoJobDocumentSheet data={data} company={company} />
      </div>
      <DocumentPrintActions
        onDownloadPdf={handleDownloadPdf}
        onDownloadExcel={handleDownloadExcel}
      />
    </Card>
  );
}
