import {
  ArrowUpRight,
  ClipboardList,
  Recycle,
  Sprout,
  Wheat,
} from "lucide-react";
import { Link } from "react-router-dom";
import { Metric, statusLabels } from "../../components/ui";
import { day, quantity } from "../../format";
import type { ResidueStatus } from "../../types";
import { recordUrl } from "./model";
import type { ManagerData } from "./model";

const residueStatuses: ResidueStatus[] = [
  "perlu_tindak_lanjut",
  "direncanakan",
  "sebagian",
  "selesai",
];

export function OverviewVisuals({
  data,
  params,
}: {
  data: ManagerData;
  params: URLSearchParams;
}) {
  const context = data.konteks[0];
  const farmers = new Set(data.konteks.map((item) => item.petani.id)).size;
  return (
    <div
      className={
        context ? "manager-bento" : "manager-bento manager-bento-no-field"
      }
    >
      <section
        className="manager-metrics manager-overview-metrics"
        aria-label="Catatan kelompok"
      >
        <Metric icon={Sprout} label="Konteks tanam">
          <span className="figure">{data.konteks.length}</span>
          <span className="kpi-pill">{farmers} petani</span>
        </Metric>
        <Metric icon={ClipboardList} label="Rencana aktif">
          <span className="figure">
            {data.rencana.filter((plan) => plan.status === "aktif").length}
          </span>
          <span className="kpi-pill">dari {data.rencana.length} rencana</span>
        </Metric>
        <Metric icon={Wheat} label="Catatan hasil panen">
          <span className="figure">
            {data.rencana.reduce(
              (count, plan) => count + plan.jumlah_realisasi,
              0,
            )}
          </span>
          <span className="kpi-pill">
            dari {data.rencana.filter((plan) => plan.jumlah_realisasi).length}{" "}
            rencana
          </span>
        </Metric>
        <Metric icon={Recycle} label="Residu belum selesai">
          <span className="figure">
            {data.residu.filter((item) => item.status !== "selesai").length}
          </span>
          <span className="kpi-pill">dari {data.residu.length} catatan</span>
        </Metric>
      </section>
      {context && (
        <section className="manager-field" aria-label="Sorotan konteks tanam">
          <div className="manager-field-content">
            <span className="manager-field-label">
              <Sprout size={16} aria-hidden="true" /> Konteks tanam
            </span>
            <div className="manager-field-heading">
              <div>
                <h2>{context.komoditas}</h2>
                <p>
                  {context.lahan} · {context.petani.nama}
                </p>
              </div>
              <Link
                className="manager-field-link"
                to={recordUrl("konteks", context.id_tanam, params)}
              >
                Lihat lahan <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

export function OverviewCharts({
  data,
  params,
}: {
  data: ManagerData;
  params: URLSearchParams;
}) {
  const contextById = new Map(
    data.konteks.map((item) => [item.id_tanam, item]),
  );
  const plans = data.rencana
    .filter((plan) => plan.jumlah_realisasi > 0)
    .sort((a, b) =>
      b.target_berlaku.tanggal.localeCompare(a.target_berlaku.tanggal),
    )
    .slice(0, 3);
  const total = data.residu.length;
  const counts = residueStatuses.map((status) => ({
    status,
    count: data.residu.filter((item) => item.status === status).length,
  }));
  let accumulated = 0;
  const segments = counts.flatMap(({ status, count }) => {
    if (!count) return [];
    const start = accumulated;
    accumulated += (count / total) * 100;
    return [`var(--chart-${status}) ${start}% ${accumulated}%`];
  });

  return (
    <div className="manager-chart-grid">
      <section className="surface manager-chart">
        <div className="manager-chart-head">
          <h2>Target dan hasil panen</h2>
          <ul className="chart-key" aria-label="Keterangan grafik">
            <li>
              <span className="key-actual" aria-hidden="true" /> Hasil tercatat
            </li>
            <li>
              <span className="key-target" aria-hidden="true" /> Target berlaku
            </li>
          </ul>
        </div>
        {plans.length ? (
          <ul className="manager-comparison">
            {plans.map((plan) => {
              const context = contextById.get(plan.id_tanam);
              const target = Number(plan.target_berlaku.jumlah);
              const actual = Number(plan.total_realisasi);
              const max = Math.max(target, actual, 1);
              return (
                <li key={plan.id_rencana}>
                  <Link
                    className="manager-chart-link"
                    to={recordUrl("panen", plan.id_rencana, params)}
                  >
                    <span>
                      {context
                        ? `${context.komoditas} · ${context.lahan}`
                        : "Rencana panen"}
                    </span>
                    <small>{day(plan.target_berlaku.tanggal)}</small>
                  </Link>
                  <div className="comparison-track" aria-hidden="true">
                    <span style={{ width: `${(actual / max) * 100}%` }} />
                    <span
                      className="comparison-target"
                      style={{ insetInlineStart: `${(target / max) * 100}%` }}
                    />
                  </div>
                  <div className="comparison-label">
                    <span>
                      Hasil{" "}
                      <strong>
                        {quantity(plan.total_realisasi, plan.satuan.kode)}
                      </strong>
                    </span>
                    <span>
                      Target{" "}
                      <strong>
                        {quantity(plan.target_berlaku.jumlah, plan.satuan.kode)}
                      </strong>
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="muted manager-chart-empty">
            Belum ada catatan panen untuk filter ini.
          </p>
        )}
      </section>
      <section className="surface manager-chart">
        <h2>Status residu</h2>
        {total ? (
          <div className="residue-chart-content">
            <div
              className="residue-donut"
              aria-hidden="true"
              style={{
                backgroundImage: `conic-gradient(${segments.join(", ")})`,
              }}
            >
              <span>{total}</span>
            </div>
            <ul
              className="residue-chart-legend"
              aria-label={`${total} catatan residu`}
            >
              {counts.map(({ status, count }) => (
                <li key={status}>
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: `var(--chart-${status})` }}
                  />
                  <span>{statusLabels[status]}</span>
                  <strong>{count}</strong>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="muted manager-chart-empty">
            Belum ada catatan residu untuk filter ini.
          </p>
        )}
      </section>
    </div>
  );
}
