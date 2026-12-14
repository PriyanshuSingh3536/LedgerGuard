import type { ReactNode } from "react";
import { LogoMark } from "./Layout";

/** Ruled-paper backdrop with a red margin line, like an accounting pad. */
export default function AuthShell({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <div
      className="min-h-screen px-4 py-10 sm:py-16"
      style={{
        backgroundImage:
          "repeating-linear-gradient(to bottom, transparent 0, transparent 31px, var(--color-rule) 31px, var(--color-rule) 32px)",
      }}
    >
      <div className="mx-auto w-full max-w-md">
        <div className="mb-8 flex items-center gap-2.5">
          <LogoMark className="size-9" />
          <span className="font-serif text-2xl font-semibold">LedgerGuard</span>
        </div>

        <div className="relative rounded-md border border-rule-strong bg-sheet p-6 pl-10 shadow-sm sm:p-8 sm:pl-12">
          {/* the margin rule */}
          <span aria-hidden className="absolute inset-y-0 left-6 w-px bg-margin sm:left-8" />
          <span aria-hidden className="absolute inset-y-0 left-[1.65rem] w-px bg-margin sm:left-[2.15rem]" />
          <h1 className="font-serif text-3xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-1 mb-6 text-sm text-ink-soft">{intro}</p>
          {children}
        </div>
      </div>
    </div>
  );
}
