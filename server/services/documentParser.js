import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const pdfParse = require("pdf-parse");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOAD_DIR = path.join(__dirname, "..", "data", "uploads");

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

export { UPLOAD_DIR };

const TEXT_TYPES = new Set([
  "text/plain",
  "text/csv",
  "application/json",
]);

const PDF_TYPES = new Set(["application/pdf"]);

const ALLOWED_EXTENSIONS = [".pdf", ".txt", ".csv", ".doc", ".docx"];

export function validateUploadedFile(file) {
  if (!file) {
    throw Object.assign(new Error("Aucun fichier fourni"), { status: 400 });
  }

  const ext = path.extname(file.originalname).toLowerCase();
  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    throw Object.assign(
      new Error("Format non supporté. Utilisez PDF, TXT, CSV, DOC ou DOCX"),
      { status: 400 },
    );
  }

  if (file.size > 10 * 1024 * 1024) {
    throw Object.assign(new Error("Fichier trop volumineux (max 10 Mo)"), { status: 400 });
  }
}

export async function extractTextFromFile(file) {
  validateUploadedFile(file);

  const ext = path.extname(file.originalname).toLowerCase();
  const buffer = file.buffer;

  if (ext === ".txt" || ext === ".csv" || TEXT_TYPES.has(file.mimetype)) {
    return buffer.toString("utf-8").trim();
  }

  if (ext === ".pdf" || PDF_TYPES.has(file.mimetype)) {
    const data = await pdfParse(buffer);
    const text = data.text?.trim();
    if (!text) {
      throw Object.assign(new Error("Impossible d'extraire le texte du PDF"), { status: 422 });
    }
    return text;
  }

  // Fallback: try reading as UTF-8 for doc/docx-like uploads
  const fallback = buffer.toString("utf-8").replace(/[^\x20-\x7E\u00C0-\u024F\n\r\t]/g, " ").trim();
  if (fallback.length < 20) {
    throw Object.assign(
      new Error("Contenu du document illisible. Essayez un PDF ou un fichier texte."),
      { status: 422 },
    );
  }
  return fallback;
}
