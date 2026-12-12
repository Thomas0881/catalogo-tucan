// Dates in Spanish for the Inicio screen.
const day = new Intl.DateTimeFormat("es", { day: "2-digit", month: "short", year: "numeric" });
const shortDay = new Intl.DateTimeFormat("es", { day: "2-digit", month: "short" });
const today = new Intl.DateTimeFormat("es", { weekday: "long", day: "numeric", month: "long" });
const relative = new Intl.RelativeTimeFormat("es", { numeric: "auto" });

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "02 oct 2025" */
export const formatDay = (iso: string) => day.format(new Date(iso)).replace(/\./g, "");

/** "18 sep" */
export const formatShortDay = (iso: string) => shortDay.format(new Date(iso)).replace(/\./g, "");

/** "Martes, 14 de octubre" */
export const formatToday = (date = new Date()) => capitalize(today.format(date));

/** "hace 12 minutos", "ayer", "hace 3 días"… */
export function formatAgo(iso: string, now = Date.now()) {
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000);
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [
    ["year", 31536000],
    ["month", 2592000],
    ["week", 604800],
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
  ];
  for (const [unit, size] of steps) if (Math.abs(seconds) >= size) return relative.format(Math.round(seconds / size), unit);
  return "hace un momento";
}

/** "1 página", "15 páginas" */
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
