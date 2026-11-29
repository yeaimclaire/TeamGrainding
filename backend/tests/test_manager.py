from datetime import timedelta
from decimal import Decimal
from os import getenv
from uuid import uuid4

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from backend.api import create_app
from backend.db import (
    Cultivation,
    Farmer,
    Field,
    Plan,
    Residue,
    ReviewAttribution,
    today,
)
from backend.manager import COOKIE

MANAGER = "/api/v1/pengelola"


def test_demo_manager_requires_session_and_only_reads_its_group(tmp_path):
    app = create_app(f"sqlite:///{tmp_path / 'manager.sqlite3'}")
    with TestClient(app) as client:
        assert client.get(MANAGER + "/ringkasan").status_code == 401
        assert (
            client.get(
                MANAGER + "/panen/1", headers={"Cookie": f"{COOKIE}=invalid"}
            ).status_code
            == 401
        )
        assert (
            client.post(
                MANAGER + "/sesi-demo", headers={"Sec-Fetch-Site": "cross-site"}
            ).status_code
            == 403
        )
        login = client.post(MANAGER + "/sesi-demo")
        assert login.status_code == 200
        assert login.json()["peran"] == "pengurus"
        assert "HttpOnly" in login.headers["set-cookie"]
        assert "Path=/api/v1/pengelola" in login.headers["set-cookie"]
        assert client.get("/api/v1/me").json()["peran"] == "petani"

        with Session(app.state.engine) as session:
            session.add_all(
                [
                    Farmer(
                        id=3, nama="Petani lain kelompok", peran="petani", kelompok=2
                    ),
                    Farmer(
                        id=4, nama="Petani satu kelompok", peran="petani", kelompok=1
                    ),
                    Field(id=2, nama="Lahan kelompok lain", kelompok=2),
                    Field(id=3, nama="Lahan satu kelompok", kelompok=1),
                ]
            )
            session.flush()
            session.add_all(
                [
                    Cultivation(
                        id=2,
                        id_petani=3,
                        id_lahan=2,
                        komoditas="Timun",
                        tanggal_tanam=today() - timedelta(days=10),
                    ),
                    Cultivation(
                        id=3,
                        id_petani=4,
                        id_lahan=3,
                        komoditas="Cabai",
                        tanggal_tanam=today() - timedelta(days=10),
                    ),
                ]
            )
            session.flush()
            session.add(
                Plan(
                    id=10,
                    id_tanam=2,
                    id_satuan=1,
                    tanggal_target=today(),
                    jumlah_target=Decimal(10),
                    created_by=3,
                )
            )
            session.add(
                Residue(
                    id=10,
                    id_tanam=2,
                    id_satuan=1,
                    jenis_bahan="Daun",
                    asal="pemangkasan",
                    kondisi_bahan="segar",
                    tanggal_pencatatan=today(),
                    created_by=3,
                )
            )
            session.commit()

        data = client.get(MANAGER + "/ringkasan").json()
        assert [item["id_tanam"] for item in data["konteks"]] == [1, 3]
        assert [item["id_rencana"] for item in data["rencana"]] == [1]
        assert data["rencana"][0]["total_realisasi"] == "87.00"
        assert {row["id_residu"] for row in data["residu"]} == {1, 2}
        for path in ("/konteks/2", "/panen/10", "/panen/10/analitik", "/residu/10"):
            assert client.get(MANAGER + path).status_code == 404
        assert client.get(MANAGER + "/konteks/3").status_code == 200
        assert client.get("/api/v1/konteks-tanam/3").status_code == 404
        assert client.get(MANAGER + "/panen/1").json()["linimasa"]
        assert (
            client.get(MANAGER + "/panen/1/analitik").json()["perkiraan"]["status"]
            == "insufficient_data"
        )
        assert (
            len(client.get(MANAGER + "/residu/1").json()["residu"]["penanganan"]) == 3
        )
        assert client.post(MANAGER + "/panen/1").status_code == 405


def test_demo_identities_can_be_disabled(tmp_path):
    with TestClient(
        create_app(f"sqlite:///{tmp_path / 'no-demo.sqlite3'}", demo=False)
    ) as client:
        assert client.post(MANAGER + "/sesi-demo").status_code == 404
        assert client.get(MANAGER + "/ringkasan").status_code == 401
        assert client.get("/api/v1/me").status_code == 401


def test_manager_reviews_for_group_members_and_persists_both_identities(tmp_path):
    database = getenv(
        "GRAINDING_TEST_POSTGRES_URL",
        f"sqlite:///{tmp_path / 'manager-review.sqlite3'}",
    )
    schema = f"grainding_demo_test_{uuid4().hex[:12]}"
    app = create_app(database, schema=schema)
    with TestClient(app) as client:
        with Session(app.state.engine) as session:
            session.add_all(
                [
                    Farmer(
                        id=3, nama="Petani Satu Kelompok", peran="petani", kelompok=1
                    ),
                    Farmer(
                        id=4, nama="Petani Kelompok Lain", peran="petani", kelompok=2
                    ),
                    Field(id=2, nama="Lahan Lain", kelompok=2),
                ]
            )
            session.flush()
            for key, farmer, field in ((10, 3, 1), (11, 4, 1), (12, 3, 2)):
                session.add(
                    Cultivation(
                        id=key,
                        id_petani=farmer,
                        id_lahan=field,
                        komoditas="Timun",
                        tanggal_tanam=today(),
                    )
                )
                session.flush()
                session.add(
                    Plan(
                        id=key,
                        id_tanam=key,
                        id_satuan=1,
                        tanggal_target=today(),
                        jumlah_target=Decimal(50),
                        created_by=farmer,
                    )
                )
            session.commit()

        def review(plan_id, body, *, prefix=MANAGER + "/panen", request_key=None):
            return client.post(
                f"{prefix}/{plan_id}/tinjauan",
                headers={"Idempotency-Key": request_key or str(uuid4())},
                json=body,
            )

        maintain = {"keputusan": "maintain", "versi": 1}
        revise = {
            "keputusan": "revise",
            "versi": 1,
            "revisi": {
                "jumlah_target_baru": "64",
                "alasan": "Hasil pemeriksaan di lahan",
            },
        }
        assert review(10, maintain).status_code == 401
        assert client.post(MANAGER + "/sesi").status_code == 200
        for key in (11, 12):
            assert client.get(f"{MANAGER}/panen/{key}").status_code == 404
            for body in (maintain, revise):
                assert review(key, body).status_code == 404
        for body in (maintain, revise):
            assert review(10, body, prefix="/api/v1/rencana-panen").status_code == 404
        assert review(10, {**maintain, "id_petani": 4}).status_code == 422
        assert client.get(f"{MANAGER}/panen/10").json()["izin_tinjauan"] == [
            "review_plan",
            "revise_plan",
        ]

        for body in (maintain, revise):
            key = str(uuid4())
            response = review(10, body, request_key=key)
            assert response.status_code == 201, response.text
            result = response.json()
            assert result["decision"] == body["keputusan"]
            assert result["oleh"] == {"id": 2, "nama": "Bu Rahma"}
            assert result["atas_nama"] == {"id": 3, "nama": "Petani Satu Kelompok"}
            assert result["waktu"].endswith("+00:00")
            assert review(10, body, request_key=key).json() == result
            with Session(app.state.engine) as session:
                assert (
                    session.get(ReviewAttribution, result["id_tinjauan"]).id_petani == 3
                )

        assert result["rencana"]["status"] == "aktif"
        assert result["rencana"]["target_berlaku"]["jumlah"] == "64.00"

        with Session(app.state.engine) as session:
            session.get(Farmer, 3).kelompok = 2
            session.commit()
        assert review(10, revise, request_key=key).status_code == 404
        with Session(app.state.engine) as session:
            session.get(Farmer, 3).kelompok = 1
            session.commit()

    with TestClient(create_app(database, schema=schema)) as client:
        assert client.post(MANAGER + "/sesi").status_code == 200
        detail = client.get(MANAGER + "/panen/10").json()
        assert detail["rencana"]["target_berlaku"]["jumlah"] == "64.00"
        events = [
            item
            for item in detail["linimasa"]
            if item["jenis"] in {"tinjauan", "revisi"}
        ]
        assert len(events) == 3
        for event in events:
            assert event["oleh"]["id"] == 2
            assert event["atas_nama"]["id"] == 3
