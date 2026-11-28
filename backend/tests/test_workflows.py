from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from os import getenv
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from backend.api import create_app, current_actor
from backend.db import Cultivation, Farmer, Field, today
from backend.domain import PERMISSIONS, Actor

PREFIX = "/api/v1"


def open_app(tmp_path, **options):
    return create_app(
        getenv("GRAINDING_TEST_POSTGRES_URL", f"sqlite:///{tmp_path / 'demo.sqlite3'}"),
        schema=f"grainding_demo_test_{uuid4().hex[:12]}",
        demo=False,
        **options,
    )


@pytest.fixture
def client(tmp_path):
    with TestClient(open_app(tmp_path)) as client:
        yield client


def get(client, path, expected=200):
    response = client.get(PREFIX + path)
    assert response.status_code == expected, response.text
    return response.json()


def post(client, path, body, expected=201, key=None):
    response = client.post(
        PREFIX + path, json=body, headers={"Idempotency-Key": key or str(uuid4())}
    )
    assert response.status_code == expected, response.text
    return response.json()


def as_date(offset=0):
    return (today() + timedelta(days=offset)).isoformat()


def add_plan(client, context=1, **overrides):
    return post(
        client,
        f"/konteks-tanam/{context}/rencana-panen",
        {
            "tanggal_target": as_date(5),
            "jumlah_target": "100.00",
            "id_satuan": 1,
            **overrides,
        },
    )


def add_residue(client, context=1, **overrides):
    return post(
        client,
        f"/konteks-tanam/{context}/residu",
        {
            "asal": "pemangkasan",
            "tanggal_pencatatan": as_date(-2),
            "jenis_bahan": "Daun dan cabang",
            "kondisi_bahan": "segar",
            "jumlah_perkiraan": "15.00",
            "id_satuan": 1,
            **overrides,
        },
    )


def test_harvest_review_revision_observation_and_staged_totals(client):
    plan = add_plan(client)
    key = plan["id_rencana"]
    assert plan["target_awal"] == plan["target_berlaku"]
    assert plan["status"] == "aktif"

    observation = post(
        client,
        "/konteks-tanam/1/pengamatan",
        {
            "tanggal_pengamatan": as_date(-2),
            "id_kategori": 1,
            "sebaran": "sebagian",
            "catatan": "Daun bawah",
        },
    )
    assert (
        get(client, "/konteks-tanam/1")["ringkasan"]["pengamatan_terakhir"]
        == observation
    )
    assert (
        get(client, f"/rencana-panen/{key}/analitik")["perkiraan"]["status"]
        == "insufficient_data"
    )

    decision = post(
        client,
        f"/rencana-panen/{key}/tinjauan",
        {"keputusan": "pertahankan", "versi": 1},
    )
    assert decision["id_revisi"] is None
    assert decision["rencana"]["target_berlaku"]["jumlah"] == "100.00"

    revision = {
        "tanggal_target_baru": as_date(5),
        "jumlah_target_baru": "90.00",
        "alasan": "Sebagian tanaman terganggu",
    }
    decision = post(
        client,
        f"/rencana-panen/{key}/tinjauan",
        {"keputusan": "revisi", "versi": 1, "revisi": revision},
    )
    assert decision["rencana"]["target_awal"]["jumlah"] == "100.00"
    assert decision["rencana"]["target_berlaku"]["jumlah"] == "90.00"
    assert decision["rencana"]["versi"] == 2
    stale = post(
        client,
        f"/rencana-panen/{key}/tinjauan",
        {
            "keputusan": "revisi",
            "versi": 1,
            "revisi": {**revision, "jumlah_target_baru": "92.00"},
        },
        409,
    )
    assert stale["error"]["code"] == "VERSION_CONFLICT"
    same = post(
        client,
        f"/rencana-panen/{key}/tinjauan",
        {"keputusan": "revisi", "versi": 2, "revisi": revision},
        409,
    )
    assert same["error"]["code"] == "NO_CHANGE"

    first = post(
        client,
        f"/rencana-panen/{key}/realisasi",
        {"tanggal_panen": as_date(-1), "jumlah_aktual": "50"},
    )
    second = post(
        client,
        f"/rencana-panen/{key}/realisasi",
        {"tanggal_panen": as_date(), "jumlah_aktual": "37"},
    )
    assert first["total_realisasi_rencana"] == "50.00"
    assert second["total_realisasi_rencana"] == "87.00"
    after = get(client, f"/rencana-panen/{key}")
    assert after["jumlah_realisasi"] == 2
    assert after["total_realisasi"] == "87.00"

    timeline = get(client, f"/rencana-panen/{key}/linimasa")["items"]
    assert sorted(item["jenis"] for item in timeline) == sorted(
        ["dibuat", "tinjauan", "tinjauan", "revisi", "realisasi", "realisasi"]
    )
    change = next(item for item in timeline if item["jenis"] == "revisi")
    assert change["data"]["jumlah_lama"] == "100.00"
    assert change["oleh"]["nama"] == "Pak Sinta"
    assert change["waktu"].endswith("+00:00")
    post(
        client,
        f"/realisasi-panen/{second['id_realisasi']}/batal",
        {"alasan": "Jumlah tercatat dua kali"},
        200,
    )
    assert get(client, f"/rencana-panen/{key}")["total_realisasi"] == "50.00"
    assert (
        get(client, f"/rencana-panen/{key}/linimasa")["items"][0]["jenis"]
        == "realisasi_batal"
    )


def test_residue_origin_links_and_treatment_status(client):
    residue = add_residue(client)
    rid = residue["id_residu"]
    assert residue["status"] == "perlu_tindak_lanjut"
    assert residue["id_realisasi"] is None

    body = {
        "asal": "panen",
        "tanggal_pencatatan": as_date(),
        "jenis_bahan": "Buah afkir",
        "kondisi_bahan": "segar",
        "jumlah_perkiraan": "4",
        "id_satuan": 1,
    }
    post(client, "/konteks-tanam/1/residu", body, 422)
    plan = add_plan(client)
    harvest = post(
        client,
        f"/rencana-panen/{plan['id_rencana']}/realisasi",
        {
            "tanggal_panen": as_date(),
            "jumlah_aktual": "37",
        },
    )
    linked = post(
        client,
        "/konteks-tanam/1/residu",
        {**body, "id_realisasi": harvest["id_realisasi"]},
    )
    assert linked["realisasi"]["id_realisasi"] == harvest["id_realisasi"]
    post(
        client,
        f"/realisasi-panen/{harvest['id_realisasi']}/batal",
        {"alasan": "Ada kesalahan catatan"},
        409,
    )

    path = f"/residu/{rid}/penanganan"
    fields = {
        "id_metode": 1,
        "tanggal": as_date(),
        "id_satuan": 1,
        "tujuan_lokasi": "Bak kompos",
        "id_penanggung_jawab": 1,
    }
    treatment = post(client, path, {**fields, "jenis": "rencana", "jumlah": "15.00"})[
        "residu"
    ]
    assert treatment["status"] == "direncanakan"
    assert treatment["penanganan"][0]["penanggung_jawab"]["nama"] == "Pak Sinta"
    treatment = post(client, path, {**fields, "jenis": "realisasi", "jumlah": "12.00"})[
        "residu"
    ]
    assert treatment["status"] == "sebagian"
    assert treatment["sisa_perkiraan"] == "3.00"
    assert [
        item["id_residu"] for item in get(client, "/residu?status=sebagian")["items"]
    ] == [rid]
    completion = post(client, path, {**fields, "jenis": "realisasi", "jumlah": "4.00"})
    assert completion["residu"]["status"] == "selesai"
    assert completion["residu"]["sisa_perkiraan"] == "0.00"
    assert completion["residu"]["total_ditangani"] == "16.00"
    post(
        client,
        f"/penanganan-residu/{completion['id_penanganan']}/batal",
        {"alasan": "Tanggal catatan salah"},
        200,
    )
    after = get(client, f"/residu/{rid}")
    assert after["status"] == "sebagian"
    assert any(item["dibatalkan_at"] for item in after["penanganan"])


def test_unknown_residue_quantity_needs_audited_closure(client):
    row = add_residue(client, jumlah_perkiraan=None)
    path = f"/residu/{row['id_residu']}"
    actual = post(
        client,
        path + "/penanganan",
        {"jenis": "realisasi", "id_metode": 1, "tanggal": as_date(), "jumlah": "10"},
    )
    assert actual["residu"]["status"] == "sebagian"
    assert actual["residu"]["sisa_perkiraan"] is None
    post(client, path + "/tutup", {"alasan": "Sudah"}, 422)
    closed = post(
        client, path + "/tutup", {"alasan": "Seluruh bahan sudah ditangani"}, 200
    )
    assert closed["status"] == "selesai"
    assert closed["audit"][0]["oleh"]["id"] == 1
    assert closed["audit"][0]["alasan"] == "Seluruh bahan sudah ditangani"
    post(
        client,
        path + "/penanganan",
        {"jenis": "realisasi", "id_metode": 1, "tanggal": as_date(), "jumlah": "1"},
        409,
    )


@pytest.mark.parametrize("quantity", ["0", "-2", "1.234", "10000000000", "NaN", 12.5])
def test_plan_rejects_invalid_decimal_inputs(client, quantity):
    result = post(
        client,
        "/konteks-tanam/1/rencana-panen",
        {
            "tanggal_target": as_date(1),
            "jumlah_target": quantity,
            "id_satuan": 1,
        },
        422,
    )
    assert result["error"]["fields"][0]["field"] == "jumlah_target"
    assert get(client, "/konteks-tanam/1/rencana-panen")["items"] == []


def test_date_and_unit_validation(client):
    key = add_plan(client)["id_rencana"]
    harvest = {"tanggal_panen": as_date(), "jumlah_aktual": "2.25", "id_satuan": 2}
    assert (
        post(client, f"/rencana-panen/{key}/realisasi", harvest, 422)["error"][
            "fields"
        ][0]["field"]
        == "id_satuan"
    )
    post(
        client,
        "/konteks-tanam/1/pengamatan",
        {"tanggal_pengamatan": as_date(1), "id_kategori": 1},
        422,
    )
    rid = add_residue(client)["id_residu"]
    path = f"/residu/{rid}/penanganan"
    actual = {
        "jenis": "realisasi",
        "id_metode": 1,
        "tanggal": as_date(),
        "jumlah": "5",
        "id_satuan": 2,
    }
    assert post(client, path, actual, 422)["error"]["fields"][0]["field"] == "id_satuan"
    post(client, path, {**actual, "id_satuan": 1, "jumlah": None}, 422)
    post(client, path, {**actual, "id_satuan": 1, "tanggal": as_date(1)}, 422)
    assert get(client, f"/residu/{rid}")["penanganan"] == []


def test_analytics_error_does_not_block_writes(tmp_path):
    def failure(*_):
        raise TimeoutError()

    with TestClient(open_app(tmp_path, analytics_provider=failure)) as client:
        key = add_plan(client)["id_rencana"]
        assert (
            get(client, f"/rencana-panen/{key}/analitik", 503)["error"]["code"]
            == "ANALYTICS_UNAVAILABLE"
        )
        post(
            client,
            f"/rencana-panen/{key}/tinjauan",
            {"keputusan": "pertahankan", "versi": 1, "status_analitik": "error"},
        )
        post(
            client,
            f"/rencana-panen/{key}/realisasi",
            {"tanggal_panen": as_date(), "jumlah_aktual": "2"},
        )
        assert get(client, f"/rencana-panen/{key}")["total_realisasi"] == "2.00"


def test_object_scope_across_endpoints_and_role_permissions(client, monkeypatch):
    app = client.app
    with Session(app.state.engine) as session:
        session.add_all(
            [
                Farmer(id=2, nama="Petani Lain", peran="petani", kelompok=2),
                Farmer(id=3, nama="Pengurus Demo", peran="pengurus", kelompok=1),
            ]
        )
        session.add(Field(id=2, nama="Lahan Lain", kelompok=2))
        session.flush()
        session.add(
            Cultivation(
                id=2,
                id_petani=2,
                id_lahan=2,
                komoditas="Tomat",
                tanggal_tanam=today() - timedelta(days=90),
            )
        )
        session.commit()
    plan = add_plan(client)["id_rencana"]
    residue = add_residue(client)["id_residu"]
    real = post(
        client,
        f"/rencana-panen/{plan}/realisasi",
        {"tanggal_panen": as_date(), "jumlah_aktual": "1"},
    )["id_realisasi"]
    treatment = post(
        client,
        f"/residu/{residue}/penanganan",
        {"jenis": "realisasi", "id_metode": 1, "tanggal": as_date(), "jumlah": "2"},
    )["id_penanganan"]
    post(client, f"/rencana-panen/{plan}/tutup", {"alasan": "Akhir periode panen"}, 403)
    monkeypatch.setitem(
        PERMISSIONS, "petani", PERMISSIONS["petani"] - {"revise_plan", "create_plan"}
    )
    post(
        client,
        f"/rencana-panen/{plan}/tinjauan",
        {
            "keputusan": "revisi",
            "versi": 1,
            "revisi": {
                "tanggal_target_baru": as_date(7),
                "jumlah_target_baru": "90",
                "alasan": "Target panen berbeda",
            },
        },
        403,
    )
    post(
        client,
        f"/rencana-panen/{plan}/tinjauan",
        {"keputusan": "pertahankan", "versi": 1},
    )
    post(
        client,
        "/konteks-tanam/1/rencana-panen",
        {"tanggal_target": as_date(1), "jumlah_target": "50", "id_satuan": 1},
        403,
    )

    app.dependency_overrides[current_actor] = lambda: Actor(
        2, "Petani Lain", "petani", 2
    )
    assert [row["id_tanam"] for row in get(client, "/konteks-tanam")["items"]] == [2]
    for path in [
        "/konteks-tanam/1",
        "/konteks-tanam/1/rencana-panen",
        "/konteks-tanam/1/pengamatan",
        "/konteks-tanam/1/realisasi-panen",
        "/konteks-tanam/1/residu",
        f"/rencana-panen/{plan}",
        f"/rencana-panen/{plan}/linimasa",
        f"/rencana-panen/{plan}/analitik",
        f"/residu/{residue}",
    ]:
        get(client, path, 404)
    assert not get(client, "/residu")["items"]
    for path in (
        f"/realisasi-panen/{real}/batal",
        f"/penanganan-residu/{treatment}/batal",
        f"/residu/{residue}/tutup",
    ):
        post(client, path, {"alasan": "Catatan fiktif diminta batal"}, 404)
    post(
        client,
        "/konteks-tanam/2/residu",
        {
            "asal": "panen",
            "id_realisasi": real,
            "tanggal_pencatatan": as_date(),
            "jenis_bahan": "Daun",
            "kondisi_bahan": "layu",
            "id_satuan": 1,
        },
        422,
    )

    app.dependency_overrides[current_actor] = lambda: Actor(
        3, "Pengurus Demo", "pengurus", 1
    )
    assert [row["id_tanam"] for row in get(client, "/konteks-tanam")["items"]] == [1]
    get(client, "/konteks-tanam/2", 404)
    post(client, f"/rencana-panen/{plan}/tutup", {"alasan": "Akhir periode panen"}, 200)
    post(
        client,
        f"/rencana-panen/{plan}/realisasi",
        {"tanggal_panen": as_date(), "jumlah_aktual": "1"},
        409,
    )
    post(
        client,
        f"/rencana-panen/{plan}/buka-kembali",
        {"alasan": "Masih ada hasil tambahan"},
        200,
    )
    assert get(client, f"/rencana-panen/{plan}")["status"] == "aktif"


def test_duplicate_submission_is_atomic_and_retries_replay(client):
    path = "/konteks-tanam/1/rencana-panen"
    body = {"tanggal_target": as_date(5), "jumlah_target": "100.00", "id_satuan": 1}
    key = str(uuid4())

    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(
            pool.map(lambda _: post(client, path, body, key=key), range(2))
        )
    assert responses[0] == responses[1]
    assert len(get(client, path)["items"]) == 1
    assert (
        post(client, path, {**body, "jumlah_target": "101"}, expected=409, key=key)[
            "error"
        ]["code"]
        == "IDEMPOTENCY_CONFLICT"
    )
    malformed = client.post(PREFIX + path, json=body)
    assert malformed.status_code == 400
    assert (
        client.delete(
            PREFIX + f"/rencana-panen/{responses[0]['id_rencana']}"
        ).status_code
        == 405
    )
