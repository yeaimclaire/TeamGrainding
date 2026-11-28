import {
  ArrowUpRight,
  CalendarDays,
  Check,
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
import { useCallback, useState } from "react";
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
      <span className="icon-tile tone-target">
        <Wheat size={22} aria-hidden="true" />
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
        const meta = `${stamp(event.waktu)} · ${event.oleh.nama}`;
        switch (event.jenis) {
          case "dibuat":
            return (
              <TimelineRow
                key={event.id}
                icon={CalendarDays}
                title="Rencana dibuat"
                meta={meta}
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
                meta={meta}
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
                meta={meta}
                tone="warning"
              >
                <p>
                  {quantity(event.data.jumlah_lama, plan.satuan.kode)} →{" "}
                  {quantity(event.data.jumlah_baru, plan.satuan.kode)}
                  {event.data.tanggal_lama !== event.data.tanggal_baru && (
                    <>
                      {" "}
                      · {day(event.data.tanggal_lama)} →{" "}
                      {day(event.data.tanggal_baru)}
                    </>
                  )}
                </p>
                <p>{event.data.alasan}</p>
              </TimelineRow>
            );
          case "realisasi":
            return (
              <TimelineRow
                key={event.id}
                icon={Scale}
                title={`Panen ${quantity(event.data.jumlah_aktual, plan.satuan.kode)}`}
                meta={meta}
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
                meta={meta}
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
  const review =
    action === "tinjau" || action === "revisi" || action === "pertahankan";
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
        <Metric label="Hasil tercatat" icon={Scale}>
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
        <section className="surface content-panel review-panel block">
          <SectionTitle
            title="Keputusan petani"
            description="Pilih berdasarkan kondisi tanaman dan catatan yang tersedia."
          />
          <div className="panel-actions">
            {allowed.includes("review_plan") && (
              <ActionLink
                to={base + "?aksi=pertahankan"}
                secondary
                icon={Check}
              >
                Pertahankan rencana
              </ActionLink>
            )}
            {allowed.includes("revise_plan") && (
              <ActionLink to={base + "?aksi=revisi"} icon={Pencil}>
                Ubah rencana
              </ActionLink>
            )}
          </div>
        </section>
      )}
      <div className="detail-grid block">
        <div className="stack">
          <section className="surface content-panel">
            <SectionTitle
              title="Riwayat rencana dan panen"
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
                Tinjau rencana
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
  const [reviewPlan, setReviewPlan] = useState(plan);
  const active = plan.status === "aktif";
  const unit = plan.satuan.kode;
  const path = `/rencana-panen/${plan.id_rencana}`;
  const description = `${context.komoditas} · ${context.lahan}`;
  const actionAllowed =
    action === "revisi"
      ? allowed.includes("revise_plan")
      : action === "pertahankan" && allowed.includes("review_plan");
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

  if (active && actionAllowed) {
    const revise = action === "revisi";
    const reviewReason = {
      ...reason,
      name: "revisi.alasan",
      label: "Alasan perubahan",
    };
    return (
      <WorkForm
        title={revise ? "Ubah rencana panen" : "Pertahankan rencana"}
        description={description}
        cancelTo={base + "?aksi=tinjau"}
        submitLabel={revise ? "Simpan perubahan" : "Pertahankan rencana"}
        success={
          revise
            ? "Perubahan rencana tersimpan."
            : "Keputusan untuk mempertahankan rencana tersimpan."
        }
        warning={
          revise
            ? `Target berlaku ${quantity(reviewPlan.target_berlaku.jumlah, unit)} · ${day(reviewPlan.target_berlaku.tanggal)}.`
            : "Target panen yang berlaku akan tetap sama."
        }
        initial={
          revise
            ? {
                "revisi.tanggal_target_baru": plan.target_berlaku.tanggal,
                "revisi.jumlah_target_baru": plan.target_berlaku.jumlah.replace(
                  ".",
                  ",",
                ),
              }
            : {}
        }
        fields={
          revise
            ? [
                {
                  name: "revisi.tanggal_target_baru",
                  label: "Tanggal target",
                  kind: "date",
                  required: true,
                  min: context.tanggal_tanam,
                },
                {
                  name: "revisi.jumlah_target_baru",
                  label: "Jumlah target",
                  kind: "quantity",
                  unit,
                  required: true,
                },
                reviewReason,
              ]
            : [notes]
        }
        onConflict={async () => setReviewPlan(await api<Plan>(path))}
        submissionScope={String(reviewPlan.versi)}
        submit={async (value, key) => {
          await post(
            path + "/tinjauan",
            {
              versi: reviewPlan.versi,
              keputusan: revise ? "revisi" : "pertahankan",
              status_analitik: "unavailable",
              catatan: value.catatan || null,
              revisi: revise
                ? {
                    tanggal_target_baru: value["revisi.tanggal_target_baru"],
                    jumlah_target_baru: parseQuantity(
                      value["revisi.jumlah_target_baru"],
                    ),
                    alasan: value["revisi.alasan"],
                  }
                : null,
            },
            key,
          );
        }}
      />
    );
  }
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
