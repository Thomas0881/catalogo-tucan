// Pure helpers of the product links studio ("Enlaces de productos"):
// URL checks, zone geometry and turning detections into zones.
// Coordinates are fractions (0..1) of the image.

import { uid } from "./normalize.ts";
import { safeUrl } from "./render.ts";
import type { Hotspot } from "./types.ts";

/** Smallest zone side, as a fraction of the image. */
export const MIN_SIZE = 0.02;
/** Detections overlapping an existing zone more than this are skipped. */
export const SAME_ZONE = 0.55;

export type Box = Pick<Hotspot, "x" | "y" | "w" | "h">;

export interface Detection extends Box {
  label: string;
  score: number;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export type LinkCheck = { url: string; ok: boolean };

/** Accepts "tienda.com/x" (adds https://), full URLs, mailto: and tel:. */
export function checkUrl(input: string): LinkCheck {
  const text = input.trim();
  if (!text) return { url: "", ok: true };
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`;
  // A bare word ("hola") is not a link: require a dot in the host.
  const safe = safeUrl(candidate);
  if (!safe) return { url: text, ok: false };
  const { protocol, hostname } = new URL(safe);
  if ((protocol === "http:" || protocol === "https:") && !hostname.includes(".") && hostname !== "localhost") {
    return { url: text, ok: false };
  }
  return { url: safe, ok: true };
}

export type LinkState = "ok" | "missing" | "invalid";

export function linkState(url: string): LinkState {
  if (!url.trim()) return "missing";
  return checkUrl(url).ok ? "ok" : "invalid";
}

/** "droguerialaeconomia.com/omega-3" for display, without the scheme. */
export function shortUrl(url: string): string {
  return url.replace(/^https?:\/\//i, "").replace(/\/$/, "");
}

/** Intersection over union of two boxes. */
export function overlap(a: Box, b: Box): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const union = a.w * a.h + b.w * b.h - inter;
  return union ? inter / union : 0;
}

export function moveBox<T extends Box>(origin: T, dx: number, dy: number): T {
  return { ...origin, x: clamp(origin.x + dx, 0, 1 - origin.w), y: clamp(origin.y + dy, 0, 1 - origin.h) };
}

export function resizeBox<T extends Box>(origin: T, dx: number, dy: number): T {
  return { ...origin, w: clamp(origin.w + dx, MIN_SIZE, 1 - origin.x), h: clamp(origin.h + dy, MIN_SIZE, 1 - origin.y) };
}

/** Box spanned by two points while drawing. */
export function boxFrom(a: { x: number; y: number }, b: { x: number; y: number }): Box {
  const p = { x: clamp(b.x, 0, 1), y: clamp(b.y, 0, 1) };
  return { x: Math.min(a.x, p.x), y: Math.min(a.y, p.y), w: Math.abs(p.x - a.x), h: Math.abs(p.y - a.y) };
}

export function bigEnough(box: Box): boolean {
  return box.w >= MIN_SIZE && box.h >= MIN_SIZE;
}

// COCO-SSD class names → Spanish labels. People are skipped on purpose:
// in a catalog they are models in the ad, not products to sell.
const LABELS: Record<string, string> = {
  bicycle: "Bicicleta", car: "Carro", motorcycle: "Moto", airplane: "Avión", bus: "Bus", train: "Tren",
  truck: "Camión", boat: "Bote", "traffic light": "Semáforo", "fire hydrant": "Hidrante", "stop sign": "Señal de pare",
  "parking meter": "Parquímetro", bench: "Banca", bird: "Pájaro", cat: "Gato", dog: "Perro", horse: "Caballo",
  sheep: "Oveja", cow: "Vaca", elephant: "Elefante", bear: "Oso", zebra: "Cebra", giraffe: "Jirafa",
  backpack: "Morral", umbrella: "Sombrilla", handbag: "Bolso", tie: "Corbata", suitcase: "Maleta",
  frisbee: "Frisbee", skis: "Esquís", snowboard: "Snowboard", "sports ball": "Balón", kite: "Cometa",
  "baseball bat": "Bate", "baseball glove": "Guante", skateboard: "Patineta", surfboard: "Tabla de surf",
  "tennis racket": "Raqueta", bottle: "Botella", "wine glass": "Copa", cup: "Vaso / taza", fork: "Tenedor",
  knife: "Cuchillo", spoon: "Cuchara", bowl: "Tazón", banana: "Banano", apple: "Manzana", sandwich: "Sándwich",
  orange: "Naranja", broccoli: "Brócoli", carrot: "Zanahoria", "hot dog": "Perro caliente", pizza: "Pizza",
  donut: "Dona", cake: "Torta", chair: "Silla", couch: "Sofá", "potted plant": "Planta", bed: "Cama",
  "dining table": "Mesa", toilet: "Sanitario", tv: "Televisor", laptop: "Portátil", mouse: "Mouse",
  remote: "Control remoto", keyboard: "Teclado", "cell phone": "Celular", microwave: "Microondas",
  oven: "Horno", toaster: "Tostadora", sink: "Lavaplatos", refrigerator: "Nevera", book: "Libro",
  clock: "Reloj", vase: "Florero", scissors: "Tijeras", "teddy bear": "Peluche", "hair drier": "Secador",
  toothbrush: "Cepillo de dientes",
};

export interface RawDetection {
  bbox: [number, number, number, number];
  class: string;
  score: number;
}

/** COCO-SSD output (pixels) → fractions with Spanish labels, without people. */
export function toDetections(found: RawDetection[], width: number, height: number): Detection[] {
  return found
    .filter((item) => item.class !== "person")
    .map((item) => {
      const [bx, by, bw, bh] = item.bbox;
      const x = clamp(bx / width, 0, 1 - MIN_SIZE);
      const y = clamp(by / height, 0, 1 - MIN_SIZE);
      return {
        x,
        y,
        w: clamp(bw / width, MIN_SIZE, 1 - x),
        h: clamp(bh / height, MIN_SIZE, 1 - y),
        label: LABELS[item.class] ?? item.class,
        score: item.score,
      };
    });
}

/** New zones for the detections not already marked. */
export function freshZones(spots: Box[], found: Detection[]): Hotspot[] {
  const kept: Hotspot[] = [];
  for (const item of found) {
    if ([...spots, ...kept].some((spot) => overlap(spot, item) > SAME_ZONE)) continue;
    kept.push({ id: uid("hs"), x: item.x, y: item.y, w: item.w, h: item.h, label: item.label, url: "" });
  }
  return kept;
}

/** What gets saved: no tiny zones, trimmed names, normalized or empty URLs. */
export function cleanSpots(spots: Hotspot[]): Hotspot[] {
  return spots.filter(bigEnough).map((spot) => {
    const check = checkUrl(spot.url);
    return { ...spot, label: spot.label.trim(), url: check.ok ? check.url : "" };
  });
}

export function sameSpots(a: Hotspot[], b: Hotspot[]): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
