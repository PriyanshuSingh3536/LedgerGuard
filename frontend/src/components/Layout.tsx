import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";

import { request } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useLive, type LiveStatus } from "../lib/socket";
import { Button } from "./ui";

export function LogoMark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className}>
      <rect width="32" height="32" rx="6" fill="var(--color-cloth)" />
      <path d="M9 8v16M16 8v16M23 8v16" stroke="var(--color-sheet)" strokeWidth="2" />
    </svg>
  );
}

const navItems = [
  { to: "/dashboard", label: "Overview", end: true },
  { to: "/ledger", label: "Ledger" },
  { to: "/invoices", label: "Invoices" },
  { to: "/organization", label: "Organization" },
];

const liveText: Record<LiveStatus, string> = {
  live: "Live updates on",
  connecting: "Connecting to live updates",
  offline: "Live updates off. Reconnecting",
};

function LiveDot({ status }: { status: LiveStatus }) {
  const color =
    status === "live" ? "bg-cloth" : status === "connecting" ? "bg-amber-ink" : "bg-madder";
  return (
    <span className="flex items-center gap-2 text-xs text-ink-soft">
      <span aria-hidden className={`size-2 rounded-full ${color}`} />
      {liveText[status]}
    </span>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const { status } = useLive();
  const [copied, setCopied] = useState(false);
  const health = useQuery({
    queryKey: ["health"],
    queryFn: () => request("/api/health", { public: true }),
    refetchInterval: 15_000,
    retry: false,
  });

  const copyOrg = async () => {
    if (!user) return;
    try {
      await navigator.clipboard.writeText(user.organizationId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked */
    }
  };

  return (
    <div className="min-h-screen md:grid md:grid-cols-[15rem_1fr]">
      <aside className="flex flex-col gap-6 border-b border-rule-strong px-5 py-4 md:sticky md:top-0 md:h-screen md:border-b-0 md:border-r md:py-6">
        <div className="flex items-center gap-2.5">
          <LogoMark />
          <span className="font-serif text-xl font-semibold">LedgerGuard</span>
        </div>

        <nav aria-label="Main" className="-mx-2 flex gap-1 overflow-x-auto md:flex-col">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `rounded-sm px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-cloth-wash text-cloth-deep shadow-[inset_3px_0_0_var(--color-cloth)]"
                    : "text-ink-soft hover:bg-cloth-wash/60 hover:text-ink"
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="mt-auto flex flex-col gap-3 text-sm">
          <LiveDot status={status} />
          {!health.isPending && (
            <span className="flex items-center gap-2 text-xs text-ink-soft">
              <span
                aria-hidden
                className={`size-2 rounded-full ${health.isError ? "bg-madder" : "bg-cloth"}`}
              />
              {health.isError ? "Server offline" : "Server online"}
            </span>
          )}
          <div className="border-t border-rule pt-3">
            <p className="truncate font-medium" title={user?.email}>
              {user?.email || "Signed in"}
            </p>
            <p className="text-xs capitalize text-ink-soft">{user?.role}</p>
            <button
              type="button"
              onClick={copyOrg}
              className="mt-2 w-full truncate rounded-sm text-left text-xs text-ink-soft underline decoration-dotted underline-offset-2 hover:text-ink"
              title="Copy organization ID"
            >
              {copied ? "Organization ID copied" : `Org ID ${user?.organizationId.slice(0, 8)}…`}
            </button>
          </div>
          <Button variant="secondary" onClick={logout}>
            Sign out
          </Button>
        </div>
      </aside>

      <main className="min-w-0 px-5 py-8 md:px-10 md:py-10">
        <div className="mx-auto max-w-5xl">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
