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
import { useLayoutEffect, useRef } from "react";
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
        <Sprout size={20} aria-hidden="true" />
      </span>
      <span className="brand-title">
        Grainding <small>Ruang kerja petani</small>
      </span>
    </Link>
  );
}

// Content padding follows the real navigation height, which grows with the
// device font size and the safe-area inset.
function useNavigationHeight() {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const nav = ref.current;
    if (!nav) return;
    const root = document.documentElement;
    const update = () =>
      root.style.setProperty(
        "--nav-height",
        `${Math.ceil(nav.getBoundingClientRect().height)}px`,
      );
    update();
    const observer = new ResizeObserver(update);
    observer.observe(nav);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--nav-height");
    };
  }, []);
  return ref;
}

function Navigation() {
  const { pathname } = useLocation();
  const ref = useNavigationHeight();
  return (
    <nav className="navigation" aria-label="Navigasi utama" ref={ref}>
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
            <span className="nav-icon">
              <Icon size={21} aria-hidden="true" />
            </span>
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
        <ArrowLeftRight size={16} aria-hidden="true" />
        Pilih tampilan
      </Link>
    </header>
  );
}

export function ToastRegion() {
  const { notice } = useAppState();
  return (
    <div className="toast-region" role="status" aria-live="polite">
      {notice && (
        <div className="toast" key={notice.time}>
          <CheckCircle2 size={20} aria-hidden="true" />
          {notice.message}
        </div>
      )}
    </div>
  );
}

export function AppShell() {
  const { online } = useAppState();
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
            <span>
              Anda sedang offline. Isian tetap terbuka. Sambungkan kembali untuk
              menyimpan.
            </span>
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
      <ToastRegion />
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
        <span className="icon-tile icon-tile-large">
          <CircleUserRound size={24} aria-hidden="true" />
        </span>
        <div>
          <h2>{me.nama}</h2>
          <p className="muted">
            {me.peran === "petani" ? "Petani" : "Pengurus"}
          </p>
        </div>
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
