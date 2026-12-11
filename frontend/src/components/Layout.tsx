import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { checkHealth } from '../api/health';
import SafeText from './SafeText';

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `mb-1 block rounded-lg px-3 py-2.5 text-sm transition-colors ${
    isActive ? 'bg-slate-700 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
  }`;

export default function Layout() {
  const { me, logout } = useAuth();
  const { status } = useSocket();
  const [online, setOnline] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const ping = () => checkHealth().then(setOnline);
    ping();
    const id = setInterval(ping, 15000);
    return () => clearInterval(id);
  }, []);

  const live = {
    live: { dot: 'bg-green-500 animate-pulse', text: 'Live' },
    connecting: { dot: 'bg-amber-400', text: 'Connecting...' },
    offline: { dot: 'bg-red-500', text: 'Offline' },
    disabled: { dot: 'bg-slate-400', text: 'Live updates off' },
  }[status];

  const close = () => setMenuOpen(false);

  return (
    <div className="flex min-h-screen">
      {menuOpen && (
        <div onClick={close} className="fixed inset-0 z-30 bg-slate-900/50 md:hidden" aria-hidden="true" />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 w-56 shrink-0 bg-slate-900 px-3 py-5 text-white transition-transform md:static md:translate-x-0 ${
          menuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <h1 className="mb-6 ml-2 text-lg font-semibold">LedgerGuard</h1>
        <NavLink to="/dashboard" onClick={close} className={linkClass}>Dashboard</NavLink>
        <NavLink to="/ledger" onClick={close} className={linkClass}>Ledger</NavLink>
        <NavLink to="/billing" onClick={close} className={linkClass}>Billing</NavLink>
        <NavLink to="/organization" onClick={close} className={linkClass}>Organization</NavLink>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3 text-sm">
            <button
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Toggle menu"
              aria-expanded={menuOpen}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 md:hidden"
            >
              ☰
            </button>
            <span className="truncate">
              Organization:{' '}
              <span className="rounded bg-blue-50 px-2 py-0.5 font-semibold text-blue-700">
                <SafeText value={me?.organizationId} />
              </span>
            </span>
            <span className="hidden text-slate-500 sm:inline">Role: <SafeText value={me?.role} /></span>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1">
              <span className={`h-2.5 w-2.5 rounded-full ${live.dot}`} />
              {live.text}
            </span>
            <span className="hidden items-center gap-2 sm:flex">
              <span className={`h-2.5 w-2.5 rounded-full ${online ? 'bg-green-500' : 'bg-red-500'}`} />
              {online ? 'Backend online' : 'Backend offline'}
            </span>
            <button onClick={logout} className="rounded-lg border border-slate-300 px-3 py-1.5 hover:bg-slate-100">
              Logout
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}