const TIME_ZONE = "Asia/Jakarta";
const dateLabel = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: TIME_ZONE,
});
const dateLong = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: TIME_ZONE,
});
const dateTime = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: TIME_ZONE,
});
const number = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });

export function day(value: string, long = false) {
  return (long ? dateLong : dateLabel).format(
    new Date(value + "T00:00:00+07:00"),
  );
}

export function stamp(value: string) {
  return dateTime.format(new Date(value)) + " WIB";
}

export function today() {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts();
  const get = (type: "year" | "month" | "day") =>
    parts.find((part) => part.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function quantity(value: string, unit?: string) {
  return number.format(Number(value)) + (unit ? " " + unit : "");
}

export function parseQuantity(value: string) {
  const cleaned = value.trim().replace(",", ".");
  return /^[0-9]{1,10}(?:\.[0-9]{1,2})?$/.test(cleaned) && Number(cleaned) > 0
    ? cleaned
    : null;
}

export function difference(target: string, total: string) {
  return (
    (Math.round(Number(target) * 100) - Math.round(Number(total) * 100)) / 100
  );
}

export function routeId(value: string | undefined) {
  return value && /^[1-9][0-9]{0,14}$/.test(value) ? Number(value) : null;
}
