import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const css = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");
const palette = Object.fromEntries(
  Array.from(
    css.matchAll(/--color-([\w-]+):\s*#([\da-f]{6});/gi),
    ([, name, hex]) => [name, hex],
  ),
);

function luminance(role: string) {
  const channels = palette[role].match(/../g)!.map((channel) => {
    const value = parseInt(channel, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

it.each([
  ["fg", "bg", 4.5],
  ["fg", "surface", 4.5],
  ["fg-muted", "bg", 4.5],
  ["fg-muted", "surface", 4.5],
  ["fg-muted", "surface-muted", 4.5],
  ["primary", "bg", 4.5],
  ["primary-fg", "primary", 4.5],
  ["primary-fg", "primary-hover", 4.5],
  ["primary", "secondary", 4.5],
  ["fg-muted", "secondary", 4.5],
  ["accent-fg", "accent", 4.5],
  ["accent-fg", "accent-hover", 4.5],
  ["primary", "accent", 4.5],
  ["accent", "primary", 4.5],
  ["sage-700", "bg", 4.5],
  ["sage-700", "surface", 4.5],
  ["gold-700", "bg", 4.5],
  ["gold-700", "surface", 4.5],
  ["target-ink", "target-bg", 4.5],
  ["fg-muted", "target-bg", 4.5],
  ["actual-ink", "actual-bg", 4.5],
  ["fg-muted", "actual-bg", 4.5],
  ["estimate-ink", "estimate-bg", 4.5],
  ["fg-muted", "estimate-bg", 4.5],
  ["harvest-ink", "harvest", 4.5],
  ["fg-muted", "sky", 4.5],
  ["accent-strong", "accent-subtle", 4.5],
  ["fg-muted", "info-bg", 4.5],
  ["warning", "warning-bg", 4.5],
  ["success", "success-bg", 4.5],
  ["danger", "danger-bg", 4.5],
  ["info", "info-bg", 4.5],
  ["partial", "partial-bg", 4.5],
  ["disabled-fg", "disabled-bg", 4.5],
  ["focus-ring", "bg", 3],
  ["focus-ring", "surface", 3],
  ["border-input", "surface", 3],
  ["border-input", "bg", 3],
  ["accent-lime", "primary", 3],
] as const)(
  "%s and %s meet contrast threshold %s",
  (foreground, background, threshold) => {
    const levels = [luminance(foreground), luminance(background)];
    expect(
      (Math.max(...levels) + 0.05) / (Math.min(...levels) + 0.05),
    ).toBeGreaterThanOrEqual(threshold);
  },
);
