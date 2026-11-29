import {
  ArrowUpRight,
  CalendarDays,
  ClipboardCheck,
  Flag,
  History,
  Leaf,
  Pencil,
  Plus,
  Scale,
  Wheat,
  X,
} from "lucide-react";
import { useCallback } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { api, collect, post } from "../api";
import { choices, notes, options, WorkForm } from "../components/form";
import type { FieldSpec } from "../components/form";
import {
  ActionLink,
  Badge,
  Chevron,
  EmptyState,
  Figure,
  Metric,
  PageTitle,
  PlanStatus,
  ResourceState,
  SectionTitle,
  Timeline,
  TimelineRow,
  Tip,
} from "../components/ui";
import {
  day,
  difference,
  parseQuantity,
  quantity,
  routeId,
  stamp,
  today,
} from "../format";
import { useResource, useSession } from "../state";
import type { Context, Plan, PlanEvent } from "../types";
import { getContext, loadContexts } from "./cultivation";
import { isPlanReview, PlanReview } from "./planReview";
import { ObservationSummary } from "../components/observation";

export function HarvestPlanCard({
  plan,
  context,
}: {
  plan: Plan;
  context?: Context;
}) {
  return (
    <Link
      className="list-card plan-card"
      to={`/petani/panen/${plan.id_rencana}`}
    >
      <span className="icon-tile">
        <Wheat size={20} aria-hidden="true" />
      </span>
      <div>
        <h3>Panen {day(plan.target_berlaku.tanggal)}</h3>
        <p>
          {context ? `${context.komoditas} · ${context.lahan} · ` : ""}
          {quantity(plan.target_berlaku.jumlah, plan.satuan.kode)} target
        </p>
      </div>
      <div className="card-right">
        <PlanStatus status={plan.status} />
        <small>
          {quantity(plan.total_realisasi, plan.satuan.kode)} tercatat
        </small>
      </div>
      <Chevron />
    </Link>
  );
}

export function HarvestList() {
  const [query, setQuery] = useSearchParams();
  const selected = routeId(query.get("konteks") ?? undefined);
  const { me, master } = useSession();
  const canCreate = me.izin.includes("create_plan");
  const load = useCallback(
    async (signal: AbortSignal) => {
      const contexts = await loadContexts(signal);
      const relevant = selected
        ? contexts.filter((context) => context.id_tanam === selected)
        : contexts;
      const groups = await Promise.all(
        relevant.map(async (context) => ({
          context,
          plans: await collect<Plan>(
            `/konteks-tanam/${context.id_tanam}/rencana-panen`,
            signal,
          ),
        })),
      );
      return { contexts, groups };
    },
    [selected],
  );
  const resource = useResource(`plans-${selected}`, load);
  const base = `/petani/panen${selected ? `?konteks=${selected}` : ""}`;
  const createUrl = `${base}${selected ? "&" : "?"}aksi=baru`;
  return (
    <ResourceState resource={resource}>
      {({ contexts, groups }) => {
        const context =
          contexts.find((item) => item.id_tanam === selected) ?? contexts[0];
        const plans = groups
          .flatMap(({ context, plans }) =>
            plans.map((plan) => ({ plan, context })),
          )
          .reverse();
        return (
          <>
            <PageTitle
              title="Panen"
              description="Atur target panen, tinjau rencana, dan catat hasil dari lahan."
              actions={
                canCreate &&
                context && (
                  <ActionLink to={createUrl} icon={Plus}>
                    Buat rencana panen
                  </ActionLink>
                )
              }
            />
            {contexts.length > 1 && (
              <div className="filters">
                <label>
                  Konteks tanam
                  <select
                    value={selected ?? ""}
                    onChange={(event) =>
                      setQuery(
                        event.target.value
                          ? { konteks: event.target.value }
                          : {},
                      )
                    }
                  >
                    <option value="">Semua konteks</option>
                    {contexts.map((item) => (
                      <option value={item.id_tanam} key={item.id_tanam}>
                        {item.komoditas} · {item.lahan}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
            <section>
              <SectionTitle title="Rencana panen" />
              {plans.length ? (
                <div className="card-list">
                  {plans.map(({ plan, context }) => (
                    <HarvestPlanCard
                      plan={plan}
                      context={context}
                      key={plan.id_rencana}
                    />
                  ))}
                </div>
              ) : (
                <EmptyState
                  title="Belum ada rencana panen"
                  description="Buat rencana untuk menetapkan tanggal dan jumlah target panen."
                />
              )}
            </section>
            {query.get("aksi") === "baru" && canCreate && context && (
              <WorkForm
                title="Buat rencana panen"
                description="Tetapkan tanggal dan jumlah yang ingin dipanen."
                cancelTo={base}
                submitLabel="Simpan rencana"
                success="Rencana panen tersimpan."
                initial={{
                  id_tanam: String(context.id_tanam),
                  id_satuan: String(master.satuan[0]?.id ?? ""),
                }}
                fields={(values) => [
                  {
                    name: "id_tanam",
                    label: "Konteks tanam",
                    kind: "select",
                    required: true,
                    wide: true,
                    options: options(
                      contexts.map((item) => ({
                        id: item.id_tanam,
                        label: `${item.komoditas} · ${item.lahan}`,
                      })),
                    ),
                  },
                  {
                    name: "tanggal_target",
                    label: "Tanggal target",
                    kind: "date",
                    required: true,
                    wide: true,
                    min: contexts.find(
                      (item) => item.id_tanam === Number(values.id_tanam),
                    )?.tanggal_tanam,
                  },
                  {
                    name: "jumlah_target",
                    label: "Jumlah target",
                    kind: "quantity",
                    required: true,
                  },
                  {
                    name: "id_satuan",
                    label: "Satuan",
                    kind: "select",
                    required: true,
                    options: options(master.satuan),
                  },
                ]}
                submit={async (value, key) => {
                  const plan = await post<Plan>(
                    `/konteks-tanam/${value.id_tanam}/rencana-panen`,
                    {
                      tanggal_target: value.tanggal_target,
                      jumlah_target: parseQuantity(value.jumlah_target),
                      id_satuan: Number(value.id_satuan),
                    },
                    key,
                  );
                  return `/petani/panen/${plan.id_rencana}`;
                }}
              />
            )}
          </>
        );
      }}
    </ResourceState>
  );
}

export function HarvestHistoryTimeline({
  plan,
  events,
  readOnly = false,
}: {
  plan: Plan;
  events: PlanEvent[];
  readOnly?: boolean;
}) {
  return (
    <Timeline label="Linimasa panen">
      {events.map((event) => {
        const when = stamp(event.waktu);
        const actor = (
          <>
            {event.oleh.nama}
            {event.atas_nama && (
              <span className="on-behalf">
                {" "}
                · atas nama {event.atas_nama.nama}
              </span>
            )}
          </>
        );
        const meta = { when, actor };
        switch (event.jenis) {
          case "dibuat":
            return (
              <TimelineRow
                key={event.id}
                icon={CalendarDays}
                title="Rencana dibuat"
                {...meta}
              >
                <p>
                  {quantity(event.data.jumlah, plan.satuan.kode)} untuk{" "}
                  {day(event.data.tanggal)}
                </p>
              </TimelineRow>
            );
          case "tinjauan":
            return (
              <TimelineRow
                key={event.id}
                icon={ClipboardCheck}
                title={
                  event.data.keputusan === "revisi"
                    ? "Keputusan untuk mengubah rencana"
                    : "Rencana dipertahankan"
                }
                {...meta}
              >
                {event.data.catatan && <p>{event.data.catatan}</p>}
              </TimelineRow>
            );
          case "revisi":
            return (
              <TimelineRow
                key={event.id}
                icon={Pencil}
                title="Target diperbarui"
                {...meta}
                tone="warning"
              >
                <dl className="change-list">
                  {event.data.jumlah_lama !== event.data.jumlah_baru && (
                    <div>
                      <dt>Jumlah target</dt>
                      <dd className="change-values">
                        <span className="value-old">
                          {quantity(event.data.jumlah_lama, plan.satuan.kode)}
                        </span>{" "}
                        →{" "}
                        <span className="value-new">
                          {quantity(event.data.jumlah_baru, plan.satuan.kode)}
                        </span>
                      </dd>
                    </div>
                  )}
                  {event.data.tanggal_lama !== event.data.tanggal_baru && (
                    <div>
                      <dt>Tanggal target</dt>
                      <dd className="change-values">
                        <span className="value-old">
                          {day(event.data.tanggal_lama)}
                        </span>{" "}
                        →{" "}
                        <span className="value-new">
                          {day(event.data.tanggal_baru)}
                        </span>
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt>Alasan</dt>
                    <dd>{event.data.alasan}</dd>
                  </div>
                </dl>
              </TimelineRow>
            );
          case "realisasi":
            return (
              <TimelineRow
                key={event.id}
                icon={Scale}
                title={`Panen ${quantity(event.data.jumlah_aktual, plan.satuan.kode)}`}
                {...meta}
                tone="success"
                action={
                  !readOnly &&
                  event.data.bisa_batal && (
                    <Link
                      className="text-action"
                      to={`?aksi=batal-hasil&catatan=${event.data.id_realisasi}`}
                    >
                      Batalkan catatan
                    </Link>
                  )
                }
              >
                <p>
                  Dipanen {day(event.data.tanggal_panen)}{" "}
                  {event.data.dibatalkan_at && (
                    <Badge tone="danger">Dibatalkan</Badge>
                  )}
                </p>
                {event.data.catatan && <p>{event.data.catatan}</p>}
              </TimelineRow>
            );
          default: {
            const label = {
              realisasi_batal: "Catatan panen dibatalkan",
              ditutup: "Rencana ditutup",
              dibatalkan: "Rencana dibatalkan",
              dibuka_kembali: "Rencana dibuka kembali",
            }[event.jenis];
            return (
              <TimelineRow
                key={event.id}
                icon={History}
                title={label}
                {...meta}
              >
                <p>{event.data.alasan}</p>
              </TimelineRow>
            );
          }
        }
      })}
    </Timeline>
  );
}

export function HarvestDetail() {
  const id = routeId(useParams().planId);
  const { me } = useSession();
  const [query] = useSearchParams();
  const load = useCallback(
    async (signal: AbortSignal) => {
      if (!id) return null;
      const [plan, timeline] = await Promise.all([
        api<Plan>(`/rencana-panen/${id}`, { signal }),
        api<{ items: PlanEvent[] }>(`/rencana-panen/${id}/linimasa`, {
          signal,
        }),
      ]);
      const context = await getContext(plan.id_tanam, signal);
      return { plan, events: timeline.items, context };
    },
    [id],
  );
  const resource = useResource(`plan-${id}`, load);
  const base = `/petani/panen/${id}`;
  const action = query.get("aksi");
  return (
    <ResourceState resource={resource}>
      {(data) => {
        if (!data)
          return (
            <PageTitle
              title="Rencana panen tidak ditemukan"
              back={{ to: "/petani/panen", label: "Panen" }}
            />
          );
        const { plan, events, context } = data;
        return (
          <HarvestWorkspace
            key={id}
            plan={plan}
            events={events}
            context={context}
            base={base}
            action={action}
            recordId={routeId(query.get("catatan") ?? undefined)}
            allowed={me.izin}
          />
        );
      }}
    </ResourceState>
  );
}

function HarvestWorkspace({
  plan,
  events,
  context,
  base,
  action,
  recordId,
  allowed,
}: {
  plan: Plan;
  events: PlanEvent[];
  context: Context;
  base: string;
  action: string | null;
  recordId: number | null;
  allowed: string[];
}) {
  const active = plan.status === "aktif";
  const canReview =
    active &&
    (allowed.includes("review_plan") || allowed.includes("revise_plan"));
  const unit = plan.satuan.kode;
  const gap = difference(plan.target_berlaku.jumlah, plan.total_realisasi);
  const review = isPlanReview(action);
  const endpoint = `/rencana-panen/${plan.id_rencana}`;
  return (
    <>
      <PageTitle
        title={
          review
            ? "Tinjau rencana panen"
            : `Panen ${day(plan.target_berlaku.tanggal)}`
        }
        description={`${context.komoditas} · ${context.lahan}`}
        back={{
          to: review ? base : "/petani/panen",
          label: review ? "Detail panen" : "Panen",
        }}
        actions={
          !review &&
          active &&
          allowed.includes("create_harvest") && (
            <ActionLink to={base + "?aksi=hasil"} icon={Plus}>
              Catat hasil panen
            </ActionLink>
          )
        }
      />
      <div className="detail-status">
        <PlanStatus status={plan.status} />
        <Link
          className="text-action"
          to={`/petani/konteks/${context.id_tanam}`}
        >
          Konteks tanam <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </div>
      <div className="metric-grid">
        <Metric label="Target panen" icon={Flag} variant="target">
          <Figure value={plan.target_berlaku.jumlah} unit={unit} />
          <p>Target {day(plan.target_berlaku.tanggal)}</p>
          {plan.id_revisi && (
            <p>
              Target awal {quantity(plan.target_awal.jumlah, unit)} ·{" "}
              {day(plan.target_awal.tanggal)}
            </p>
          )}
        </Metric>
        <Metric label="Hasil tercatat" icon={Scale} variant="actual">
          <Figure value={plan.total_realisasi} unit={unit} />
          <p>{plan.jumlah_realisasi} catatan panen</p>
          <p>
            {gap === 0
              ? "Sesuai target panen"
              : `${quantity(String(Math.abs(gap)), unit)} ${gap > 0 ? "di bawah target" : "di atas target"}`}
          </p>
        </Metric>
      </div>
      {review && canReview && (
        <PlanReview
          plan={plan}
          loadPlan={() => api<Plan>(endpoint)}
          plantedOn={context.tanggal_tanam}
          description={`${context.komoditas} · ${context.lahan}`}
          allowed={allowed}
          action={action}
          actionTo={(next) => base + "?aksi=" + next}
          endpoint={endpoint}
        />
      )}
      <div className="detail-grid block">
        <div className="stack">
          <section className="surface content-panel">
            <SectionTitle
              title="Riwayat Perubahan"
              description="Perubahan target dan hasil dari setiap pencatatan."
            />
            <HarvestHistoryTimeline plan={plan} events={events} />
          </section>
        </div>
        <div className="stack">
          {canReview && !review && (
            <section className="surface content-panel">
              <SectionTitle
                title="Peninjauan rencana"
                description="Tinjau target dan catatan sebelum memutuskan perubahan."
              />
              <ActionLink
                to={base + "?aksi=tinjau"}
                secondary
                icon={ClipboardCheck}
              >
                Tinjau Rencana
              </ActionLink>
            </section>
          )}
          <section className="surface content-panel">
            <SectionTitle title="Pengamatan terbaru" />
            {context.ringkasan.pengamatan_terakhir ? (
              <ObservationSummary
                observation={context.ringkasan.pengamatan_terakhir}
              />
            ) : (
              <p className="muted">Belum ada pengamatan terkait.</p>
            )}
            {allowed.includes("create_observation") && (
              <Link
                className="text-action"
                to={`/petani/konteks/${context.id_tanam}?aksi=pengamatan`}
              >
                <Leaf size={17} aria-hidden="true" /> Catat kondisi tanaman
              </Link>
            )}
          </section>
          {(active
            ? allowed.includes("close_plan")
            : allowed.includes("reopen_plan")) && (
            <ActionLink
              to={base + (active ? "?aksi=tutup" : "?aksi=buka-kembali")}
              secondary
            >
              {active ? "Tutup rencana" : "Buka kembali rencana"}
            </ActionLink>
          )}
          {plan.ditutup_alasan && <Tip>{plan.ditutup_alasan}</Tip>}
        </div>
      </div>
      <HarvestForms
        key={action}
        plan={plan}
        context={context}
        base={base}
        action={action}
        recordId={recordId}
        events={events}
        allowed={allowed}
      />
    </>
  );
}

function HarvestForms({
  plan,
  context,
  base,
  action,
  recordId,
  events,
  allowed,
}: {
  plan: Plan;
  context: Context;
  base: string;
  action: string | null;
  recordId: number | null;
  events: PlanEvent[];
  allowed: string[];
}) {
  const active = plan.status === "aktif";
  const unit = plan.satuan.kode;
  const path = `/rencana-panen/${plan.id_rencana}`;
  const description = `${context.komoditas} · ${context.lahan}`;
  const reason: FieldSpec = {
    name: "alasan",
    label: "Alasan",
    kind: "textarea",
    required: true,
    minLength: 10,
    maxLength: 500,
    wide: true,
    hint: "Minimal 10 karakter.",
  };

  if (active && action === "hasil" && allowed.includes("create_harvest"))
    return (
      <WorkForm
        title="Catat hasil panen"
        description={description}
        cancelTo={base}
        submitLabel="Simpan hasil panen"
        success="Hasil panen tersimpan."
        initial={{ tanggal_panen: today() }}
        fields={[
          {
            name: "tanggal_panen",
            label: "Tanggal panen",
            kind: "date",
            required: true,
            min: context.tanggal_tanam,
            max: today(),
          },
          {
            name: "jumlah_aktual",
            label: "Jumlah hasil panen",
            kind: "quantity",
            required: true,
            unit,
          },
          notes,
        ]}
        submit={async (value, key) => {
          await post(
            path + "/realisasi",
            {
              tanggal_panen: value.tanggal_panen,
              jumlah_aktual: parseQuantity(value.jumlah_aktual),
              id_satuan: plan.satuan.id,
              catatan: value.catatan || null,
            },
            key,
          );
        }}
      />
    );

  if (
    action === "batal-hasil" &&
    recordId &&
    events.some(
      (event) =>
        event.jenis === "realisasi" &&
        event.data.id_realisasi === recordId &&
        event.data.bisa_batal,
    )
  ) {
    return (
      <WorkForm
        title="Batalkan catatan panen"
        description={description}
        cancelTo={base}
        submitLabel="Batalkan catatan"
        success="Catatan panen dibatalkan."
        warning="Catatan tetap ada di riwayat dan jumlahnya dikeluarkan dari hasil tercatat."
        fields={[reason]}
        submit={async (value, key) => {
          await post(
            `/realisasi-panen/${recordId}/batal`,
            { alasan: value.alasan },
            key,
          );
        }}
      />
    );
  }
  if (
    (action === "tutup" && active && allowed.includes("close_plan")) ||
    (action === "buka-kembali" && !active && allowed.includes("reopen_plan"))
  ) {
    const close = action === "tutup";
    return (
      <WorkForm
        title={close ? "Tutup rencana panen" : "Buka kembali rencana"}
        description={description}
        cancelTo={base}
        submitLabel={close ? "Simpan status rencana" : "Buka kembali rencana"}
        success="Status rencana diperbarui."
        warning={
          close
            ? "Rencana yang ditutup atau dibatalkan hanya dapat dilihat."
            : undefined
        }
        fields={
          close
            ? [
                {
                  name: "tindakan",
                  label: "Tindakan",
                  kind: "select",
                  required: true,
                  options: choices({
                    ditutup: "Tutup rencana",
                    dibatalkan: "Batalkan rencana",
                  }),
                },
                reason,
              ]
            : [reason]
        }
        initial={close ? { tindakan: "ditutup" } : {}}
        submit={async (value, key) => {
          await post(
            path + "/" + action,
            {
              alasan: value.alasan,
              ...(close && { tindakan: value.tindakan }),
            },
            key,
          );
        }}
      />
    );
  }
  if (action && action !== "tinjau")
    return (
      <Tip>
        <X size={15} aria-hidden="true" /> Tindakan ini tidak tersedia untuk
        rencana ini.
      </Tip>
    );
  return null;
}
