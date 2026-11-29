import { api, ApiProblem } from "../../api";
import type {
  Context,
  Observation,
  Person,
  Plan,
  PlanEvent,
  Residue,
  ResidueDetail,
} from "../../types";

export type Cultivation = Pick<
  Context,
  "id_tanam" | "lahan" | "komoditas" | "tanggal_tanam" | "petani"
>;
export type ManagerData = {
  konteks: Cultivation[];
  rencana: Plan[];
  residu: Residue[];
};
export type CultivationDetails = {
  konteks: Cultivation;
  rencana: Plan[];
  residu: Residue[];
  pengamatan: Observation[];
};
export type PlanDetails = {
  konteks: Cultivation;
  rencana: Plan;
  linimasa: PlanEvent[];
  izin_tinjauan: string[];
};
export type ResidueDetails = { konteks: Cultivation; residu: ResidueDetail };

export const sections = {
  ringkasan: "Ringkasan",
  konteks: "Konteks tanam",
  panen: "Panen",
  residu: "Residu",
} as const;
export type Section = keyof typeof sections;

export const loadOverview = (signal: AbortSignal) =>
  api<ManagerData>("/pengelola/ringkasan", { signal });

export async function loadManager(signal: AbortSignal) {
  try {
    return await api<Person>("/pengelola/sesi", { signal });
  } catch (error) {
    if (error instanceof ApiProblem && error.status === 401) return null;
    throw error;
  }
}

export function currentSection(params: URLSearchParams): Section {
  const key = params.get("bagian");
  return key && Object.hasOwn(sections, key) ? (key as Section) : "ringkasan";
}

export function dashboardUrl(params: URLSearchParams, section?: Section) {
  const next = new URLSearchParams(params);
  next.delete("aksi");
  if (section) {
    next.delete("halaman");
    if (section === "ringkasan") next.delete("bagian");
    else next.set("bagian", section);
  }
  return next.size ? `/pengelola?${next}` : "/pengelola";
}

export function recordUrl(
  kind: Exclude<Section, "ringkasan">,
  id: number,
  params: URLSearchParams,
) {
  const query = params.size ? "?" + params.toString() : "";
  return `/pengelola/${kind}/${id}${query}`;
}

export function filterRecords(
  data: ManagerData,
  commodity: string,
  month: string,
): ManagerData {
  const contexts = data.konteks.filter(
    (item) => !commodity || item.komoditas === commodity,
  );
  const ids = new Set(contexts.map((item) => item.id_tanam));
  const plans = data.rencana.filter(
    (item) =>
      ids.has(item.id_tanam) && item.target_berlaku.tanggal.startsWith(month),
  );
  const residues = data.residu.filter(
    (item) =>
      ids.has(item.id_tanam) && item.tanggal_pencatatan.startsWith(month),
  );
  const activeIds = new Set(
    [...plans, ...residues].map((item) => item.id_tanam),
  );
  return {
    konteks: month
      ? contexts.filter((item) => activeIds.has(item.id_tanam))
      : contexts,
    rencana: plans,
    residu: residues,
  };
}

export function exportReport(
  heading: string[],
  rows: (string | number)[][],
  name: string,
) {
  const csv = [heading, ...rows]
    .map((row) =>
      row
        .map((value) => {
          const cell = String(value);
          const safe =
            typeof value === "string" && /^[\s\uFEFF]*[=+\-@]/.test(cell)
              ? "'" + cell
              : cell;
          return '"' + safe.replaceAll('"', '""') + '"';
        })
        .join(","),
    )
    .join("\r\n");
  const url = URL.createObjectURL(
    new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name + ".csv";
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
