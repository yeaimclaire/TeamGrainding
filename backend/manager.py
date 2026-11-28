"""Group-scoped monitoring endpoints for the desktop demonstration."""

from logging import getLogger
from secrets import compare_digest, token_urlsafe

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy import select

from .db import DEMO_MANAGER_ID, Cultivation, Farmer, Observation, Plan, Residue
from .domain import (
    Actor,
    Problem,
    context_for,
    context_view,
    current_target,
    observation_view,
    owned,
    plan_timeline,
    plan_view,
    residue_view,
    scope,
)

LOGGER = getLogger(__name__)
COOKIE = "grainding_manager_demo"
PREFIX = "/api/v1/pengelola"


def manager_router(get_session, *, demo, analytics_provider):
    router = APIRouter(prefix=PREFIX, tags=["Pengelola"])
    session_token = token_urlsafe(32)
    db_dependency = Depends(get_session)

    def demo_actor(session):
        row = session.get(Farmer, DEMO_MANAGER_ID) if demo else None
        if row is None or row.peran != "pengurus" or row.kelompok != 1:
            raise Problem(404, "NOT_FOUND", "Ruang kerja Pengelola belum tersedia.")
        return Actor(row.id, row.nama, row.peran, row.kelompok)

    def current_manager(request: Request, session=db_dependency):
        token = request.cookies.get(COOKIE, "")
        if not demo or not compare_digest(token.encode(), session_token.encode()):
            raise Problem(
                401,
                "MANAGER_SESSION",
                "Masuk ke ruang kerja Pengelola terlebih dahulu.",
            )
        return demo_actor(session)

    manager = Depends(current_manager)

    def identity(actor):
        return {"id": actor.id, "nama": actor.nama, "peran": actor.peran}

    @router.post("/sesi-demo", include_in_schema=False)
    @router.post("/sesi")
    def open_workspace(request: Request, response: Response, session=db_dependency):
        source = request.headers.get("sec-fetch-site")
        if source not in (None, "same-origin"):
            raise Problem(403, "FORBIDDEN", "Buka sesi dari halaman Grainding.")
        actor = demo_actor(session)
        response.headers["Cache-Control"] = "no-store"
        response.set_cookie(
            COOKIE,
            session_token,
            httponly=True,
            samesite="strict",
            path=PREFIX,
            secure=request.url.scheme == "https",
            max_age=8 * 60 * 60,
        )
        return identity(actor)

    @router.get("/sesi")
    def session_status(response: Response, actor=manager):
        response.headers["Cache-Control"] = "no-store"
        return identity(actor)

    @router.get("/ringkasan")
    def overview(response: Response, actor=manager, session=db_dependency):
        response.headers["Cache-Control"] = "no-store"
        contexts = session.scalars(scope(actor).order_by(Cultivation.id)).all()
        ids = [context.id for context in contexts]
        plans = session.scalars(
            select(Plan).where(Plan.id_tanam.in_(ids)).order_by(Plan.id.desc())
        )
        residues = session.scalars(
            select(Residue).where(Residue.id_tanam.in_(ids)).order_by(Residue.id.desc())
        )
        return {
            "konteks": [context_view(session, item) for item in contexts],
            "rencana": [plan_view(session, item) for item in plans],
            "residu": [residue_view(session, item, actor) for item in residues],
        }

    @router.get("/konteks/{key}")
    def cultivation(key: int, response: Response, actor=manager, session=db_dependency):
        response.headers["Cache-Control"] = "no-store"
        context = context_for(session, actor, key)
        plans = session.scalars(
            select(Plan).where(Plan.id_tanam == key).order_by(Plan.id.desc())
        )
        residues = session.scalars(
            select(Residue).where(Residue.id_tanam == key).order_by(Residue.id.desc())
        )
        observations = session.scalars(
            select(Observation)
            .where(Observation.id_tanam == key)
            .order_by(Observation.tanggal_pengamatan.desc(), Observation.id.desc())
        )
        return {
            "konteks": context_view(session, context),
            "rencana": [plan_view(session, item) for item in plans],
            "residu": [residue_view(session, item, actor) for item in residues],
            "pengamatan": [observation_view(session, item) for item in observations],
        }

    @router.get("/panen/{key}")
    def harvest(key: int, response: Response, actor=manager, session=db_dependency):
        response.headers["Cache-Control"] = "no-store"
        plan, context = owned(session, actor, Plan, key)
        return {
            "konteks": context_view(session, context),
            "rencana": plan_view(session, plan),
            "linimasa": plan_timeline(session, plan, actor),
        }

    @router.get("/panen/{key}/analitik")
    def analytics(key: int, response: Response, actor=manager, session=db_dependency):
        response.headers["Cache-Control"] = "no-store"
        plan, _ = owned(session, actor, Plan, key)
        _, _, revision_id = current_target(session, plan)
        try:
            return analytics_provider(plan.id, revision_id)
        except Exception:
            LOGGER.exception("Manager analytics unavailable for plan %s", key)
            raise Problem(
                503, "ANALYTICS_UNAVAILABLE", "Perkiraan panen belum tersedia saat ini."
            ) from None

    @router.get("/residu/{key}")
    def residue(key: int, response: Response, actor=manager, session=db_dependency):
        response.headers["Cache-Control"] = "no-store"
        row, context = owned(session, actor, Residue, key)
        return {
            "konteks": context_view(session, context),
            "residu": residue_view(session, row, actor, detail=True),
        }

    return router
