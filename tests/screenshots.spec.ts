import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";

// Visual evidence only. Run in isolation so the writes below never reach the
// workflow suite: GRAINDING_SCREENSHOTS=1 npx playwright test tests/screenshots.spec.ts
const output = process.env.GRAINDING_SCREENSHOT_DIR ?? "docs/screenshots";

test.skip(
  process.env.GRAINDING_SCREENSHOTS !== "1",
  "Set GRAINDING_SCREENSHOTS=1 to capture screenshots.",
);

async function shot(page: Page, name: string) {
  await mkdir(output, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: `${output}/${name}.png`,
    animations: "disabled",
  });
}

async function heading(page: Page, path: string, name: string | RegExp) {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

async function dialog(page: Page, path: string, name: string) {
  await page.goto(path);
  const element = page.getByRole("dialog", { name });
  await expect(element).toBeVisible();
  return element;
}

test("farmer workspace", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await heading(page, "/petani", "Ringkasan budidaya");
  await shot(page, "petani-beranda-390");

  await heading(page, "/petani/panen/1?aksi=tinjau", "Tinjau rencana panen");
  await page
    .getByRole("heading", { level: 3, name: "Target panen" })
    .evaluate((element) =>
      window.scrollTo({
        top: element.getBoundingClientRect().top + window.scrollY - 96,
        behavior: "instant",
      }),
    );
  await shot(page, "petani-tinjau-rencana-390");

  await dialog(page, "/petani/panen/1?aksi=revisi", "Ubah Rencana");
  await shot(page, "petani-ubah-rencana-sheet-390");

  await dialog(page, "/petani/panen/1?aksi=hasil", "Catat hasil panen");
  await shot(page, "petani-catat-hasil-panen-390");

  await heading(page, "/petani/residu/1", "Daun dan cabang");
  await page
    .getByRole("heading", { level: 2, name: "Rencana penanganan" })
    .evaluate((element) =>
      element.scrollIntoView({ block: "start", behavior: "instant" }),
    );
  await shot(page, "petani-rencana-penanganan-390");

  await dialog(page, "/petani/residu/1?aksi=realisasi", "Catat penanganan");
  await shot(page, "petani-catat-penanganan-390");

  if (process.env.GRAINDING_SCREENSHOT_EXTRA === "1") {
    await heading(page, "/petani/residu", "Residu");
    await shot(page, "extra-petani-daftar-residu-390");
    await heading(page, "/petani/panen/1", /^Panen /);
    await page.evaluate(() =>
      window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }),
    );
    await shot(page, "extra-petani-detail-panen-bawah-390");
  }

  await page.setViewportSize({ width: 360, height: 740 });
  await dialog(page, "/petani/residu?aksi=baru", "Catat residu");
  await shot(page, "petani-catat-residu-360");

  await page.setViewportSize({ width: 428, height: 926 });
  await heading(page, "/petani/residu/1", "Daun dan cabang");
  await shot(page, "petani-detail-residu-pemangkasan-428");
  await heading(page, "/petani/residu/2", "Buah afkir");
  await shot(page, "petani-detail-residu-buah-afkir-428");
});

test("workspace picker and manager workspace", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1280, height: 800 });
  await heading(page, "/", "Pilih ruang kerja");
  await shot(page, "pilih-ruang-kerja-1280");

  await page.setViewportSize({ width: 1440, height: 900 });
  await heading(page, "/pengelola", "Ruang kerja Pengelola");
  await page.getByRole("button", { name: "Masuk sebagai Pengelola" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Ringkasan kelompok" }),
  ).toBeVisible();
  await shot(page, "pengelola-ringkasan-1440");

  if (process.env.GRAINDING_SCREENSHOT_EXTRA === "1") {
    await heading(page, "/pengelola?bagian=panen", "Pemantauan panen");
    await shot(page, "extra-pengelola-panen-1440");
    await heading(page, "/pengelola?bagian=residu", "Pemantauan residu");
    await shot(page, "extra-pengelola-residu-1440");
  }

  await heading(page, "/pengelola/panen/1?aksi=tinjau", "Tinjau rencana panen");
  await shot(page, "pengelola-tinjau-atas-nama-petani-1440");

  // Record one decision on the farmer's behalf so the history shows both identities.
  await page.getByRole("link", { name: "Pertahankan Rencana" }).click();
  const form = page.getByRole("dialog", { name: "Pertahankan Rencana" });
  await form
    .getByLabel("Catatan")
    .fill("Dibahas bersama Pak Sinta saat kunjungan lahan.");
  await form.getByRole("button", { name: "Pertahankan Rencana" }).click();
  await expect(form).toBeHidden();
  await page
    .getByRole("heading", { level: 2, name: "Riwayat Perubahan" })
    .evaluate((element) =>
      element.scrollIntoView({ block: "start", behavior: "instant" }),
    );
  await page.waitForTimeout(4800);
  await shot(page, "pengelola-riwayat-atribusi-1440");
});
