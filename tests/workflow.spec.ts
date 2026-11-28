import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdir } from "node:fs/promises";
import { today } from "../src/format";

const proof = "docs/clarissa/screenshots";
const viewportWidths = [360, 390, 428, 768, 1280];
const routes = [
  ["/petani", "Ringkasan budidaya"],
  ["/petani/konteks/1", "Tomat · Blok B-2"],
  ["/petani/panen", "Panen"],
  ["/petani/panen/1", /^Panen /],
  ["/petani/panen/1?aksi=tinjau", "Tinjau rencana panen"],
  ["/petani/residu", "Residu"],
  ["/petani/residu/1", "Daun dan cabang"],
  ["/petani/akun", "Akun"],
] as const;

async function open(page: Page, path: string, heading: string | RegExp) {
  await page.goto(path);
  await expect(
    page.getByRole("heading", { level: 1, name: heading }),
  ).toBeVisible();
}

async function accessibility(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(
    result.violations.map(({ id, nodes }) => ({
      id,
      targets: nodes.map((node) => node.target),
    })),
  ).toEqual([]);
}

async function capture(page: Page, name: string, fullPage = false) {
  if (process.env.GRAINDING_CAPTURE !== "1") return;
  await mkdir(proof, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: `${proof}/${name}.png`,
    fullPage,
    animations: "disabled",
  });
}

async function noOverflow(page: Page) {
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true);
}

async function targetSizes(container: Page | Locator) {
  const undersized = await container
    .locator(
      "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])",
    )
    .evaluateAll((elements) =>
      elements.flatMap((element) => {
        const box = element.getBoundingClientRect();
        if (
          !box.width ||
          !box.height ||
          element.classList.contains("skip-link")
        )
          return [];
        if (Math.round(box.width) >= 44 && Math.round(box.height) >= 44)
          return [];
        return [
          { text: element.textContent?.trim(), size: [box.width, box.height] },
        ];
      }),
    );
  expect(undersized).toEqual([]);
}

for (const width of viewportWidths) {
  test(`responsive routes and forms at ${width}px`, async ({ page }) => {
    await page.setViewportSize({
      width,
      height: width === 360 ? 640 : width >= 768 ? 900 : 844,
    });
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const [path, heading] of routes) {
      await open(page, path, heading);
      await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
      await page.evaluate(() => document.fonts.ready);
      await noOverflow(page);
      if (width === 360) await targetSizes(page);
      if (width < 768) {
        const main = page.locator("main");
        const last = main.locator("a").last();
        if (await last.count()) {
          await page.evaluate(async () => {
            window.scrollTo(0, document.body.scrollHeight);
            await new Promise(requestAnimationFrame);
          });
          const bounds = await last.boundingBox();
          const nav = await page
            .getByRole("navigation", { name: "Navigasi utama" })
            .boundingBox();
          if (bounds && nav)
            expect(bounds.y + bounds.height).toBeLessThanOrEqual(nav.y + 1);
        }
      }
      await page.evaluate(() => window.scrollTo(0, 0));
      if (path === "/petani/panen/1?aksi=tinjau")
        await expect(
          page.getByRole("heading", { name: "Hasil tercatat" }),
        ).toBeVisible();
      if ((width === 390 || width === 1280) && path === "/petani")
        await capture(page, `beranda-${width}`, width === 390);
      if (
        (width === 390 || width === 1280) &&
        path === "/petani/panen/1?aksi=tinjau"
      )
        await capture(page, `tinjauan-panen-${width}`, width === 390);
      if ((width === 428 || width === 1280) && path === "/petani/residu/1")
        await capture(page, `detail-residu-${width}`, width === 428);
    }
    for (const [path, title] of [
      ["/petani/panen?aksi=baru", "Buat rencana panen"],
      ["/petani/konteks/1?aksi=pengamatan", "Catat kondisi tanaman"],
      ["/petani/panen/1?aksi=revisi", "Ubah rencana panen"],
      ["/petani/panen/1?aksi=hasil", "Catat hasil panen"],
      ["/petani/residu?aksi=baru", "Catat residu"],
      ["/petani/residu/1?aksi=rencana", "Rencanakan penanganan"],
      ["/petani/residu/1?aksi=realisasi", "Catat penanganan"],
    ] as const) {
      await page.goto(path);
      const dialog = page.getByRole("dialog", { name: title });
      await expect(dialog).toBeVisible();
      await noOverflow(page);
      if (width === 360) {
        await targetSizes(dialog);
        const box = await dialog.boundingBox();
        expect(box?.y).toBeGreaterThanOrEqual(0);
        expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(640);
        const submit = await dialog
          .locator("button[type=submit]")
          .boundingBox();
        expect((submit?.y ?? 0) + (submit?.height ?? 0)).toBeLessThanOrEqual(
          640,
        );
      }
      if (width === 360 && title === "Catat residu")
        await capture(page, "catat-residu-360");
    }
  });
}

test("axe accessibility, keyboard navigation, and narrow zoom", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [path, heading] of routes) {
    await open(page, path, heading);
    await accessibility(page);
  }
  await open(page, "/petani/panen", "Panen");
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Buat rencana panen" }),
  ).toBeFocused();
  await expect(
    page.getByRole("link", { name: "Buat rencana panen" }),
  ).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Buat rencana panen" });
  await expect(dialog).toBeVisible();
  await accessibility(page);
  const select = dialog.getByLabel("Satuan", { exact: true });
  await select.focus();
  await page.keyboard.press("g");
  await expect(select).toHaveValue("2");
  await page.keyboard.press("Escape");
  const guard = page.getByRole("dialog", { name: "Tinggalkan isian?" });
  await expect(guard).toBeVisible();
  await accessibility(page);
  await guard.getByRole("button", { name: "Lanjutkan mengisi" }).click();
  await expect(guard).toBeHidden();
  await expect(select).toHaveValue("2");
  await dialog.getByRole("button", { name: "Tutup dialog" }).click();
  await expect(guard).toBeVisible();
  await guard.getByRole("button", { name: "Buang isian" }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("link", { name: "Buat rencana panen" }),
  ).toBeFocused();

  await open(page, "/petani/panen/1?aksi=tinjau", "Tinjau rencana panen");
  await page.setViewportSize({ width: 360, height: 640 });
  await page.addStyleTag({ content: "html { font-size: 200%; }" });
  await noOverflow(page);
  await capture(page, "tinjauan-panen-360-teks-200", true);

  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page, "/petani", "Ringkasan budidaya");
  await accessibility(page);
  await open(page, "/petani/panen/1?aksi=tinjau", "Tinjau rencana panen");
  await accessibility(page);
});

test("compressed mobile viewport and keyboard focus keep the form operable", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto("/petani/residu?aksi=baru");
  const dialog = page.getByRole("dialog", { name: "Catat residu" });
  await expect(dialog).toBeVisible();
  await accessibility(page);
  await page.setViewportSize({ width: 360, height: 365 });
  const field = dialog.getByLabel("Catatan");
  await field.focus();
  await field.fill("Isian tetap terlihat pada area formulir");
  await expect(field).toBeFocused();
  await expect(field).toBeInViewport({ ratio: 1 });
  await expect(
    dialog.getByRole("button", { name: "Simpan residu" }),
  ).toBeInViewport();
  const fieldBounds = await field.boundingBox();
  const footerBounds = await dialog.locator(".form-actions").boundingBox();
  expect(
    (fieldBounds?.y ?? 0) + (fieldBounds?.height ?? 0),
  ).toBeLessThanOrEqual(footerBounds?.y ?? 0);
  await noOverflow(page);
});

test("role picker opens distinct farmer and manager workspaces", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 920 });
  await open(page, "/", "Pilih ruang kerja");
  await accessibility(page);
  await capture(page, "pilih-ruang-kerja");
  await page.getByRole("link", { name: /^Petani/ }).click();
  await expect(page).toHaveURL(/\/petani$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Ringkasan budidaya" }),
  ).toBeVisible();
  const phoneLayout = await page.locator(".shell").boundingBox();
  expect(phoneLayout?.width).toBeLessThan(500);
  await expect(
    page.getByRole("navigation", { name: "Navigasi utama" }),
  ).toHaveCSS("position", "fixed");
  await page.getByRole("link", { name: "Pilih tampilan" }).click();
  await page.getByRole("link", { name: /^Pengelola/ }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Ruang kerja Pengelola" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Masuk sebagai Pengelola" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Ringkasan kelompok" }),
  ).toBeVisible();
  await expect(page.getByText("Bu Rahma")).toBeVisible();
  await expect(page.locator(".manager-shell")).toHaveCSS("display", "grid");
  await noOverflow(page);
  await accessibility(page);
  await capture(page, "pengelola-1440", true);
  await page.getByRole("link", { name: "Pilih tampilan" }).click();
  await page.getByRole("link", { name: /^Petani/ }).click();
  await page.getByRole("link", { name: "Akun", exact: true }).click();
  await expect(
    page.getByRole("heading", { level: 2, name: "Pak Sinta" }),
  ).toBeVisible();
});

test("harvest planning, review, observations, and two recorded harvests", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "/petani/panen", "Panen");
  await page.getByRole("link", { name: "Buat rencana panen" }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Tanggal target").fill(today());
  await dialog.getByLabel("Jumlah target").fill("1,234");
  await dialog.getByRole("button", { name: "Simpan rencana" }).click();
  await expect(dialog.getByLabel("Jumlah target")).toBeFocused();
  await expect(dialog.getByLabel("Tanggal target")).toHaveValue(today());
  await expect(dialog.getByLabel("Jumlah target")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await dialog.getByLabel("Jumlah target").fill("100");
  await dialog.getByRole("button", { name: "Simpan rencana" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Rencana panen tersimpan." }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/panen\/\d+$/);
  const planUrl = page.url();
  await expect(
    page.getByRole("heading", { name: "Hasil tercatat" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Tinjau rencana" }).click();
  await page.getByRole("link", { name: "Pertahankan rencana" }).click();
  await dialog.getByRole("button", { name: "Pertahankan rencana" }).click();
  await expect(
    page.getByRole("heading", { name: "Rencana dipertahankan" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Ubah rencana" }).click();
  await dialog.getByLabel("Jumlah target").fill("90");
  await dialog
    .getByLabel("Alasan perubahan")
    .fill("Sebagian tanaman terganggu");
  await dialog.getByRole("button", { name: "Simpan perubahan" }).click();
  await expect(page.getByText("100 kg → 90 kg")).toBeVisible();
  await page.goto(planUrl);
  for (const quantity of ["50", "37"]) {
    await page.getByRole("link", { name: "Catat hasil panen" }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByLabel("Jumlah hasil panen").fill(quantity);
    await dialog.getByRole("button", { name: "Simpan hasil panen" }).click();
    await expect(dialog).toBeHidden();
    await expect(
      page.getByRole("heading", { name: `Panen ${quantity} kg` }),
    ).toBeVisible();
  }
  const actual = page
    .getByRole("heading", { name: "Hasil tercatat", exact: true })
    .locator("..");
  await expect(actual).toContainText("87 kg");
  await expect(actual).toContainText("2 catatan panen");
  await open(page, "/petani/konteks/1", "Tomat · Blok B-2");
  await page.getByRole("link", { name: "Catat kondisi tanaman" }).click();
  await dialog
    .getByLabel("Kondisi yang Anda lihat")
    .selectOption({ label: "Daun rusak" });
  await dialog.getByLabel("Sebaran kondisi").selectOption({ label: "Sedikit" });
  await dialog.getByLabel("Catatan").fill("Terlihat pada bagian ujung daun");
  await dialog.getByRole("button", { name: "Simpan pengamatan" }).click();
  await expect(
    page.getByText("Terlihat pada bagian ujung daun").first(),
  ).toBeVisible();
});

test("residue recording, harvest linkage, and two treatment stages", async ({
  page,
}) => {
  await page.setViewportSize({ width: 428, height: 844 });
  await open(page, "/petani/residu", "Residu");
  const dialog = page.getByRole("dialog");
  await page.getByRole("link", { name: "Catat residu" }).click();
  await dialog.getByLabel("Asal residu").selectOption({ label: "Pemangkasan" });
  await expect(dialog.getByLabel("Hasil panen terkait")).toHaveCount(0);
  await dialog.getByLabel("Jenis bahan").fill("Daun sisa uji alur");
  await dialog.getByLabel("Kondisi bahan").selectOption({ label: "Segar" });
  await dialog.getByLabel("Perkiraan jumlah").fill("15");
  await dialog.getByRole("button", { name: "Simpan residu" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Daun sisa uji alur" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Rencanakan penanganan" }).click();
  await dialog
    .getByLabel("Metode penanganan")
    .selectOption({ label: "Dikomposkan" });
  await dialog.getByLabel("Tanggal rencana").fill(today());
  await dialog.getByLabel("Jumlah yang direncanakan").fill("15");
  await dialog.getByLabel("Tujuan atau lokasi").fill("Bak kompos lahan");
  await dialog
    .getByRole("button", { name: "Simpan rencana penanganan" })
    .click();
  await expect(page.getByText("Direncanakan", { exact: true })).toBeVisible();
  for (const [amount, status] of [
    ["12", "Sebagian"],
    ["3", "Selesai"],
  ]) {
    await page.getByRole("link", { name: "Catat penanganan" }).first().click();
    await dialog
      .getByLabel("Metode penanganan")
      .selectOption({ label: "Dikomposkan" });
    await dialog.getByLabel("Jumlah yang ditangani").fill(amount);
    await dialog.getByRole("button", { name: "Simpan penanganan" }).click();
    await expect(page.getByText(status, { exact: true })).toBeVisible();
  }
  await expect(
    page
      .getByRole("list", { name: "Riwayat penanganan" })
      .getByRole("listitem"),
  ).toHaveCount(2);
  await open(page, "/petani/residu", "Residu");
  await page.getByLabel("Status penanganan").selectOption("selesai");
  await expect(page).toHaveURL(/status=selesai/);
  await expect(
    page.getByRole("link", { name: /Daun sisa uji alur/ }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /Buah afkir/ })).toHaveCount(0);
  await page.getByRole("link", { name: "Catat residu" }).click();
  await dialog.getByLabel("Asal residu").selectOption({ label: "Panen" });
  await dialog.getByLabel("Hasil panen terkait").selectOption({ value: "2" });
  await dialog.getByLabel("Jenis bahan").fill("Buah afkir uji alur");
  await dialog.getByLabel("Kondisi bahan").selectOption({ label: "Segar" });
  await dialog.getByLabel("Perkiraan jumlah").fill("4");
  await dialog.getByRole("button", { name: "Simpan residu" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Buah afkir uji alur" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Hasil terkait/ }),
  ).toHaveAttribute("href", "/petani/panen/1");
});

test("harvest decisions work offline after reconnecting without an estimate request", async ({
  page,
  context,
}) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  await open(page, "/petani/panen/1?aksi=tinjau", "Tinjau rencana panen");
  await expect(
    page.getByRole("heading", { name: "Hasil tercatat" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Pertahankan rencana" }).click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Catatan")
    .fill("Target dipertahankan setelah peninjauan hasil panen.");
  await context.setOffline(true);
  await dialog.getByRole("button", { name: "Pertahankan rencana" }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "Sambungkan kembali ke jaringan",
  );
  await expect(dialog.getByLabel("Catatan")).toHaveValue(
    "Target dipertahankan setelah peninjauan hasil panen.",
  );
  await context.setOffline(false);
  await dialog.getByRole("button", { name: "Pertahankan rencana" }).click();
  await expect(
    page.getByText("Target dipertahankan setelah peninjauan hasil panen."),
  ).toBeVisible();
  expect(requests.filter((url) => url.includes("/analitik"))).toHaveLength(0);
});

test("replays a committed save when the first response is lost", async ({
  page,
}) => {
  let sent: string | undefined;
  let requests = 0;
  await page.route("**/konteks-tanam/1/pengamatan", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    const key = route.request().headers()["idempotency-key"];
    requests += 1;
    if (requests === 1) {
      sent = key;
      const first = await route.fetch();
      expect(first.status()).toBe(201);
      await route.abort("connectionreset");
      return;
    }
    expect(key).toBe(sent);
    await route.continue();
  });
  await open(page, "/petani/konteks/1", "Tomat · Blok B-2");
  await page.getByRole("link", { name: "Catat kondisi tanaman" }).click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Kondisi yang Anda lihat")
    .selectOption({ label: "Tanaman layu" });
  const note = "Satu catatan setelah putus koneksi";
  await dialog.getByLabel("Catatan").fill(note);
  await dialog.getByRole("button", { name: "Simpan pengamatan" }).click();
  await expect(
    dialog.getByText("Penyimpanan belum dapat dipastikan.", { exact: false }),
  ).toBeVisible();
  await expect(dialog.getByLabel("Catatan")).toBeDisabled();
  await dialog.getByRole("button", { name: "Simpan pengamatan" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(note)).toHaveCount(1);
  expect(requests).toBe(2);
});

test("list shows loading, error, retry, and empty result", async ({ page }) => {
  let requestCount = 0;
  await page.route("**/api/v1/residu", async (route) => {
    requestCount += 1;
    if (requestCount === 1) {
      await new Promise((resolve) => setTimeout(resolve, 400));
      await route.fulfill({
        status: 503,
        json: {
          error: {
            code: "UNAVAILABLE",
            message: "Layanan pencatatan sedang sibuk.",
          },
        },
      });
      return;
    }
    await route.continue();
  });
  await page.goto("/petani/residu");
  await expect(page.getByText("Memuat catatan…")).toBeVisible();
  await expect(page.getByRole("alert")).toContainText(
    "Layanan pencatatan sedang sibuk.",
  );
  await page.getByRole("button", { name: "Coba lagi" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Residu" }),
  ).toBeVisible();
  await page.getByLabel("Status penanganan").selectOption("direncanakan");
  await expect(
    page.getByText("Tidak ada residu dengan status ini"),
  ).toBeVisible();
});

test("reloads a stale plan while preserving the revision draft", async ({
  page,
}) => {
  const path = "/rencana-panen/1";
  const current = await (await page.request.get("/api/v1" + path)).json();
  await page.goto("/petani/panen/1?aksi=revisi");
  const dialog = page.getByRole("dialog", { name: "Ubah rencana panen" });
  await dialog.getByLabel("Jumlah target").fill("88");
  const reason = "Menyesuaikan kurun panen di lahan";
  await dialog.getByLabel("Alasan perubahan").fill(reason);

  const concurrent = await page.request.post("/api/v1" + path + "/tinjauan", {
    headers: { "Idempotency-Key": crypto.randomUUID() },
    data: {
      keputusan: "revisi",
      versi: current.versi,
      revisi: {
        tanggal_target_baru: current.target_berlaku.tanggal,
        jumlah_target_baru: "91",
        alasan: "Perubahan dari pencatatan lain",
      },
    },
  });
  expect(concurrent.status()).toBe(201);
  await dialog.getByRole("button", { name: "Simpan perubahan" }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "Rencana sudah diubah.",
  );
  await dialog.getByRole("button", { name: "Muat data terbaru" }).click();
  await expect(dialog.getByText(/Target berlaku 91 kg/)).toBeVisible();
  await expect(dialog.getByLabel("Jumlah target")).toHaveValue("88");
  await expect(dialog.getByLabel("Alasan perubahan")).toHaveValue(reason);
  await dialog.getByRole("button", { name: "Simpan perubahan" }).click();
  await expect(page.getByText("91 kg → 88 kg")).toBeVisible();
});

test("manager filters, traces records, and exports the filtered report", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 1440, height: 920 });
  await open(page, "/pengelola", "Ruang kerja Pengelola");
  await page.getByRole("button", { name: "Masuk sebagai Pengelola" }).click();
  const nav = page.getByRole("navigation", { name: "Navigasi Pengelola" });
  await nav.getByRole("link", { name: "Panen", exact: true }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Pemantauan panen" }),
  ).toBeVisible();
  const seed = await (await page.request.get("/api/v1/rencana-panen/1")).json();
  await page
    .getByLabel("Bulan catatan")
    .selectOption(seed.target_berlaku.tanggal.slice(0, 7));
  await page.getByLabel("Komoditas").selectOption({ label: "Tomat" });
  await expect(page).toHaveURL(/komoditas=Tomat/);
  const planTable = page.getByRole("table", {
    name: "Rencana dan hasil panen",
  });
  await expect(
    planTable.getByRole("columnheader", { name: "Target awal" }),
  ).toBeVisible();
  await expect(
    planTable.getByRole("columnheader", { name: "Target berlaku" }),
  ).toBeVisible();
  await expect(
    planTable.getByRole("columnheader", { name: "Hasil tercatat" }),
  ).toBeVisible();
  const downloadEvent = page.waitForEvent("download");
  await page.getByRole("button", { name: "Unduh CSV" }).click();
  expect((await downloadEvent).suggestedFilename()).toBe("grainding-panen.csv");
  await planTable
    .getByRole("link", { name: /Detail panen/ })
    .last()
    .click();
  await expect(
    page.getByRole("heading", { name: "Riwayat rencana dan panen" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Target berlaku" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Kembali ke pemantauan" }).click();
  await expect(page.getByLabel("Komoditas")).toHaveValue("Tomat");
  await nav.getByRole("link", { name: "Residu", exact: true }).click();
  await page.getByLabel("Status penanganan").selectOption("sebagian");
  await expect(
    page
      .getByRole("table", { name: "Catatan residu" })
      .getByText("Daun dan cabang"),
  ).toBeVisible();
  await page.getByRole("link", { name: "Detail Daun dan cabang" }).click();
  await expect(
    page.getByRole("heading", { name: "Riwayat penanganan" }),
  ).toBeVisible();

  const farmer = await context.newPage();
  await farmer.setViewportSize({ width: 390, height: 844 });
  await farmer.addInitScript(() => {
    Object.defineProperty(crypto, "randomUUID", { value: undefined });
  });
  await open(farmer, "/panen?aksi=baru", "Panen");
  await expect(farmer).toHaveURL(/\/petani\/panen\?aksi=baru$/);
  await expect(
    farmer.getByRole("dialog", { name: "Buat rencana panen" }),
  ).toBeVisible();
  await farmer
    .getByRole("dialog")
    .getByRole("button", { name: "Tutup dialog" })
    .click();
  await open(farmer, "/petani/residu?aksi=baru", "Residu");
  const entry = farmer.getByRole("dialog", { name: "Catat residu" });
  await entry.getByLabel("Asal residu").selectOption({ label: "Pemangkasan" });
  const material = "Ranting dari tampilan Petani";
  await entry.getByLabel("Jenis bahan").fill(material);
  await entry.getByLabel("Kondisi bahan").selectOption({ label: "Segar" });
  await entry.getByRole("button", { name: "Simpan residu" }).click();
  await expect(
    farmer.getByRole("heading", { level: 1, name: material }),
  ).toBeVisible();

  await nav.getByRole("link", { name: "Residu", exact: true }).click();
  await page.getByLabel("Bulan catatan").selectOption("");
  await page.getByLabel("Status penanganan").selectOption("");
  await page.getByRole("button", { name: "Muat ulang data" }).click();
  await expect(
    page.getByRole("table", { name: "Catatan residu" }).getByText(material),
  ).toBeVisible();
  await farmer.close();
});
