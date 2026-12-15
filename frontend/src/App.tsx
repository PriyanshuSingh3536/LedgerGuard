import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";

import ErrorBoundary from "./components/ErrorBoundary";
import Layout from "./components/Layout";
import { Button, EmptyState, ErrorNote, LoadingBlock } from "./components/ui";
import { AttemptsProvider } from "./lib/attempts";
import { useAuth } from "./lib/auth";
import { SocketProvider } from "./lib/socket";
import Invoices from "./pages/Invoices";
import Ledger from "./pages/Ledger";
import Login from "./pages/Login";
import Organization from "./pages/Organization";
import Register from "./pages/Register";
import TransactionDetail from "./pages/TransactionDetail";

// recharts is the heaviest dependency, so the chart page loads on demand.
const Dashboard = lazy(() => import("./pages/Dashboard"));

function Protected() {
  const { user, token, loading, restoreError, retryRestore, logout } = useAuth();

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center">
        <LoadingBlock label="Restoring your session" />
      </div>
    );
  }
  if (token && !user && restoreError) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20">
        <EmptyState title="Couldn't restore your session">
          <p className="mb-4">You are still signed in. Try again in a moment.</p>
          <ErrorNote error={restoreError} />
          <div className="mt-4 flex justify-center gap-2">
            <Button onClick={retryRestore}>Retry</Button>
            <Button variant="secondary" onClick={logout}>
              Sign out
            </Button>
          </div>
        </EmptyState>
      </div>
    );
  }
  if (!token || !user) return <Navigate to="/login" replace />;

  return (
    <SocketProvider>
      <Layout />
    </SocketProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AttemptsProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route element={<Protected />}>
            <Route
              index
              element={
                <Suspense fallback={<LoadingBlock label="Loading overview" />}>
                  <Dashboard />
                </Suspense>
              }
            />
            <Route path="ledger" element={<Ledger />} />
            <Route path="ledger/:transactionId" element={<TransactionDetail />} />
            <Route path="invoices" element={<Invoices />} />
            <Route path="organization" element={<Organization />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AttemptsProvider>
    </ErrorBoundary>
  );
}
