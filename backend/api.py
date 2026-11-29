"""Farmer workflow API. All writes are atomic and replayable within the demo."""

import hashlib
import os
from contextlib import asynccontextmanager
from datetime import timedelta
from typing import Annotated
from uuid import UUID, uuid4

from fastapi import Depends, FastAPI, Query, Request, Response
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from .analytics import AdvisoryAnalytics, insufficient_data
from .contracts import (
    CATEGORIES,
    METHODS,
    UNITS,
    ClosePlanInput,
    HarvestInput,
    ObservationInput,
    PlanInput,
    ReasonInput,
    ResidueInput,
    ResidueStatus,
    ReviewInput,
    TreatmentInput,
)
from .db import (
    DEFAULT_DATABASE,
    Cultivation,
    Farmer,
    Harvest,
    Observation,
    Plan,
    Receipt,
    Residue,
    Review,
    ReviewAttribution,
    Revision,
    Treatment,
    initialize,
    lock_writes,
    make_engine,
    utcnow,
)
from .domain import (
    PERMISSIONS,
    Actor,
    Problem,
    active,
    can_void,
    compatible,
    conflict,
    context_for,
    context_view,
    current_target,
    date_in_context,
    entry,
    harvest_view,
    invalid,
    member,
    observation_view,
    owned,
    permitted,
    plan_timeline,
    plan_view,
    require,
    require_choice,
    residue_view,
    review_decision,
    scope,
    timestamp,
    who,
    write_audit,
)
from .manager import manager_router

PREFIX = "/api/v1"


def get_session(request: Request):
    with Session(request.app.state.engine, expire_on_commit=False) as session:
        yield session


def current_actor(request: Request):
    # This adapter accepts only the seeded demo identity. Coordinator auth supplies this dependency later.
    if not request.app.state.demo:
        raise Problem(
            401, "FARMER_SESSION", "Masuk ke ruang kerja Petani terlebih dahulu."
        )
    with Session(request.app.state.engine) as session:
        row = session.get(Farmer, 1)
        if row is None or row.peran != "petani":
            raise Problem(401, "FARMER_SESSION", "Ruang kerja Petani belum tersedia.")
        return Actor(row.id, row.nama, row.peran, row.kelompok)


Db = Annotated[Session, Depends(get_session)]
Me = Annotated[Actor, Depends(current_actor)]
Cursor = Annotated[int, Query(ge=0)]


def problem_response(error):
    return JSONResponse(
        {
            "error": {
                "code": error.code,
                "message": error.message,
                "fields": error.fields,
                "request_id": str(uuid4()),
            }
        },
        status_code=error.status,
    )


def mutate(session, actor, request, payload, apply, status=201, *, replay_check=None):
    key = request.headers.get("Idempotency-Key", "")
    try:
        if UUID(key).version != 4:
            raise ValueError()
    except ValueError:
        raise Problem(
            400, "BAD_REQUEST", "Kunci penyimpanan tidak valid. Muat ulang halaman."
        ) from None
    key = str(UUID(key))
    fingerprint = hashlib.sha256(
        f"{actor.peran}:{actor.kelompok}:{sorted(PERMISSIONS.get(actor.peran, ()))}"
        f"\n{request.url.path}\n{payload.model_dump_json()}".encode()
    ).hexdigest()
    lock_writes(session)
    now = utcnow()
    session.execute(delete(Receipt).where(Receipt.expires_at <= now))
    receipt = session.get(Receipt, (actor.id, key))
    if receipt is not None:
        if receipt.fingerprint != fingerprint:
            conflict(
                "Kode penyimpanan sudah dipakai untuk catatan lain.",
                "IDEMPOTENCY_CONFLICT",
            )
        if replay_check is not None:
            replay_check()
        return JSONResponse(receipt.response, status_code=status)
    response = jsonable_encoder(apply())
    session.add(
        Receipt(
            actor_id=actor.id,
            key=key,
            fingerprint=fingerprint,
            response=response,
            expires_at=now + timedelta(hours=24),
        )
    )
    session.commit()
    return JSONResponse(response, status_code=status)


def page(rows, view, key):
    cutoff = 30
    batch = rows[:cutoff]
    return {
        "items": [view(row) for row in batch],
        "next_cursor": str(key(batch[-1])) if len(rows) > cutoff else None,
    }


def select_page(session, query, identity, cursor):
    return session.scalars(
        query.where(identity > cursor).order_by(identity).limit(31)
    ).all()


def read_context(session, actor, row):
    plans = session.scalars(select(Plan).where(Plan.id_tanam == row.id)).all()
    residues = session.scalars(select(Residue).where(Residue.id_tanam == row.id)).all()
    last = session.scalar(
        select(Observation)
        .where(Observation.id_tanam == row.id)
        .order_by(Observation.tanggal_pengamatan.desc(), Observation.id.desc())
        .limit(1)
    )
    statuses = [residue_view(session, item, actor)["status"] for item in residues]
    return {
        **context_view(session, row),
        "ringkasan": {
            "rencana_aktif": sum(plan.status == "aktif" for plan in plans),
            "residu_perlu_tindakan": sum(status != "selesai" for status in statuses),
            "pengamatan_terakhir": observation_view(session, last) if last else None,
        },
    }


def create_app(
    database_url=None,
    *,
    schema=None,
    demo=True,
    analytics_provider=insufficient_data,
    extended_samples=False,
):
    schema = schema or os.getenv("GRAINDING_DEMO_SCHEMA", "grainding_demo")
    engine = make_engine(
        database_url or os.getenv("GRAINDING_DEMO_DATABASE_URL", DEFAULT_DATABASE),
        schema,
    )

    @asynccontextmanager
    async def lifespan(_):
        initialize(engine, schema, demo, extended_samples=extended_samples)
        try:
            yield
        finally:
            engine.dispose()

    app = FastAPI(title="Grainding · API", lifespan=lifespan)
    app.state.engine = engine
    app.state.demo = demo
    advisory = AdvisoryAnalytics(analytics_provider)

    @app.exception_handler(Problem)
    async def domain_error(_, error):
        return problem_response(error)

    @app.exception_handler(RequestValidationError)
    async def validation_error(_, error):
        issues = error.errors()
        if any(item["type"] == "json_invalid" for item in issues):
            return problem_response(
                Problem(400, "BAD_REQUEST", "Format catatan tidak dapat dibaca.")
            )
        messages = {
            "missing": "Isi bagian ini.",
            "date_from_datetime_parsing": "Masukkan tanggal yang valid.",
            "date_parsing": "Masukkan tanggal yang valid.",
            "literal_error": "Pilih salah satu pilihan yang tersedia.",
            "string_too_short": "Isi bagian ini sesuai petunjuk.",
            "string_too_long": "Pendekkan isian sesuai batas karakter.",
            "extra_forbidden": "Isian ini tidak didukung.",
        }
        fields = []
        for issue in issues:
            loc = ".".join(str(part) for part in issue["loc"][1:])
            error_type = issue["type"]
            message = messages.get(error_type, "Periksa kembali isian ini.")
            if error_type == "value_error":
                message = str(issue["ctx"]["error"])
            fields.append(
                {"field": loc, "code": error_type.upper(), "message": message}
            )
        return problem_response(
            Problem(422, "VALIDATION_ERROR", "Periksa kembali isian Anda.", fields)
        )

    @app.get(f"{PREFIX}/me")
    def me(actor: Me):
        return {
            "id": actor.id,
            "nama": actor.nama,
            "peran": actor.peran,
            "id_kelompok": actor.kelompok,
            "mode": "synthetic_demo",
            "izin": sorted(
                action
                for action in (
                    "create_plan",
                    "review_plan",
                    "revise_plan",
                    "create_harvest",
                    "create_observation",
                    "create_residue",
                    "create_treatment",
                    "void_record",
                    "close_residue",
                    "close_plan",
                    "reopen_plan",
                    "reopen_residue",
                )
                if permitted(actor, action)
            ),
        }

    @app.get(f"{PREFIX}/master")
    def master(actor: Me):
        return {
            "satuan": list(UNITS.values()),
            "kategori": [
                {"id": key, "label": label} for key, label in CATEGORIES.items()
            ],
            "metode": [
                {"id": key, "label": label}
                for key, label in sorted(METHODS.items(), key=lambda pair: pair[1])
            ],
        }

    @app.get(f"{PREFIX}/konteks-tanam")
    def contexts(session: Db, actor: Me, cursor: Cursor = 0):
        rows = select_page(session, scope(actor), Cultivation.id, cursor)
        return page(
            rows, lambda row: read_context(session, actor, row), lambda row: row.id
        )

    @app.get(f"{PREFIX}/konteks-tanam/{{key}}")
    def get_context(key: int, session: Db, actor: Me):
        return read_context(session, actor, context_for(session, actor, key))

    @app.get(f"{PREFIX}/konteks-tanam/{{key}}/rencana-panen")
    def plans(key: int, session: Db, actor: Me, cursor: Cursor = 0):
        context_for(session, actor, key)
        rows = select_page(
            session, select(Plan).where(Plan.id_tanam == key), Plan.id, cursor
        )
        return page(rows, lambda row: plan_view(session, row), lambda row: row.id)

    @app.post(f"{PREFIX}/konteks-tanam/{{key}}/rencana-panen", status_code=201)
    def create_plan(
        key: int, data: PlanInput, session: Db, actor: Me, request: Request
    ):
        def apply():
            context = context_for(session, actor, key)
            require(actor, "create_plan")
            date_in_context(context, data.tanggal_target, "tanggal_target")
            require_choice(UNITS, "id_satuan", data.id_satuan)
            row = entry(
                session, Plan, **data.model_dump(), id_tanam=key, created_by=actor.id
            )
            return plan_view(session, row)

        return mutate(session, actor, request, data, apply)

    @app.get(f"{PREFIX}/rencana-panen/{{key}}")
    def get_plan(key: int, session: Db, actor: Me):
        row, _ = owned(session, actor, Plan, key)
        return plan_view(session, row)

    @app.get(f"{PREFIX}/rencana-panen/{{key}}/linimasa")
    def timeline(key: int, session: Db, actor: Me):
        row, _ = owned(session, actor, Plan, key)
        return {"items": plan_timeline(session, row, actor)}

    @app.get(f"{PREFIX}/rencana-panen/{{key}}/analitik")
    def analytics(key: int, response: Response, session: Db, actor: Me):
        response.headers["Cache-Control"] = "no-store"
        return advisory.read(session, actor, key)

    @app.post(f"{PREFIX}/rencana-panen/{{key}}/tinjauan", status_code=201)
    def review_plan(
        key: int, data: ReviewInput, session: Db, actor: Me, request: Request
    ):
        def scoped_plan():
            return owned(session, actor, Plan, key)

        def apply():
            plan, context = scoped_plan()
            active(plan)
            if data.versi != plan.versi:
                conflict(
                    "Rencana sudah diubah. Muat data terbaru untuk melanjutkan.",
                    "VERSION_CONFLICT",
                )
            old_date, old_quantity, _ = current_target(session, plan)
            revision_input = data.revisi
            new_date = (
                (revision_input.tanggal_target_baru or old_date)
                if revision_input
                else old_date
            )
            new_quantity = (
                (revision_input.jumlah_target_baru or old_quantity)
                if revision_input
                else old_quantity
            )
            revise = (old_date, old_quantity) != (new_date, new_quantity)
            require(actor, "revise_plan" if revise else "review_plan")
            reason = revision_input.alasan if revision_input else None
            if revise:
                if new_date != old_date:
                    date_in_context(context, new_date, "revisi.tanggal_target_baru")
                if not reason or len(reason) < 10:
                    invalid(
                        "revisi.alasan",
                        "Masukkan alasan perubahan minimal 10 karakter.",
                    )
            review = entry(
                session,
                Review,
                id_rencana=key,
                keputusan="revisi" if revise else "pertahankan",
                id_perkiraan=advisory.linked_id(plan, actor, data),
                status_analitik=data.status_analitik,
                catatan=data.catatan,
                created_by=actor.id,
            )
            represented = context.id_petani if actor.peran == "pengurus" else None
            if represented is not None:
                session.add(
                    ReviewAttribution(id_tinjauan=review.id, id_petani=represented)
                )
            revision_id = None
            if revise:
                revision = entry(
                    session,
                    Revision,
                    id_rencana=key,
                    id_tinjauan=review.id,
                    tanggal_target_lama=old_date,
                    jumlah_target_lama=old_quantity,
                    tanggal_target_baru=new_date,
                    jumlah_target_baru=new_quantity,
                    alasan=reason,
                    created_by=actor.id,
                )
                plan.versi += 1
                revision_id = revision.id
            return {
                "id_tinjauan": review.id,
                "keputusan": review.keputusan,
                "decision": review_decision(review.keputusan),
                "id_revisi": revision_id,
                "id_perkiraan": review.id_perkiraan,
                "oleh": who(session, actor.id),
                "atas_nama": who(session, represented)
                if represented is not None
                else None,
                "waktu": timestamp(review.created_at),
                "rencana": plan_view(session, plan),
            }

        return mutate(session, actor, request, data, apply, replay_check=scoped_plan)

    app.include_router(
        manager_router(
            get_session, demo=demo, advisory=advisory, submit_review=review_plan
        )
    )

    @app.post(f"{PREFIX}/rencana-panen/{{key}}/realisasi", status_code=201)
    def create_harvest(
        key: int, data: HarvestInput, session: Db, actor: Me, request: Request
    ):
        def apply():
            plan, context = owned(session, actor, Plan, key)
            require(actor, "create_harvest")
            active(plan)
            compatible(plan.id_satuan, data.id_satuan)
            date_in_context(context, data.tanggal_panen, "tanggal_panen", past=True)
            row = entry(
                session,
                Harvest,
                **data.model_dump(exclude={"id_satuan"}),
                id_rencana=key,
                created_by=actor.id,
            )
            return {
                **harvest_view(session, row, actor),
                "total_realisasi_rencana": plan_view(session, plan)["total_realisasi"],
            }

        return mutate(session, actor, request, data, apply)

    @app.get(f"{PREFIX}/konteks-tanam/{{key}}/realisasi-panen")
    def context_harvests(key: int, session: Db, actor: Me, cursor: Cursor = 0):
        context_for(session, actor, key)
        query = (
            select(Harvest)
            .join(Plan)
            .where(Plan.id_tanam == key, Harvest.dibatalkan_at.is_(None))
        )
        rows = select_page(session, query, Harvest.id, cursor)
        return page(
            rows, lambda row: harvest_view(session, row, actor), lambda row: row.id
        )

    @app.get(f"{PREFIX}/konteks-tanam/{{key}}/pengamatan")
    def observations(key: int, session: Db, actor: Me, cursor: Cursor = 0):
        context_for(session, actor, key)
        rows = select_page(
            session,
            select(Observation).where(Observation.id_tanam == key),
            Observation.id,
            cursor,
        )
        return page(
            rows, lambda row: observation_view(session, row), lambda row: row.id
        )

    @app.post(f"{PREFIX}/konteks-tanam/{{key}}/pengamatan", status_code=201)
    def create_observation(
        key: int, data: ObservationInput, session: Db, actor: Me, request: Request
    ):
        def apply():
            context = context_for(session, actor, key)
            require(actor, "create_observation")
            date_in_context(
                context, data.tanggal_pengamatan, "tanggal_pengamatan", past=True
            )
            require_choice(CATEGORIES, "id_kategori", data.id_kategori)
            row = entry(
                session,
                Observation,
                **data.model_dump(),
                id_tanam=key,
                created_by=actor.id,
            )
            return observation_view(session, row)

        return mutate(session, actor, request, data, apply)

    def list_residue_views(session, actor, query, cursor, status):
        rows = session.scalars(query.where(Residue.id > cursor).order_by(Residue.id))
        views = []
        for row in rows:
            view = residue_view(session, row, actor)
            if not status or view["status"] == status:
                views.append(view)
            if len(views) == 31:
                break
        return page(views, lambda view: view, lambda view: view["id_residu"])

    @app.get(f"{PREFIX}/residu")
    def residues(
        session: Db,
        actor: Me,
        status: ResidueStatus | None = None,
        konteks_tanam: int | None = None,
        cursor: Cursor = 0,
    ):
        query = select(Residue).where(
            Residue.id_tanam.in_(scope(actor).with_only_columns(Cultivation.id))
        )
        if konteks_tanam is not None:
            context_for(session, actor, konteks_tanam)
            query = query.where(Residue.id_tanam == konteks_tanam)
        return list_residue_views(session, actor, query, cursor, status)

    @app.get(f"{PREFIX}/konteks-tanam/{{key}}/residu")
    def context_residues(key: int, session: Db, actor: Me, cursor: Cursor = 0):
        context_for(session, actor, key)
        return list_residue_views(
            session, actor, select(Residue).where(Residue.id_tanam == key), cursor, None
        )

    @app.post(f"{PREFIX}/konteks-tanam/{{key}}/residu", status_code=201)
    def create_residue(
        key: int, data: ResidueInput, session: Db, actor: Me, request: Request
    ):
        def apply():
            context = context_for(session, actor, key)
            require(actor, "create_residue")
            require_choice(UNITS, "id_satuan", data.id_satuan)
            linked_date = None
            if data.asal == "panen":
                linked = (
                    session.get(Harvest, data.id_realisasi)
                    if data.id_realisasi
                    else None
                )
                linked_plan = session.get(Plan, linked.id_rencana) if linked else None
                if (
                    not linked
                    or linked.dibatalkan_at
                    or not linked_plan
                    or linked_plan.id_tanam != key
                ):
                    invalid(
                        "id_realisasi",
                        "Pilih hasil panen yang masih berlaku dari konteks tanam ini.",
                    )
                linked_date = linked.tanggal_panen
            elif data.id_realisasi is not None:
                invalid(
                    "id_realisasi", "Tautan hasil panen hanya untuk residu asal panen."
                )
            date_in_context(
                context,
                data.tanggal_pencatatan,
                "tanggal_pencatatan",
                past=True,
                earliest=linked_date,
            )
            row = entry(
                session, Residue, **data.model_dump(), id_tanam=key, created_by=actor.id
            )
            return residue_view(session, row, actor, detail=True)

        return mutate(session, actor, request, data, apply)

    @app.get(f"{PREFIX}/residu/{{key}}")
    def get_residue(key: int, session: Db, actor: Me):
        row, _ = owned(session, actor, Residue, key)
        return residue_view(session, row, actor, detail=True)

    @app.post(f"{PREFIX}/residu/{{key}}/penanganan", status_code=201)
    def create_treatment(
        key: int, data: TreatmentInput, session: Db, actor: Me, request: Request
    ):
        def apply():
            residue, context = owned(session, actor, Residue, key)
            require(actor, "create_treatment")
            if residue.ditutup_at:
                conflict("Residu sudah ditutup. Catatan hanya dapat dilihat.")
            if data.jenis == "realisasi" and data.jumlah is None:
                invalid("jumlah", "Masukkan jumlah yang sudah ditangani.")
            if (
                data.jenis == "rencana"
                and residue_view(session, residue, actor)["status"] == "selesai"
            ):
                conflict("Penanganan residu ini sudah selesai.")
            compatible(residue.id_satuan, data.id_satuan)
            require_choice(METHODS, "id_metode", data.id_metode)
            if data.id_penanggung_jawab:
                member(session, actor, context, data.id_penanggung_jawab)
            date_in_context(
                context,
                data.tanggal,
                "tanggal",
                past=data.jenis == "realisasi",
                earliest=residue.tanggal_pencatatan,
            )
            row = entry(
                session,
                Treatment,
                **data.model_dump(exclude={"id_satuan"}),
                id_residu=key,
                created_by=actor.id,
            )
            return {
                "id_penanganan": row.id,
                "residu": residue_view(session, residue, actor, detail=True),
            }

        return mutate(session, actor, request, data, apply)

    @app.post(f"{PREFIX}/realisasi-panen/{{key}}/batal")
    def void_harvest(
        key: int, data: ReasonInput, session: Db, actor: Me, request: Request
    ):
        def apply():
            row, _ = owned(session, actor, Harvest, key)
            active(session.get(Plan, row.id_rencana))
            if session.scalar(
                select(Residue.id).where(Residue.id_realisasi == row.id).limit(1)
            ):
                conflict("Hasil panen ini sudah terhubung ke catatan residu.")
            return void(session, actor, row, data)

        return mutate(session, actor, request, data, apply, 200)

    @app.post(f"{PREFIX}/penanganan-residu/{{key}}/batal")
    def void_treatment(
        key: int, data: ReasonInput, session: Db, actor: Me, request: Request
    ):
        def apply():
            row, _ = owned(session, actor, Treatment, key)
            if session.get(Residue, row.id_residu).ditutup_at:
                conflict("Buka kembali catatan residu sebelum membatalkan penanganan.")
            return void(session, actor, row, data)

        return mutate(session, actor, request, data, apply, 200)

    def void(session, actor, row, data):
        if not can_void(actor, row):
            raise Problem(
                403,
                "FORBIDDEN",
                "Masa pembatalan berakhir atau catatan dibuat oleh pengguna lain.",
            )
        if row.dibatalkan_at:
            conflict("Catatan ini sudah dibatalkan.")
        row.dibatalkan_at, row.dibatalkan_oleh, row.dibatalkan_alasan = (
            utcnow(),
            actor.id,
            data.alasan,
        )
        return {"id": row.id, "status": "dibatalkan"}

    def close(session, actor, row, entity, action, data):
        if row.ditutup_at:
            conflict("Catatan ini sudah ditutup.")
        row.ditutup_at, row.ditutup_oleh, row.ditutup_alasan = (
            utcnow(),
            actor.id,
            data.alasan,
        )
        write_audit(session, actor, entity, row, action, data.alasan)

    def reopen(session, actor, row, entity, data):
        if not row.ditutup_at:
            conflict("Catatan ini masih terbuka.")
        row.ditutup_at, row.ditutup_oleh, row.ditutup_alasan = None, None, None
        write_audit(session, actor, entity, row, "dibuka_kembali", data.alasan)

    @app.post(f"{PREFIX}/rencana-panen/{{key}}/tutup")
    def close_plan(
        key: int, data: ClosePlanInput, session: Db, actor: Me, request: Request
    ):
        def apply():
            row, _ = owned(session, actor, Plan, key)
            require(actor, "close_plan")
            active(row)
            close(session, actor, row, "rencana", data.tindakan, data)
            row.status = data.tindakan
            row.versi += 1
            return plan_view(session, row)

        return mutate(session, actor, request, data, apply, 200)

    @app.post(f"{PREFIX}/rencana-panen/{{key}}/buka-kembali")
    def reopen_plan(
        key: int, data: ReasonInput, session: Db, actor: Me, request: Request
    ):
        def apply():
            row, _ = owned(session, actor, Plan, key)
            require(actor, "reopen_plan")
            reopen(session, actor, row, "rencana", data)
            row.status = "aktif"
            row.versi += 1
            return plan_view(session, row)

        return mutate(session, actor, request, data, apply, 200)

    @app.post(f"{PREFIX}/residu/{{key}}/tutup")
    def close_residue(
        key: int, data: ReasonInput, session: Db, actor: Me, request: Request
    ):
        def apply():
            row, _ = owned(session, actor, Residue, key)
            require(actor, "close_residue")
            close(session, actor, row, "residu", "ditutup", data)
            return residue_view(session, row, actor, detail=True)

        return mutate(session, actor, request, data, apply, 200)

    @app.post(f"{PREFIX}/residu/{{key}}/buka-kembali")
    def reopen_residue(
        key: int, data: ReasonInput, session: Db, actor: Me, request: Request
    ):
        def apply():
            row, _ = owned(session, actor, Residue, key)
            require(actor, "reopen_residue")
            reopen(session, actor, row, "residu", data)
            return residue_view(session, row, actor, detail=True)

        return mutate(session, actor, request, data, apply, 200)

    return app


configured_dataset = "base" if os.getenv("GRAINDING_DEMO_DATABASE_URL") else "extended"
app = create_app(
    extended_samples=os.getenv("GRAINDING_SAMPLE_DATA", configured_dataset)
    == "extended"
)
