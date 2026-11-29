import { ClipboardCheck, Flag, Leaf, Recycle, Scale } from "lucide-react";
import { useCallback } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { api } from "../../api";
import { ToastRegion } from "../../components/layout";
import {
  ActionLink,
  Figure,
  Metric,
  PageTitle,
  PlanStatus,
  ResidueStatusIndicator,
  SectionTitle,
  materialLabels,
  originLabels,
} from "../../components/ui";
import { ObservationSummary } from "../../components/observation";
import { day, routeId } from "../../format";
import { useResource } from "../../state";
import { HarvestHistoryTimeline } from "../harvest";
import { isPlanReview, PlanReview } from "../planReview";
import { TreatmentRows } from "../residue";
import { PlanTable, ResidueTable } from "./dashboard";
import { dashboardUrl, recordUrl } from "./model";
import { ManagerResource, useManagerPerson } from "./layout";
import type { CultivationDetails, PlanDetails, ResidueDetails } from "./model";

function headingBack(params: URLSearchParams) {
  return { to: dashboardUrl(params), label: "Kembali ke pemantauan" };
}

export function ManagerPlan() {
  const id = routeId(useParams().id);
  const [params] = useSearchParams();
  const action = params.get("aksi");
  const review = isPlanReview(action);
  const filters = new URLSearchParams(params);
  filters.delete("aksi");
  const endpoint = `/pengelola/panen/${id}`;
  const planTo = (next?: string) => {
    const query = new URLSearchParams(filters);
    if (next) query.set("aksi", next);
    return recordUrl("panen", id ?? 0, query);
  };
  const load = useCallback(
    (signal: AbortSignal) => api<PlanDetails>(endpoint, { signal }),
    [endpoint],
  );
  const resource = useResource(`manager-plan-${id}`, load);
  const person = useManagerPerson();
  return (
    <ManagerResource resource={resource}>
      {({ konteks, rencana, linimasa, izin_tinjauan }) => (
        <>
          <PageTitle
            eyebrow={`Petani: ${konteks.petani.nama}`}
            title={
              review
                ? "Tinjau rencana panen"
                : `Panen ${day(rencana.target_berlaku.tanggal)}`
            }
            description={`${konteks.komoditas} · ${konteks.lahan} · ${konteks.petani.nama}`}
            back={
              review
                ? { to: planTo(), label: "Detail panen" }
                : headingBack(filters)
            }
            actions={<PlanStatus status={rencana.status} />}
          />
          <div className="manager-metrics manager-metrics-three">
            <Metric icon={Flag} label="Target awal">
              <Figure
                value={rencana.target_awal.jumlah}
                unit={rencana.satuan.kode}
              />
              <p>{day(rencana.target_awal.tanggal)}</p>
            </Metric>
            <Metric icon={Flag} label="Target berlaku" variant="target">
              <Figure
                value={rencana.target_berlaku.jumlah}
                unit={rencana.satuan.kode}
              />
              <p>{day(rencana.target_berlaku.tanggal)}</p>
            </Metric>
            <Metric icon={Scale} label="Hasil tercatat" variant="actual">
              <Figure
                value={rencana.total_realisasi}
                unit={rencana.satuan.kode}
              />
              <p>{rencana.jumlah_realisasi} catatan panen</p>
            </Metric>
          </div>
          {!!izin_tinjauan.length &&
            (review ? (
              <PlanReview
                plan={rencana}
                loadPlan={async () =>
                  (await api<PlanDetails>(endpoint)).rencana
                }
                plantedOn={konteks.tanggal_tanam}
                description={`${konteks.komoditas} · ${konteks.lahan}`}
                represented={konteks.petani.nama}
                recorder={person.nama}
                allowed={izin_tinjauan}
                action={action}
                actionTo={planTo}
                endpoint={endpoint}
              />
            ) : (
              <div className="block">
                <ActionLink
                  to={planTo("tinjau")}
                  secondary
                  icon={ClipboardCheck}
                >
                  Tinjau Rencana
                </ActionLink>
              </div>
            ))}
          <section className="surface content-panel manager-detail-panel block">
            <SectionTitle title="Riwayat Perubahan" />
            <HarvestHistoryTimeline plan={rencana} events={linimasa} readOnly />
          </section>
          <ToastRegion />
        </>
      )}
    </ManagerResource>
  );
}

export function ManagerResidue() {
  const id = routeId(useParams().id);
  const [params] = useSearchParams();
  const load = useCallback(
    (signal: AbortSignal) =>
      api<ResidueDetails>(`/pengelola/residu/${id}`, { signal }),
    [id],
  );
  const resource = useResource(`manager-residue-${id}`, load);
  return (
    <ManagerResource resource={resource}>
      {({ konteks, residu }) => {
        const plans = residu.penanganan.filter(
          (item) => item.jenis === "rencana",
        );
        const actual = residu.penanganan.filter(
          (item) => item.jenis === "realisasi",
        );
        return (
          <>
            <PageTitle
              eyebrow={`Petani: ${konteks.petani.nama}`}
              title={residu.jenis_bahan}
              description={`${konteks.komoditas} · ${konteks.lahan} · ${konteks.petani.nama}`}
              back={headingBack(params)}
              actions={<ResidueStatusIndicator status={residu.status} />}
            />
            <div className="manager-metrics manager-metrics-three">
              <Metric icon={Leaf} label="Perkiraan awal" variant="estimate">
                <Figure
                  value={residu.jumlah_perkiraan}
                  unit={residu.satuan.kode}
                />
              </Metric>
              <Metric icon={Scale} label="Sudah ditangani" variant="actual">
                <Figure
                  value={residu.total_ditangani}
                  unit={residu.satuan.kode}
                />
              </Metric>
              <Metric icon={Recycle} label="Sisa perkiraan">
                <Figure
                  value={residu.sisa_perkiraan}
                  unit={residu.satuan.kode}
                />
              </Metric>
            </div>
            <div className="manager-detail-grid">
              <section className="surface content-panel manager-detail-panel">
                <SectionTitle title="Riwayat penanganan" />
                {actual.length ? (
                  <TreatmentRows items={actual} residue={residu} readOnly />
                ) : (
                  <p className="muted">Belum ada penanganan tercatat.</p>
                )}
              </section>
              <section className="surface content-panel manager-detail-panel">
                <SectionTitle title="Asal dan kondisi" />
                <dl className="details">
                  <dt>Asal</dt>
                  <dd>{originLabels[residu.asal]}</dd>
                  <dt>Kondisi</dt>
                  <dd>{materialLabels[residu.kondisi_bahan]}</dd>
                  <dt>Ditemukan</dt>
                  <dd>{day(residu.tanggal_pencatatan)}</dd>
                </dl>
                {residu.catatan && (
                  <p className="observation-note">{residu.catatan}</p>
                )}
              </section>
            </div>
            <section className="surface content-panel manager-detail-panel">
              <SectionTitle title="Rencana penanganan" />
              {plans.length ? (
                <TreatmentRows items={plans} residue={residu} plans readOnly />
              ) : (
                <p className="muted">Belum ada rencana penanganan.</p>
              )}
            </section>
          </>
        );
      }}
    </ManagerResource>
  );
}

export function ManagerContext() {
  const id = routeId(useParams().id);
  const [params] = useSearchParams();
  const load = useCallback(
    (signal: AbortSignal) =>
      api<CultivationDetails>(`/pengelola/konteks/${id}`, { signal }),
    [id],
  );
  const resource = useResource(`manager-context-${id}`, load);
  return (
    <ManagerResource resource={resource}>
      {({ konteks, rencana, residu, pengamatan }) => (
        <>
          <PageTitle
            eyebrow={`Petani: ${konteks.petani.nama}`}
            title={`${konteks.komoditas} · ${konteks.lahan}`}
            description={`${konteks.petani.nama} · Ditanam ${day(konteks.tanggal_tanam, true)}`}
            back={headingBack(params)}
          />
          <div className="manager-tables">
            <PlanTable plans={rencana} contexts={[konteks]} params={params} />
            <ResidueTable
              residues={residu}
              contexts={[konteks]}
              params={params}
            />
            <section className="surface content-panel manager-detail-panel">
              <SectionTitle title="Pengamatan tanaman" />
              {pengamatan.length ? (
                <div className="manager-observations">
                  {pengamatan.map((item) => (
                    <ObservationSummary
                      key={item.id_pengamatan}
                      observation={item}
                    />
                  ))}
                </div>
              ) : (
                <p className="muted">Belum ada pengamatan tercatat.</p>
              )}
            </section>
          </div>
        </>
      )}
    </ManagerResource>
  );
}
