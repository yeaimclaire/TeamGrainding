import {
  ArrowLeft,
  ArrowRight,
  CircleAlert,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Info,
  Leaf,
  LoaderCircle,
  TriangleAlert,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import type { ApiProblem } from "../api";
import { quantity } from "../format";
import type { ResidueStatus } from "../types";

export const statusLabels: Record<ResidueStatus, string> = {
  perlu_tindak_lanjut: "Perlu tindak lanjut",
  direncanakan: "Direncanakan",
  sebagian: "Sebagian",
  selesai: "Selesai",
};
export const originLabels = {
  pemangkasan: "Pemangkasan",
  pemeliharaan: "Pemeliharaan",
  panen: "Panen",
  lainnya: "Lainnya",
};
export const materialLabels = {
  segar: "Segar",
  layu: "Layu",
  kering: "Kering",
  membusuk: "Membusuk",
};
export const spreadLabels = {
  sedikit: "Sedikit",
  sebagian: "Sebagian",
  luas: "Luas",
  tidak_dinilai: "Tidak dinilai",
};

export function PageTitle({
  title,
  description,
  back,
  actions,
}: {
  title: string;
  description?: string;
  back?: { to: string; label: string };
  actions?: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    document.title = `${title} · Grainding`;
    const frame = requestAnimationFrame(() => {
      if (document.querySelector("dialog[open]")) return;
      window.scrollTo({ top: 0 });
      heading.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [title]);
  return (
    <header className="page-heading">
      {back && (
        <Link className="back-link" to={back.to}>
          <ArrowLeft size={18} />
          {back.label}
        </Link>
      )}
      <div className="heading-row">
        <div>
          <h1 ref={heading} tabIndex={-1}>
            {title}
          </h1>
          {description && <p>{description}</p>}
        </div>
        {actions && <div className="heading-actions">{actions}</div>}
      </div>
    </header>
  );
}

export function SectionTitle({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="section-heading">
      <div>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function ActionLink({
  to,
  children,
  icon: Icon,
  secondary = false,
}: {
  to: string;
  children: ReactNode;
  icon?: LucideIcon;
  secondary?: boolean;
}) {
  return (
    <Link
      className={`button ${secondary ? "button-secondary" : "button-primary"}`}
      to={to}
    >
      {Icon && <Icon size={19} aria-hidden="true" />}
      {children}
    </Link>
  );
}

export function Badge({
  children,
  icon: Icon,
  tone = "neutral",
}: {
  children: ReactNode;
  icon?: LucideIcon;
  tone?: "neutral" | "success" | "warning" | "info" | "danger";
}) {
  return (
    <span className={`badge badge-${tone}`}>
      {Icon && <Icon size={14} aria-hidden="true" />}
      {children}
    </span>
  );
}

export function ResidueStatusIndicator({ status }: { status: ResidueStatus }) {
  const styles = {
    perlu_tindak_lanjut: { icon: CircleAlert, tone: "warning" },
    direncanakan: { icon: ClipboardList, tone: "info" },
    sebagian: { icon: Clock3, tone: "info" },
    selesai: { icon: CheckCircle2, tone: "success" },
  } as const;
  return <Badge {...styles[status]}>{statusLabels[status]}</Badge>;
}

export function PlanStatus({
  status,
}: {
  status: "aktif" | "ditutup" | "dibatalkan";
}) {
  if (status === "aktif")
    return (
      <Badge tone="success" icon={Leaf}>
        Aktif
      </Badge>
    );
  return (
    <Badge
      tone={status === "ditutup" ? "neutral" : "danger"}
      icon={status === "ditutup" ? Check : X}
    >
      {status === "ditutup" ? "Ditutup" : "Dibatalkan"}
    </Badge>
  );
}

export function Figure({
  value,
  unit,
}: {
  value: string | null;
  unit: string;
}) {
  return value === null ? (
    <span className="figure figure-empty">Belum dicatat</span>
  ) : (
    <span className="figure">
      {quantity(value)} <small>{unit}</small>
    </span>
  );
}

export function LoadingSkeleton() {
  return (
    <div className="loading" role="status">
      <LoaderCircle aria-hidden="true" className="spin" size={20} /> Memuat
      catatan…
    </div>
  );
}

export function ErrorState({
  problem,
  retry,
}: {
  problem: ApiProblem;
  retry: () => void;
}) {
  return (
    <div className="feedback feedback-error" role="alert">
      <TriangleAlert size={21} aria-hidden="true" />
      <div>
        <h2>Catatan belum dapat dimuat</h2>
        <p>{problem.message}</p>
        <button
          type="button"
          className="button button-secondary"
          onClick={retry}
        >
          Coba lagi
        </button>
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="feedback">
      <span className="icon-tile">
        <ClipboardList size={21} aria-hidden="true" />
      </span>
      <div>
        <h3>{title}</h3>
        <p>{description}</p>
        {action}
      </div>
    </div>
  );
}

export function ResourceState<T>({
  resource,
  children,
}: {
  resource: { data?: T; problem?: ApiProblem; retry: () => void };
  children: (value: T) => ReactNode;
}) {
  if (resource.problem)
    return <ErrorState problem={resource.problem} retry={resource.retry} />;
  if (resource.data === undefined) return <LoadingSkeleton />;
  return children(resource.data);
}

export function Tip({ children }: { children: ReactNode }) {
  return (
    <div className="tip">
      <Info size={18} aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}

export function Metric({
  icon: Icon,
  label,
  children,
  variant = "plain",
}: {
  icon: LucideIcon;
  label: string;
  children: ReactNode;
  variant?: "plain" | "target";
}) {
  return (
    <section className={`metric metric-${variant}`}>
      <h3>
        <Icon size={18} aria-hidden="true" />
        {label}
      </h3>
      {children}
    </section>
  );
}

export function Timeline({
  children,
  label,
}: {
  children: ReactNode;
  label: string;
}) {
  return (
    <ol className="timeline" aria-label={label}>
      {children}
    </ol>
  );
}

export function TimelineRow({
  title,
  meta,
  children,
  action,
  icon: Icon,
  tone = "neutral",
}: {
  title: string;
  meta: string;
  children?: ReactNode;
  action?: ReactNode;
  icon: LucideIcon;
  tone?: "neutral" | "success" | "warning" | "info";
}) {
  return (
    <li className="timeline-row">
      <span className={`timeline-icon badge-${tone}`}>
        <Icon size={17} aria-hidden="true" />
      </span>
      <div className="timeline-content">
        <div className="timeline-heading">
          <h3>{title}</h3>
          <small>{meta}</small>
        </div>
        {children}
        {action}
      </div>
    </li>
  );
}

export function Chevron() {
  return <ArrowRight size={19} className="row-arrow" aria-hidden="true" />;
}
