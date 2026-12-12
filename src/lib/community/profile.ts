// Pure helpers for community profiles: validation, completion and numbers.

export const USERNAME_RE = /^[a-z0-9_]{3,30}$/;

export const LIMITS = { name: 120, headline: 80, bio: 400, location: 80, website: 200 } as const;

export interface ProfileInput {
  name: string;
  username: string;
  headline: string;
  bio: string;
  location: string;
  website: string;
  showEmail: boolean;
  isPublic: boolean;
}

/** "@Ana.Lucía " -> "analucia" (what the field accepts while typing). */
export const cleanUsername = (value: string) =>
  value
    .trim()
    .replace(/^@/, "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, 30);

/** "https://www.belleza.studio/" -> "belleza.studio" (for display). */
export const websiteLabel = (url: string) =>
  url
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/$/, "");

/** A web address with its scheme, or "" when it is not one. */
export function normalizeWebsite(value: string): string {
  const raw = value.trim();
  if (!raw) return "";
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(withScheme);
    if (!url.hostname.includes(".")) return "";
    return url.toString().replace(/\/$/, "");
  } catch {
    return "";
  }
}

/** Trims and checks a profile form. Returns the clean input or the first error. */
export function validateProfile(input: ProfileInput): { ok: true; value: ProfileInput } | { ok: false; error: string } {
  const value: ProfileInput = {
    name: input.name.trim(),
    username: input.username.trim().replace(/^@/, "").toLowerCase(),
    headline: input.headline.trim(),
    bio: input.bio.trim(),
    location: input.location.trim(),
    website: input.website.trim(),
    showEmail: input.showEmail,
    isPublic: input.isPublic,
  };
  if (!value.name) return { ok: false, error: "Escribe tu nombre." };
  if (!USERNAME_RE.test(value.username)) return { ok: false, error: "El usuario lleva de 3 a 30 letras, números o «_», sin espacios ni tildes." };
  for (const key of ["name", "headline", "bio", "location", "website"] as const) {
    if (value[key].length > LIMITS[key]) return { ok: false, error: `Ese texto es muy largo (máximo ${LIMITS[key]} caracteres).` };
  }
  if (value.website) {
    const website = normalizeWebsite(value.website);
    if (!website) return { ok: false, error: "El sitio web no es una dirección válida." };
    value.website = website;
  }
  return { ok: true, value };
}

export interface CompletionField {
  key: "headline" | "bio" | "location" | "website";
  label: string;
  done: boolean;
}

/** What a profile has filled in, for «Tu perfil está al 80%». The photo does not
 * count: there is no avatar upload yet (it comes from Google). */
export function profileCompletion(profile: { headline: string; bio: string; location: string; website: string }) {
  const fields: CompletionField[] = [
    { key: "headline", label: "a qué te dedicas", done: !!profile.headline },
    { key: "bio", label: "una bio", done: !!profile.bio },
    { key: "location", label: "tu ubicación", done: !!profile.location },
    { key: "website", label: "tu sitio web", done: !!profile.website },
  ];
  const done = fields.filter((f) => f.done).length;
  return { percent: Math.round((done / fields.length) * 100), missing: fields.filter((f) => !f.done) };
}

/** "a, b y c" */
export function listJoin(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} y ${items[items.length - 1]}`;
}

const compact = new Intl.NumberFormat("es", { maximumFractionDigits: 1 });

/** 980 -> "980", 3100 -> "3,1k", 1248 -> "1,2k", 2_400_000 -> "2,4 M". */
export function formatCount(n: number): string {
  if (n < 1000) return String(n);
  if (n < 1_000_000) return `${compact.format(Math.floor(n / 100) / 10)}k`;
  return `${compact.format(Math.floor(n / 100_000) / 10)} M`;
}

/** "1.248" (Intl leaves 4-digit numbers ungrouped in Spanish). */
export const formatNumber = (n: number) => String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

const month = new Intl.DateTimeFormat("es", { month: "long", year: "numeric" });

/** "Se unió en mayo de 2024" */
export const joinedLabel = (iso: string) => `Se unió en ${month.format(new Date(iso))}`;
