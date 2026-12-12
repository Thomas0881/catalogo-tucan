import { plural } from "@/app/inicio/_components/format";

const shortDay = new Intl.DateTimeFormat("es", { day: "2-digit", month: "short" });
const withYear = new Intl.DateTimeFormat("es", { day: "2-digit", month: "short", year: "numeric" });

/** "12 nov" this year, "12 nov 2025" before. */
export function catalogDate(iso: string, now = new Date()) {
  const date = new Date(iso);
  const format = date.getFullYear() === now.getFullYear() ? shortDay : withYear;
  return format.format(date).replace(/\./g, "");
}

/** "24 págs" */
export const pages = (n: number) => plural(n, "pág", "págs");
