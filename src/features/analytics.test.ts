import { describe, expect, it, vi } from "vitest";
import { estimateCopy, normalizeAnalytics } from "./analytics";
import { difference, parseQuantity } from "../format";

const plan = {
  id_rencana: 1,
  id_revisi: 1,
  satuan: { id: 1, kode: "kg", label: "Kilogram" },
};
// Synthetic fixture for contract verification only.
const available = {
  rencana_id: 1,
  revisi_id: 1,
  perkiraan: {
    status: "available",
    metode: "baseline_b1",
    versi: "uji-1",
    dihitung_at: "2026-11-26T08:00:00+07:00",
    estimasi: "85.00",
    rentang: { bawah: "72.00", atas: "96.00" },
    satuan: plan.satuan,
  },
  risiko: {
    status: "available",
    level: "perlu_ditinjau",
    dasar: "Rentang dibandingkan dengan target.",
  },
  informasi_pemeriksaan: [
    {
      teks: "Periksa tanaman.",
      aturan_id: "aturan-uji",
      sumber_id: "sumber-uji",
    },
    { teks: "Item tanpa sumber.", aturan_id: "aturan-uji" },
  ],
  saran_tindakan: [
    {
      teks: "Pilihan uji.",
      kb_id: "kb-uji",
      sumber: "Sumber uji",
      validator: "Validator uji",
    },
    { teks: "Item tanpa validator.", kb_id: "kb-uji", sumber: "Sumber uji" },
  ],
};

describe("analytics adapter", () => {
  it("keeps projections traceable and only retains sourced content", () => {
    const normalized = normalizeAnalytics(available, plan);
    expect(normalized).toMatchObject({
      status: "available",
      estimate: {
        value: "85.00",
        method: "Perkiraan dari catatan budidaya",
        range: ["72.00", "96.00"],
        stale: false,
      },
      risk: { title: "Perlu ditinjau" },
    });
    expect(normalized.checks).toHaveLength(1);
    expect(normalized.advice).toHaveLength(1);
  });

  it("supports insufficient data, failure, and excluded plans", () => {
    for (const [incoming, expected] of [
      ["insufficient_data", "insufficient_data"],
      ["error", "error"],
      ["unavailable", "error"],
      ["out_of_scope", "out_of_scope"],
    ]) {
      const result = normalizeAnalytics(
        { rencana_id: 1, perkiraan: { status: incoming } },
        plan,
      );
      expect(result.status).toBe(expected);
      expect(result.estimate).toBeUndefined();
    }
    expect(estimateCopy.insufficient_data).toBe(
      "Perkiraan panen belum tersedia karena data belum mencukupi.",
    );
  });

  it("rejects malformed values, mismatched units and cross-plan responses", () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      for (const payload of [
        null,
        { ...available, rencana_id: 2 },
        {
          ...available,
          perkiraan: { ...available.perkiraan, estimasi: "abc" },
        },
        {
          ...available,
          perkiraan: { ...available.perkiraan, satuan: { id: 2, kode: "g" } },
        },
      ]) {
        expect(normalizeAnalytics(payload, plan).status).toBe("error");
      }
      expect(warning).toHaveBeenCalledOnce();
    } finally {
      warning.mockRestore();
    }
  });

  it("flags stale forecasts and omits invalid intervals and stale risk", () => {
    const result = normalizeAnalytics(
      {
        ...available,
        perkiraan: {
          ...available.perkiraan,
          rentang: { bawah: "90", atas: "96" },
        },
      },
      { ...plan, id_revisi: 2 },
    );
    expect(result.estimate?.stale).toBe(true);
    expect(result.estimate?.range).toBeUndefined();
    expect(result.risk).toBeUndefined();
  });

  it("retains a forecast reference only for a valid, current estimate", () => {
    const proof = "a".repeat(64);
    const linked = {
      ...available,
      referensi_tinjauan: proof,
      perkiraan: { ...available.perkiraan, id_perkiraan: 12 },
    };
    expect(normalizeAnalytics(linked, plan).reference).toEqual({
      id: 12,
      proof,
    });
    expect(
      normalizeAnalytics({ ...linked, revisi_id: 3 }, plan).reference,
    ).toBeUndefined();
    expect(
      normalizeAnalytics({ ...linked, referensi_tinjauan: "invalid" }, plan)
        .reference,
    ).toBeUndefined();
  });
});

describe("quantity input", () => {
  it.each([
    ["12,5", "12.5"],
    ["12.50", "12.50"],
    [" 0,01 ", "0.01"],
    ["9999999999,99", "9999999999.99"],
    ["", null],
    ["0", null],
    ["-2", null],
    ["1,234", null],
    ["10000000000", null],
    ["1.000,50", null],
  ])("normalizes %s", (input, expected) => {
    expect(parseQuantity(input)).toBe(expected);
  });

  it("compares target and actual quantities in decimal minor units", () => {
    expect(difference("0.30", "0.31")).toBe(-0.01);
  });
});
