/** Camadas geográficas: importadas pelo utilizador ou pedidas à fonte; guardadas em IndexedDB. Nada é inventado. */
import type { Feature, FeatureCollection, Position } from 'geojson';
import { DISTRICTS, norm } from '../data/territory';

export type LayerId = 'districts' | 'bairros' | 'streets';
export interface Layer { data: FeatureCollection; source: string; importedAt: string; unmatched: number }
export type Layers = Partial<Record<LayerId, Layer>>;
export const MOZGIS = 'https://www.mozgis.gov.mz/server/rest/services/Data/UnidadesAdministrativasCenso2017/FeatureServer';

function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('m360', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('layers');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => { const r = fn(open.result.transaction('layers', mode).objectStore('layers')); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); };
  });
}
export async function loadLayers(): Promise<Layers> {
  const out: Layers = {};
  for (const id of ['districts', 'bairros', 'streets'] as LayerId[]) { try { const l = await idb<Layer>('readonly', s => s.get(id)); if (l) out[id] = l; } catch { /* armazenamento indisponível */ } }
  return out;
}
export const saveLayer = (id: LayerId, l: Layer) => idb('readwrite', s => s.put(l, id));
export const removeLayer = (id: LayerId) => idb('readwrite', s => s.delete(id));

/** Anéis fechados, com pelo menos quatro pontos, dentro da região de Maputo (lon/lat). */
function valid(g: any) {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  return polys.every((p: any) => p.every((r: any) => r.length >= 4 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1] && r.every(([x, y]: number[]) => x >= 32.3 && x <= 33.2 && y >= -26.3 && y <= -25.6)));
}
/** Reconhece o nome oficial do catálogo em qualquer propriedade de texto do polígono. */
export function matchPolygons(id: 'districts' | 'bairros', fc: FeatureCollection, source: string): Layer {
  const names = id === 'districts' ? DISTRICTS.map(d => d.name) : DISTRICTS.flatMap(d => d.bairros);
  const by = new Map(names.map(n => [norm(n), n]));
  by.set('kampfumo', 'KaMpfumu'); by.set('katembe', 'KaTembe');
  const features: Feature[] = []; let unmatched = 0;
  for (const f of fc.features || []) {
    if (!f.geometry || !/Polygon/.test(f.geometry.type)) continue;
    const vals = Object.values(f.properties || {}).filter(v => typeof v === 'string') as string[];
    const found = new Set(vals.map(v => by.get(norm(v.replace(/distrito( municipal)?( de)?|bairro( de)?/i, '')))).filter(Boolean));
    // Dois nomes diferentes na mesma forma: não se adivinha qual é.
    const name = found.size === 1 ? [...found][0] : undefined;
    if (name && valid(f.geometry)) features.push({ type: 'Feature', geometry: f.geometry, properties: { name } }); else unmatched++;
  }
  if (!features.length) throw new Error(`Nenhum polígono com nome de ${id === 'districts' ? 'distrito' : 'bairro'} de Maputo foi reconhecido.`);
  return { data: { type: 'FeatureCollection', features }, source, importedAt: new Date().toISOString(), unmatched };
}
export async function fetchMozgis(id: 'districts' | 'bairros'): Promise<Layer> {
  const meta = await (await request(`${MOZGIS}?f=json`)).json();
  const want = id === 'districts' ? /distrit/i : /bairro|localidade/i;
  const layer = (meta.layers || []).find((l: any) => want.test(l.name));
  if (!layer) throw new Error('O serviço MozGIS não tem uma camada com esse nome. Importe um ficheiro GeoJSON.');
  const where = encodeURIComponent('1=1');
  const features: Feature[] = [];
  for (let offset = 0; offset < 20000;) {
    const geo = await (await request(`${MOZGIS}/${layer.id}/query?where=${where}&outFields=*&returnGeometry=true&outSR=4326&geometry=32.4,-26.2,33.05,-25.75&geometryType=esriGeometryEnvelope&inSR=4326&resultOffset=${offset}&f=geojson`)).json();
    if (!geo.features) throw new Error('Resposta inválida do MozGIS.');
    features.push(...geo.features);
    if (!geo.features.length || !(geo.exceededTransferLimit || geo.properties?.exceededTransferLimit)) break;
    offset += geo.features.length;
  }
  return matchPolygons(id, { type: 'FeatureCollection', features }, `INE/MozGIS — ${layer.name} (Censo 2017)`);
}
/** Junta os troços de uma relação OSM em anéis fechados. Anéis incompletos são descartados. */
function rings(ways: Position[][]): Position[][] {
  const left = ways.filter(w => w.length > 1).map(w => [...w]); const out: Position[][] = [];
  const same = (a: Position, b: Position) => a[0] === b[0] && a[1] === b[1];
  while (left.length) {
    const ring = left.shift()!;
    while (!same(ring[0], ring[ring.length - 1])) {
      const end = ring[ring.length - 1]; const i = left.findIndex(w => same(w[0], end) || same(w[w.length - 1], end));
      if (i < 0) break;
      const w = left.splice(i, 1)[0]; if (!same(w[0], end)) w.reverse(); ring.push(...w.slice(1));
    }
    if (ring.length > 3 && same(ring[0], ring[ring.length - 1])) out.push(ring);
  }
  return out;
}
export async function fetchOsmBoundaries(id: 'districts' | 'bairros'): Promise<Layer> {
  const names = (id === 'districts' ? [...DISTRICTS.map(d => d.name), 'KaMpfumo'] : DISTRICTS.flatMap(d => d.bairros)).map(n => n.replace(/[.]/g, '\\\\.')).join('|');
  const q = `[out:json][timeout:60];relation["boundary"="administrative"]["name"~"(${names})",i](-26.2,32.4,-25.75,33.1);out geom;`;
  const res = await request('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: q }) }, 70000);
  const json = await res.json();
  const features: Feature[] = (json.elements || []).flatMap((r: any) => {
    const ways = (role: string) => (r.members || []).filter((m: any) => m.type === 'way' && m.geometry && (m.role || 'outer') === role).map((m: any) => m.geometry.map((p: any) => [p.lon, p.lat]));
    const outer = rings(ways('outer')), inner = rings(ways('inner'));
    if (!outer.length) return [];
    return [{ type: 'Feature', properties: { name: r.tags?.name }, geometry: { type: 'MultiPolygon', coordinates: outer.map(o => [o, ...inner.filter(h => inRing(h[0], o))]) } }];
  });
  return matchPolygons(id, { type: 'FeatureCollection', features }, '© OpenStreetMap contributors (ODbL)');
}
/** Pedido com limite de tempo e uma segunda tentativa. */
export async function request(url: string, init: RequestInit = {}, timeout = 25000): Promise<Response> {
  let last: Error = new Error('Serviço indisponível.');
  for (let attempt = 0; attempt < 2; attempt++) {
    const ac = new AbortController(); const t = setTimeout(() => ac.abort(), timeout);
    try { const r = await fetch(url, { ...init, signal: ac.signal }); if (r.ok) return r; last = new Error(`O serviço respondeu ${r.status}. Tente daqui a um minuto.`); }
    catch { last = new Error('O serviço não respondeu. Verifique a internet ou importe um ficheiro GeoJSON.'); }
    finally { clearTimeout(t); }
  }
  throw last;
}
function inRing([x, y]: Position, ring: Position[]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
export function locate(layer: Layer | undefined, lng: number, lat: number): string {
  for (const f of layer?.data.features || []) {
    const g = f.geometry; const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    if (polys.some(p => inRing([lng, lat], p[0]) && !p.slice(1).some(h => inRing([lng, lat], h)))) return String(f.properties?.name || '');
  }
  return '';
}
export function bounds(f: Feature): [[number, number], [number, number]] {
  const b: [[number, number], [number, number]] = [[180, 90], [-180, -90]];
  const walk = (c: any) => { if (typeof c[0] === 'number') { b[0] = [Math.min(b[0][0], c[0]), Math.min(b[0][1], c[1])]; b[1] = [Math.max(b[1][0], c[0]), Math.max(b[1][1], c[1])]; } else c.forEach(walk); };
  walk((f.geometry as any).coordinates);
  return b;
}
/** Junta os troços com o mesmo nome e bairro numa única rua do catálogo. */
function group(lines: { name: string; coords: Position[] }[], layers: Layers, source: string): Layer {
  const map = new Map<string, Feature<any, any>>();
  for (const { name, coords } of lines) {
    const mid = coords[Math.floor(coords.length / 2)];
    const bairro = locate(layers.bairros, mid[0], mid[1]);
    const district = locate(layers.districts, mid[0], mid[1]) || DISTRICTS.find(d => d.bairros.includes(bairro))?.name || '';
    const key = `${norm(name)}|${bairro || district}`;
    const f = map.get(key);
    if (f) f.geometry.coordinates.push(coords);
    else map.set(key, { type: 'Feature', properties: { key, name, bairro, district, survey: 'Por levantar' }, geometry: { type: 'MultiLineString', coordinates: [coords] } });
  }
  const old = new Map((layers.streets?.data.features || []).map(f => [f.properties!.key, f]));
  map.forEach((f, k) => { if (old.has(k)) f.properties.survey = old.get(k)!.properties!.survey; old.set(k, f); });
  return { data: { type: 'FeatureCollection', features: [...old.values()] }, source, importedAt: new Date().toISOString(), unmatched: 0 };
}
export async function fetchStreets(bbox: [number, number, number, number], layers: Layers): Promise<Layer> {
  const [w, s, e, n] = bbox;
  if ((e - w) * (n - s) > 0.004) throw new Error('Área demasiado grande. Aproxime o mapa a um ou dois bairros.');
  const q = `[out:json][timeout:40];way["highway"]["name"](${s},${w},${n},${e});out geom;`;
  const res = await request('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: q }) }, 50000);
  const json = await res.json();
  const lines = (json.elements || []).filter((x: any) => x.geometry && x.tags?.name).map((x: any) => ({ name: x.tags.name as string, coords: x.geometry.map((p: any) => [p.lon, p.lat]) }));
  if (!lines.length) throw new Error('Não há ruas com nome nesta área no OpenStreetMap.');
  return group(lines, layers, '© OpenStreetMap contributors (ODbL), via Overpass API');
}
export function importStreets(fc: FeatureCollection, layers: Layers, source: string): Layer {
  const lines = (fc.features || []).flatMap((f: any) => {
    const name = f.properties?.name || f.properties?.nome; if (!name) return [];
    const g = f.geometry; return g?.type === 'LineString' ? [{ name, coords: g.coordinates }] : g?.type === 'MultiLineString' ? g.coordinates.map((coords: Position[]) => ({ name, coords })) : [];
  });
  if (!lines.length) throw new Error('O ficheiro não tem linhas com nome (name ou nome).');
  return group(lines, layers, source);
}
