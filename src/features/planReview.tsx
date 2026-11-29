import { Check, Pencil, UserRound, UsersRound } from "lucide-react";
import { useCallback, useState } from "react";
import { post } from "../api";
import { notes, WorkForm } from "../components/form";
import type { Values } from "../components/form";
import { ActionLink, SectionTitle } from "../components/ui";
import { day, parseQuantity, quantity, stamp } from "../format";
import { useResource } from "../state";
import type { Plan } from "../types";
import { harvestAnalytics } from "./analytics";

const dateField = "revisi.tanggal_target_baru";
const quantityField = "revisi.jumlah_target_baru";
const reasonField = "revisi.alasan";
const maintained = "Keputusan untuk mempertahankan rencana tersimpan.";

export function isPlanReview(action: string | null) {
  return action === "tinjau" || action === "pertahankan" || action === "revisi";
}

function targetDraft(plan: Plan) {
  return {
    [dateField]: plan.target_berlaku.tanggal,
    [quantityField]: plan.target_berlaku.jumlah.replace(".", ","),
  };
}

function changedDate(values: Values, plan: Plan) {
  return values[dateField] !== plan.target_berlaku.tanggal;
}

function changedQuantity(values: Values, plan: Plan) {
  const amount = parseQuantity(values[quantityField] ?? "");
  return (
    amount !== null && Number(amount) !== Number(plan.target_berlaku.jumlah)
  );
}

export function PlanReview({
  plan,
  loadPlan,
  plantedOn,
  description,
  represented,
  recorder,
  allowed,
  action,
  actionTo,
  endpoint,
}: {
  plan: Plan;
  loadPlan: () => Promise<Plan>;
  plantedOn: string;
  description: string;
  represented?: string;
  recorder?: string;
  allowed: string[];
  action: string | null;
  actionTo: (action: string) => string;
  endpoint: string;
}) {
  const [latestPlan, setLatestPlan] = useState<Plan>();
  const reviewPlan =
    latestPlan && latestPlan.versi > plan.versi ? latestPlan : plan;
  const load = useCallback(
    (signal: AbortSignal) =>
      harvestAnalytics(reviewPlan, signal, endpoint + "/analitik"),
    [endpoint, reviewPlan],
  );
  const { data: analytics } = useResource(
    `${endpoint}/analitik@${reviewPlan.versi}`,
    load,
  );
  const canMaintain = allowed.includes("review_plan");
  const canRevise = allowed.includes("revise_plan");
  const revise = action === "revisi";
  const showForm = revise ? canRevise : action === "pertahankan" && canMaintain;
  const unit = reviewPlan.satuan.kode;
  const estimate = analytics?.estimate;

  return (
    <>
      <section className="surface content-panel review-panel block">
        <SectionTitle
          title={
            represented ? "Keputusan atas nama petani" : "Keputusan petani"
          }
          description={
            represented
              ? `Keputusan dicatat atas nama ${represented}.`
              : "Pilih berdasarkan kondisi tanaman dan catatan yang tersedia."
          }
        />
        {represented && (
          <dl className="identity-pair">
            {recorder && (
              <div>
                <dt>
                  <UserRound size={16} aria-hidden="true" /> Dicatat oleh
                </dt>
                <dd>
                  {recorder} <small>Pengelola</small>
                </dd>
              </div>
            )}
            <div>
              <dt>
                <UsersRound size={16} aria-hidden="true" /> Petani yang diwakili
              </dt>
              <dd>
                {represented} <small>Petani</small>
              </dd>
            </div>
          </dl>
        )}
        {estimate && !estimate.stale && (
          <p className="estimate-note">
            <strong>Perkiraan panen {quantity(estimate.value, unit)}</strong>
            <br />
            {estimate.method} · {estimate.version} ·{" "}
            {stamp(estimate.calculated)}
            <br />
            Gunakan sebagai pertimbangan saat meninjau target.
          </p>
        )}
        <div className="panel-actions">
          {canMaintain && (
            <ActionLink to={actionTo("pertahankan")} secondary icon={Check}>
              Pertahankan Rencana
            </ActionLink>
          )}
          {canRevise && (
            <ActionLink to={actionTo("revisi")} icon={Pencil}>
              Ubah Rencana
            </ActionLink>
          )}
        </div>
      </section>
      {showForm && (
        <WorkForm
          key={action}
          title={revise ? "Ubah Rencana" : "Pertahankan Rencana"}
          description={
            represented
              ? `Atas nama ${represented} · ${description}`
              : description
          }
          cancelTo={actionTo("tinjau")}
          submitLabel={revise ? "Simpan Perubahan" : "Pertahankan Rencana"}
          success={maintained}
          warning={`Target berlaku ${quantity(reviewPlan.target_berlaku.jumlah, unit)} · ${day(reviewPlan.target_berlaku.tanggal)}.`}
          initial={revise ? targetDraft(reviewPlan) : {}}
          fields={
            revise
              ? (values) => {
                  const changed =
                    changedDate(values, reviewPlan) ||
                    changedQuantity(values, reviewPlan);
                  return [
                    {
                      name: dateField,
                      label: "Tanggal target",
                      kind: "date",
                      required: true,
                      min: plantedOn,
                    },
                    {
                      name: quantityField,
                      label: "Jumlah target",
                      kind: "quantity",
                      unit,
                      required: true,
                    },
                    {
                      name: reasonField,
                      label: "Alasan Perubahan",
                      kind: "textarea",
                      required: changed,
                      minLength: changed ? 10 : undefined,
                      maxLength: 500,
                      wide: true,
                      hint: changed
                        ? "Minimal 10 karakter."
                        : "Wajib jika target berubah.",
                    },
                  ];
                }
              : [notes]
          }
          onConflict={async (values) => {
            const current = await loadPlan();
            setLatestPlan(current);
            if (!revise) return;
            const currentDraft = targetDraft(current);
            return {
              ...values,
              [dateField]: changedDate(values, reviewPlan)
                ? values[dateField]
                : currentDraft[dateField],
              [quantityField]: changedQuantity(values, reviewPlan)
                ? values[quantityField]
                : currentDraft[quantityField],
            };
          }}
          submissionScope={String(reviewPlan.versi)}
          submit={async (values, key) => {
            const result = await post<{ decision: "maintain" | "revise" }>(
              endpoint + "/tinjauan",
              {
                versi: reviewPlan.versi,
                keputusan: revise ? "revisi" : "pertahankan",
                status_analitik: analytics?.status ?? "unavailable",
                id_perkiraan: analytics?.reference?.id,
                referensi_tinjauan: analytics?.reference?.proof,
                catatan: values.catatan || null,
                revisi: revise
                  ? {
                      tanggal_target_baru: values[dateField],
                      jumlah_target_baru: parseQuantity(values[quantityField]),
                      alasan: values[reasonField] || null,
                    }
                  : null,
              },
              key,
            );
            if (result.decision === "revise")
              return { success: "Perubahan rencana tersimpan." };
          }}
        />
      )}
    </>
  );
}
