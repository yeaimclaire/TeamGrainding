import {
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  History,
  Leaf,
  Plus,
  Recycle,
  Scale,
  Sprout,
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
  materialLabels,
  Metric,
  originLabels,
  PageTitle,
  ResidueStatusIndicator,
  residueTones,
  ResourceState,
  SectionTitle,
  SegmentedControl,
  statusLabels,
  Timeline,
  TimelineRow,
  Tip,
} from "../components/ui";
import { day, parseQuantity, quantity, routeId, stamp, today } from "../format";
import { useResource, useSession } from "../state";
import type {
  Context,
  Harvest,
  Residue,
  ResidueDetail,
  Treatment,
} from "../types";
import { getContext, loadContexts } from "./cultivation";

export function ResidueCard({
  residue,
  context,
}: {
  residue: Residue;
  context?: Context;
}) {
  return (
    <Link
      className="list-card residue-card"
      to={`/petani/residu/${residue.id_residu}`}
    >
      <span className="icon-tile">
        <Leaf size={20} aria-hidden="true" />
      </span>
      <div className="card-title">
        <h3>{residue.jenis_bahan}</h3>
        <p>
          {originLabels[residue.asal]} <span aria-hidden="true">·</span>{" "}
          {context ? context.lahan : day(residue.tanggal_pencatatan)}
        </p>
      </div>
      <div className="card-right">
        <ResidueStatusIndicator status={residue.status} />
        <small>
          {residue.jumlah_perkiraan
            ? quantity(residue.jumlah_perkiraan, residue.satuan.kode) +
              " perkiraan"
            : "Jumlah belum dicatat"}
        </small>
      </div>
      <Chevron />
    </Link>
  );
}

export function ResidueList() {
  const { me } = useSession();
  const [query, setQuery] = useSearchParams();
  const contextId = routeId(query.get("konteks") ?? undefined);
  const rawStatus = query.get("status") ?? "";
  const status = Object.hasOwn(statusLabels, rawStatus) ? rawStatus : "";
  const canCreate = me.izin.includes("create_residue");
  const filters = new URLSearchParams();
  if (contextId) filters.set("konteks", String(contextId));
  if (status) filters.set("status", status);
  const base = filters.size
    ? "/petani/residu?" + filters.toString()
    : "/petani/residu";
  const createUrl = base + (filters.size ? "&" : "?") + "aksi=baru";

  const load = useCallback(
    async (signal: AbortSignal) => {
      const params = new URLSearchParams();
      if (contextId) params.set("konteks_tanam", String(contextId));
      if (status) params.set("status", status);
      return Promise.all([
        loadContexts(signal),
        collect<Residue>(`/residu?${params}`.replace(/\?$/, ""), signal),
      ]);
    },
    [contextId, status],
  );
  const resource = useResource(`residues-${contextId}-${status}`, load);
  const setFilter = (key: string, value: string) => {
    if (value) filters.set(key, value);
    else filters.delete(key);
    setQuery(filters);
  };

  return (
    <ResourceState resource={resource}>
      {([contexts, residues]) => (
        <>
          <PageTitle
            title="Residu"
            description="Catat sisa budidaya dan pantau setiap tahap penanganannya."
            actions={
              canCreate &&
              contexts.length > 0 && (
                <ActionLink to={createUrl} icon={Plus}>
                  Catat residu
                </ActionLink>
              )
            }
          />
          <div className="filters">
            <SegmentedControl
              label="Status penanganan"
              value={status}
              onChange={(value) => setFilter("status", value)}
              options={[
                { value: "", label: "Semua" },
                ...Object.entries(statusLabels).map(([value, label]) => ({
                  value,
                  label,
                  tone: residueTones[value as keyof typeof residueTones],
                })),
              ]}
            />
            {contexts.length > 1 && (
              <label>
                Konteks tanam
                <select
                  value={contextId ?? ""}
                  onChange={(event) => setFilter("konteks", event.target.value)}
                >
                  <option value="">Semua konteks</option>
                  {contexts.map((item) => (
                    <option key={item.id_tanam} value={item.id_tanam}>
                      {item.komoditas} · {item.lahan}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <section>
            <SectionTitle title="Catatan residu" />
            {residues.length ? (
              <div className="card-list">
                {residues
                  .slice()
                  .reverse()
                  .map((item) => (
                    <ResidueCard
                      key={item.id_residu}
                      residue={item}
                      context={contexts.find(
                        (context) => context.id_tanam === item.id_tanam,
                      )}
                    />
                  ))}
              </div>
            ) : (
              <EmptyState
                title={
                  status
                    ? "Tidak ada residu dengan status ini"
                    : "Belum ada catatan residu"
                }
                description={
                  status
                    ? "Pilih status lain untuk melihat catatan yang tersedia."
                    : "Residu dari pemangkasan atau panen dapat dicatat di sini."
                }
              />
            )}
          </section>
          {query.get("aksi") === "baru" && canCreate && contexts.length > 0 && (
            <ResidueForm
              contexts={contexts}
              contextId={contextId}
              base={base}
            />
          )}
        </>
      )}
    </ResourceState>
  );
}

function ResidueForm({
  contexts,
  contextId,
  base,
}: {
  contexts: Context[];
  contextId: number | null;
  base: string;
}) {
  const { master } = useSession();
  const load = useCallback(
    async (signal: AbortSignal) =>
      new Map(
        await Promise.all(
          contexts.map(
            async ({ id_tanam }) =>
              [
                id_tanam,
                await collect<Harvest>(
                  `/konteks-tanam/${id_tanam}/realisasi-panen`,
                  signal,
                ),
              ] as const,
          ),
        ),
      ),
    [contexts],
  );
  const harvests = useResource("residue-form-harvests", load);

  // Context and non-harvest residue fields are usable even if the related harvest list fails.
  return (
    <WorkForm
      title="Catat residu"
      description="Tambahkan sisa bahan dari kegiatan budidaya."
      cancelTo={base}
      submitLabel="Simpan residu"
      success="Catatan residu tersimpan."
      initial={{
        id_tanam: String(
          contexts.find((context) => context.id_tanam === contextId)
            ?.id_tanam ?? contexts[0].id_tanam,
        ),
        tanggal_pencatatan: today(),
        id_satuan: String(master.satuan[0]?.id ?? ""),
      }}
      fields={(values) => {
        const id = Number(values.id_tanam);
        const sourceHarvests = harvests.data?.get(id) ?? [];
        const linked =
          values.asal === "panen"
            ? sourceHarvests.find(
                (item) => item.id_realisasi === Number(values.id_realisasi),
              )
            : undefined;
        return [
          {
            name: "id_tanam",
            label: "Konteks tanam",
            kind: "select",
            required: true,
            options: options(
              contexts.map((item) => ({
                id: item.id_tanam,
                label: `${item.komoditas} · ${item.lahan}`,
              })),
            ),
          },
          {
            name: "asal",
            label: "Asal residu",
            kind: "select",
            required: true,
            options: choices(originLabels),
          },
          ...(values.asal === "panen"
            ? [
                {
                  name: "id_realisasi",
                  label: "Hasil panen terkait",
                  kind: "select",
                  required: true,
                  wide: true,
                  hint: harvests.problem
                    ? "Daftar hasil belum dapat dimuat. Tutup formulir lalu coba lagi."
                    : !harvests.data
                      ? "Memuat hasil panen…"
                      : sourceHarvests.length
                        ? undefined
                        : "Belum ada hasil panen untuk konteks ini. Catat hasil panen dahulu.",
                  options: options(
                    sourceHarvests.map((item) => ({
                      id: item.id_realisasi,
                      label: `${day(item.tanggal_panen)} · ${quantity(item.jumlah_aktual, item.satuan.kode)}`,
                    })),
                  ),
                } as const,
              ]
            : []),
          {
            name: "jenis_bahan",
            label: "Jenis bahan",
            required: true,
            maxLength: 80,
            placeholder: "Contoh daun dan cabang",
          },
          {
            name: "kondisi_bahan",
            label: "Kondisi bahan",
            kind: "select",
            required: true,
            options: choices(materialLabels),
          },
          {
            name: "jumlah_perkiraan",
            label: "Perkiraan jumlah",
            kind: "quantity",
          },
          {
            name: "id_satuan",
            label: "Satuan",
            kind: "select",
            required: true,
            options: options(master.satuan),
          },
          {
            name: "tanggal_pencatatan",
            label: "Tanggal ditemukan",
            kind: "date",
            required: true,
            min:
              linked?.tanggal_panen ??
              contexts.find((item) => item.id_tanam === id)?.tanggal_tanam,
            max: today(),
          },
          notes,
        ];
      }}
      submit={async (value, key) => {
        const residue = await post<ResidueDetail>(
          `/konteks-tanam/${value.id_tanam}/residu`,
          {
            asal: value.asal,
            id_realisasi:
              value.asal === "panen" ? Number(value.id_realisasi) : null,
            tanggal_pencatatan: value.tanggal_pencatatan,
            jenis_bahan: value.jenis_bahan,
            kondisi_bahan: value.kondisi_bahan,
            jumlah_perkiraan: value.jumlah_perkiraan
              ? parseQuantity(value.jumlah_perkiraan)
              : null,
            id_satuan: Number(value.id_satuan),
            catatan: value.catatan || null,
          },
          key,
        );
        return `/petani/residu/${residue.id_residu}`;
      }}
    />
  );
}

export function TreatmentRows({
  items,
  residue,
  plans,
  readOnly = false,
}: {
  items: Treatment[];
  residue: ResidueDetail;
  plans?: boolean;
  readOnly?: boolean;
}) {
  return (
    <Timeline label={plans ? "Rencana penanganan" : "Riwayat penanganan"}>
      {items.map((item) => (
        <TimelineRow
          key={item.id_penanganan}
          icon={plans ? ClipboardList : CheckCircle2}
          tone={plans ? "info" : "success"}
          title={item.metode}
          when={day(item.tanggal)}
          actor={item.oleh.nama}
          action={
            !readOnly &&
            item.bisa_batal && (
              <Link
                className="text-action"
                to={`?aksi=batal&catatan=${item.id_penanganan}`}
              >
                Batalkan catatan
              </Link>
            )
          }
        >
          <p>
            {item.jumlah
              ? quantity(item.jumlah, residue.satuan.kode)
              : "Jumlah belum ditentukan"}
            {item.tujuan_lokasi && ` · ${item.tujuan_lokasi}`}
            {item.dibatalkan_at && (
              <>
                {" "}
                <Badge tone="danger" icon={X}>
                  Dibatalkan
                </Badge>
              </>
            )}
          </p>
          {item.penanggung_jawab && (
            <p>Penanggung jawab {item.penanggung_jawab.nama}</p>
          )}
          {item.catatan && <p>{item.catatan}</p>}
          {item.dibatalkan_at && (
            <p>
              Dibatalkan {stamp(item.dibatalkan_at)} ·{" "}
              {item.dibatalkan_oleh?.nama}
              <br />
              {item.dibatalkan_alasan}
            </p>
          )}
        </TimelineRow>
      ))}
    </Timeline>
  );
}

export function ResidueScreen() {
  const id = routeId(useParams().residueId);
  const [query] = useSearchParams();
  const { me } = useSession();
  const load = useCallback(
    async (signal: AbortSignal) => {
      if (!id) return null;
      const residue = await api<ResidueDetail>(`/residu/${id}`, { signal });
      const context = await getContext(residue.id_tanam, signal);
      return { residue, context };
    },
    [id],
  );
  const resource = useResource(`residue-${id}`, load);
  const base = `/petani/residu/${id}`;
  const action = query.get("aksi");
  return (
    <ResourceState resource={resource}>
      {(data) => {
        if (!data)
          return (
            <PageTitle
              title="Residu tidak ditemukan"
              back={{ to: "/petani/residu", label: "Residu" }}
            />
          );
        const { residue, context } = data;
        const canManage =
          me.izin.includes("create_treatment") && !residue.ditutup_at;
        const plans = residue.penanganan.filter(
          (item) => item.jenis === "rencana",
        );
        const actual = residue.penanganan.filter(
          (item) => item.jenis === "realisasi",
        );
        const next =
          residue.status === "perlu_tindak_lanjut" ? "rencana" : "realisasi";
        const actionLabel =
          next === "rencana" ? "Rencanakan penanganan" : "Catat penanganan";
        return (
          <>
            <PageTitle
              title={residue.jenis_bahan}
              description={`${context.komoditas} · ${context.lahan}`}
              back={{ to: "/petani/residu", label: "Residu" }}
              actions={
                canManage && (
                  <ActionLink to={`${base}?aksi=${next}`} icon={Plus}>
                    {actionLabel}
                  </ActionLink>
                )
              }
            />
            <div className="detail-status">
              <ResidueStatusIndicator status={residue.status} />
              <Link
                className="text-action"
                to={`/petani/konteks/${context.id_tanam}`}
              >
                Konteks tanam <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
            </div>
            <div className="metric-grid">
              <Metric icon={Leaf} label="Perkiraan jumlah" variant="estimate">
                <Figure
                  value={residue.jumlah_perkiraan}
                  unit={residue.satuan.kode}
                />
                <p>Perkiraan saat bahan ditemukan</p>
              </Metric>
              <Metric icon={Scale} label="Sudah ditangani" variant="actual">
                <Figure
                  value={residue.total_ditangani}
                  unit={residue.satuan.kode}
                />
                <p>
                  {actual.filter((item) => !item.dibatalkan_at).length} catatan
                  penanganan
                </p>
              </Metric>
              <Metric icon={Recycle} label="Sisa perkiraan">
                <Figure
                  value={residue.sisa_perkiraan}
                  unit={residue.satuan.kode}
                />
                <p>
                  {residue.sisa_perkiraan === null
                    ? "Perkiraan awal belum tersedia"
                    : "Berdasarkan perkiraan awal"}
                </p>
              </Metric>
            </div>
            <div className="detail-grid block">
              <div className="stack">
                <section className="surface content-panel">
                  <SectionTitle
                    title="Rencana penanganan"
                    action={
                      canManage &&
                      residue.status !== "selesai" && (
                        <Link
                          className="text-action"
                          to={base + "?aksi=rencana"}
                        >
                          <Plus size={18} aria-hidden="true" /> Tambah rencana
                        </Link>
                      )
                    }
                  />
                  {plans.length ? (
                    <TreatmentRows items={plans} residue={residue} plans />
                  ) : (
                    <p className="muted">Belum ada rencana penanganan.</p>
                  )}
                </section>
                <section className="surface content-panel">
                  <SectionTitle title="Riwayat penanganan" />
                  {actual.length ? (
                    <TreatmentRows items={actual} residue={residue} />
                  ) : (
                    <p className="muted">Belum ada penanganan tercatat.</p>
                  )}
                </section>
                {residue.audit.length > 0 && (
                  <section className="surface content-panel">
                    <SectionTitle title="Riwayat status" />
                    <Timeline label="Riwayat status residu">
                      {residue.audit.map((item) => (
                        <TimelineRow
                          key={item.id}
                          icon={History}
                          title={
                            item.jenis === "ditutup"
                              ? "Residu ditutup"
                              : "Residu dibuka kembali"
                          }
                          when={stamp(item.waktu)}
                          actor={item.oleh.nama}
                        >
                          <p>{item.alasan}</p>
                        </TimelineRow>
                      ))}
                    </Timeline>
                  </section>
                )}
              </div>
              <div className="stack">
                <section className="surface content-panel">
                  <SectionTitle title="Asal dan kondisi bahan" />
                  <dl className="details">
                    <dt>
                      <Sprout size={17} aria-hidden="true" /> Asal
                    </dt>
                    <dd>{originLabels[residue.asal]}</dd>
                    <dt>
                      <Leaf size={17} aria-hidden="true" /> Kondisi
                    </dt>
                    <dd>{materialLabels[residue.kondisi_bahan]}</dd>
                    <dt>
                      <CalendarDays size={17} aria-hidden="true" /> Ditemukan
                    </dt>
                    <dd>{day(residue.tanggal_pencatatan)}</dd>
                  </dl>
                  {residue.realisasi && (
                    <Link
                      className="text-action"
                      to={`/petani/panen/${residue.realisasi.id_rencana}`}
                    >
                      Hasil terkait · {day(residue.realisasi.tanggal_panen)}{" "}
                      <ArrowUpRight size={16} aria-hidden="true" />
                    </Link>
                  )}
                  {residue.catatan && (
                    <p className="observation-note">{residue.catatan}</p>
                  )}
                </section>
                {canManage && next === "rencana" && (
                  <ActionLink
                    to={base + "?aksi=realisasi"}
                    secondary
                    icon={Scale}
                  >
                    Catat penanganan
                  </ActionLink>
                )}
                {residue.ditutup_at ? (
                  <>
                    <Tip>{residue.ditutup_alasan}</Tip>
                    {me.izin.includes("reopen_residue") && (
                      <ActionLink to={base + "?aksi=buka-kembali"} secondary>
                        Buka kembali residu
                      </ActionLink>
                    )}
                  </>
                ) : (
                  me.izin.includes("close_residue") &&
                  residue.status !== "selesai" && (
                    <ActionLink
                      to={base + "?aksi=tutup"}
                      secondary
                      icon={CheckCircle2}
                    >
                      Tutup residu
                    </ActionLink>
                  )
                )}
              </div>
            </div>
            <ResidueActions
              key={action}
              residue={residue}
              context={context}
              base={base}
              action={action}
              recordId={routeId(query.get("catatan") ?? undefined)}
            />
          </>
        );
      }}
    </ResourceState>
  );
}

function ResidueActions({
  residue,
  context,
  base,
  action,
  recordId,
}: {
  residue: ResidueDetail;
  context: Context;
  base: string;
  action: string | null;
  recordId: number | null;
}) {
  const { me, master } = useSession();
  const path = `/residu/${residue.id_residu}`;
  const description = residue.jenis_bahan + " · " + context.lahan;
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
  const canManage = me.izin.includes("create_treatment") && !residue.ditutup_at;
  if (
    canManage &&
    (action === "realisasi" ||
      (action === "rencana" && residue.status !== "selesai"))
  ) {
    const planned = action === "rencana";
    return (
      <WorkForm
        title={planned ? "Rencanakan penanganan" : "Catat penanganan"}
        description={description}
        cancelTo={base}
        submitLabel={
          planned ? "Simpan rencana penanganan" : "Simpan penanganan"
        }
        success={
          planned
            ? "Rencana penanganan tersimpan."
            : "Penanganan residu tersimpan."
        }
        initial={planned ? {} : { tanggal: today() }}
        fields={[
          {
            name: "id_metode",
            label: "Metode penanganan",
            kind: "select",
            options: options(master.metode),
            required: true,
            wide: true,
          },
          {
            name: "tanggal",
            label: planned ? "Tanggal rencana" : "Tanggal penanganan",
            kind: "date",
            required: true,
            min: residue.tanggal_pencatatan,
            max: planned ? undefined : today(),
          },
          {
            name: "jumlah",
            label: planned
              ? "Jumlah yang direncanakan"
              : "Jumlah yang ditangani",
            kind: "quantity",
            required: !planned,
            unit: residue.satuan.kode,
          },
          {
            name: "tujuan_lokasi",
            label: "Tujuan atau lokasi",
            maxLength: 160,
          },
          ...(planned
            ? [
                {
                  name: "id_penanggung_jawab",
                  label: "Penanggung jawab",
                  kind: "select",
                  options: options([
                    { id: context.petani.id, label: context.petani.nama },
                  ]),
                } as const,
              ]
            : []),
          notes,
        ]}
        submit={async (value, key) => {
          await post(
            path + "/penanganan",
            {
              jenis: action,
              id_metode: Number(value.id_metode),
              tanggal: value.tanggal,
              jumlah: value.jumlah ? parseQuantity(value.jumlah) : null,
              id_satuan: residue.satuan.id,
              tujuan_lokasi: value.tujuan_lokasi || null,
              id_penanggung_jawab: value.id_penanggung_jawab
                ? Number(value.id_penanggung_jawab)
                : null,
              catatan: value.catatan || null,
            },
            key,
          );
        }}
      />
    );
  }
  if (
    (action === "tutup" &&
      !residue.ditutup_at &&
      me.izin.includes("close_residue")) ||
    (action === "buka-kembali" &&
      residue.ditutup_at &&
      me.izin.includes("reopen_residue"))
  ) {
    const close = action === "tutup";
    return (
      <WorkForm
        title={close ? "Tutup residu" : "Buka kembali residu"}
        description={description}
        cancelTo={base}
        warning={
          close
            ? "Residu akan ditandai selesai. Alasan dan jumlah penanganan tetap terlihat di riwayat."
            : undefined
        }
        submitLabel={close ? "Tutup residu" : "Buka kembali residu"}
        success={close ? "Residu ditutup." : "Residu dibuka kembali."}
        fields={[reason]}
        submit={async (value, key) => {
          await post(path + "/" + action, { alasan: value.alasan }, key);
        }}
      />
    );
  }
  if (
    action === "batal" &&
    recordId &&
    residue.penanganan.some(
      (item) => item.id_penanganan === recordId && item.bisa_batal,
    )
  ) {
    return (
      <WorkForm
        title="Batalkan catatan penanganan"
        description={description}
        cancelTo={base}
        submitLabel="Batalkan catatan"
        success="Catatan penanganan dibatalkan."
        warning="Catatan tetap tampil di riwayat. Jumlah dan status akan dihitung ulang."
        fields={[reason]}
        submit={async (value, key) => {
          await post(
            `/penanganan-residu/${recordId}/batal`,
            { alasan: value.alasan },
            key,
          );
        }}
      />
    );
  }
  return action ? (
    <Tip>Tindakan ini tidak tersedia untuk catatan ini.</Tip>
  ) : null;
}
