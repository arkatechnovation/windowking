export const clampZoom = (zoom) => Math.max(0, Math.min(100, zoom));
export const verticalFov = (zoom) => 90 - clampZoom(zoom) * 0.6;
export const clampPitch = (pitch) => Math.max(-Math.PI / 2 + 0.001, Math.min(Math.PI / 2 - 0.001, pitch));
export function panoramaCoordinates(yaw, pitch) {
  return { u: ((0.5 + yaw / (2 * Math.PI)) % 1 + 1) % 1, v: 0.5 - clampPitch(pitch) / Math.PI };
}
