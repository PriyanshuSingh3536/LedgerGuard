import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";

import AuthShell from "../components/AuthShell";
import { Button, ErrorNote, Field, Input } from "../components/ui";
import { request } from "../lib/api";
import type { RegisterResult } from "../lib/types";

export default function Register() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    organizationName: "",
    organizationEmail: "",
    adminEmail: "",
    adminPassword: "",
  });
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<RegisterResult | null>(null);
  const [copied, setCopied] = useState(false);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const passwordTooShort = form.adminPassword.length > 0 && form.adminPassword.length < 8;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await request<RegisterResult>("/api/auth/register", {
        method: "POST",
        body: form,
        public: true,
      });
      setCreated(result);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  // The organization ID is required to sign in and is never shown again.
  if (created) {
    const id = created.organization.organizationId;
    return (
      <AuthShell
        title="Organization created"
        intro={`${created.organization.name} is ready. Save this ID before you continue.`}
      >
        <div className="flex flex-col gap-4">
          <div>
            <p className="mb-1 text-sm font-medium">Your organization ID</p>
            <p className="num break-all rounded-sm border border-rule-strong bg-paper px-3 py-3 text-lg">
              {id}
            </p>
            <p className="mt-2 text-sm text-ink-soft">
              You need it, with your email and password, every time you sign in.
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(id);
                setCopied(true);
              } catch {
                /* clipboard blocked: the ID is selectable on screen */
              }
            }}
          >
            {copied ? "Copied" : "Copy organization ID"}
          </Button>
          <Button onClick={() => navigate("/login", { state: { organizationId: id } })}>
            Continue to sign in
          </Button>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Register organization"
      intro="Creates your organization, its private ledger database and the first admin."
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Organization name">
          {(p) => (
            <Input {...p} value={form.organizationName} onChange={set("organizationName")} required />
          )}
        </Field>
        <Field label="Organization email">
          {(p) => (
            <Input
              {...p}
              type="email"
              value={form.organizationEmail}
              onChange={set("organizationEmail")}
              required
            />
          )}
        </Field>
        <Field label="Admin email">
          {(p) => (
            <Input
              {...p}
              type="email"
              value={form.adminEmail}
              onChange={set("adminEmail")}
              required
              autoComplete="username"
            />
          )}
        </Field>
        <Field
          label="Admin password"
          hint="At least 8 characters."
          error={passwordTooShort ? "Use at least 8 characters." : undefined}
        >
          {(p) => (
            <Input
              {...p}
              type="password"
              value={form.adminPassword}
              onChange={set("adminPassword")}
              required
              minLength={8}
              autoComplete="new-password"
            />
          )}
        </Field>
        <ErrorNote error={error} />
        <Button type="submit" loading={busy} className="mt-1">
          Create organization
        </Button>
        <p className="text-sm text-ink-soft">
          Already registered?{" "}
          <Link to="/login" className="font-semibold text-cloth underline underline-offset-2">
            Sign in
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
