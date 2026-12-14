import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";

import Layout from "./components/Layout";
import { LoadingBlock } from "./components/ui";
import { useAuth } from "./lib/auth";
import { SocketProvider } from "./lib/socket";
import Invoices from "./pages/Invoices";
import Ledger from "./pages/Ledger";
import Login from "./pages/Login";
import Register from "./pages/Register";

// recharts is the heaviest dependency, so the chart page loads on demand.
const Dashboard = lazy(() => import("./pages/Dashboard"));

function Protected() {
  const { user, token, loading } = useAuth();

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center">
        <LoadingBlock label="Restoring your session" />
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
        <Route path="invoices" element={<Invoices />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
