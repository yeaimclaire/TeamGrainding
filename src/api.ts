import type { Page } from "./types";

export class ApiProblem extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly fields: Record<string, string> = {},
    readonly status = 0,
  ) {
    super(message);
  }
}

export async function api<T>(
  path: string,
  options: RequestInit & { timeout?: number } = {},
): Promise<T> {
  const { timeout = 12_000, signal: caller, ...init } = options;
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (caller?.aborted) cancel();
  caller?.addEventListener("abort", cancel, { once: true });
  const timer = window.setTimeout(cancel, timeout);
  try {
    const response = await fetch("/api/v1" + path, {
      ...init,
      signal: controller.signal,
      headers: { Accept: "application/json", ...init.headers },
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      const error = body?.error;
      throw new ApiProblem(
        error?.message ??
          "Layanan sedang sibuk. Coba lagi dalam beberapa saat.",
        error?.code ?? "SERVER",
        Object.fromEntries(
          (error?.fields ?? [])
            .filter((field: { field: string }) => field.field)
            .map((field: { field: string; message: string }) => [
              field.field,
              field.message,
            ]),
        ),
        response.status,
      );
    }
    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof ApiProblem || caller?.aborted) throw error;
    throw new ApiProblem(
      "Koneksi terputus atau terlalu lambat. Coba lagi saat jaringan tersedia.",
      "NETWORK",
    );
  } finally {
    window.clearTimeout(timer);
    caller?.removeEventListener("abort", cancel);
  }
}

export function newRequestKey() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();

  // Local Wi-Fi previews can use HTTP, where randomUUID is unavailable.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}

export function post<T>(path: string, input: object, key: string) {
  return api<T>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": key },
    body: JSON.stringify(input),
  });
}

export async function collect<T>(
  path: string,
  signal: AbortSignal,
): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | null = null;
  do {
    const query: string = cursor
      ? (path.includes("?") ? "&" : "?") +
        "cursor=" +
        encodeURIComponent(cursor)
      : "";
    const page: Page<T> = await api<Page<T>>(path + query, { signal });
    items.push(...page.items);
    cursor = page.next_cursor;
  } while (cursor);
  return items;
}
