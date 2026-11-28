"""Curated records for exercising the isolated local workspace."""

from dataclasses import dataclass
from datetime import date, datetime, timedelta
from decimal import Decimal

from sqlalchemy import func, select

from .db import (
    DEMO_MANAGER_ID,
    Audit,
    Cultivation,
    Farmer,
    Field,
    Harvest,
    Observation,
    Plan,
    Residue,
    Review,
    Revision,
    SampleBatch,
    Treatment,
    today,
)

BATCH = "november-2026-cultivation-records"


@dataclass(frozen=True)
class HarvestSample:
    target_day: int
    target_kg: int
    actual: tuple[tuple[int, str], ...] = ()
    closed: bool = False
    revised_kg: int | None = None


@dataclass(frozen=True)
class PlotSample:
    farmer: str
    field: str
    crop: str
    planted: int
    observation: str
    pruning: str
    status: str
    plans: tuple[HarvestSample, ...]


PLOTS = (
    PlotSample(
        "Pak Sinta",
        "Blok A-1",
        "Cabai rawit",
        -116,
        "Buah di sisi timur mulai memerah. Petik bertahap setiap tiga hari.",
        "Daun dan ranting cabai",
        "direncanakan",
        (
            HarvestSample(
                -42, 65, ((-47, "21"), (-44, "24"), (-41, "18.5")), closed=True
            ),
            HarvestSample(
                -9, 85, ((-14, "27.5"), (-11, "30"), (-7, "20.5")), revised_kg=80
            ),
            HarvestSample(7, 95),
        ),
    ),
    PlotSample(
        "Pak Sinta",
        "Blok C-3",
        "Pakcoy",
        -62,
        "Ukuran tanaman merata. Sisakan dua bedeng untuk petikan berikutnya.",
        "Daun terluar pakcoy",
        "selesai",
        (
            HarvestSample(-31, 130, ((-33, "65.5"), (-31, "64.5")), closed=True),
            HarvestSample(-6, 115, ((-8, "48"), (-5, "38"))),
        ),
    ),
    PlotSample(
        "Bu Lestari",
        "Blok B-1",
        "Mentimun",
        -103,
        "Buah siap petik di sebagian besar bedeng. Penyiraman dilakukan pagi hari.",
        "Sulur dan daun mentimun",
        "sebagian",
        (
            HarvestSample(-46, 170, ((-48, "80"), (-45, "94")), closed=True),
            HarvestSample(-14, 185, ((-16, "86"), (-13, "72.5"))),
            HarvestSample(9, 190),
        ),
    ),
    PlotSample(
        "Pak Damar",
        "Blok D-1",
        "Tomat",
        -101,
        "Buah matang di bedeng tengah. Bagian ujung lahan menyusul akhir minggu.",
        "Tunas samping tomat",
        "perlu_tindak_lanjut",
        (
            HarvestSample(-29, 150, ((-33, "53"), (-28, "99")), closed=True),
            HarvestSample(-3, 155, ((-6, "71.5"), (-2, "55")), revised_kg=145),
        ),
    ),
    PlotSample(
        "Pak Arif",
        "Blok E-2",
        "Cabai merah",
        -125,
        "Buah dipilah menurut tingkat kematangan sebelum ditimbang.",
        "Ranting kering cabai",
        "selesai",
        (
            HarvestSample(-35, 95, ((-38, "41.5"), (-35, "52")), closed=True),
            HarvestSample(-1, 110, ((-4, "50"), (-1, "46.5"))),
            HarvestSample(11, 120),
        ),
    ),
)


def timestamp(day: date):
    return datetime.combine(day, datetime.min.time()).replace(hour=3)


def next_id(session, model):
    return (session.scalar(select(func.max(model.id))) or 0) + 1


def insert(session, model, **values):
    record = model(**values)
    session.add(record)
    session.flush()
    return record


def add_plan(session, context, sample, anchor):
    def day(offset):
        return anchor + timedelta(days=offset)

    plan = insert(
        session,
        Plan,
        id_tanam=context.id,
        tanggal_target=day(sample.target_day),
        jumlah_target=Decimal(sample.target_kg),
        id_satuan=1,
        versi=2 if sample.revised_kg else 1,
        created_by=context.id_petani,
        created_at=timestamp(day(sample.target_day - 19)),
    )
    if sample.revised_kg:
        reviewed_at = timestamp(day(sample.target_day - 5))
        note = "Target disesuaikan setelah pengecekan buah yang siap dipetik."
        review = insert(
            session,
            Review,
            id_rencana=plan.id,
            keputusan="revisi",
            status_analitik="unavailable",
            catatan=note,
            created_by=context.id_petani,
            created_at=reviewed_at,
        )
        session.add(
            Revision(
                id_rencana=plan.id,
                id_tinjauan=review.id,
                tanggal_target_lama=plan.tanggal_target,
                tanggal_target_baru=plan.tanggal_target,
                jumlah_target_lama=plan.jumlah_target,
                jumlah_target_baru=Decimal(sample.revised_kg),
                alasan=note,
                created_by=context.id_petani,
                created_at=reviewed_at,
            )
        )
    harvests = [
        insert(
            session,
            Harvest,
            id_rencana=plan.id,
            tanggal_panen=day(offset),
            jumlah_aktual=Decimal(amount),
            catatan=f"Petikan ke-{index} ditimbang setelah pemilahan.",
            created_by=context.id_petani,
            created_at=timestamp(day(offset)),
        )
        for index, (offset, amount) in enumerate(sample.actual, start=1)
    ]
    if sample.closed:
        closed_at = timestamp(max(plan.tanggal_target, harvests[-1].tanggal_panen))
        reason = "Seluruh petikan untuk rencana ini sudah tercatat."
        plan.status = "ditutup"
        plan.ditutup_at = closed_at
        plan.ditutup_oleh = DEMO_MANAGER_ID
        plan.ditutup_alasan = reason
        session.add(
            Audit(
                jenis="ditutup",
                entity="rencana",
                entity_id=plan.id,
                alasan=reason,
                actor_id=DEMO_MANAGER_ID,
                created_at=closed_at,
            )
        )
    return harvests


def add_residue(
    session, context, material, amount, recorded, anchor, status, *, harvest=None
):
    residue = insert(
        session,
        Residue,
        id_tanam=context.id,
        id_realisasi=harvest.id if harvest else None,
        asal="panen" if harvest else "pemangkasan",
        tanggal_pencatatan=recorded,
        jenis_bahan=material,
        kondisi_bahan="segar" if harvest else "layu",
        jumlah_perkiraan=Decimal(amount),
        id_satuan=1,
        created_by=context.id_petani,
        created_at=timestamp(recorded),
    )
    if status == "perlu_tindak_lanjut":
        return

    planned = recorded + timedelta(days=2)
    session.add(
        Treatment(
            id_residu=residue.id,
            jenis="rencana",
            id_metode=1,
            tanggal=planned,
            jumlah=Decimal(amount),
            tujuan_lokasi="Bak kompos kelompok",
            id_penanggung_jawab=context.id_petani,
            created_by=context.id_petani,
            created_at=timestamp(recorded),
        )
    )
    if status in {"sebagian", "selesai"}:
        worked = min(planned, anchor)
        quantity = Decimal(amount) if status == "selesai" else Decimal(amount) / 2
        session.add(
            Treatment(
                id_residu=residue.id,
                jenis="realisasi",
                id_metode=1,
                tanggal=worked,
                jumlah=quantity,
                tujuan_lokasi="Bak kompos kelompok",
                id_penanggung_jawab=context.id_petani,
                catatan="Bahan dipilah sebelum dimasukkan ke bak kompos.",
                created_by=context.id_petani,
                created_at=timestamp(worked),
            )
        )


def load_extended_records(session):
    if session.get(SampleBatch, BATCH):
        return

    anchor = min(today(), date(2026, 11, 28))
    farmers = {"Pak Sinta": 1}
    for index, plot in enumerate(PLOTS):
        if plot.farmer not in farmers:
            farmer = insert(
                session,
                Farmer,
                id=next_id(session, Farmer),
                nama=plot.farmer,
                peran="petani",
                kelompok=1,
            )
            farmers[plot.farmer] = farmer.id
        field = insert(
            session, Field, id=next_id(session, Field), nama=plot.field, kelompok=1
        )
        context = insert(
            session,
            Cultivation,
            id=next_id(session, Cultivation),
            id_petani=farmers[plot.farmer],
            id_lahan=field.id,
            komoditas=plot.crop,
            tanggal_tanam=anchor + timedelta(days=plot.planted),
        )
        latest = None
        for sample in plot.plans:
            harvests = add_plan(session, context, sample, anchor)
            if harvests:
                latest = harvests[-1]
        observed = anchor - timedelta(days=8 + index)
        session.add(
            Observation(
                id_tanam=context.id,
                tanggal_pengamatan=observed,
                id_kategori=4,
                sebaran="tidak_dinilai",
                catatan=plot.observation,
                created_by=context.id_petani,
                created_at=timestamp(observed),
            )
        )
        add_residue(
            session,
            context,
            plot.pruning,
            10 + index * 2,
            observed,
            anchor,
            plot.status,
        )
        if latest:
            add_residue(
                session,
                context,
                f"{plot.crop} afkir",
                4 + index,
                latest.tanggal_panen,
                anchor,
                "sebagian" if index % 2 else "perlu_tindak_lanjut",
                harvest=latest,
            )
    session.add(SampleBatch(name=BATCH))
