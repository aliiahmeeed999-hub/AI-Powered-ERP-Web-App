import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { PDFParse } from "pdf-parse";
import { AppError } from "./errors.js";
import { logger } from "./logger.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const UPLOAD_DIR = path.join(__dirname, "..", "..", "..", "server", "data", "uploads");

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const TEXT_TYPES = new Set(["text/plain", "text/csv", "application/json"]);
const PDF_TYPES = new Set(["application/pdf"]);
const ALLOWED_EXTENSIONS = [".pdf", ".txt", ".csv", ".doc", ".docx"];

interface UploadedFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export function validateUploadedFile(file: UploadedFile | undefined): asserts file is UploadedFile {
  if (!file) {
    throw new AppError(400, "Aucun fichier fourni");
  }

  const ext = path.extname(file.originalname).toLowerCase();
  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    throw new AppError(400, "Format non supporté. Utilisez PDF, TXT, CSV, DOC ou DOCX");
  }

  if (file.size > 10 * 1024 * 1024) {
    throw new AppError(400, "Fichier trop volumineux (max 10 Mo)");
  }
}

export async function extractTextFromFile(file: UploadedFile | undefined): Promise<string> {
  validateUploadedFile(file);

  const ext = path.extname(file.originalname).toLowerCase();
  const buffer = file.buffer;

  if (ext === ".txt" || ext === ".csv" || TEXT_TYPES.has(file.mimetype)) {
    return buffer.toString("utf-8").trim();
  }

  if (ext === ".doc" || ext === ".docx") {
    throw new AppError(
      422,
      "Les fichiers Word (.doc/.docx) ne sont pas encore pris en charge. Enregistrez en PDF ou TXT et réessayez.",
    );
  }

  if (ext === ".pdf" || PDF_TYPES.has(file.mimetype)) {
    let parser: PDFParse | undefined;
    try {
      parser = new PDFParse({ data: buffer });
      const result = await parser.getText();
      const text = result.text?.trim();
      if (!text) {
        throw new AppError(422, "Impossible d'extraire le texte du PDF");
      }
      return text;
    } catch (err) {
      if (err instanceof AppError) throw err;
      logger.warn({ err, fileName: file.originalname }, "PDF text extraction failed");
      throw new AppError(
        422,
        "Impossible d'extraire le texte du PDF. Utilisez un PDF texte ou un fichier TXT/CSV.",
      );
    } finally {
      await parser?.destroy().catch(() => undefined);
    }
  }

  const fallback = buffer
    .toString("utf-8")
    .replace(/[^\x20-\x7E\u00C0-\u024F\n\r\t]/g, " ")
    .trim();
  if (fallback.length < 20) {
    throw new AppError(422, "Contenu du document illisible. Essayez un PDF ou un fichier texte.");
  }
  return fallback;
}
