import { prisma } from "../../lib/prisma.js";
import { NotFoundError } from "../../lib/errors.js";
import { emitNotification } from "../../realtime/socketServer.js";

const LINK_ROUTES: Record<string, string> = {
  DEV: "/quotes",
  BL: "/delivery-notes",
  FAC: "/invoices",
};

function deriveNotificationLink(title: string, message: string | null | undefined): string | null {
  const match = message?.match(/\b(DEV|BC|BL|FAC)-\d{4}-\d+\b/);
  if (match) return LINK_ROUTES[match[1]] ?? null;
  if (title === "Bienvenue") return "/";
  if (title === "Document généré" || title === "Génération IA") return "/ai-magic";
  return null;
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
}): Promise<NotificationDTO> {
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
