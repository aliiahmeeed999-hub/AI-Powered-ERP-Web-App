import type { Server as HttpServer } from "http";
import { Server } from "socket.io";
import { isPostgresEnabled } from "../config/env.js";
import { verifyAccessToken, toLegacyUser } from "../lib/auth/tokens.js";
import { logger } from "../lib/logger.js";
import { REALTIME_EVENTS, type NotificationPayload } from "./events.js";

let io: Server | null = null;

export function initSocketServer(httpServer: HttpServer): Server | null {
  if (!isPostgresEnabled) {
    logger.info("Socket.io disabled — PostgreSQL not configured");
    return null;
  }

  io = new Server(httpServer, {
    cors: { origin: true, credentials: true },
    path: "/socket.io",
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token as string | undefined;
    if (!token) {
      next(new Error("Authentication required"));
      return;
    }
    try {
      const payload = verifyAccessToken(token);
      socket.data.user = toLegacyUser(payload);
      next();
    } catch {
      next(new Error("Invalid token"));
    }
  });

  io.on("connection", (socket) => {
    const user = socket.data.user as ReturnType<typeof toLegacyUser>;
    if (user.organizationId) {
      socket.join(`org:${user.organizationId}`);
    }
    socket.join(`user:${user.id}`);
    logger.debug({ userId: user.id }, "Socket connected");
    socket.on("disconnect", () => {
      logger.debug({ userId: user.id }, "Socket disconnected");
    });
  });

  logger.info("Socket.io realtime server initialized");
  return io;
}

export function emitNotification(
  notification: NotificationPayload["notification"],
  organizationId: string,
  userId: string | null,
): void {
  if (!io) return;
  const payload: NotificationPayload = { notification };
  if (userId) {
    io.to(`user:${userId}`).emit(REALTIME_EVENTS.NOTIFICATION_NEW, payload);
  } else {
    io.to(`org:${organizationId}`).emit(REALTIME_EVENTS.NOTIFICATION_NEW, payload);
  }
}

export function emitDashboardRefresh(organizationId: string): void {
  if (!io) return;
  io.to(`org:${organizationId}`).emit(REALTIME_EVENTS.DASHBOARD_REFRESH, { at: new Date().toISOString() });
}

export function getSocketServer(): Server | null {
  return io;
}
