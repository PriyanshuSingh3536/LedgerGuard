import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";

import { request, setUnauthorizedHandler, tokenStore } from "./api";
import type { AuthUser, LoginResult, Role } from "./types";

interface AuthState {
  user: AuthUser | null;
  token: string | null;
  /** True while we verify a stored token on first load. */
  loading: boolean;
  /** Set when a stored session couldn't be checked, e.g. the server is down. */
  restoreError: unknown;
  retryRestore: () => void;
  /** Set when a session ended on its own, so the login page can explain why. */
  sessionNotice: string | null;
  canWrite: boolean;
  login: (input: {
    organizationId: string;
    email: string;
    password: string;
  }) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

const WRITE_ROLES: Role[] = ["admin", "accountant"];

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [token, setToken] = useState<string | null>(() => tokenStore.get());
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState<boolean>(() => tokenStore.get() !== null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);

  const clearSession = useCallback(
    (notice: string | null) => {
      tokenStore.clear();
      setToken(null);
      setUser(null);
      setRestoreError(null);
      setSessionNotice(notice);
      queryClient.clear();
    },
    [queryClient]
  );

  // Any 401 from the API means the token is expired or invalid.
  useEffect(() => {
    setUnauthorizedHandler(() =>
      clearSession("Your session expired. Sign in again to continue.")
    );
    return () => setUnauthorizedHandler(null);
  }, [clearSession]);

  // Restore a session from a stored token. /auth/me returns only
  // { userId, organizationId, role }, so email is filled in at login time.
  useEffect(() => {
    if (!token || user) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    request<{ userId: string; organizationId: string; role: Role }>("/api/auth/me")
      .then((me) => {
        if (cancelled) return;
        setUser({
          userId: me.userId,
          organizationId: me.organizationId,
          role: me.role,
          email: localStorage.getItem("ledgerguard.email") ?? "",
        });
      })
      .catch((error: unknown) => {
        // A 401 is handled by the unauthorized handler. Other errors keep the token.
        if (!cancelled) setRestoreError(error);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [token, user, attempt]);

  const retryRestore = useCallback(() => {
    setRestoreError(null);
    setLoading(true);
    setAttempt((n) => n + 1);
  }, []);

  const login = useCallback<AuthState["login"]>(async (input) => {
    const result = await request<LoginResult>("/api/auth/login", {
      method: "POST",
      body: input,
      public: true,
    });
    tokenStore.set(result.token);
    try {
      localStorage.setItem("ledgerguard.email", result.user.email);
    } catch {
      /* ignore */
    }
    setSessionNotice(null);
    setToken(result.token);
    setUser(result.user);
  }, []);

  const logout = useCallback(() => clearSession(null), [clearSession]);

  const value = useMemo<AuthState>(
    () => ({
      user,
      token,
      loading,
      restoreError,
      retryRestore,
      sessionNotice,
      canWrite: user ? WRITE_ROLES.includes(user.role) : false,
      login,
      logout,
    }),
    [user, token, loading, restoreError, retryRestore, sessionNotice, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
