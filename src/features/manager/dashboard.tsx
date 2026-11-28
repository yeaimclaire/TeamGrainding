import { ArrowDownToLine, ArrowUpRight, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  EmptyState,
  PageTitle,
  PlanStatus,
  ResidueStatusIndicator,
  SectionTitle,
  originLabels,
  statusLabels,
} from "../../components/ui";
import { day, difference, quantity } from "../../format";
import { useResource } from "../../state";
import type { Plan, Residue } from "../../types";
import { ManagerResource } from "./layout";
import { OverviewCharts, OverviewVisuals } from "./overview";
import {
  currentSection,
  dashboardUrl,
  exportReport,
  filterRecords,
  loadOverview,
  recordUrl,
} from "./model";
import type { Cultivation, ManagerData, Section } from "./model";

function tableContext(context?: Cultivation) {
  return context ? (
    <>
      <strong>
        {context.komoditas} · {context.lahan}
      </strong>
      <small>{context.petani.nama}</small>
    </>
  ) : (
    "—"
  );
}

export function DashboardTable({
  title,
  columns,
  children,
  controls,
}: {
  title: string;
  columns: string[];
  children: ReactNode;
  controls?: ReactNode;
}) {
  return (
    <section className="surface manager-table-panel">
      <div className="manager-panel-head">
        <h2>{title}</h2>
        {controls}
      </div>
      <div
        className="manager-table-scroll"
        tabIndex={0}
        role="region"
        aria-label={title}
      >
        <table className="manager-table">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column} scope="col">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </div>
    </section>
  );
}

function Drilldown({ to, name }: { to: string; name: string }) {
  return (
    <Link className="manager-row-link" to={to} aria-label={`Detail ${name}`}>
      Detail <ArrowUpRight size={15} aria-hidden="true" />
    </Link>
  );
}

export function PlanTable({
  plans,
  contexts,
  params,
  controls,
}: {
  plans: Plan[];
  contexts: Cultivation[];
  params: URLSearchParams;
  controls?: ReactNode;
}) {
  if (!plans.length)
    return (
      <EmptyState
        title="Belum ada rencana panen"
        description="Rencana yang cocok dengan filter akan tampil di sini."
      />
    );
  const contextById = new Map(contexts.map((item) => [item.id_tanam, item]));
  return (
    <DashboardTable
      title="Rencana dan hasil panen"
      columns={[
        "Konteks tanam",
        "Tanggal target",
        "Target awal",
        "Target berlaku",
        "Hasil tercatat",
        "Selisih",
        "Status",
        "Tindakan",
      ]}
      controls={controls}
    >
      {plans.map((plan) => {
        const unit = plan.satuan.kode;
        const gap = difference(
          plan.total_realisasi,
          plan.target_berlaku.jumlah,
        );
        return (
          <tr key={plan.id_rencana}>
            <td>{tableContext(contextById.get(plan.id_tanam))}</td>
            <td>{day(plan.target_berlaku.tanggal)}</td>
            <td>{quantity(plan.target_awal.jumlah, unit)}</td>
            <td>{quantity(plan.target_berlaku.jumlah, unit)}</td>
            <td>
              <strong>{quantity(plan.total_realisasi, unit)}</strong>
            </td>
            <td>
              {gap > 0 ? "+" : ""}
              {quantity(String(gap), unit)}
            </td>
            <td>
              <PlanStatus status={plan.status} />
            </td>
            <td>
              <Drilldown
                to={recordUrl("panen", plan.id_rencana, params)}
                name={`panen ${day(plan.target_berlaku.tanggal)}`}
              />
            </td>
          </tr>
        );
      })}
    </DashboardTable>
  );
}

export function ResidueTable({
  residues,
  contexts,
  params,
  controls,
}: {
  residues: Residue[];
  contexts: Cultivation[];
  params: URLSearchParams;
  controls?: ReactNode;
}) {
  if (!residues.length)
    return (
      <EmptyState
        title="Belum ada residu yang cocok"
        description="Ubah filter atau cek kembali setelah ada catatan baru."
      />
    );
  const contextById = new Map(contexts.map((item) => [item.id_tanam, item]));
  return (
    <DashboardTable
      title="Catatan residu"
      columns={[
        "Bahan dan asal",
        "Konteks tanam",
        "Tanggal catat",
        "Perkiraan",
        "Ditangani",
        "Status",
        "Tindakan",
      ]}
      controls={controls}
    >
      {residues.map((item) => (
        <tr key={item.id_residu}>
          <td>
            <strong>{item.jenis_bahan}</strong>
            <small>{originLabels[item.asal]}</small>
          </td>
          <td>{tableContext(contextById.get(item.id_tanam))}</td>
          <td>{day(item.tanggal_pencatatan)}</td>
          <td>
            {item.jumlah_perkiraan
              ? quantity(item.jumlah_perkiraan, item.satuan.kode)
              : "—"}
          </td>
          <td>{quantity(item.total_ditangani, item.satuan.kode)}</td>
          <td>
            <ResidueStatusIndicator status={item.status} />
          </td>
          <td>
            <Drilldown
              to={recordUrl("residu", item.id_residu, params)}
              name={item.jenis_bahan}
            />
          </td>
        </tr>
      ))}
    </DashboardTable>
  );
}

function ContextTable({
  contexts,
  data,
  params,
  controls,
}: {
  contexts: Cultivation[];
  data: ManagerData;
  params: URLSearchParams;
  controls?: ReactNode;
}) {
  if (!contexts.length)
    return (
      <EmptyState
        title="Belum ada konteks tanam"
        description="Konteks kelompok yang cocok dengan filter akan tampil di sini."
      />
    );
  return (
    <DashboardTable
      title="Daftar konteks tanam"
      columns={[
        "Lahan dan komoditas",
        "Tanggal tanam",
        "Rencana panen",
        "Residu belum selesai",
        "Tindakan",
      ]}
      controls={controls}
    >
      {contexts.map((item) => (
        <tr key={item.id_tanam}>
          <td>{tableContext(item)}</td>
          <td>{day(item.tanggal_tanam)}</td>
          <td>
            {
              data.rencana.filter((plan) => plan.id_tanam === item.id_tanam)
                .length
            }
          </td>
          <td>
            {
              data.residu.filter(
                (residue) =>
                  residue.id_tanam === item.id_tanam &&
                  residue.status !== "selesai",
              ).length
            }
          </td>
          <td>
            <Drilldown
              to={recordUrl("konteks", item.id_tanam, params)}
              name={`${item.komoditas} ${item.lahan}`}
            />
          </td>
        </tr>
      ))}
    </DashboardTable>
  );
}

const monthName = new Intl.DateTimeFormat("id-ID", {
  month: "long",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});
const titles: Record<Section, { title: string; description: string }> = {
  ringkasan: {
    title: "Ringkasan kelompok",
    description:
      "Pantau kegiatan budidaya, hasil panen, dan residu di lahan kelompok.",
  },
  konteks: {
    title: "Konteks tanam",
    description: "Telusuri kegiatan berdasarkan petani, lahan, dan komoditas.",
  },
  panen: {
    title: "Pemantauan panen",
    description:
      "Bandingkan target dan hasil tercatat untuk setiap rencana panen.",
  },
  residu: {
    title: "Pemantauan residu",
    description: "Pantau jumlah perkiraan dan perkembangan penanganan.",
  },
};

function download(section: Section, data: ManagerData) {
  const contexts = new Map(data.konteks.map((item) => [item.id_tanam, item]));
  const rowContext = (id: number) => {
    const item = contexts.get(id);
    return [item?.komoditas ?? "", item?.lahan ?? "", item?.petani.nama ?? ""];
  };
  if (section === "residu") {
    exportReport(
      [
        "Komoditas",
        "Lahan",
        "Petani",
        "Bahan",
        "Tanggal catat",
        "Asal",
        "Perkiraan",
        "Ditangani",
        "Satuan",
        "Status",
      ],
      data.residu.map((item) => [
        ...rowContext(item.id_tanam),
        item.jenis_bahan,
        item.tanggal_pencatatan,
        originLabels[item.asal],
        item.jumlah_perkiraan ?? "",
        item.total_ditangani,
        item.satuan.kode,
        statusLabels[item.status],
      ]),
      "grainding-residu",
    );
    return;
  }
  exportReport(
    [
      "Komoditas",
      "Lahan",
      "Petani",
      "Tanggal target",
      "Target awal",
      "Target berlaku",
      "Hasil tercatat",
      "Selisih hasil terhadap target",
      "Satuan",
      "Status",
    ],
    data.rencana.map((plan) => [
      ...rowContext(plan.id_tanam),
      plan.target_berlaku.tanggal,
      plan.target_awal.jumlah,
      plan.target_berlaku.jumlah,
      plan.total_realisasi,
      difference(plan.total_realisasi, plan.target_berlaku.jumlah),
      plan.satuan.kode,
      plan.status,
    ]),
    "grainding-panen",
  );
}

function DashboardContent({
  data,
  reload,
}: {
  data: ManagerData;
  reload: () => void;
}) {
  const [params, setParams] = useSearchParams();
  const section = currentSection(params);
  const { title, description } = titles[section];
  const commodities = [
    ...new Set(data.konteks.map((item) => item.komoditas)),
  ].sort((a, b) => a.localeCompare(b, "id"));
  const months = [
    ...new Set([
      ...data.rencana.map((item) => item.target_berlaku.tanggal.slice(0, 7)),
      ...data.residu.map((item) => item.tanggal_pencatatan.slice(0, 7)),
    ]),
  ]
    .sort()
    .reverse();
  const commodity = params.get("komoditas") ?? "";
  const month = params.get("bulan") ?? "";
  const rawStatus = params.get("status") ?? "";
  const status = Object.hasOwn(statusLabels, rawStatus) ? rawStatus : "";
  const filtered = filterRecords(data, commodity, month);
  const openResidues = filtered.residu.filter(
    (item) => item.status !== "selesai",
  );
  const residueRows = filtered.residu.filter(
    (item) => !status || status === item.status,
  );
  const pageSize = 10;
  const rowCount = {
    ringkasan: filtered.rencana.length,
    konteks: filtered.konteks.length,
    panen: filtered.rencana.length,
    residu: residueRows.length,
  }[section];
  const pages = Math.max(1, Math.ceil(rowCount / pageSize));
  const rawPage = params.get("halaman") ?? "";
  const page = /^\d+$/.test(rawPage)
    ? Math.min(pages, Math.max(1, Number(rawPage)))
    : 1;
  const start = (page - 1) * pageSize;
  const end = start + pageSize;

  function apply(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== "halaman") next.delete("halaman");
    setParams(next);
  }

  const pagination = pages > 1 && (
    <div className="manager-pagination">
      <span>
        Halaman {page} dari {pages}
      </span>
      <button
        type="button"
        className="button button-secondary"
        disabled={page === 1}
        onClick={() => apply("halaman", String(page - 1))}
      >
        Sebelumnya
      </button>
      <button
        type="button"
        className="button button-secondary"
        disabled={page === pages}
        onClick={() => apply("halaman", String(page + 1))}
      >
        Berikutnya
      </button>
    </div>
  );
  const canExport =
    section === "residu"
      ? residueRows.length > 0
      : section !== "konteks" && filtered.rencana.length > 0;

  return (
    <>
      <PageTitle
        title={title}
        description={description}
        actions={
          <>
            <button
              type="button"
              className="button button-secondary"
              onClick={reload}
            >
              <RefreshCw size={17} aria-hidden="true" /> Muat ulang data
            </button>
            {canExport && (
              <button
                type="button"
                className="button button-primary"
                onClick={() =>
                  download(section, { ...filtered, residu: residueRows })
                }
              >
                <ArrowDownToLine size={18} aria-hidden="true" />
                {section === "ringkasan" ? "Unduh CSV panen" : "Unduh CSV"}
              </button>
            )}
          </>
        }
      />
      <div className="manager-filters">
        <div>
          <label htmlFor="manager-crop">Komoditas</label>
          <select
            id="manager-crop"
            value={commodity}
            onChange={(event) => apply("komoditas", event.target.value)}
          >
            <option value="">Semua komoditas</option>
            {commodity && !commodities.includes(commodity) && (
              <option value={commodity}>{commodity}</option>
            )}
            {commodities.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="manager-month">Bulan catatan</label>
          <select
            id="manager-month"
            value={month}
            onChange={(event) => apply("bulan", event.target.value)}
          >
            <option value="">Semua bulan</option>
            {month && !months.includes(month) && (
              <option value={month}>{month}</option>
            )}
            {months.map((item) => (
              <option key={item} value={item}>
                {monthName.format(new Date(item + "-01T00:00:00+07:00"))}
              </option>
            ))}
          </select>
        </div>
        {section === "residu" && (
          <div>
            <label htmlFor="manager-status">Status penanganan</label>
            <select
              id="manager-status"
              value={status}
              onChange={(event) => apply("status", event.target.value)}
            >
              <option value="">Semua status</option>
              {Object.entries(statusLabels).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
      {section === "ringkasan" && (
        <>
          <OverviewVisuals data={filtered} params={params} />
          <OverviewCharts data={filtered} params={params} />
          <div className="manager-tables">
            <PlanTable
              plans={filtered.rencana.slice(0, 5)}
              contexts={filtered.konteks}
              params={params}
              controls={
                <Link
                  className="text-action"
                  to={dashboardUrl(params, "panen")}
                >
                  Lihat semua panen{" "}
                  <ArrowUpRight size={15} aria-hidden="true" />
                </Link>
              }
            />
            <section className="manager-followups">
              <SectionTitle
                title="Residu perlu perhatian"
                action={
                  <Link
                    className="text-action"
                    to={dashboardUrl(params, "residu")}
                  >
                    Lihat semua residu{" "}
                    <ArrowUpRight size={15} aria-hidden="true" />
                  </Link>
                }
              />
              {openResidues.length ? (
                <div className="manager-residue-cards">
                  {openResidues.slice(0, 4).map((item) => (
                    <Link
                      key={item.id_residu}
                      className="surface manager-residue-card"
                      to={recordUrl("residu", item.id_residu, params)}
                    >
                      <span>
                        <strong>{item.jenis_bahan}</strong>
                        <small>{day(item.tanggal_pencatatan)}</small>
                      </span>
                      <ResidueStatusIndicator status={item.status} />
                      <ArrowUpRight size={18} aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              ) : (
                <EmptyState
                  title="Belum ada residu terbuka"
                  description="Residu yang perlu tindak lanjut akan tampil di sini."
                />
              )}
            </section>
          </div>
        </>
      )}
      {section === "konteks" && (
        <ContextTable
          contexts={filtered.konteks.slice(start, end)}
          data={filtered}
          params={params}
          controls={pagination}
        />
      )}
      {section === "panen" && (
        <PlanTable
          plans={filtered.rencana.slice(start, end)}
          contexts={filtered.konteks}
          params={params}
          controls={pagination}
        />
      )}
      {section === "residu" && (
        <ResidueTable
          residues={residueRows.slice(start, end)}
          contexts={filtered.konteks}
          params={params}
          controls={pagination}
        />
      )}
    </>
  );
}

export function ManagerDashboard() {
  const resource = useResource("manager-overview", loadOverview);
  return (
    <ManagerResource resource={resource}>
      {(data) => <DashboardContent data={data} reload={resource.retry} />}
    </ManagerResource>
  );
}
