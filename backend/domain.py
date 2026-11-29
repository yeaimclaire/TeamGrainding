"""Object scope, permissions, and projections shared by the farmer routes."""

from dataclasses import dataclass
from datetime import UTC, timedelta
from decimal import Decimal

from sqlalchemy import select

from .contracts import CATEGORIES, METHODS, UNITS
from .db import (
    Audit,
    Cultivation,
    Farmer,
    Field,
    Harvest,
    Plan,
    Residue,
    Review,
    ReviewAttribution,
    Revision,
    Treatment,
    today,
    utcnow,
)

FARMER_ACTIONS = frozenset(
    {
        "create_plan",
        "review_plan",
        "revise_plan",
        "create_harvest",
        "create_observation",
        "create_residue",
        "create_treatment",
        "void_record",
        "close_residue",
    }
)
PERMISSIONS = {
    "petani": FARMER_ACTIONS,
    "pengurus": FARMER_ACTIONS | {"close_plan", "reopen_plan", "reopen_residue"},
}
VOID_WINDOW_DAYS = 7


@dataclass(frozen=True)
class Actor:
    id: int
    nama: str
    peran: str
    kelompok: int


class Problem(Exception):
    def __init__(self, status, code, message, fields=None):
        self.status, self.code, self.message = status, code, message
        self.fields = fields or []


def invalid(field, message):
    raise Problem(
        422,
        "VALIDATION_ERROR",
        "Periksa kembali isian Anda.",
        [{"field": field, "code": "INVALID_VALUE", "message": message}],
    )


def missing():
    raise Problem(404, "NOT_FOUND", "Catatan ini tidak ditemukan.")


def conflict(message, code="INVALID_STATE"):
    raise Problem(409, code, message)


def permitted(actor, action):
    return action in PERMISSIONS.get(actor.peran, ())


def require(actor, action):
    if not permitted(actor, action):
        raise Problem(
            403, "FORBIDDEN", "Peran Anda tidak memiliki izin untuk tindakan ini."
        )


def scope(actor):
    query = select(Cultivation).join(Field)
    if actor.peran == "petani":
        return query.where(Cultivation.id_petani == actor.id)
    if actor.peran == "pengurus":
        return query.join(Farmer, Farmer.id == Cultivation.id_petani).where(
            Field.kelompok == actor.kelompok, Farmer.kelompok == actor.kelompok
        )
    return query.where(False)


def context_for(session, actor, key):
    context = session.scalar(scope(actor).where(Cultivation.id == key))
    if context is None:
        missing()
    return context


def owned(session, actor, model, key):
    row = session.get(model, key)
    if row is None:
        missing()
    if isinstance(row, Harvest):
        _, context = owned(session, actor, Plan, row.id_rencana)
    elif isinstance(row, Treatment):
        _, context = owned(session, actor, Residue, row.id_residu)
    else:
        context = context_for(session, actor, row.id_tanam)
    return row, context


def member(session, actor, context, key):
    person = session.get(Farmer, key)
    if person is None or not (
        person.id == context.id_petani
        or (actor.peran == "pengurus" and person.kelompok == actor.kelompok)
    ):
        invalid("id_penanggung_jawab", "Pilih penanggung jawab dari konteks tanam ini.")
    return person


def require_choice(choices, field, value):
    if value not in choices:
        invalid(field, "Pilih salah satu pilihan yang tersedia.")


def compatible(expected, requested):
    if requested is not None and requested != expected:
        invalid("id_satuan", "Gunakan satuan yang sama dengan catatan induk.")


def date_in_context(context, value, field, *, past=False, earliest=None):
    if past and value > today():
        invalid(field, "Tanggal tidak boleh setelah hari ini.")
    if value < (earliest or context.tanggal_tanam):
        invalid(
            field,
            "Tanggal tidak boleh sebelum tanggal tanam atau tanggal catatan asal.",
        )


def active(plan):
    if plan.status != "aktif":
        conflict("Rencana ini sudah ditutup. Catatan hanya dapat dilihat.")


def can_void(actor, row):
    return permitted(actor, "void_record") and (
        actor.peran == "pengurus"
        or (
            actor.id == row.created_by
            and row.created_at >= utcnow() - timedelta(days=VOID_WINDOW_DAYS)
        )
    )


def write_audit(session, actor, entity, row, kind, reason):
    session.add(
        Audit(
            jenis=kind,
            entity=entity,
            entity_id=row.id,
            alasan=reason,
            actor_id=actor.id,
        )
    )


def entry(session, entity, **values):
    row = entity(**values)
    session.add(row)
    session.flush()
    return row


def amount(value):
    return None if value is None else f"{value:.2f}"


def timestamp(value):
    return None if value is None else value.replace(tzinfo=UTC).isoformat()


def who(session, key):
    if key is None:
        return None
    farmer = session.get(Farmer, key)
    return {"id": farmer.id, "nama": farmer.nama}


def authored(session, row):
    return {
        "created_at": timestamp(row.created_at),
        "oleh": who(session, row.created_by),
    }


def voided(session, row):
    return {
        "dibatalkan_at": timestamp(row.dibatalkan_at),
        "dibatalkan_oleh": who(session, row.dibatalkan_oleh),
        "dibatalkan_alasan": row.dibatalkan_alasan,
    }


def closing(session, row):
    return {
        "ditutup_at": timestamp(row.ditutup_at),
        "ditutup_oleh": who(session, row.ditutup_oleh),
        "ditutup_alasan": row.ditutup_alasan,
    }


def context_view(session, row):
    field = session.get(Field, row.id_lahan)
    return {
        "id_tanam": row.id,
        "lahan": field.nama,
        "komoditas": row.komoditas,
        "tanggal_tanam": row.tanggal_tanam,
        "petani": who(session, row.id_petani),
    }


def current_target(session, plan):
    revision = session.scalar(
        select(Revision)
        .where(Revision.id_rencana == plan.id)
        .order_by(Revision.id.desc())
        .limit(1)
    )
    if revision:
        return revision.tanggal_target_baru, revision.jumlah_target_baru, revision.id
    return plan.tanggal_target, plan.jumlah_target, None


def plan_view(session, row):
    target_date, quantity, revision_id = current_target(session, row)
    amounts = session.scalars(
        select(Harvest.jumlah_aktual).where(
            Harvest.id_rencana == row.id, Harvest.dibatalkan_at.is_(None)
        )
    ).all()
    return {
        "id_rencana": row.id,
        "id_tanam": row.id_tanam,
        "status": row.status,
        "versi": row.versi,
        "id_revisi": revision_id,
        "target_awal": {
            "tanggal": row.tanggal_target,
            "jumlah": amount(row.jumlah_target),
        },
        "target_berlaku": {"tanggal": target_date, "jumlah": amount(quantity)},
        "satuan": UNITS[row.id_satuan],
        "total_realisasi": amount(sum(amounts, Decimal(0))),
        "jumlah_realisasi": len(amounts),
        **authored(session, row),
        **closing(session, row),
    }


def harvest_view(session, row, actor):
    plan = session.get(Plan, row.id_rencana)
    return {
        "id_realisasi": row.id,
        "id_rencana": row.id_rencana,
        "tanggal_panen": row.tanggal_panen,
        "jumlah_aktual": amount(row.jumlah_aktual),
        "catatan": row.catatan,
        "satuan": UNITS[plan.id_satuan],
        "bisa_batal": row.dibatalkan_at is None
        and plan.status == "aktif"
        and can_void(actor, row)
        and not session.scalar(
            select(Residue.id).where(Residue.id_realisasi == row.id).limit(1)
        ),
        **authored(session, row),
        **voided(session, row),
    }


def observation_view(session, row):
    return {
        "id_pengamatan": row.id,
        "id_tanam": row.id_tanam,
        "tanggal_pengamatan": row.tanggal_pengamatan,
        "kategori": CATEGORIES[row.id_kategori],
        "sebaran": row.sebaran,
        "catatan": row.catatan,
        **authored(session, row),
    }


def treatment_view(session, row, actor, residue):
    return {
        "id_penanganan": row.id,
        "jenis": row.jenis,
        "metode": METHODS[row.id_metode],
        "tanggal": row.tanggal,
        "jumlah": amount(row.jumlah),
        "tujuan_lokasi": row.tujuan_lokasi,
        "catatan": row.catatan,
        "penanggung_jawab": who(session, row.id_penanggung_jawab),
        "bisa_batal": not row.dibatalkan_at
        and can_void(actor, row)
        and not residue.ditutup_at,
        **authored(session, row),
        **voided(session, row),
    }


def residue_view(session, row, actor, *, detail=False):
    rows = session.scalars(
        select(Treatment)
        .where(Treatment.id_residu == row.id)
        .order_by(Treatment.tanggal.desc(), Treatment.id.desc())
    ).all()
    planned = sum(
        (
            item.jumlah
            for item in rows
            if item.jenis == "rencana"
            and not item.dibatalkan_at
            and item.jumlah is not None
        ),
        Decimal(0),
    )
    treated = sum(
        (
            item.jumlah
            for item in rows
            if item.jenis == "realisasi" and not item.dibatalkan_at
        ),
        Decimal(0),
    )
    estimate = row.jumlah_perkiraan
    remaining = None if estimate is None else max(estimate - treated, Decimal(0))
    if row.ditutup_at or remaining == 0:
        status = "selesai"
    elif treated > 0:
        status = "sebagian"
    elif any(item.jenis == "rencana" and not item.dibatalkan_at for item in rows):
        status = "direncanakan"
    else:
        status = "perlu_tindak_lanjut"
    view = {
        "id_residu": row.id,
        "id_tanam": row.id_tanam,
        "id_realisasi": row.id_realisasi,
        "asal": row.asal,
        "tanggal_pencatatan": row.tanggal_pencatatan,
        "jenis_bahan": row.jenis_bahan,
        "kondisi_bahan": row.kondisi_bahan,
        "jumlah_perkiraan": amount(estimate),
        "satuan": UNITS[row.id_satuan],
        "catatan": row.catatan,
        "status": status,
        "total_direncanakan": amount(planned),
        "total_ditangani": amount(treated),
        "sisa_perkiraan": amount(remaining),
        **authored(session, row),
        **closing(session, row),
    }
    if detail:
        view["penanganan"] = [
            treatment_view(session, item, actor, row) for item in rows
        ]
        if row.id_realisasi:
            view["realisasi"] = harvest_view(
                session, session.get(Harvest, row.id_realisasi), actor
            )
        view["audit"] = audit_view(session, "residu", row.id)
    return view


def audit_view(session, entity, key):
    rows = session.scalars(
        select(Audit)
        .where(Audit.entity == entity, Audit.entity_id == key)
        .order_by(Audit.id.desc())
    )
    return [
        {
            "id": row.id,
            "jenis": row.jenis,
            "waktu": timestamp(row.created_at),
            "oleh": who(session, row.actor_id),
            "alasan": row.alasan,
        }
        for row in rows
    ]


def plan_timeline(session, plan, actor):
    def selection(model):
        return session.scalars(select(model).where(model.id_rencana == plan.id))

    attributions = dict(
        session.execute(
            select(ReviewAttribution.id_tinjauan, ReviewAttribution.id_petani)
            .join(Review)
            .where(Review.id_rencana == plan.id)
        ).all()
    )

    def event(kind, row, data, review_id=None):
        represented = attributions.get(review_id)
        return {
            "id": f"{kind}-{row.id}",
            "jenis": kind,
            "waktu": timestamp(row.created_at),
            "oleh": who(session, row.created_by),
            "data": data,
            **({"atas_nama": who(session, represented)} if represented else {}),
        }

    events = [
        event(
            "dibuat",
            plan,
            {"tanggal": plan.tanggal_target, "jumlah": amount(plan.jumlah_target)},
        )
    ]
    for review in selection(Review):
        events.append(
            event(
                "tinjauan",
                review,
                {
                    "keputusan": review.keputusan,
                    "decision": review_decision(review.keputusan),
                    "catatan": review.catatan,
                    "status_analitik": review.status_analitik,
                    "id_perkiraan": review.id_perkiraan,
                },
                review.id,
            )
        )
    for revision in selection(Revision):
        events.append(
            event(
                "revisi",
                revision,
                {
                    "tanggal_lama": revision.tanggal_target_lama,
                    "tanggal_baru": revision.tanggal_target_baru,
                    "jumlah_lama": amount(revision.jumlah_target_lama),
                    "jumlah_baru": amount(revision.jumlah_target_baru),
                    "alasan": revision.alasan,
                },
                revision.id_tinjauan,
            )
        )
    for harvest in selection(Harvest):
        events.append(
            event("realisasi", harvest, harvest_view(session, harvest, actor))
        )
        if harvest.dibatalkan_at:
            events.append(
                {
                    "id": f"batal-{harvest.id}",
                    "jenis": "realisasi_batal",
                    "waktu": timestamp(harvest.dibatalkan_at),
                    "oleh": who(session, harvest.dibatalkan_oleh),
                    "data": {"alasan": harvest.dibatalkan_alasan},
                }
            )
    events.extend(
        {**item, "id": f"audit-{item['id']}", "data": {"alasan": item["alasan"]}}
        for item in audit_view(session, "rencana", plan.id)
    )
    return sorted(events, key=lambda item: item["waktu"], reverse=True)


def review_decision(value):
    return "revise" if value == "revisi" else "maintain"
