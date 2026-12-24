/**
 * Where the AI saw the problem in its picture. City Help sends the sides in
 * pixels of the full-size picture; they are drawn as an overlay, so the photo
 * itself is never changed.
 */
export interface DetectionBox {
  xmin: number;
  ymin: number;
  xmax: number;
  ymax: number;
}

export interface DetectionBoxes {
  /** The entry of `image_urls` the boxes were measured on. */
  image_url: string;
  boxes: DetectionBox[];
}

export interface Size {
  width: number;
  height: number;
}

const NONE: DetectionBox[] = [];

/** The boxes that belong to this picture. A photo added later by an officer has none. */
export function boxesFor(detection: DetectionBoxes | null | undefined, imageUrl: string): DetectionBox[] {
  return detection?.image_url === imageUrl ? detection.boxes : NONE;
}

/** Boxes that lie inside the picture. One that does not was measured on something else: better none than a wrong one. */
export function drawable(boxes: DetectionBox[], size: Size): DetectionBox[] {
  return boxes.filter((b) => b.xmin < b.xmax && b.ymin < b.ymax && b.xmax <= size.width && b.ymax <= size.height);
}

/** The box with some air around it, so a small pothole is not hidden under its own outline. */
export function padded(b: DetectionBox, size: Size): { x: number; y: number; width: number; height: number } {
  const pad = size.width * 0.006;
  const x = Math.max(0, b.xmin - pad);
  const y = Math.max(0, b.ymin - pad);
  return { x, y, width: Math.min(size.width, b.xmax + pad) - x, height: Math.min(size.height, b.ymax + pad) - y };
}
