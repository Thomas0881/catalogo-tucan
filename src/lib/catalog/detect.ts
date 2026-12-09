// In-browser object detection for the links studio (TensorFlow.js + COCO-SSD).
// Everything is imported on demand, so TF.js stays out of the editor bundle;
// the model weights (~25 MB) are downloaded from Google's CDN on first use.

import { toDetections, type Detection, type RawDetection } from "./hotspots";

const MIN_SCORE = 0.3;
const MAX_BOXES = 30;

type Model = { detect: (img: HTMLImageElement, max: number, minScore: number) => Promise<RawDetection[]> };

let modelPromise: Promise<Model> | null = null;

/** True once the model is loaded (the next detection is quick). */
export const modelReady = () => modelPromise !== null;

function loadModel(): Promise<Model> {
  modelPromise ??= (async () => {
    const tf = await import("@tensorflow/tfjs-core");
    await import("@tensorflow/tfjs-backend-cpu");
    await import("@tensorflow/tfjs-backend-webgl");
    await import("@tensorflow/tfjs-converter");
    // WebGL is much faster; fall back to the CPU when it is unavailable.
    if (!(await tf.setBackend("webgl").catch(() => false))) await tf.setBackend("cpu");
    await tf.ready();
    const coco = await import("@tensorflow-models/coco-ssd");
    return coco.load({ base: "mobilenet_v2" }) as Promise<Model>;
  })().catch((error) => {
    modelPromise = null; // allow a retry
    throw error;
  });
  return modelPromise;
}

export type DetectError = "network" | "blocked" | "failed";

export class DetectFailure extends Error {
  readonly kind: DetectError;
  constructor(kind: DetectError) {
    super(kind);
    this.kind = kind;
  }
}

export async function detectObjects(src: string): Promise<Detection[]> {
  let model: Model;
  try {
    model = await loadModel();
  } catch {
    throw new DetectFailure("network");
  }
  const image = new Image();
  // Storage serves images with CORS: without this the canvas is tainted.
  image.crossOrigin = "anonymous";
  image.src = src;
  try {
    await image.decode();
    const found = await model.detect(image, MAX_BOXES, MIN_SCORE);
    return toDetections(found, image.naturalWidth, image.naturalHeight);
  } catch (error) {
    throw new DetectFailure(error instanceof DOMException && error.name === "SecurityError" ? "blocked" : "failed");
  }
}
