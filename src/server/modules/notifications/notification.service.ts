import { prisma } from "../../lib/prisma.js";
import { NotFoundError } from "../../lib/errors.js";
import { emitNotification } from "../../realtime/socketServer.js";
import { getSettings } from "../settings/settings.service.js";
import { routeForDocumentId } from "../../lib/documents/documentIds.js";

export type NotificationCategory =
  | "quotes"
  | "payments"
  | "overdue"
  | "documents"
  | "lowConfidence"
  | "general";

const CATEGORY_SETTING: Record<NotificationCategory, string> = {
  quotes: "notificationsQuotes",
  payments: "notificationsPayments",
  overdue: "notificationsOverdue",
  documents: "notificationsDocuments",
  lowConfidence: "notificationsLowConfidence",
  general: "notificationsDocuments",
};

function deriveNotificationLink(title: string, message: string | null | undefined): string | null {
  const text = message ?? "";
  const modernMatch = text.match(/\b(DEVIS|FA|BL)\s+\d{4}-\d{2}\b/i);
  if (modernMatch) {
    const docId = modernMatch[0];
    const route = routeForDocumentId(docId);
    return route ? `${route}?id=${encodeURIComponent(docId)}` : null;
  }

  const legacyMatch = text.match(/\b(DEV|BC|BL|FAC)-\d{4}-\d+\b/i);
  if (legacyMatch) {
    const route = routeForDocumentId(legacyMatch[0]);
    return route ? `${route}?id=${encodeURIComponent(legacyMatch[0])}` : null;
  }

  if (title === "Bienvenue") return "/";
  if (title === "Document généré" || title === "Génération IA") return "/ai-magic";
  return null;
}

async function isNotificationCategoryEnabled(
  organizationId: string,
  category: NotificationCategory,
): Promise<boolean> {
  const settings = await getSettings(organizationId);
  const key = CATEGORY_SETTING[category];
  return settings[key] !== "false";
}

export interface NotificationDTO {
  id: string;
  title: string;
  message: string | null;
  read: boolean;
  createdAt: string;
  link: string | null;
}

type NotificationRow = {
  id: string;
  title: string;
  message: string | null;
  read: boolean;
  createdAt: Date;
  link: string | null;
};

export function mapNotification(row: NotificationRow): NotificationDTO {
  return {
    id: row.id,
    title: row.title,
    message: row.message,
    read: row.read,
    createdAt: row.createdAt.toISOString(),
    link: row.link ?? deriveNotificationLink(row.title, row.message),
  };
}

export async function listNotifications(organizationId: string, userId: string) {
  const rows = await prisma.notification.findMany({
    where: {
      organizationId,
      OR: [{ userId }, { userId: null }],
    },
    orderBy: { createdAt: "desc" },
    take: 20,
  });

  return rows.map(mapNotification);
}

export async function createNotification(input: {
  organizationId: string;
  userId?: string | null;
  title: string;
  message?: string;
  link?: string;
  category?: NotificationCategory;
}): Promise<NotificationDTO | null> {
  const category = input.category ?? "general";
  const enabled = await isNotificationCategoryEnabled(input.organizationId, category);
  if (!enabled) return null;

  const row = await prisma.notification.create({
    data: {
      organizationId: input.organizationId,
      userId: input.userId ?? null,
      title: input.title,
      message: input.message,
      link: input.link,
    },
  });

  const notification = mapNotification(row);
  emitNotification(notification, input.organizationId, input.userId ?? null);
  return notification;
}

export async function markNotificationRead(
  organizationId: string,
  userId: string,
  notificationId: string,
) {
  const existing = await prisma.notification.findFirst({
    where: {
      id: notificationId,
      organizationId,
      OR: [{ userId }, { userId: null }],
    },
  });
  if (!existing) throw new NotFoundError("Notification introuvable");

  await prisma.notification.update({
    where: { id: notificationId },
    data: { read: true },
  });

  return { ok: true };
}

export async function markAllNotificationsRead(organizationId: string, userId: string) {
  await prisma.notification.updateMany({
    where: {
      organizationId,
      OR: [{ userId }, { userId: null }],
      read: false,
    },
    data: { read: true },
  });

  return { ok: true };
}
