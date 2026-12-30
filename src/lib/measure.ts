export type Point = [number, number];
const R = 6371008.8, rad = (d: number) => (d * Math.PI) / 180;
export function distance(points: Point[]) {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    const h = Math.sin(rad(b[1] - a[1]) / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(rad(b[0] - a[0]) / 2) ** 2;
    total += 2 * R * Math.asin(Math.sqrt(h));
  }
  return total;
}
/** Área aproximada (projecção local), adequada à escala de uma cidade. */
export function area(points: Point[]) {
  if (points.length < 3) return 0;
  const k = Math.cos(rad(points[0][1]));
  const p = points.map(([x, y]) => [rad(x - points[0][0]) * R * k, rad(y - points[0][1]) * R]);
  return Math.abs(p.reduce((s, [x, y], i) => { const [nx, ny] = p[(i + 1) % p.length]; return s + x * ny - nx * y; }, 0)) / 2;
}
export const metres = (m: number) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(2)} km`);
export const squareMetres = (a: number) => (a < 10000 ? `${Math.round(a)} m²` : a < 1e6 ? `${(a / 10000).toFixed(2)} ha` : `${(a / 1e6).toFixed(2)} km²`);
