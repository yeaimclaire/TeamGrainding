from fastapi.testclient import TestClient

from backend.api import create_app


def test_extended_records_add_history_without_replacing_or_duplicating_data(tmp_path):
    path = f"sqlite:///{tmp_path / 'workspace.sqlite3'}"
    with TestClient(create_app(path)) as client:
        original_plan = client.get("/api/v1/rencana-panen/1").json()
        original_residue = client.get("/api/v1/residu/1").json()

    def snapshot():
        with TestClient(create_app(path, extended_samples=True)) as client:
            assert client.get("/api/v1/rencana-panen/1").json() == original_plan
            assert client.get("/api/v1/residu/1").json() == original_residue
            farmer_contexts = client.get("/api/v1/konteks-tanam").json()["items"]
            assert len(farmer_contexts) == 3
            assert {item["petani"]["nama"] for item in farmer_contexts} == {"Pak Sinta"}
            assert client.post("/api/v1/pengelola/sesi").status_code == 200
            manager = client.get("/api/v1/pengelola/ringkasan").json()
            assert len(manager["konteks"]) == 6
            assert len({item["petani"]["id"] for item in manager["konteks"]}) == 4
            assert len(manager["rencana"]) == 14
            assert sum(item["jumlah_realisasi"] for item in manager["rencana"]) == 24
            assert {item["status"] for item in manager["rencana"]} == {
                "aktif",
                "ditutup",
            }
            assert len(manager["residu"]) == 12
            assert {item["status"] for item in manager["residu"]} == {
                "perlu_tindak_lanjut",
                "direncanakan",
                "sebagian",
                "selesai",
            }
            closed = next(
                item for item in manager["rencana"] if item["status"] == "ditutup"
            )
            assert closed["ditutup_oleh"]["nama"] == "Bu Rahma"
            return manager

    assert snapshot() == snapshot()
