import { io, type Socket } from "socket.io-client";
import { getToken } from "./api";

export const SOCKET_EVENTS = {
  NOTIFICATION_NEW: "notification:new",
  DASHBOARD_REFRESH: "dashboard:refresh",
} as const;

let socket: Socket | null = null;

export function connectSocket(): Socket | null {
  const token = getToken();
  if (!token) return null;

  if (socket?.connected) return socket;

  if (socket) {
    socket.auth = { token };
    socket.connect();
    return socket;
  }

  socket = io({
    path: "/socket.io",
    autoConnect: true,
    auth: { token },
  });

  return socket;
}

export function getSocket(): Socket | null {
  return socket;
}

export function disconnectSocket(): void {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
