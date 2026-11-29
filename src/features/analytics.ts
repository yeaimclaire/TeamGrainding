import { api } from "../api";
import type { Plan } from "../types";

const methods: Record<string, string> = {
  baseline_b0: "Perbandingan catatan sebelumnya",
  baseline_b1: "Perkiraan dari catatan budidaya",
  model: "Model perkiraan panen",
};
const riskLabels: Record<
  string,
  { title: string; tone: "success" | "warning" | "danger" }
> = {
  dalam_rentang_target: { title: "Perkiraan mencapai target", tone: "success" },
  perlu_ditinjau: { title: "Perlu ditinjau", tone: "warning" },
  tinggi: { title: "Risiko tinggi", tone: "danger" },
};

type Info = { text: string; source: string; validator?: string };
export type Analytics = {
  status: "available" | "insufficient_data" | "error" | "out_of_scope";
  reference?: { id: number; proof: string };
  estimate?: {
    value: string;
    range?: [string, string];
    method: string;
    version: string;
    calculated: string;
    stale: boolean;
  };
  risk?: {
    title: string;
    tone: "success" | "warning" | "danger";
    basis: string;
  };
  checks: Info[];
  advice: Info[];
};

const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const text = (value: unknown): value is string =>
  typeof value === "string" && Boolean(value.trim());
const decimal = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9]{1,10}(?:\.[0-9]{1,2})?$/.test(value);
const recordList = (value: unknown) =>
  Array.isArray(value) ? value.map(object) : [];

export function normalizeAnalytics(
  result: unknown,
  plan: Pick<Plan, "id_rencana" | "id_revisi" | "satuan">,
): Analytics {
  const fallback = { status: "error", checks: [], advice: [] } as const;
  const payload = object(result);
  const forecast = object(payload.perkiraan);
  if (payload.rencana_id !== plan.id_rencana)
    return { ...fallback, checks: [], advice: [] };

  const checks = recordList(payload.informasi_pemeriksaan).flatMap((item) =>
    text(item.teks) && text(item.sumber_id) && text(item.aturan_id)
      ? [{ text: item.teks, source: item.sumber_id }]
      : [],
  );
  const advice = recordList(payload.saran_tindakan).flatMap((item) =>
    text(item.teks) &&
    text(item.sumber) &&
    text(item.validator) &&
    text(item.kb_id)
      ? [{ text: item.teks, source: item.sumber, validator: item.validator }]
      : [],
  );
  const content = { checks, advice };
  if (
    forecast.status === "insufficient_data" ||
    forecast.status === "out_of_scope"
  )
    return { status: forecast.status, ...content };
  if (forecast.status !== "available") return { status: "error", ...content };

  const unit = object(forecast.satuan);
  const method =
    typeof forecast.metode === "string" &&
    Object.hasOwn(methods, forecast.metode)
      ? methods[forecast.metode]
      : null;
  if (unit.id !== plan.satuan.id || unit.kode !== plan.satuan.kode) {
    console.warn("Satuan perkiraan berbeda dari satuan rencana.");
    return { status: "error", ...content };
  }
  if (
    !decimal(forecast.estimasi) ||
    !method ||
    !text(forecast.versi) ||
    !text(forecast.dihitung_at) ||
    !Number.isFinite(Date.parse(forecast.dihitung_at))
  )
    return { status: "error", ...content };
  const { bawah: low, atas: high } = object(forecast.rentang);
  const range: [string, string] | undefined =
    decimal(low) &&
    decimal(high) &&
    Number(low) <= Number(forecast.estimasi) &&
    Number(forecast.estimasi) <= Number(high)
      ? [low, high]
      : undefined;
  const stale = payload.revisi_id !== plan.id_revisi;
  const forecastId = forecast.id_perkiraan;
  const proof = payload.referensi_tinjauan;
  const risk = object(payload.risiko);
  const label =
    typeof risk.level === "string" && Object.hasOwn(riskLabels, risk.level)
      ? riskLabels[risk.level]
      : null;
  return {
    status: "available",
    ...content,
    ...(!stale &&
      typeof forecastId === "number" &&
      Number.isSafeInteger(forecastId) &&
      forecastId > 0 &&
      typeof proof === "string" &&
      /^[a-f0-9]{64}$/.test(proof) && {
        reference: { id: forecastId, proof },
      }),
    estimate: {
      value: forecast.estimasi,
      range,
      method,
      version: forecast.versi,
      calculated: forecast.dihitung_at,
      stale,
    },
    risk:
      !stale && risk.status === "available" && label && text(risk.dasar)
        ? { ...label, basis: risk.dasar }
        : undefined,
  };
}

export async function harvestAnalytics(
  plan: Plan,
  signal: AbortSignal,
  path = `/rencana-panen/${plan.id_rencana}/analitik`,
): Promise<Analytics> {
  try {
    return normalizeAnalytics(
      await api<unknown>(path, {
        signal,
        timeout: 5000,
      }),
      plan,
    );
  } catch (error) {
    if (signal.aborted) throw error;
    return { status: "error", checks: [], advice: [] };
  }
}

export const estimateCopy = {
  insufficient_data:
    "Perkiraan panen belum tersedia karena data belum mencukupi.",
  error:
    "Perkiraan panen belum tersedia saat ini. Anda tetap dapat meninjau dan mencatat.",
  out_of_scope: "Perkiraan panen belum didukung untuk rencana ini.",
};
