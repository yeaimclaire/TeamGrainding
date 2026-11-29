"""Provisional demo contracts and master choices."""

import re
from datetime import date
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import (
    BaseModel,
    BeforeValidator,
    ConfigDict,
    Field,
    SerializerFunctionWrapHandler,
    StringConstraints,
    model_serializer,
    model_validator,
)

Quantity = Annotated[Decimal, BeforeValidator(lambda value: decimal_string(value))]
Note = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]
Reason = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=10, max_length=500)
]
PositiveId = Annotated[int, Field(strict=True, gt=0)]
CalendarDate = Annotated[date, BeforeValidator(lambda value: calendar_string(value))]
AnalyticsStatus = Literal[
    "available", "insufficient_data", "error", "out_of_scope", "unavailable"
]
ResidueStatus = Literal["perlu_tindak_lanjut", "direncanakan", "sebagian", "selesai"]

UNITS = {
    1: {"id": 1, "kode": "kg", "label": "Kilogram"},
    2: {"id": 2, "kode": "g", "label": "Gram"},
}
CATEGORIES = {
    1: "Daun menguning",
    2: "Tanaman layu",
    3: "Daun rusak",
    4: "Tidak ada perubahan terlihat",
    5: "Kondisi lain",
}
METHODS = {
    1: "Dikomposkan",
    2: "Dibawa ke TPS",
    3: "Dimanfaatkan sebagai pakan",
    4: "Lainnya",
}


def calendar_string(value):
    if not isinstance(value, str) or not re.fullmatch(
        r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value
    ):
        raise ValueError("Masukkan tanggal yang valid.")
    return value


def decimal_string(value):
    if not isinstance(value, str) or not re.fullmatch(
        r"[0-9]{1,10}(?:\.[0-9]{1,2})?", value
    ):
        raise ValueError("Masukkan jumlah dengan maksimal dua angka di belakang koma.")
    value = Decimal(value)
    if value <= 0:
        raise ValueError("Jumlah harus lebih dari 0.")
    return value


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class PlanInput(Input):
    tanggal_target: CalendarDate
    jumlah_target: Quantity
    id_satuan: PositiveId


class RevisionInput(Input):
    tanggal_target_baru: CalendarDate | None = None
    jumlah_target_baru: Quantity | None = None
    alasan: Note | None = None


class ReviewInput(Input):
    keputusan: Literal["pertahankan", "revisi", "maintain", "revise"]
    versi: PositiveId
    revisi: RevisionInput | None = None
    catatan: Note | None = None
    id_perkiraan: PositiveId | None = None
    referensi_tinjauan: Annotated[str, StringConstraints(max_length=64)] | None = None
    status_analitik: AnalyticsStatus = "insufficient_data"

    @model_serializer(mode="wrap")
    def serialize_review(self, serialize: SerializerFunctionWrapHandler):
        body = serialize(self)
        if self.referensi_tinjauan is None:
            # Preserve the fingerprint used by existing idempotency receipts.
            body.pop("referensi_tinjauan", None)
        return body

    @model_validator(mode="after")
    def match_decision(self):
        if (self.keputusan in {"revisi", "revise"}) != (self.revisi is not None):
            raise ValueError("Lengkapi perubahan sesuai keputusan yang dipilih.")
        return self


class HarvestInput(Input):
    tanggal_panen: CalendarDate
    jumlah_aktual: Quantity
    id_satuan: PositiveId | None = None
    catatan: Note | None = None


class ObservationInput(Input):
    tanggal_pengamatan: CalendarDate
    id_kategori: PositiveId
    sebaran: Literal["sedikit", "sebagian", "luas", "tidak_dinilai"] = "tidak_dinilai"
    catatan: Note | None = None


class ResidueInput(Input):
    asal: Literal["pemangkasan", "pemeliharaan", "panen", "lainnya"]
    id_realisasi: PositiveId | None = None
    tanggal_pencatatan: CalendarDate
    jenis_bahan: Annotated[str, StringConstraints(min_length=1, max_length=80)]
    kondisi_bahan: Literal["segar", "layu", "kering", "membusuk"]
    jumlah_perkiraan: Quantity | None = None
    id_satuan: PositiveId
    catatan: Note | None = None


class TreatmentInput(Input):
    jenis: Literal["rencana", "realisasi"]
    id_metode: PositiveId
    tanggal: CalendarDate
    jumlah: Quantity | None = None
    id_satuan: PositiveId | None = None
    tujuan_lokasi: Annotated[str, StringConstraints(max_length=160)] | None = None
    id_penanggung_jawab: PositiveId | None = None
    catatan: Note | None = None


class ReasonInput(Input):
    alasan: Reason


class ClosePlanInput(ReasonInput):
    tindakan: Literal["ditutup", "dibatalkan"] = "ditutup"
