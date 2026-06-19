import nodemailer from "nodemailer";
import type SMTPTransport from "nodemailer/lib/smtp-transport/index.js";
import { env, isSmtpConfigured } from "../../config/env.js";
import { prisma } from "../prisma.js";
import { AppError } from "../errors.js";
import { logger } from "../logger.js";

const MAX_ATTEMPTS = 3;

function createTransport() {
  if (!isSmtpConfigured) {
    throw new AppError(
      503,
      "Configuration SMTP manquante — renseignez SMTP_HOST dans le fichier .env (voir .env.example)",
    );
  }

  const options: SMTPTransport.Options = {
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
  };

  if (env.SMTP_USER && env.SMTP_PASSWORD) {
    options.auth = {
      user: env.SMTP_USER,
      pass: env.SMTP_PASSWORD,
    };
  }

  return nodemailer.createTransport(options);
}

export interface SendEmailParams {
  organizationId: string;
  userId?: string;
  documentType: string;
  documentId: string;
  to: string;
  subject: string;
  html: string;
  text?: string;
  pdfBuffer?: Buffer;
  pdfFilename?: string;
}

async function logDelivery(
  params: SendEmailParams & { status: string; error?: string; attempts: number },
) {
  await prisma.emailDeliveryLog.create({
    data: {
      organizationId: params.organizationId,
      userId: params.userId,
      documentType: params.documentType,
      documentId: params.documentId,
      recipient: params.to,
      subject: params.subject,
      status: params.status,
      error: params.error,
      attempts: params.attempts,
    },
  });
}

export async function sendEmailWithRetry(params: SendEmailParams): Promise<void> {
  const transporter = createTransport();
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      await transporter.sendMail({
        from: env.SMTP_FROM,
        to: params.to,
        subject: params.subject,
        html: params.html,
        text: params.text,
        attachments: params.pdfBuffer
          ? [
              {
                filename: params.pdfFilename ?? "document.pdf",
                content: params.pdfBuffer,
                contentType: "application/pdf",
              },
            ]
          : undefined,
      });

      await logDelivery({ ...params, status: "sent", attempts: attempt });
      return;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      logger.warn({ err: lastError, attempt }, "Email send attempt failed");
      if (attempt < MAX_ATTEMPTS) {
        await new Promise((r) => setTimeout(r, attempt * 1000));
      }
    }
  }

  await logDelivery({
    ...params,
    status: "failed",
    error: lastError?.message ?? "Unknown error",
    attempts: MAX_ATTEMPTS,
  });

  throw new AppError(502, `Échec d'envoi email: ${lastError?.message ?? "erreur inconnue"}`);
}

export function buildDocumentEmailHtml(params: {
  companyName: string;
  documentLabel: string;
  documentId: string;
  clientName: string;
  amount?: string;
  message: string;
}) {
  return `<!DOCTYPE html>
<html lang="fr">
<head><meta charset="utf-8"><title>${params.documentLabel}</title></head>
<body style="font-family:Arial,sans-serif;color:#111;line-height:1.5">
  <h2 style="color:#4a86e8">${params.companyName}</h2>
  <p>${params.message}</p>
  <table style="border-collapse:collapse;margin:16px 0">
    <tr><td style="padding:4px 12px 4px 0;font-weight:bold">Document</td><td>${params.documentLabel} ${params.documentId}</td></tr>
    <tr><td style="padding:4px 12px 4px 0;font-weight:bold">Client</td><td>${params.clientName}</td></tr>
    ${params.amount ? `<tr><td style="padding:4px 12px 4px 0;font-weight:bold">Montant</td><td>${params.amount}</td></tr>` : ""}
  </table>
  <p style="color:#666;font-size:12px">Ce message a été envoyé automatiquement par INFO JOB SERVICE ERP.</p>
</body>
</html>`;
}
