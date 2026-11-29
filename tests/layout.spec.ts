import { expect, test } from "@playwright/test";

const routes = [
  ["/petani", "Ringkasan budidaya"],
  ["/petani/panen/1?aksi=tinjau", "Tinjau rencana panen"],
  ["/petani/residu/1", "Daun dan cabang"],
] as const;

// Larger device text makes the bottom navigation taller; content must still clear it.
for (const scale of ["100%", "150%", "200%"]) {
  test(`bottom navigation leaves the end of each page visible at ${scale} text`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const [path, heading] of routes) {
      await page.goto(path);
      await page.addStyleTag({ content: `html { font-size: ${scale}; }` });
      await expect(
        page.getByRole("heading", { level: 1, name: heading }),
      ).toBeVisible();
      await page.waitForLoadState("networkidle");
      const gap = await page.evaluate(async () => {
        window.scrollTo(0, document.documentElement.scrollHeight);
        await new Promise(requestAnimationFrame);
        await new Promise(requestAnimationFrame);
        const nav = document
          .querySelector("nav[aria-label='Navigasi utama']")!
          .getBoundingClientRect();
        const content = document
          .querySelector("main")!
          .lastElementChild!.getBoundingClientRect();
        return nav.top - content.bottom;
      });
      expect(gap, path).toBeGreaterThanOrEqual(0);
    }
  });
}
