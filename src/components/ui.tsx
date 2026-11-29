import {
  ArrowLeft,
  ArrowRight,
  ClipboardList,
  Info,
  TriangleAlert,
  UserRound,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useId, useRef } from "react";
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
  eyebrow,
}: {
  title: string;
  description?: ReactNode;
  back?: { to: string; label: string };
  actions?: ReactNode;
  eyebrow?: ReactNode;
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
          <ArrowLeft size={18} aria-hidden="true" />
          {back.label}
        </Link>
      )}
      <div className="heading-row">
        <div className="heading-text">
          {eyebrow && <p className="eyebrow">{eyebrow}</p>}
          <h1 ref={heading} tabIndex={-1}>
            {title}
          </h1>
          {description && <p className="heading-description">{description}</p>}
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

export type Tone =
  "neutral" | "success" | "warning" | "info" | "partial" | "danger";

export function Badge({
  children,
  icon: Icon,
  tone = "neutral",
  dot = false,
}: {
  children: ReactNode;
  icon?: LucideIcon;
  tone?: Tone;
  dot?: boolean;
}) {
  return (
    <span className={`badge badge-${tone}`}>
      {Icon && <Icon size={14} aria-hidden="true" />}
      {!Icon && dot && <span className="badge-dot" aria-hidden="true" />}
      {children}
    </span>
  );
}

export const residueTones: Record<ResidueStatus, Tone> = {
  perlu_tindak_lanjut: "warning",
  direncanakan: "info",
  sebagian: "partial",
  selesai: "success",
};

export function ResidueStatusIndicator({ status }: { status: ResidueStatus }) {
  return (
    <Badge tone={residueTones[status]} dot>
      {statusLabels[status]}
    </Badge>
  );
}

export const planLabels = {
  aktif: "Aktif",
  ditutup: "Ditutup",
  dibatalkan: "Dibatalkan",
} as const;
export const planTones: Record<keyof typeof planLabels, Tone> = {
  aktif: "success",
  ditutup: "neutral",
  dibatalkan: "danger",
};

export function PlanStatus({ status }: { status: keyof typeof planLabels }) {
  return (
    <Badge tone={planTones[status]} dot>
      {planLabels[status]}
    </Badge>
  );
}

export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string; tone?: Tone }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <div className="segmented-field">
      <span className="segmented-label" id={id}>
        {label}
      </span>
      <div className="segmented" role="group" aria-labelledby={id}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            className={`segment${option.tone ? ` segment-${option.tone}` : ""}`}
            aria-pressed={option.value === value}
            onClick={() => onChange(option.value)}
          >
            {option.tone && <span className="badge-dot" aria-hidden="true" />}
            {option.label}
          </button>
        ))}
      </div>
    </div>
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
      <span className="skeleton skeleton-title" aria-hidden="true" />
      <span className="skeleton skeleton-card" aria-hidden="true" />
      <span className="skeleton skeleton-card" aria-hidden="true" />
      <span className="loading-text">Memuat catatan…</span>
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
      <span className="icon-tile icon-tile-danger">
        <TriangleAlert size={20} aria-hidden="true" />
      </span>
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
  icon: Icon = ClipboardList,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <div className="feedback feedback-empty">
      <span className="icon-tile">
        <Icon size={20} aria-hidden="true" />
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
  variant?: "plain" | "target" | "actual" | "estimate";
}) {
  return (
    <section className={`metric metric-${variant}`}>
      <h3>
        <span className="metric-icon">
          <Icon size={17} aria-hidden="true" />
        </span>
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
  when,
  actor,
  children,
  action,
  icon: Icon,
  tone = "neutral",
}: {
  title: string;
  when: string;
  actor?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  icon: LucideIcon;
  tone?: Tone;
}) {
  return (
    <li className="timeline-row">
      <span className={`timeline-icon badge-${tone}`}>
        <Icon size={16} aria-hidden="true" />
      </span>
      <div className="timeline-content">
        <div className="timeline-heading">
          <h3>{title}</h3>
          <small>{when}</small>
        </div>
        {actor && (
          <p className="timeline-actor">
            <UserRound size={15} aria-hidden="true" />
            <span>{actor}</span>
          </p>
        )}
        {children}
        {action}
      </div>
    </li>
  );
}

export function Chevron() {
  return <ArrowRight size={19} className="row-arrow" aria-hidden="true" />;
}
