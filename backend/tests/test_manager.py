from datetime import timedelta
from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from backend.api import create_app
from backend.db import Cultivation, Farmer, Field, Plan, Residue, today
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


def test_manager_demo_can_be_disabled(tmp_path):
    with TestClient(
        create_app(f"sqlite:///{tmp_path / 'no-demo.sqlite3'}", demo=False)
    ) as client:
        assert client.post(MANAGER + "/sesi-demo").status_code == 404
        assert client.get(MANAGER + "/ringkasan").status_code == 401
