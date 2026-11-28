import { Flag, Leaf, Recycle, Scale } from "lucide-react";
import { useCallback } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { api } from "../../api";
import {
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
import { TreatmentRows } from "../residue";
import { PlanTable, ResidueTable } from "./dashboard";
import { dashboardUrl } from "./model";
import { ManagerResource } from "./layout";
import type { CultivationDetails, PlanDetails, ResidueDetails } from "./model";

function headingBack(params: URLSearchParams) {
  return { to: dashboardUrl(params), label: "Kembali ke pemantauan" };
}

export function ManagerPlan() {
  const id = routeId(useParams().id);
  const [params] = useSearchParams();
  const load = useCallback(
    (signal: AbortSignal) =>
      api<PlanDetails>(`/pengelola/panen/${id}`, { signal }),
    [id],
  );
  const resource = useResource(`manager-plan-${id}`, load);
  return (
    <ManagerResource resource={resource}>
      {({ konteks, rencana, linimasa }) => (
        <>
          <PageTitle
            title={`Panen ${day(rencana.target_berlaku.tanggal)}`}
            description={`${konteks.komoditas} · ${konteks.lahan} · ${konteks.petani.nama}`}
            back={headingBack(params)}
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
            <Metric icon={Scale} label="Hasil tercatat">
              <Figure
                value={rencana.total_realisasi}
                unit={rencana.satuan.kode}
              />
              <p>{rencana.jumlah_realisasi} catatan panen</p>
            </Metric>
          </div>
          <section className="surface content-panel manager-detail-panel">
            <SectionTitle title="Riwayat rencana dan panen" />
            <HarvestHistoryTimeline plan={rencana} events={linimasa} readOnly />
          </section>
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
              title={residu.jenis_bahan}
              description={`${konteks.komoditas} · ${konteks.lahan} · ${konteks.petani.nama}`}
              back={headingBack(params)}
              actions={<ResidueStatusIndicator status={residu.status} />}
            />
            <div className="manager-metrics manager-metrics-three">
              <Metric icon={Leaf} label="Perkiraan awal" variant="target">
                <Figure
                  value={residu.jumlah_perkiraan}
                  unit={residu.satuan.kode}
                />
              </Metric>
              <Metric icon={Scale} label="Sudah ditangani">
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
