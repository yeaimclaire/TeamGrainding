"""Local adapter seam for the provisional Yazid contract."""

from hmac import compare_digest, digest
from logging import getLogger
from secrets import token_bytes

from .contracts import UNITS
from .db import Plan
from .domain import Problem, current_target, owned

LOGGER = getLogger(__name__)


class AdvisoryAnalytics:
    def __init__(self, provider):
        self.provider = provider
        self.secret = token_bytes(32)

    def _reference(self, plan, actor, forecast_id):
        message = f"{plan.id}:{plan.versi}:{actor.id}:{forecast_id}".encode()
        return digest(self.secret, message, "sha256").hex()

    def read(self, session, actor, key):
        plan, _ = owned(session, actor, Plan, key)
        _, _, revision_id = current_target(session, plan)
        try:
            result = self.provider(plan.id, revision_id)
        except Exception:
            LOGGER.exception("Harvest analytics unavailable for plan %s", key)
            raise Problem(
                503, "ANALYTICS_UNAVAILABLE", "Perkiraan panen belum tersedia saat ini."
            ) from None
        if not isinstance(result, dict):
            return result
        # Only the scoped endpoint may issue a reference for the displayed estimate.
        payload = {
            name: value
            for name, value in result.items()
            if name != "referensi_tinjauan"
        }
        forecast = payload.get("perkiraan")
        if (
            isinstance(forecast, dict)
            and forecast.get("status") == "available"
            and payload.get("rencana_id") == plan.id
            and "revisi_id" in payload
            and payload["revisi_id"] == revision_id
            and isinstance(forecast.get("satuan"), dict)
            and forecast["satuan"].get("id") == plan.id_satuan
            and forecast["satuan"].get("kode") == UNITS[plan.id_satuan]["kode"]
        ):
            forecast_id = forecast.get("id_perkiraan")
            if type(forecast_id) is int and 0 < forecast_id <= 2**31 - 1:
                payload["referensi_tinjauan"] = self._reference(
                    plan, actor, forecast_id
                )
        return payload

    def linked_id(self, plan, actor, review):
        # Verification never calls the provider or changes the target.
        forecast_id, proof = review.id_perkiraan, review.referensi_tinjauan
        if (
            forecast_id
            and proof
            and compare_digest(
                proof.encode(), self._reference(plan, actor, forecast_id).encode()
            )
        ):
            return forecast_id
        return None


def insufficient_data(plan_id, revision_id):
    return {
        "rencana_id": plan_id,
        "revisi_id": revision_id,
        "perkiraan": {"status": "insufficient_data", "metode": "stub_demo"},
        "risiko": {"status": "insufficient_data"},
        "informasi_pemeriksaan": [],
        "saran_tindakan": [],
    }
