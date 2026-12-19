import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";

import AuthShell from "../components/AuthShell";
import { Button, ErrorNote, Field, Input } from "../components/ui";
import { useAuth } from "../lib/auth";

const ORG_KEY = "ledgerguard.org";
const readOrg = () => {
  try {
    return localStorage.getItem(ORG_KEY) ?? "";
  } catch {
    return "";
  }
};

export default function Login() {
  const { user, login, sessionNotice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation() as { state: { organizationId?: string } | null };

  const [organizationId, setOrganizationId] = useState(
    location.state?.organizationId ?? readOrg()
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
if (user) return <Navigate to="/dashboard" replace />;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login({ organizationId: organizationId.trim(), email: email.trim(), password });
      try {
        localStorage.setItem(ORG_KEY, organizationId.trim());
      } catch {
        /* ignore */
      }
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Sign in" intro="Use the organization ID you received when you registered.">
      <form onSubmit={submit} className="flex flex-col gap-4">
        {sessionNotice && (
          <p role="status" className="rounded-sm bg-amber-wash px-3 py-2 text-sm text-amber-ink">
            {sessionNotice}
          </p>
        )}
        <Field label="Organization ID">
          {(p) => (
            <Input
              {...p}
              value={organizationId}
              onChange={(e) => setOrganizationId(e.target.value)}
              required
              autoComplete="organization"
              spellCheck={false}
              placeholder="e.g. 3f2b9c1e-…"
            />
          )}
        </Field>
        <Field label="Email">
          {(p) => (
            <Input
              {...p}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="username"
            />
          )}
        </Field>
        <Field label="Password">
          {(p) => (
            <Input
              {...p}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
            />
          )}
        </Field>
        <ErrorNote error={error} />
        <Button type="submit" loading={busy} className="mt-1">
          Sign in
        </Button>
        <p className="text-sm text-ink-soft">
          New organization?{" "}
          <Link to="/register" className="font-semibold text-cloth underline underline-offset-2">
            Register it
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
