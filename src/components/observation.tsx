import { day } from "../format";
import type { Observation } from "../types";
import { Badge, spreadLabels } from "./ui";

export function ObservationSummary({
  observation,
}: {
  observation: Observation;
}) {
  return (
    <div className="observation">
      <div>
        <strong>{observation.kategori}</strong>
        <p className="muted">{day(observation.tanggal_pengamatan)}</p>
      </div>
      {observation.sebaran !== "tidak_dinilai" && (
        <Badge>{spreadLabels[observation.sebaran]}</Badge>
      )}
      {observation.catatan && (
        <p className="observation-note">{observation.catatan}</p>
      )}
    </div>
  );
}
