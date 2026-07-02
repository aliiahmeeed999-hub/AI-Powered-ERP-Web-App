export const REALTIME_EVENTS = {
  NOTIFICATION_NEW: "notification:new",
  AI_PROGRESS: "ai:progress",
  DASHBOARD_REFRESH: "dashboard:refresh",
} as const;

export interface NotificationPayload {
  notification: {
    id: string;
    title: string;
    message: string | null;
    read: boolean;
    createdAt: string;
    link: string | null;
  };
}
