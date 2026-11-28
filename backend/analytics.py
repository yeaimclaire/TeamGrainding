"""Local adapter seam for the provisional Yazid contract."""


def insufficient_data(plan_id, revision_id):
    return {
        "rencana_id": plan_id,
        "revisi_id": revision_id,
        "perkiraan": {"status": "insufficient_data", "metode": "stub_demo"},
        "risiko": {"status": "insufficient_data"},
        "informasi_pemeriksaan": [],
        "saran_tindakan": [],
    }
