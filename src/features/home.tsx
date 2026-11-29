import {
  ArrowUpRight,
  ClipboardList,
  Flag,
  Leaf,
  MapPin,
  Plus,
  Recycle,
  Scale,
  Sprout,
} from "lucide-react";
import { useCallback } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { collect, post } from "../api";
import { getContext, loadContexts } from "./cultivation";
import { ObservationSummary } from "../components/observation";
import { choices, notes, options, WorkForm } from "../components/form";
import {
  ActionLink,
  Chevron,
  EmptyState,
  Figure,
  Metric,
  PageTitle,
  PlanStatus,
  ResourceState,
  SectionTitle,
  spreadLabels,
} from "../components/ui";
import { day, routeId, today } from "../format";
import { useResource, useSession } from "../state";
import type { Context, Observation, Plan, Residue } from "../types";
import { HarvestPlanCard } from "./harvest";
import { ResidueCard } from "./residue";

const loadHome = async (signal: AbortSignal, selectedId: number | null) => {
  const contexts = await loadContexts(signal);
  const context =
    contexts.find((item) => item.id_tanam === selectedId) ?? contexts[0];
  const [plans, residues] = context
    ? await Promise.all([
        collect<Plan>(
          `/konteks-tanam/${context.id_tanam}/rencana-panen`,
          signal,
        ),
        collect<Residue>(`/konteks-tanam/${context.id_tanam}/residu`, signal),
      ])
    : [[], []];
  return { context, contexts, plans, residues };
};

export function CultivationContextCard({ context }: { context: Context }) {
  return (
    <Link
      className="list-card context-card"
      to={`/petani/konteks/${context.id_tanam}`}
    >
      <span className="icon-tile">
        <Sprout size={22} aria-hidden="true" />
      </span>
      <div>
        <h3>
          {context.komoditas} · {context.lahan}
        </h3>
        <p>Tanam {day(context.tanggal_tanam)}</p>
      </div>
      <span className="context-count">
        {context.ringkasan.rencana_aktif} rencana aktif
      </span>
      <Chevron />
    </Link>
  );
}

function HarvestSummary({ plan, context }: { plan: Plan; context: Context }) {
  const unit = plan.satuan.kode;
  const percentage = Math.round(
    (Number(plan.total_realisasi) / Number(plan.target_berlaku.jumlah)) * 100,
  );
  return (
    <section className="harvest-summary" aria-label="Ringkasan panen">
      <div className="section-heading">
        <div className="harvest-summary-title">
          <h2>Rencana panen</h2>
          <PlanStatus status={plan.status} />
        </div>
        <Link to={`/petani/panen/${plan.id_rencana}`} className="text-action">
          Lihat detail
          <span className="sr-only"> rencana panen {context.komoditas}</span>
          <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </div>
      <div className="figure-pair">
        <Metric label="Target panen" icon={Flag} variant="target">
          <Figure value={plan.target_berlaku.jumlah} unit={unit} />
          <p>{day(plan.target_berlaku.tanggal)}</p>
        </Metric>
        <Metric label="Hasil tercatat" icon={Scale} variant="actual">
          <Figure value={plan.total_realisasi} unit={unit} />
          <p>{plan.jumlah_realisasi} catatan panen</p>
        </Metric>
      </div>
      <div className="progress-block">
        <div className="progress-label">
          <span>Hasil tercatat dibanding target</span>
          <strong>{percentage.toLocaleString("id-ID")}%</strong>
        </div>
        <progress
          max={100}
          value={Math.min(100, percentage)}
          aria-label="Persentase hasil tercatat dibanding target panen"
        />
      </div>
    </section>
  );
}

export function Home() {
  const [query, setQuery] = useSearchParams();
  const selectedId = routeId(query.get("konteks") ?? undefined);
  const load = useCallback(
    (signal: AbortSignal) => loadHome(signal, selectedId),
    [selectedId],
  );
  const resource = useResource(`home-${selectedId}`, load);
  const { me } = useSession();
  return (
    <ResourceState resource={resource}>
      {({ context, contexts, plans, residues }) => {
        if (!context)
          return (
            <>
              <PageTitle title="Beranda" />
              <EmptyState
                title="Belum ada konteks tanam"
                description="Konteks tanam yang tersedia untuk akun Anda akan muncul di sini."
              />
            </>
          );
        const plan = plans.find((item) => item.status === "aktif") ?? plans[0];
        const openResidues = residues.filter(
          (item) => item.status !== "selesai",
        );
        return (
          <>
            <PageTitle
              title="Ringkasan budidaya"
              eyebrow={`Halo, ${me.nama}`}
            />
            {contexts.length > 1 && (
              <div className="filters">
                <label>
                  Konteks tanam
                  <select
                    value={context.id_tanam}
                    onChange={(event) =>
                      setQuery({ konteks: event.target.value })
                    }
                  >
                    {contexts.map((item) => (
                      <option key={item.id_tanam} value={item.id_tanam}>
                        {item.komoditas} · {item.lahan}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
            <div className="home-grid">
              <section className="overview">
                <Link
                  className="list-card overview-head"
                  to={`/petani/konteks/${context.id_tanam}`}
                >
                  <span className="icon-tile icon-tile-large">
                    <Sprout size={24} aria-hidden="true" />
                  </span>
                  <span className="overview-identity">
                    <h2>{context.komoditas}</h2>
                    <span className="overview-meta">
                      <MapPin size={14} aria-hidden="true" /> {context.lahan}{" "}
                      <span aria-hidden="true">·</span> Tanam{" "}
                      {day(context.tanggal_tanam)}
                    </span>
                  </span>
                  <Chevron />
                </Link>
                {plan ? (
                  <HarvestSummary plan={plan} context={context} />
                ) : (
                  <EmptyState
                    title="Belum ada rencana panen"
                    description="Tentukan tanggal dan jumlah target panen untuk konteks ini."
                    action={
                      <ActionLink to="/petani/panen" secondary>
                        Lihat Panen
                      </ActionLink>
                    }
                  />
                )}
              </section>
              <section className="quick-panel">
                <SectionTitle title="Pencatatan cepat" />
                <div className="quick-grid">
                  <Link
                    className="quick-link"
                    to={
                      plan?.status === "aktif" &&
                      me.izin.includes("create_harvest")
                        ? `/petani/panen/${plan.id_rencana}?aksi=hasil`
                        : "/petani/panen"
                    }
                  >
                    <span className="icon-tile">
                      <Scale size={20} aria-hidden="true" />
                    </span>
                    <span className="quick-label">
                      {plan?.status === "aktif" &&
                      me.izin.includes("create_harvest")
                        ? "Catat hasil panen"
                        : "Lihat rencana panen"}
                    </span>
                    <Chevron />
                  </Link>
                  <Link
                    className="quick-link"
                    to={`/petani/konteks/${context.id_tanam}${me.izin.includes("create_observation") ? "?aksi=pengamatan" : ""}`}
                  >
                    <span className="icon-tile">
                      <ClipboardList size={20} aria-hidden="true" />
                    </span>
                    <span className="quick-label">
                      {me.izin.includes("create_observation")
                        ? "Catat kondisi tanaman"
                        : "Lihat pengamatan tanaman"}
                    </span>
                    <Chevron />
                  </Link>
                  <Link
                    className="quick-link"
                    to={`/petani/residu?konteks=${context.id_tanam}${me.izin.includes("create_residue") ? "&aksi=baru" : ""}`}
                  >
                    <span className="icon-tile">
                      <Recycle size={20} aria-hidden="true" />
                    </span>
                    <span className="quick-label">
                      {me.izin.includes("create_residue")
                        ? "Catat residu"
                        : "Lihat residu"}
                    </span>
                    <Chevron />
                  </Link>
                </div>
              </section>
              <section className="home-residues">
                <SectionTitle
                  title="Residu perlu perhatian"
                  action={
                    <Link className="text-action" to="/petani/residu">
                      Lihat semua <ArrowUpRight size={16} aria-hidden="true" />
                    </Link>
                  }
                />
                {openResidues.length ? (
                  <div className="card-list">
                    {openResidues.slice(0, 3).map((item) => (
                      <ResidueCard key={item.id_residu} residue={item} />
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    title="Semua residu sudah ditangani"
                    description="Catatan yang masih memerlukan tindak lanjut akan muncul di sini."
                  />
                )}
              </section>
              <section className="surface side-panel latest-panel">
                <h2>Pengamatan terakhir</h2>
                {context.ringkasan.pengamatan_terakhir ? (
                  <ObservationSummary
                    observation={context.ringkasan.pengamatan_terakhir}
                  />
                ) : (
                  <p className="muted">Belum ada pengamatan.</p>
                )}
              </section>
            </div>
            {contexts.length > 1 && (
              <section className="block">
                <SectionTitle title="Konteks tanam lainnya" />
                <div className="card-list">
                  {contexts
                    .filter((item) => item.id_tanam !== context.id_tanam)
                    .map((item) => (
                      <CultivationContextCard
                        key={item.id_tanam}
                        context={item}
                      />
                    ))}
                </div>
              </section>
            )}
          </>
        );
      }}
    </ResourceState>
  );
}

export function ContextPage() {
  const id = routeId(useParams().contextId);
  const [query] = useSearchParams();
  const { me, master } = useSession();
  const load = useCallback(
    async (signal: AbortSignal) =>
      id
        ? Promise.all([
            getContext(id, signal),
            collect<Plan>(`/konteks-tanam/${id}/rencana-panen`, signal),
            collect<Observation>(`/konteks-tanam/${id}/pengamatan`, signal),
            collect<Residue>(`/konteks-tanam/${id}/residu`, signal),
          ])
        : null,
    [id],
  );
  const resource = useResource(`context-${id}`, load);
  const base = `/petani/konteks/${id}`;
  const canObserve = me.izin.includes("create_observation");
  return (
    <ResourceState resource={resource}>
      {(data) => {
        if (!data)
          return (
            <PageTitle
              title="Konteks tanam tidak ditemukan"
              back={{ to: "/petani", label: "Beranda" }}
            />
          );
        const [context, plans, observations, residues] = data;
        return (
          <>
            <PageTitle
              title={`${context.komoditas} · ${context.lahan}`}
              back={{ to: "/petani", label: "Beranda" }}
              description={`Ditanam ${day(context.tanggal_tanam, true)} · ${context.petani.nama}`}
              actions={
                canObserve && (
                  <ActionLink to={base + "?aksi=pengamatan"} icon={Leaf}>
                    Catat kondisi tanaman
                  </ActionLink>
                )
              }
            />
            <div className="detail-grid">
              <div className="stack">
                <section>
                  <SectionTitle
                    title="Rencana panen"
                    action={
                      me.izin.includes("create_plan") && (
                        <Link
                          className="text-action"
                          to={`/petani/panen?konteks=${id}&aksi=baru`}
                        >
                          <Plus size={18} aria-hidden="true" /> Buat rencana
                        </Link>
                      )
                    }
                  />
                  {plans.length ? (
                    <div className="card-list">
                      {plans.map((plan) => (
                        <HarvestPlanCard key={plan.id_rencana} plan={plan} />
                      ))}
                    </div>
                  ) : (
                    <EmptyState
                      title="Belum ada rencana"
                      description="Target panen untuk konteks ini akan tampil di sini."
                    />
                  )}
                </section>
                <section>
                  <SectionTitle
                    title="Residu"
                    action={
                      <Link
                        className="text-action"
                        to={`/petani/residu?konteks=${id}`}
                      >
                        Lihat residu{" "}
                        <ArrowUpRight size={16} aria-hidden="true" />
                      </Link>
                    }
                  />
                  {residues.length ? (
                    <div className="card-list">
                      {residues.map((item) => (
                        <ResidueCard key={item.id_residu} residue={item} />
                      ))}
                    </div>
                  ) : (
                    <EmptyState
                      title="Belum ada residu"
                      description="Catatan residu untuk konteks ini akan tampil di sini."
                    />
                  )}
                </section>
              </div>
              <section>
                <SectionTitle title="Pengamatan tanaman" />
                {observations.length ? (
                  <div className="surface observation-list">
                    {observations
                      .slice()
                      .sort(
                        (a, b) =>
                          b.tanggal_pengamatan.localeCompare(
                            a.tanggal_pengamatan,
                          ) || b.id_pengamatan - a.id_pengamatan,
                      )
                      .map((item) => (
                        <ObservationSummary
                          observation={item}
                          key={item.id_pengamatan}
                        />
                      ))}
                  </div>
                ) : (
                  <EmptyState
                    title="Belum ada pengamatan"
                    description="Catat kondisi yang Anda lihat di lahan."
                  />
                )}
              </section>
            </div>
            {query.get("aksi") === "pengamatan" && canObserve && (
              <WorkForm
                title="Catat kondisi tanaman"
                description={`${context.komoditas} · ${context.lahan}`}
                cancelTo={base}
                submitLabel="Simpan pengamatan"
                success="Pengamatan tanaman tersimpan."
                initial={{ tanggal_pengamatan: today() }}
                fields={[
                  {
                    name: "tanggal_pengamatan",
                    label: "Tanggal pengamatan",
                    kind: "date",
                    required: true,
                    min: context.tanggal_tanam,
                    max: today(),
                  },
                  {
                    name: "id_kategori",
                    label: "Kondisi yang Anda lihat",
                    kind: "select",
                    required: true,
                    options: options(master.kategori),
                  },
                  {
                    name: "sebaran",
                    label: "Sebaran kondisi",
                    kind: "select",
                    options: choices(spreadLabels),
                  },
                  notes,
                ]}
                submit={async (value, key) => {
                  await post(
                    `/konteks-tanam/${id}/pengamatan`,
                    {
                      tanggal_pengamatan: value.tanggal_pengamatan,
                      id_kategori: Number(value.id_kategori),
                      sebaran: value.sebaran || "tidak_dinilai",
                      catatan: value.catatan || null,
                    },
                    key,
                  );
                }}
              />
            )}
          </>
        );
      }}
    </ResourceState>
  );
}
