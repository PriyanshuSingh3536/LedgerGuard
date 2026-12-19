
import { Link } from "react-router-dom";
import { LogoMark } from "../components/Layout";

const features = [
  {
    number: "01",
    title: "Organized financial records",
    description:
      "Keep transactions and account activity organized in a centralized ledger.",
  },
  {
    number: "02",
    title: "Multi-tenant architecture",
    description:
      "Keep organization data separated through dedicated tenant-level data handling.",
  },
  {
    number: "03",
    title: "Invoice and payment tracking",
    description:
      "Create invoices, record payments, and track outstanding balances and payment status.",
  },
  {
    number: "04",
    title: "Real-time updates",
    description:
      "Stay informed with live transaction updates through the application's real-time connection.",
  },
];

export default function Home() {
  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="border-b border-rule bg-sheet">
        <nav className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 sm:px-8">
          <Link to="/" className="flex items-center gap-2.5">
            <LogoMark className="size-9" />
            <span className="font-serif text-xl font-semibold">LedgerGuard</span>
          </Link>

          <div className="flex items-center gap-4 sm:gap-6">
            <a href="#features" className="hidden text-sm text-ink-soft hover:text-cloth sm:block">
              Features
            </a>
            <Link to="/login" className="text-sm font-semibold text-cloth">
              Sign in
            </Link>
            <Link
              to="/register"
              className="rounded-sm bg-cloth px-4 py-2.5 text-sm font-semibold text-white hover:bg-cloth-deep"
            >
              Get started
            </Link>
          </div>
        </nav>
      </header>

      <main>
        <section className="border-b border-rule">
          <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 py-20 sm:px-8 sm:py-28 lg:grid-cols-2">
            <div>
              <p className="mb-5 text-xs font-bold uppercase tracking-[0.2em] text-cloth">
                Financial records. Under control.
              </p>

              <h1 className="font-serif text-5xl font-semibold leading-tight sm:text-6xl">
                Every transaction.
                <span className="block text-cloth">Accounted for.</span>
              </h1>

              <p className="mt-7 max-w-xl text-base leading-8 text-ink-soft sm:text-lg">
                Manage your organization's financial records with structured
                ledgers, invoice tracking, payment management, and real-time
                transaction updates — all in one place.
              </p>

              <div className="mt-9 flex flex-wrap gap-4">
                <Link
                  to="/register"
                  className="rounded-sm bg-cloth px-6 py-3 text-sm font-semibold text-white hover:bg-cloth-deep"
                >
                  Create your organization
                </Link>
                <Link
                  to="/login"
                  className="rounded-sm border border-rule-strong bg-sheet px-6 py-3 text-sm font-semibold hover:bg-cloth-wash"
                >
                  Sign in
                </Link>
              </div>
            </div>

            <div className="border border-rule-strong bg-sheet p-6 shadow-lg sm:p-8">
              <div className="flex items-center gap-3 border-b border-rule pb-5">
                <LogoMark className="size-8" />
                <span className="font-serif text-xl font-semibold">LedgerGuard</span>
              </div>

              <p className="mt-7 text-xs font-bold uppercase tracking-wider text-cloth">
                Financial management
              </p>
              <h2 className="mt-2 font-serif text-3xl font-semibold">
                One organized view.
              </h2>
              <p className="mt-3 text-sm leading-6 text-ink-soft">
                Access your financial operations through a structured workspace.
              </p>

              <div className="mt-7 grid grid-cols-2 gap-3">
                {["Dashboard", "Ledger", "Invoices", "Organization"].map(
                  (item, index) => (
                    <div key={item} className="border border-rule bg-paper p-4">
                      <span className="font-serif text-2xl text-cloth">
                        0{index + 1}
                      </span>
                      <p className="mt-3 text-sm font-semibold">{item}</p>
                    </div>
                  )
                )}
              </div>
            </div>
          </div>
        </section>

        <section id="features" className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-cloth">
            What LedgerGuard offers
          </p>
          <h2 className="mt-4 font-serif text-4xl font-semibold sm:text-5xl">
            Financial operations, structured.
          </h2>
          <p className="mt-5 max-w-2xl leading-7 text-ink-soft">
            Manage essential financial activities through connected modules
            designed to keep records organized and accessible.
          </p>

          <div className="mt-12 grid gap-5 sm:grid-cols-2">
            {features.map((feature) => (
              <article
                key={feature.number}
                className="border border-rule-strong bg-sheet p-6 sm:p-8"
              >
                <span className="font-serif text-3xl text-cloth">
                  {feature.number}
                </span>
                <h3 className="mt-5 font-serif text-2xl font-semibold">
                  {feature.title}
                </h3>
                <p className="mt-3 text-sm leading-7 text-ink-soft">
                  {feature.description}
                </p>
              </article>
            ))}
          </div>
        </section>

        <section className="bg-cloth px-5 py-16 text-center text-white sm:py-20">
          <div className="mx-auto max-w-3xl">
            <h2 className="font-serif text-4xl font-semibold sm:text-5xl">
              Bring your financial workflow together.
            </h2>
            <p className="mt-5 leading-7 text-white/80">
              Get started with LedgerGuard and manage your organization's
              financial activity through one structured workspace.
            </p>
            <Link
              to="/register"
              className="mt-8 inline-flex rounded-sm bg-sheet px-6 py-3 text-sm font-bold text-cloth hover:bg-cloth-wash"
            >
              Register your organization
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-rule bg-sheet">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-7 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div className="flex items-center gap-2">
            <LogoMark className="size-7" />
            <span className="font-serif font-semibold">LedgerGuard</span>
          </div>
          <p className="text-xs text-ink-soft">
            Financial records, organized and accessible.
          </p>
        </div>
      </footer>
    </div>
  );
}
