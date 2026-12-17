import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";

import { ApiError } from "../lib/api";
import type { InvoiceStatus } from "../lib/types";

/* ---------------------------------------------------------------- Button */

type ButtonVariant = "primary" | "secondary" | "quiet" | "danger";

const buttonBase =
  "inline-flex items-center justify-center gap-2 rounded-sm px-4 h-10 text-sm font-semibold " +
  "transition-colors disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap";

const buttonVariants: Record<ButtonVariant, string> = {
  primary: "bg-cloth text-sheet hover:bg-cloth-deep",
  secondary: "border border-rule-strong bg-sheet text-ink hover:bg-cloth-wash",
  quiet: "text-cloth hover:bg-cloth-wash px-2",
  danger: "bg-madder text-sheet hover:brightness-90",
};

export function Button({
  variant = "primary",
  loading,
  children,
  className = "",
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  loading?: boolean;
}) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={`${buttonBase} ${buttonVariants[variant]} ${className}`}
    >
      {loading && <Spinner small />}
      {children}
    </button>
  );
}

export function Spinner({ small }: { small?: boolean }) {
  const size = small ? "size-4" : "size-6";
  return (
    <span
      role="status"
      aria-label="Loading"
      className={`${size} inline-block animate-spin rounded-full border-2 border-current border-t-transparent`}
    />
  );
}

/* ----------------------------------------------------------------- Forms */

const controlBase =
  "w-full rounded-sm border border-rule-strong bg-sheet px-3 text-sm text-ink " +
  "placeholder:text-ink-soft/60 disabled:bg-paper disabled:text-ink-soft";

export function Field({
  label,
  hint,
  error,
  children,
  className = "",
}: {
  label: string;
  hint?: string;
  error?: string;
  /** Receives the generated id so the label is wired to the control. */
  children: (props: { id: string; "aria-describedby"?: string }) => ReactNode;
  className?: string;
}) {
  const id = useId();
  const describedBy = error || hint ? `${id}-note` : undefined;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      {children({ id, "aria-describedby": describedBy })}
      {(error || hint) && (
        <p
          id={`${id}-note`}
          className={`mt-1 text-xs ${error ? "text-madder" : "text-ink-soft"}`}
        >
          {error ?? hint}
        </p>
      )}
    </div>
  );
}

export function Input({ className = "", ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...rest} className={`${controlBase} h-10 ${className}`} />;
}

export function Select({
  className = "",
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...rest} className={`${controlBase} h-10 ${className}`}>
      {children}
    </select>
  );
}

export function Textarea({
  className = "",
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...rest} className={`${controlBase} py-2 ${className}`} />;
}

/* ----------------------------------------------------------------- Feedback */

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  const message = error instanceof Error ? error.message : "Something went wrong.";
  const traceId = error instanceof ApiError ? error.traceId : undefined;
  return (
    <div
      role="alert"
      className="rounded-sm border border-madder/40 bg-madder-wash px-3 py-2 text-sm text-madder"
    >
      <p className="font-medium">{message}</p>
      {traceId && (
        <p className="mt-1 text-xs text-madder/80">
          Quote this trace ID when contacting support: <span className="num">{traceId}</span>
        </p>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="border-y border-dashed border-rule-strong px-4 py-12 text-center">
      <p className="font-serif text-lg font-medium">{title}</p>
      {children && <div className="mx-auto mt-2 max-w-md text-sm text-ink-soft">{children}</div>}
    </div>
  );
}

export function LoadingBlock({ label = "Loading" }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 py-12 text-sm text-ink-soft">
      <Spinner />
      <span>{label}…</span>
    </div>
  );
}

/* ------------------------------------------------------------------- Badge */

const statusStyles: Record<InvoiceStatus, { label: string; classes: string; dot: string }> = {
  draft: {
    label: "Draft",
    classes: "border-rule-strong text-ink-soft",
    dot: "border border-ink-soft",
  },
  issued: { label: "Issued", classes: "border-cloth/50 text-cloth", dot: "bg-cloth" },
  partially_paid: {
    label: "Partly paid",
    classes: "border-amber-ink/40 bg-amber-wash text-amber-ink",
    dot: "bg-amber-ink",
  },
  paid: {
    label: "Paid",
    classes: "border-transparent bg-cloth-wash text-cloth-deep",
    dot: "bg-cloth-deep",
  },
  overdue: {
    label: "Overdue",
    classes: "border-madder/40 bg-madder-wash text-madder",
    dot: "bg-madder",
  },
  cancelled: {
    label: "Cancelled",
    classes: "border-rule-strong text-ink-soft line-through",
    dot: "bg-ink-soft",
  },
};

export const INVOICE_STATUSES = Object.keys(statusStyles) as InvoiceStatus[];
export const statusLabel = (s: InvoiceStatus) => statusStyles[s].label;

export function StatusBadge({ status }: { status: InvoiceStatus }) {
  const s = statusStyles[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${s.classes}`}
    >
      <span aria-hidden className={`size-1.5 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  );
}

/* -------------------------------------------------------------- Pagination */

export function Pagination({
  page,
  totalPages,
  total,
  noun,
  onChange,
}: {
  page: number;
  totalPages: number;
  total: number;
  noun: string;
  onChange: (page: number) => void;
}) {
  if (total === 0) return null;
  return (
    <nav
      aria-label="Pagination"
      className="flex items-center justify-between gap-3 pt-4 text-sm text-ink-soft"
    >
      <p>
        <span className="num">{total.toLocaleString()}</span> {noun}
        {total === 1 ? "" : "s"} · page <span className="num">{page}</span> of{" "}
        <span className="num">{Math.max(totalPages, 1)}</span>
      </p>
      <div className="flex gap-2">
        <Button variant="secondary" disabled={page <= 1} onClick={() => onChange(page - 1)}>
          Previous
        </Button>
        <Button
          variant="secondary"
          disabled={page >= totalPages}
          onClick={() => onChange(page + 1)}
        >
          Next
        </Button>
      </div>
    </nav>
  );
}

/* ------------------------------------------------------------------ Dialog */

export function Dialog({
  open,
  onClose,
  title,
  description,
  wide,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className={`m-auto max-h-[92vh] w-[calc(100%-2rem)] ${
        wide ? "max-w-3xl" : "max-w-lg"
      } overflow-y-auto rounded-md border border-rule-strong bg-sheet p-0 text-ink shadow-xl`}
    >
      {open && (
        <div className="p-6">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <h2 id={titleId} className="font-serif text-2xl font-semibold">
                {title}
              </h2>
              {description && <p className="mt-1 text-sm text-ink-soft">{description}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="-mr-2 -mt-1 rounded-sm px-2 py-1 text-xl leading-none text-ink-soft hover:bg-cloth-wash"
            >
              ×
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

/* ------------------------------------------------------------------- Toast */

interface ToastItem {
  id: number;
  tone: "success" | "info";
  message: string;
}

const ToastContext = createContext<(tone: ToastItem["tone"], message: string) => void>(
  () => undefined
);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const push = useCallback((tone: ToastItem["tone"], message: string) => {
    const id = nextId.current++;
    setItems((prev) => [...prev, { id, tone, message }]);
    window.setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== id)), 6000);
  }, []);

  const value = useMemo(() => push, [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-end gap-2"
      >
        {items.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto max-w-sm rounded-sm border px-4 py-3 text-sm shadow-lg ${
              t.tone === "success"
                ? "border-cloth bg-cloth text-sheet"
                : "border-rule-strong bg-sheet text-ink"
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

/* ------------------------------------------------------------- Page header */

export function PageHeader({
  title,
  intro,
  actions,
}: {
  title: string;
  intro?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-rule-strong pb-4">
      <div>
        <h1 className="font-serif text-3xl font-semibold tracking-tight">{title}</h1>
        {intro && <p className="mt-1 max-w-prose text-sm text-ink-soft">{intro}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
