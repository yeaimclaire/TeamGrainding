import {
  ArrowLeftRight,
  ArrowRight,
  CalendarDays,
  ClipboardList,
  Monitor,
  Sprout,
} from "lucide-react";
import { useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  Link,
  Outlet,
  useLocation,
  useOutletContext,
  useSearchParams,
} from "react-router-dom";
import { api } from "../../api";
import type { ApiProblem } from "../../api";
import { ActionLink, PageTitle, ResourceState } from "../../components/ui";
import { day, today } from "../../format";
import { useResource } from "../../state";
import { currentSection, dashboardUrl, loadManager, sections } from "./model";
import type { Section } from "./model";
import type { Person } from "../../types";

const menu = ["ringkasan", "konteks", "panen", "residu"] as const;

type ManagerOutlet = { retrySession: () => void; person: Person };

export function useManagerPerson() {
  return useOutletContext<ManagerOutlet>().person;
}

function ManagerEntry({ onEnter }: { onEnter: () => void }) {
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [operationFailed, setOperationFailed] = useState(false);

  async function enter() {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setOperationFailed(false);
    try {
      await api<Person>("/pengelola/sesi", { method: "POST" });
      onEnter();
    } catch {
      setOperationFailed(true);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <main className="manager-entry">
      <span className="picker-icon">
        <Monitor size={22} aria-hidden="true" />
      </span>
      <PageTitle
        title="Ruang kerja Pengelola"
        description="Pantau catatan panen dan residu dari kegiatan budidaya di kelompokmu."
        back={{ to: "/", label: "Pilih ruang kerja" }}
      />
      {operationFailed && (
        <p className="manager-entry-error" role="alert">
          Sesi belum bisa dibuka. Coba lagi saat layanan tersedia.
        </p>
      )}
      <button
        type="button"
        className="button button-primary"
        onClick={() => void enter()}
        disabled={busy}
        aria-busy={busy}
      >
        {busy ? "Membuka sesi…" : "Masuk sebagai Pengelola"}{" "}
        <ArrowRight size={18} aria-hidden="true" />
      </button>
    </main>
  );
}

function activeSection(path: string, params: URLSearchParams): Section {
  if (path.includes("/panen/")) return "panen";
  if (path.includes("/residu/")) return "residu";
  if (path.includes("/konteks/")) return "konteks";
  return currentSection(params);
}

export function ManagerShell() {
  const session = useResource("manager-session", loadManager);
  const [params] = useSearchParams();
  const { pathname } = useLocation();
  const active = activeSection(pathname, params);
  return (
    <ResourceState resource={session}>
      {(person) =>
        person ? (
          <div className="manager-shell">
            <a className="skip-link" href="#konten-pengelola">
              Lewati ke konten
            </a>
            <header className="manager-top">
              <Link
                className="manager-brand brand"
                to={dashboardUrl(params, "ringkasan")}
              >
                <span className="brand-mark">
                  <Sprout size={20} aria-hidden="true" />
                </span>
                <span className="brand-title">
                  Grainding <small>Pengelola</small>
                </span>
              </Link>
              <nav className="manager-nav" aria-label="Navigasi Pengelola">
                {menu.map((key) => (
                  <Link
                    key={key}
                    to={dashboardUrl(params, key)}
                    aria-current={active === key ? "page" : undefined}
                  >
                    {sections[key]}
                  </Link>
                ))}
              </nav>
              <div className="manager-tools">
                <span className="manager-date">
                  <CalendarDays size={16} aria-hidden="true" />
                  {day(today(), true)}
                </span>
                <Link className="role-switch" to="/">
                  <ArrowLeftRight size={16} aria-hidden="true" /> Pilih tampilan
                </Link>
                <div className="manager-account">
                  <span className="manager-avatar" aria-hidden="true">
                    {person.nama
                      .split(" ")
                      .map((word) => word[0])
                      .slice(0, 2)
                      .join("")}
                  </span>
                  <span>
                    <strong>{person.nama}</strong>
                    <small>Pengelola kelompok</small>
                  </span>
                </div>
              </div>
            </header>
            <main id="konten-pengelola" tabIndex={-1} className="manager-main">
              <Outlet
                context={
                  {
                    retrySession: session.retry,
                    person,
                  } satisfies ManagerOutlet
                }
              />
            </main>
          </div>
        ) : (
          <ManagerEntry onEnter={session.retry} />
        )
      }
    </ResourceState>
  );
}

export function ManagerMissing() {
  return (
    <section>
      <PageTitle title="Halaman Pengelola tidak ditemukan" />
      <ActionLink to="/pengelola" icon={ClipboardList}>
        Kembali ke ringkasan
      </ActionLink>
    </section>
  );
}

export function ManagerResource<T>({
  resource,
  children,
}: {
  resource: { data?: T; problem?: ApiProblem; retry: () => void };
  children: (data: T) => ReactNode;
}) {
  const { retrySession } = useOutletContext<ManagerOutlet>();
  if (resource.problem?.status === 401)
    return (
      <>
        <PageTitle
          title="Sesi Pengelola perlu dibuka kembali"
          description="Masuk lagi untuk memuat data kelompok."
        />
        <button
          type="button"
          className="button button-primary"
          onClick={retrySession}
        >
          Buka sesi
        </button>
      </>
    );
  return <ResourceState resource={resource}>{children}</ResourceState>;
}
