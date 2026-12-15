import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { io, type Socket } from "socket.io-client";
import { useQueryClient } from "@tanstack/react-query";

import { API_URL } from "./api";
import { useAuth } from "./auth";
import type { TransactionUpdate } from "./types";

export type LiveStatus = "connecting" | "live" | "offline";

interface SocketState {
  status: LiveStatus;
  /** Most recent transactions pushed by the server, newest first. */
  recent: TransactionUpdate[];
}

const SocketContext = createContext<SocketState>({ status: "offline", recent: [] });

const MAX_RECENT = 8;

export function SocketProvider({ children }: { children: ReactNode }) {
  const { token, logout } = useAuth();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<LiveStatus>("offline");
  const [recent, setRecent] = useState<TransactionUpdate[]>([]);
  const refreshTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!token) {
      setStatus("offline");
      setRecent([]);
      return;
    }

    setStatus("connecting");
    const socket: Socket = io(API_URL, { auth: { token } });

    // Several events can land together; refresh the data once, not per event.
    const scheduleRefresh = () => {
      window.clearTimeout(refreshTimer.current);
      refreshTimer.current = window.setTimeout(() => {
        void queryClient.invalidateQueries({ queryKey: ["ledger"] });
        void queryClient.invalidateQueries({ queryKey: ["analytics"] });
      }, 400);
    };

    socket.on("connect", () => setStatus("live"));
    socket.on("disconnect", () => setStatus("offline"));
    socket.on("connect_error", (err) => {
      setStatus("offline");
      // The server rejects the handshake when the JWT is bad or expired.
      if (err.message.includes("token")) logout();
    });

    socket.on("transaction:update", (update: TransactionUpdate) => {
      setRecent((prev) =>
        [update, ...prev.filter((t) => t.transactionId !== update.transactionId)].slice(
          0,
          MAX_RECENT
        )
      );
      scheduleRefresh();
    });
    // usage:update carries a per-day INR delta. Refetching analytics is simpler
    // and always correct, so we treat it as a refresh signal too.
    socket.on("usage:update", scheduleRefresh);

    return () => {
      window.clearTimeout(refreshTimer.current);
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [token, queryClient, logout]);

  const value = useMemo(() => ({ status, recent }), [status, recent]);
  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export const useLive = () => useContext(SocketContext);
