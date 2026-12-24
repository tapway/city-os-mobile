/** Coordinates for display: 4 decimal places (about 11 m). Requests still send full precision. */
export function formatCoords(lat: number, lng: number): string {
  return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
}
