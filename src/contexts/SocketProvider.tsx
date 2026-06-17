import { useEffect, type ReactNode } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { connectSocket, disconnectSocket } from "@/services/socketService";

export function SocketProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();

  useEffect(() => {
    if (!user) {
      disconnectSocket();
      return;
    }
    connectSocket();
    return () => disconnectSocket();
  }, [user?.id]);

  return children;
}
