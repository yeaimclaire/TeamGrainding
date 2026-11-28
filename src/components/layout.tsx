import {
  ArrowLeftRight,
  CalendarDays,
  CircleUserRound,
  House,
  Recycle,
  Sprout,
  WifiOff,
  CheckCircle2,
} from "lucide-react";
import { Link, Outlet, useLocation } from "react-router-dom";
import {
  SessionContext,
  loadSession,
  useAppState,
  useResource,
  useSession,
} from "../state";
import { ActionLink, PageTitle, ResourceState } from "./ui";

const links = [
  { to: "/petani", label: "Beranda", icon: House },
  { to: "/petani/panen", label: "Panen", icon: CalendarDays },
  { to: "/petani/residu", label: "Residu", icon: Recycle },
  { to: "/petani/akun", label: "Akun", icon: CircleUserRound },
];

function Brand() {
  return (
    <Link className="brand" to="/petani">
      <span className="brand-mark">
        <Sprout size={24} strokeWidth={1.9} aria-hidden="true" />
      </span>
      <span className="brand-title">
        Grainding <small>Ruang kerja petani</small>
      </span>
    </Link>
  );
}

function Navigation() {
  const { pathname } = useLocation();
  return (
    <nav className="navigation" aria-label="Navigasi utama">
      {links.map(({ to, label, icon: Icon }) => {
        const current =
          pathname === to ||
          pathname.startsWith(to === "/petani" ? "/petani/konteks/" : to + "/");
        return (
          <Link
            key={to}
            to={to}
            className={current ? "nav-item nav-active" : "nav-item"}
            aria-current={current ? "page" : undefined}
          >
            <Icon size={20} aria-hidden="true" />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function AppHeader() {
  return (
    <header className="app-header">
      <Brand />
      <Link to="/" className="role-switch">
        <ArrowLeftRight size={17} aria-hidden="true" />
        Pilih tampilan
      </Link>
    </header>
  );
}

export function AppShell() {
  const { notice, online } = useAppState();
  const session = useResource("session", loadSession);
  return (
    <div className="shell">
      <a className="skip-link" href="#konten">
        Lewati ke konten
      </a>
      <Navigation />
      <div className="shell-body">
        <AppHeader />
        {!online && (
          <div className="offline" role="status">
            <WifiOff size={18} aria-hidden="true" />
            Anda sedang offline. Isian tetap terbuka. Sambungkan kembali untuk
            menyimpan.
          </div>
        )}
        <main className="main" id="konten" tabIndex={-1}>
          <ResourceState resource={session}>
            {([me, master]) => (
              <SessionContext.Provider value={{ me, master }}>
                <Outlet />
              </SessionContext.Provider>
            )}
          </ResourceState>
        </main>
      </div>
      <div className="toast-region" role="status" aria-live="polite">
        {notice && (
          <div className="toast" key={notice.time}>
            <CheckCircle2 size={20} aria-hidden="true" />
            {notice.message}
          </div>
        )}
      </div>
    </div>
  );
}

export function Account() {
  const { me } = useSession();
  return (
    <>
      <PageTitle
        title="Akun"
        description="Identitas yang digunakan untuk mencatat kegiatan."
      />
      <section className="surface account-panel">
        <span className="icon-tile">
          <CircleUserRound size={24} aria-hidden="true" />
        </span>
        <h2>{me.nama}</h2>
        <p>{me.peran === "petani" ? "Petani" : "Pengurus"}</p>
      </section>
    </>
  );
}

export function MissingPage() {
  return (
    <>
      <PageTitle title="Halaman tidak ditemukan" />
      <ActionLink to="/petani">Kembali ke beranda</ActionLink>
    </>
  );
}
