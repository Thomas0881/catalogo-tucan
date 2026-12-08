// Browser-only: shrinks an uploaded picture before it goes to Storage.

/** Longest side kept: enough for a full page at 2× (1192 × 1560). */
const MAX_SIDE = 2000;

/**
 * Re-encodes an image as WebP (JPEG where the browser cannot write WebP),
 * at most MAX_SIDE px on its longest side. GIFs and SVGs are refused.
 */
export async function compressImage(file: File): Promise<Blob> {
  if (!/^image\/(png|jpe?g|webp|avif|bmp)$/i.test(file.type)) {
    throw new Error("Formato no admitido. Usa una foto WebP, PNG, JPEG o AVIF.");
  }
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("No se pudo abrir la imagen.");
  });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const encode = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.86));
  const webp = await encode("image/webp");
  if (webp?.type === "image/webp") return webp;
  const jpeg = await encode("image/jpeg");
  if (!jpeg) throw new Error("No se pudo convertir la imagen.");
  return jpeg;
}
