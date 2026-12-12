// Pages that need a signed-in user, and pages only for guests.
export const PROTECTED_PREFIXES = ["/inicio", "/editor", "/vista", "/nueva-clave", "/comunidad", "/perfil", "/u"];
export const GUEST_ONLY = ["/login", "/registro", "/recuperar"];
export const HOME = "/inicio";

const matches = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);
export const isProtected = (path: string) => PROTECTED_PREFIXES.some((p) => matches(path, p));
export const isGuestOnly = (path: string) => GUEST_ONLY.some((p) => matches(path, p));

// Keeps a post-login redirect inside this site: a path, never an absolute or
// protocol-relative URL.
export function safeNext(value: unknown, fallback = HOME): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return fallback;
  }
  return value;
}
