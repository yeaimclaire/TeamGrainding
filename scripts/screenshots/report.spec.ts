import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";

// Bab IV report screenshots. Every state is reached through the UI or an
// existing API endpoint; nothing in the page or in API responses is altered.
const out = resolve(import.meta.dirname, "../../docs/screenshots/laporan");
const SKENARIO = "http://127.0.0.1:5193";
const ALUR = "http://127.0.0.1:5194";
const FROZEN = new Date("2026-11-26T10:00:00+07:00");
const phone = { width: 390, height: 844 };
const phoneLarge = { width: 428, height: 926 };
const phoneSmall = { width: 360, height: 800 };
const desktop = { width: 1440, height: 900 };

test.describe.configure({ mode: "serial" });
test.beforeEach(async ({ context }) => {
  await context.clock.install({ time: FROZEN });
});

type ShotOptions = { toast?: boolean; alert?: boolean };

async function settle(page: Page) {
  await page.waitForLoadState("networkidle");
  await expect(page.locator(".loading")).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}

async function noToast(page: Page) {
  await expect(page.locator(".toast")).toHaveCount(0, { timeout: 10_000 });
}

async function shot(page: Page, name: string, options: ShotOptions = {}) {
  // Park the pointer so no hover state from the last click is captured.
  await page.mouse.move(0, 0);
  await settle(page);
  if (!options.toast) await noToast(page);
  if (!options.alert) await expect(page.locator("[role=alert]")).toHaveCount(0);
  await mkdir(out, { recursive: true });
  await page.screenshot({
    path: `${out}/${name}.png`,
    animations: "disabled",
    caret: "hide",
  });
  console.log(`captured ${name}.png`);
}

async function heading(page: Page, url: string, name: string | RegExp) {
  await page.goto(url);
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await settle(page);
}

/** Scroll so the element starts just below the top of the viewport. */
async function scrollTo(page: Page, target: Locator, offset = 24) {
  await target.evaluate((element, gap) => {
    const top = element.getBoundingClientRect().top + window.scrollY - gap;
    window.scrollTo({ top, behavior: "instant" });
  }, offset);
  await page.evaluate(() => new Promise(requestAnimationFrame));
}

/** True when the element ends above the farmer bottom navigation. */
async function clearOfNav(page: Page, target: Locator) {
  const box = await target.boundingBox();
  const nav = page.getByRole("navigation", { name: "Navigasi utama" });
  const limit = (await nav.count())
    ? ((await nav.boundingBox())?.y ?? page.viewportSize()!.height)
    : page.viewportSize()!.height;
  return !!box && box.y >= 0 && box.y + box.height <= limit;
}

async function expectClear(page: Page, target: Locator) {
  expect(await clearOfNav(page, target)).toBe(true);
}

/** Capture a filled sheet; long sheets are captured in numbered parts. */
async function sheet(page: Page, dialog: Locator, name: string) {
  await dialog.getByRole("heading", { level: 2 }).first().click();
  await noToast(page);
  const overflow = await dialog.evaluate(
    (element) => element.scrollHeight - element.clientHeight,
  );
  if (overflow <= 2) {
    await dialog.evaluate((element) => (element.scrollTop = 0));
    await shot(page, name);
    return;
  }
  await dialog.evaluate((element) => (element.scrollTop = 0));
  await shot(page, `${name}-a`);
  await dialog.evaluate(
    (element) => (element.scrollTop = element.scrollHeight),
  );
  await shot(page, `${name}-b`);
}

function metric(page: Page, label: string) {
  return page.getByRole("heading", { name: label, exact: true }).locator("..");
}

test("skenario: ruang kerja Petani", async ({ page }) => {
  await page.setViewportSize(phone);

  // A1 Beranda
  await heading(page, SKENARIO + "/petani", "Ringkasan budidaya");
  await expect(page.locator(".overview-head")).toContainText("Tomat");
  await expect(page.locator(".overview-head")).toContainText("Blok B-2");
  await expect(metric(page, "Target panen")).toContainText("90 kg");
  await expect(metric(page, "Hasil tercatat")).toContainText("87 kg");
  await shot(page, "iv21-petani-beranda-390-a");
  await scrollTo(page, page.getByRole("heading", { name: "Pencatatan cepat" }));
  await expectClear(
    page,
    page.getByRole("heading", { name: "Residu perlu perhatian" }),
  );
  await shot(page, "iv21-petani-beranda-390-b");

  // A2 and A3 Tinjau Rencana
  await heading(
    page,
    SKENARIO + "/petani/panen/1?aksi=tinjau",
    "Tinjau rencana panen",
  );
  await expect(metric(page, "Target panen")).toContainText("90 kg");
  await expect(metric(page, "Target panen")).toContainText(
    "Target awal 100 kg",
  );
  await expect(metric(page, "Hasil tercatat")).toContainText("87 kg");
  await expect(metric(page, "Hasil tercatat")).toContainText(
    "3 kg di bawah target",
  );
  await scrollTo(page, metric(page, "Target panen"));
  await expectClear(page, page.getByRole("link", { name: "Ubah Rencana" }));
  await shot(page, "iv21-petani-tinjau-rencana-390-a");

  const decision = page.getByRole("heading", {
    name: "Keputusan untuk mengubah rencana",
  });
  await expect(page.getByText("100 kg → 90 kg")).toBeVisible();
  await expect(page.getByText("Sebagian tanaman terganggu")).toBeVisible();
  await scrollTo(page, decision);
  await expectClear(page, page.getByText("Sebagian tanaman terganggu"));
  await shot(page, "iv21-petani-tinjau-rencana-390-b");
  const observation = page
    .getByRole("heading", { name: "Pengamatan terbaru" })
    .locator("xpath=ancestor::section[1]");
  await expect(observation).toContainText("Daun menguning");
  if (!(await clearOfNav(page, observation))) {
    await scrollTo(page, observation);
    await expectClear(page, observation);
    await shot(page, "iv21-petani-tinjau-rencana-390-c");
  }

  // B4 Daftar residu
  await heading(page, SKENARIO + "/petani/residu", "Residu");
  await expect(
    page.getByRole("group", { name: "Status penanganan" }),
  ).toBeVisible();
  await shot(page, "iv22-petani-daftar-residu-390");

  // B1 to B3 and B5 Detail residu
  await page.setViewportSize(phoneLarge);
  await heading(page, SKENARIO + "/petani/residu/2", "Buah afkir");
  await expect(
    page.getByText("Perlu tindak lanjut", { exact: true }),
  ).toBeVisible();
  await shot(page, "iv22-petani-detail-residu-buah-afkir-428-a");
  const origin = page
    .getByRole("heading", { name: "Asal dan kondisi bahan" })
    .locator("xpath=ancestor::section[1]");
  await expect(origin).toContainText("Panen");
  await expect(
    page.getByRole("link", { name: "Hasil terkait · 25 Nov 2026" }),
  ).toBeVisible();
  await scrollTo(page, origin);
  await expectClear(page, origin);
  await shot(page, "iv22-petani-detail-residu-buah-afkir-428-b");

  await heading(page, SKENARIO + "/petani/residu/1", "Daun dan cabang");
  await expect(page.getByText("Sebagian", { exact: true })).toBeVisible();
  await expect(metric(page, "Perkiraan jumlah")).toContainText("15 kg");
  await expect(metric(page, "Sudah ditangani")).toContainText("12 kg");
  await expect(metric(page, "Sisa perkiraan")).toContainText("3 kg");
  await shot(page, "iv22-petani-detail-residu-pemangkasan-428-a");
  const plans = page.getByRole("list", { name: "Rencana penanganan" });
  const history = page.getByRole("list", { name: "Riwayat penanganan" });
  await expect(plans).toContainText("15 kg · Bak kompos lahan");
  await expect(history.getByRole("listitem")).toHaveCount(2);
  await expect
    .soft(history.getByRole("link", { name: "Batalkan catatan" }))
    .toHaveCount(2);
  await scrollTo(
    page,
    page.getByRole("heading", { level: 2, name: "Rencana penanganan" }),
  );
  await shot(page, "iv22-petani-detail-residu-pemangkasan-428-b");
  if (!(await clearOfNav(page, history))) {
    await scrollTo(
      page,
      page.getByRole("heading", { level: 2, name: "Riwayat penanganan" }),
    );
    await expectClear(page, history);
    await shot(page, "iv22-petani-detail-residu-pemangkasan-428-c");
  }

  const done = await (
    await page.request.get(SKENARIO + "/api/v1/residu?status=selesai")
  ).json();
  const finished = done.items[0];
  expect(finished, "residu berstatus selesai dari data demo").toBeTruthy();
  await heading(
    page,
    `${SKENARIO}/petani/residu/${finished.id_residu}`,
    finished.jenis_bahan,
  );
  await expect(page.getByText("Selesai", { exact: true })).toBeVisible();
  await shot(page, "iv22-petani-residu-selesai-428");
});

test("skenario: pemilih dan ruang kerja Pengelola", async ({ page }) => {
  // C11 Pemilih ruang kerja
  await page.setViewportSize({ width: 1280, height: 800 });
  await heading(page, SKENARIO + "/", "Pilih ruang kerja");
  await shot(page, "pilih-ruang-kerja-1280");

  // C10 Ringkasan kelompok
  await page.setViewportSize(desktop);
  await heading(page, SKENARIO + "/pengelola", "Ruang kerja Pengelola");
  await page.getByRole("button", { name: "Masuk sebagai Pengelola" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Ringkasan kelompok" }),
  ).toBeVisible();
  await settle(page);
  await shot(page, "iv13d-pengelola-ringkasan-kelompok-1440-a");
  await scrollTo(
    page,
    page.getByRole("heading", { name: "Target dan hasil panen" }),
  );
  await shot(page, "iv13d-pengelola-ringkasan-kelompok-1440-b");

  // The on-behalf decision uses Pak Sinta's upcoming Cabai rawit plan.
  const overview = await (
    await page.request.get(SKENARIO + "/api/v1/pengelola/ringkasan")
  ).json();
  const plot = overview.konteks.find(
    (item: { komoditas: string; lahan: string }) =>
      item.komoditas === "Cabai rawit" && item.lahan === "Blok A-1",
  );
  expect(plot.petani.nama).toBe("Pak Sinta");
  const plan = overview.rencana
    .filter(
      (item: { id_tanam: number; status: string }) =>
        item.id_tanam === plot.id_tanam && item.status === "aktif",
    )
    .sort(
      (
        a: { target_berlaku: { tanggal: string } },
        b: { target_berlaku: { tanggal: string } },
      ) => b.target_berlaku.tanggal.localeCompare(a.target_berlaku.tanggal),
    )[0];

  // C9 Tinjau atas nama petani, before saving
  await heading(
    page,
    `${SKENARIO}/pengelola/panen/${plan.id_rencana}?aksi=tinjau`,
    "Tinjau rencana panen",
  );
  await expect(
    page.getByText("Keputusan dicatat atas nama Pak Sinta."),
  ).toBeVisible();
  await expect(page.locator(".identity-pair")).toContainText("Bu Rahma");
  await expect(page.locator(".identity-pair")).toContainText("Pak Sinta");
  await shot(page, "iv13d-pengelola-tinjau-atas-nama-1440-a");
  await page.getByRole("link", { name: "Pertahankan Rencana" }).click();
  const form = page.getByRole("dialog", { name: "Pertahankan Rencana" });
  await expect(form).toContainText("Atas nama Pak Sinta");
  await form
    .getByLabel("Catatan")
    .fill("Target dipertahankan setelah kunjungan lahan bersama Pak Sinta.");
  await sheet(page, form, "iv13d-pengelola-tinjau-atas-nama-1440-b");

  // A4 Riwayat Perubahan after saving
  await form.getByRole("button", { name: "Pertahankan Rencana" }).click();
  await expect(form).toBeHidden();
  await expect(
    page.getByRole("status").filter({
      hasText: "Keputusan untuk mempertahankan rencana tersimpan.",
    }),
  ).toBeVisible();
  await expect(page.getByText(/Bu Rahma · atas nama Pak Sinta/)).toHaveCount(1);
  await scrollTo(
    page,
    page.getByRole("heading", { level: 2, name: "Riwayat Perubahan" }),
  );
  await shot(page, "iv21-pengelola-riwayat-atribusi-1440", { toast: true });

  // A5 The same history in the represented farmer's workspace
  await page.setViewportSize(phone);
  await heading(page, `${SKENARIO}/petani/panen/${plan.id_rencana}`, /^Panen /);
  const attribution = page.getByText(/Bu Rahma · atas nama Pak Sinta/);
  await expect(attribution).toBeVisible();
  await scrollTo(
    page,
    page.getByRole("heading", { level: 2, name: "Riwayat Perubahan" }),
  );
  await expectClear(page, attribution);
  await shot(page, "iv21-petani-riwayat-atribusi-390");
});

test("alur: formulir Petani sebelum dan sesudah disimpan", async ({
  page,
  context,
}) => {
  await page.setViewportSize(phone);

  // C1 Buat rencana panen
  await heading(page, ALUR + "/petani/panen", "Panen");
  await page.getByRole("link", { name: "Buat rencana panen" }).click();
  let dialog = page.getByRole("dialog", { name: "Buat rencana panen" });
  await expect(dialog.getByLabel("Konteks tanam")).toHaveValue("1");
  await dialog.getByLabel("Tanggal target").fill("2026-11-25");
  await dialog.getByLabel("Jumlah target").fill("100");
  await expect(
    dialog.getByLabel("Satuan", { exact: true }).locator("option:checked"),
  ).toHaveText("Kilogram");
  await sheet(page, dialog, "iv13d-petani-form-rencana-panen-390");
  await dialog.getByRole("button", { name: "Simpan rencana" }).click();
  await expect(page).toHaveURL(/\/petani\/panen\/\d+$/);
  const planUrl = page.url();
  await expect(
    page.getByRole("status").filter({ hasText: "Rencana panen tersimpan." }),
  ).toBeVisible();
  await expect(metric(page, "Target panen")).toContainText("100 kg");
  await shot(page, "iv13d-petani-form-rencana-panen-390-hasil", {
    toast: true,
  });

  // C4 Catat kondisi tanaman
  await heading(page, ALUR + "/petani/konteks/1", "Tomat · Blok B-2");
  await page.getByRole("link", { name: "Catat kondisi tanaman" }).click();
  dialog = page.getByRole("dialog", { name: "Catat kondisi tanaman" });
  await dialog.getByLabel("Tanggal pengamatan").fill("2026-11-18");
  await dialog
    .getByLabel("Kondisi yang Anda lihat")
    .selectOption({ label: "Daun menguning" });
  await dialog
    .getByLabel("Sebaran kondisi")
    .selectOption({ label: "Sebagian" });
  await dialog.getByLabel("Catatan").fill("Daun bagian bawah tanaman.");
  await sheet(page, dialog, "iv13d-petani-form-catat-kondisi-390");
  await dialog.getByRole("button", { name: "Simpan pengamatan" }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Pengamatan tanaman tersimpan." }),
  ).toBeVisible();
  const observations = page
    .getByRole("heading", { name: "Pengamatan tanaman" })
    .locator("xpath=ancestor::section[1]");
  await expect(observations).toContainText("Daun bagian bawah tanaman.");
  await scrollTo(page, observations);
  await shot(page, "iv13d-petani-form-catat-kondisi-390-hasil", {
    toast: true,
  });

  // C2 Ubah Rencana from Tinjau Rencana
  await heading(page, planUrl, /^Panen /);
  await page.getByRole("link", { name: "Tinjau Rencana" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Tinjau rencana panen" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Ubah Rencana" }).click();
  dialog = page.getByRole("dialog", { name: "Ubah Rencana" });
  await dialog.getByLabel("Jumlah target").fill("90");
  await dialog
    .getByLabel("Alasan Perubahan")
    .fill("Sebagian tanaman terganggu");
  await sheet(page, dialog, "iv13d-petani-form-ubah-rencana-390");
  await dialog.getByRole("button", { name: "Simpan Perubahan" }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Perubahan rencana tersimpan." }),
  ).toBeVisible();
  await expect(page.getByText("100 kg → 90 kg")).toBeVisible();
  await scrollTo(
    page,
    page.getByRole("heading", { level: 2, name: "Riwayat Perubahan" }),
  );
  await expectClear(page, page.getByText("Sebagian tanaman terganggu"));
  await shot(page, "iv13d-petani-form-ubah-rencana-390-hasil", { toast: true });

  // First harvest of the scenario (no screenshot), then C3 for 37 kg
  await heading(page, planUrl, /^Panen /);
  await page.getByRole("link", { name: "Catat hasil panen" }).click();
  dialog = page.getByRole("dialog", { name: "Catat hasil panen" });
  await dialog.getByLabel("Tanggal panen").fill("2026-11-21");
  await dialog.getByLabel("Jumlah hasil panen").fill("50");
  await dialog.getByRole("button", { name: "Simpan hasil panen" }).click();
  await expect(dialog).toBeHidden();
  await noToast(page);
  await page.getByRole("link", { name: "Catat hasil panen" }).click();
  await dialog.getByLabel("Tanggal panen").fill("2026-11-25");
  await dialog.getByLabel("Jumlah hasil panen").fill("37");
  await expect(dialog.getByText("Satuan kg.")).toBeVisible();
  await sheet(page, dialog, "iv13d-petani-form-catat-hasil-panen-390");
  await dialog.getByRole("button", { name: "Simpan hasil panen" }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("status").filter({ hasText: "Hasil panen tersimpan." }),
  ).toBeVisible();
  await expect(metric(page, "Target panen")).toContainText("90 kg");
  await expect(metric(page, "Hasil tercatat")).toContainText("87 kg");
  await scrollTo(page, metric(page, "Target panen"));
  await shot(page, "iv13d-petani-form-catat-hasil-panen-390-hasil", {
    toast: true,
  });

  // C5 Catat residu asal Pemangkasan
  await page.setViewportSize(phoneSmall);
  await heading(page, ALUR + "/petani/residu", "Residu");
  await page.getByRole("link", { name: "Catat residu" }).click();
  dialog = page.getByRole("dialog", { name: "Catat residu" });
  await dialog.getByLabel("Asal residu").selectOption({ label: "Pemangkasan" });
  await expect(dialog.getByLabel("Hasil panen terkait")).toHaveCount(0);
  await dialog.getByLabel("Jenis bahan").fill("Daun dan cabang");
  await dialog.getByLabel("Kondisi bahan").selectOption({ label: "Segar" });
  await dialog.getByLabel("Perkiraan jumlah").fill("15");
  await dialog.getByLabel("Tanggal ditemukan").fill("2026-11-14");
  await sheet(page, dialog, "iv13d-petani-form-catat-residu-360");
  await dialog.getByRole("button", { name: "Simpan residu" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Daun dan cabang" }),
  ).toBeVisible();
  const residueUrl = page.url();
  await expect(
    page.getByRole("status").filter({ hasText: "Catatan residu tersimpan." }),
  ).toBeVisible();
  await expect(
    page.getByText("Perlu tindak lanjut", { exact: true }),
  ).toBeVisible();
  await shot(page, "iv13d-petani-form-catat-residu-360-hasil", { toast: true });

  // C7 Rencanakan penanganan
  await page.setViewportSize(phone);
  await heading(page, residueUrl, "Daun dan cabang");
  await page.getByRole("link", { name: "Rencanakan penanganan" }).click();
  dialog = page.getByRole("dialog", { name: "Rencanakan penanganan" });
  await dialog
    .getByLabel("Metode penanganan")
    .selectOption({ label: "Dikomposkan" });
  await dialog.getByLabel("Tanggal rencana").fill("2026-11-20");
  await dialog.getByLabel("Jumlah yang direncanakan").fill("15");
  await dialog.getByLabel("Tujuan atau lokasi").fill("Bak kompos lahan");
  await dialog
    .getByLabel("Penanggung jawab")
    .selectOption({ label: "Pak Sinta" });
  await sheet(page, dialog, "iv13d-petani-form-rencana-penanganan-390");
  await dialog
    .getByRole("button", { name: "Simpan rencana penanganan" })
    .click();
  await expect(dialog).toBeHidden();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Rencana penanganan tersimpan." }),
  ).toBeVisible();
  await expect(page.getByText("Direncanakan", { exact: true })).toBeVisible();
  await scrollTo(
    page,
    page.getByRole("heading", { level: 2, name: "Rencana penanganan" }),
  );
  await shot(page, "iv13d-petani-form-rencana-penanganan-390-hasil", {
    toast: true,
  });

  // First treatment of the scenario (no screenshot), then C8 for 5 kg
  await heading(page, residueUrl, "Daun dan cabang");
  await page.getByRole("link", { name: "Catat penanganan" }).first().click();
  dialog = page.getByRole("dialog", { name: "Catat penanganan" });
  await dialog
    .getByLabel("Metode penanganan")
    .selectOption({ label: "Dikomposkan" });
  await dialog.getByLabel("Tanggal penanganan").fill("2026-11-24");
  await dialog.getByLabel("Jumlah yang ditangani").fill("7");
  await dialog.getByLabel("Tujuan atau lokasi").fill("Bak kompos lahan");
  await dialog.getByRole("button", { name: "Simpan penanganan" }).click();
  await expect(dialog).toBeHidden();
  await noToast(page);
  await page.getByRole("link", { name: "Catat penanganan" }).first().click();
  await dialog
    .getByLabel("Metode penanganan")
    .selectOption({ label: "Dikomposkan" });
  await dialog.getByLabel("Tanggal penanganan").fill("2026-11-26");
  await dialog.getByLabel("Jumlah yang ditangani").fill("5");
  await dialog.getByLabel("Tujuan atau lokasi").fill("Bak kompos lahan");
  await sheet(page, dialog, "iv13d-petani-form-catat-penanganan-390");
  await dialog.getByRole("button", { name: "Simpan penanganan" }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Penanganan residu tersimpan." }),
  ).toBeVisible();
  await expect(page.getByText("Sebagian", { exact: true })).toBeVisible();
  await expect(metric(page, "Sudah ditangani")).toContainText("12 kg");
  await expect(metric(page, "Sisa perkiraan")).toContainText("3 kg");
  await scrollTo(page, metric(page, "Perkiraan jumlah"));
  await shot(page, "iv13d-petani-form-catat-penanganan-390-hasil", {
    toast: true,
  });

  // A6 setup: the cancellation form for the 37 kg harvest is opened while
  // that harvest is not yet linked to any residue.
  await heading(page, planUrl, /^Panen /);
  const harvest37 = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name: "Panen 37 kg" }) });
  await harvest37.getByRole("link", { name: "Batalkan catatan" }).click();
  const cancel = page.getByRole("dialog", { name: "Batalkan catatan panen" });
  await cancel
    .getByLabel("Alasan")
    .fill("Jumlah timbangan perlu diperiksa ulang.");

  // C6 Catat residu asal Panen, in a second tab, linked to the 37 kg harvest
  const second = await context.newPage();
  await second.setViewportSize(phoneSmall);
  await heading(second, ALUR + "/petani/residu", "Residu");
  await second.getByRole("link", { name: "Catat residu" }).click();
  dialog = second.getByRole("dialog", { name: "Catat residu" });
  await dialog.getByLabel("Asal residu").selectOption({ label: "Panen" });
  const linked = dialog.getByLabel("Hasil panen terkait");
  await expect(linked).toBeVisible();
  await expect(linked.locator("option")).toHaveText([
    "Pilih hasil panen terkait",
    "21 Nov 2026 · 50 kg",
    "25 Nov 2026 · 37 kg",
  ]);
  await linked.selectOption({ label: "25 Nov 2026 · 37 kg" });
  await dialog.getByLabel("Jenis bahan").fill("Buah afkir");
  await dialog.getByLabel("Kondisi bahan").selectOption({ label: "Segar" });
  await dialog.getByLabel("Perkiraan jumlah").fill("4");
  await dialog.getByLabel("Tanggal ditemukan").fill("2026-11-25");
  await sheet(second, dialog, "iv13d-petani-form-catat-residu-asal-panen-360");
  await dialog.getByRole("button", { name: "Simpan residu" }).click();
  await expect(
    second.getByRole("heading", { level: 1, name: "Buah afkir" }),
  ).toBeVisible();
  await expect(
    second.getByRole("status").filter({ hasText: "Catatan residu tersimpan." }),
  ).toBeVisible();
  const origin = second
    .getByRole("heading", { name: "Asal dan kondisi bahan" })
    .locator("xpath=ancestor::section[1]");
  await expect(
    second.getByRole("link", { name: "Hasil terkait · 25 Nov 2026" }),
  ).toBeVisible();
  await scrollTo(second, origin);
  await expectClear(second, origin);
  await shot(second, "iv13d-petani-form-catat-residu-asal-panen-360-hasil", {
    toast: true,
  });
  await second.close();

  // A6 The server refuses to cancel a harvest that is now a residue source.
  await cancel.getByRole("button", { name: "Batalkan catatan" }).click();
  await expect(cancel.getByRole("alert")).toContainText(
    "Hasil panen ini sudah terhubung ke catatan residu.",
  );
  await cancel.evaluate((element) => (element.scrollTop = 0));
  await shot(page, "iv21-petani-batal-realisasi-ditolak-390", { alert: true });
});
