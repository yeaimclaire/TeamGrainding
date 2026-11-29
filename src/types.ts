export type Unit = { id: number; kode: string; label: string };
export type Person = { id: number; nama: string };
export type Me = Person & {
  peran: string;
  mode: "synthetic_demo";
  izin: string[];
};
export type Choice = { id: number; label: string };
export type Master = { satuan: Unit[]; kategori: Choice[]; metode: Choice[] };

type Authored = { created_at: string; oleh: Person };
type Voidable = {
  dibatalkan_at: string | null;
  dibatalkan_oleh: Person | null;
  dibatalkan_alasan: string | null;
  bisa_batal: boolean;
};
type Closable = {
  ditutup_at: string | null;
  ditutup_oleh: Person | null;
  ditutup_alasan: string | null;
};

export type Context = {
  id_tanam: number;
  lahan: string;
  komoditas: string;
  tanggal_tanam: string;
  petani: Person;
  ringkasan: {
    rencana_aktif: number;
    residu_perlu_tindakan: number;
    pengamatan_terakhir: Observation | null;
  };
};
type Target = { tanggal: string; jumlah: string };
export type Plan = Authored &
  Closable & {
    id_rencana: number;
    id_tanam: number;
    status: "aktif" | "ditutup" | "dibatalkan";
    versi: number;
    id_revisi: number | null;
    target_awal: Target;
    target_berlaku: Target;
    satuan: Unit;
    total_realisasi: string;
    jumlah_realisasi: number;
  };
export type Harvest = Authored &
  Voidable & {
    id_realisasi: number;
    id_rencana: number;
    tanggal_panen: string;
    jumlah_aktual: string;
    satuan: Unit;
    catatan: string | null;
  };
export type Observation = Authored & {
  id_pengamatan: number;
  id_tanam: number;
  tanggal_pengamatan: string;
  kategori: string;
  sebaran: "sedikit" | "sebagian" | "luas" | "tidak_dinilai";
  catatan: string | null;
};
export type Source = "pemangkasan" | "pemeliharaan" | "panen" | "lainnya";
export type MaterialCondition = "segar" | "layu" | "kering" | "membusuk";
export type ResidueStatus =
  "perlu_tindak_lanjut" | "direncanakan" | "sebagian" | "selesai";
export type Residue = Authored &
  Closable & {
    id_residu: number;
    id_tanam: number;
    id_realisasi: number | null;
    asal: Source;
    tanggal_pencatatan: string;
    jenis_bahan: string;
    kondisi_bahan: MaterialCondition;
    jumlah_perkiraan: string | null;
    satuan: Unit;
    catatan: string | null;
    status: ResidueStatus;
    total_direncanakan: string;
    total_ditangani: string;
    sisa_perkiraan: string | null;
  };
export type Treatment = Authored &
  Voidable & {
    id_penanganan: number;
    jenis: "rencana" | "realisasi";
    metode: string;
    tanggal: string;
    jumlah: string | null;
    tujuan_lokasi: string | null;
    penanggung_jawab: Person | null;
    catatan: string | null;
  };
type When = { id: string; waktu: string; oleh: Person };
type PlanEventDetail =
  | { jenis: "dibuat"; data: { tanggal: string; jumlah: string } }
  | {
      jenis: "tinjauan";
      data: { keputusan: "revisi" | "pertahankan"; catatan: string | null };
    }
  | {
      jenis: "revisi";
      data: {
        tanggal_lama: string;
        tanggal_baru: string;
        jumlah_lama: string;
        jumlah_baru: string;
        alasan: string;
      };
    }
  | { jenis: "realisasi"; data: Harvest }
  | {
      jenis: "realisasi_batal" | "ditutup" | "dibatalkan" | "dibuka_kembali";
      data: { alasan: string };
    };
export type PlanEvent = When & PlanEventDetail & { atas_nama?: Person };
export type ResidueDetail = Residue & {
  penanganan: Treatment[];
  realisasi?: Harvest;
  audit: {
    id: number;
    jenis: "ditutup" | "dibuka_kembali";
    waktu: string;
    oleh: Person;
    alasan: string;
  }[];
};
export type Page<T> = { items: T[]; next_cursor: string | null };
