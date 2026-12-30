import { useEffect, useRef, useState } from 'react';
import maplibregl, { Map as MLMap, GeoJSONSource } from 'maplibre-gl';
import type { FeatureCollection, Feature } from 'geojson';
import { Business } from '../types';
import { CITY_CENTER, DISTRICTS, norm } from '../data/territory';
import { Layers, bounds } from '../lib/geo';
import { stageColor } from '../lib/metrics';

export interface Focus { district?: string; bairro?: string; street?: string; point?: [number, number]; n: number }
interface Props { businesses: Business[]; layers: Layers; focus?: Focus; onOpen?: (id: string) => void; onSelect?: (s: { district?: string; bairro?: string; street?: string }) => void; pick?: (lat: number, lng: number) => void; start?: [number, number]; onView?: (bbox: [number, number, number, number]) => void }

const STYLE = 'https://tiles.openfreemap.org/styles/dark';
const SAT = import.meta.env.VITE_SATELLITE_TILES as string | undefined;
const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] };

export default function MapView(p: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const props = useRef(p); props.current = p;
  const [ready, setReady] = useState(false);
  const [msg, setMsg] = useState('A carregar o mapa…');
  const [panel, setPanel] = useState(false);
  const [show, setShow] = useState({ districts: true, bairros: true, streets: true, companies: true, heat: false, sat: false });

  useEffect(() => {
    let m: MLMap;
    try { m = new maplibregl.Map({ container: box.current!, style: STYLE, center: p.start ?? CITY_CENTER, zoom: p.start ? 16 : 11.5, attributionControl: { compact: true } }); }
    catch { setMsg('Este navegador não consegue desenhar o mapa (WebGL indisponível). Os registos continuam disponíveis.'); return; }
    map.current = m;
    m.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
    m.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');
    let styled = false;
    const slow = setTimeout(() => { if (!styled) setMsg('O mapa base não respondeu. Verifique a internet; os registos continuam disponíveis.'); }, 12000);
    m.on('error', () => { if (styled) setMsg('Parte do mapa não carregou.'); });
    m.on('load', () => {
      styled = true; clearTimeout(slow); setMsg('');
      const src = (id: string, extra: object = {}) => m.addSource(id, { type: 'geojson', data: EMPTY, ...extra });
      if (SAT) { m.addSource('sat', { type: 'raster', tiles: [SAT], tileSize: 256, attribution: import.meta.env.VITE_SATELLITE_ATTRIBUTION || '' }); m.addLayer({ id: 'sat', type: 'raster', source: 'sat', layout: { visibility: 'none' } }); }
      src('districts'); src('bairros'); src('streets');
      src('companies', { cluster: true, clusterRadius: 45, clusterMaxZoom: 15 }); src('heat');
      for (const k of ['districts', 'bairros']) {
        const c = k === 'districts' ? '#3d9bff' : '#8fc3ff';
        m.addLayer({ id: `${k}-fill`, type: 'fill', source: k, paint: { 'fill-color': c, 'fill-opacity': k === 'districts' ? 0.07 : 0.02 } });
        m.addLayer({ id: `${k}-line`, type: 'line', source: k, paint: { 'line-color': c, 'line-width': k === 'districts' ? 1.8 : 0.8, 'line-opacity': 0.8 } });
        m.addLayer({ id: `${k}-glow`, type: 'line', source: k, filter: ['==', ['get', 'name'], ''], paint: { 'line-color': '#4db2ff', 'line-width': 9, 'line-blur': 7, 'line-opacity': 0.9 } });
      }
      m.addLayer({ id: 'streets-line', type: 'line', source: 'streets', paint: { 'line-color': '#2b6cb0', 'line-width': 1.5 } });
      m.addLayer({ id: 'streets-glow', type: 'line', source: 'streets', filter: ['==', ['get', 'key'], ''], paint: { 'line-color': '#4db2ff', 'line-width': 6, 'line-blur': 2 } });
      m.addLayer({ id: 'heat', type: 'heatmap', source: 'heat', layout: { visibility: 'none' }, paint: { 'heatmap-radius': 28, 'heatmap-opacity': 0.75 } });
      m.addLayer({ id: 'clusters', type: 'circle', source: 'companies', filter: ['has', 'point_count'], paint: { 'circle-color': '#1677ff', 'circle-radius': ['step', ['get', 'point_count'], 15, 10, 20, 50, 26], 'circle-stroke-width': 4, 'circle-stroke-color': 'rgba(22,119,255,0.3)' } });
      m.addLayer({ id: 'cluster-count', type: 'symbol', source: 'companies', filter: ['has', 'point_count'], layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Regular'], 'text-size': 12 }, paint: { 'text-color': '#fff' } });
      m.addLayer({ id: 'pins', type: 'circle', source: 'companies', filter: ['!', ['has', 'point_count']], paint: { 'circle-color': ['get', 'color'], 'circle-radius': 8, 'circle-stroke-width': 2, 'circle-stroke-color': '#fff' } });
      m.on('click', 'clusters', async e => { const f: any = e.features![0]; const zoom = await (m.getSource('companies') as GeoJSONSource).getClusterExpansionZoom(f.properties.cluster_id); m.easeTo({ center: f.geometry.coordinates, zoom }); });
      m.on('click', 'pins', e => props.current.onOpen?.(String(e.features![0].properties.id)));
      m.on('click', 'districts-fill', e => { if (m.getZoom() < 12.8) props.current.onSelect?.({ district: e.features![0].properties.name }); });
      m.on('click', 'bairros-fill', e => { if (m.getZoom() >= 12.8) props.current.onSelect?.({ bairro: e.features![0].properties.name }); });
      m.on('click', 'streets-line', e => props.current.onSelect?.({ street: e.features![0].properties.key }));
      for (const l of ['clusters', 'pins', 'streets-line']) { m.on('mouseenter', l, () => { m.getCanvas().style.cursor = 'pointer'; }); m.on('mouseleave', l, () => { m.getCanvas().style.cursor = ''; }); }
      setReady(true);
    });
    m.on('moveend', (e: any) => {
      const b = m.getBounds(); props.current.onView?.([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]);
      if (e.originalEvent) { const c = m.getCenter(); props.current.pick?.(c.lat, c.lng); }
    });
    const ro = new ResizeObserver(() => m.resize()); ro.observe(box.current!);
    return () => { clearTimeout(slow); ro.disconnect(); m.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    const m = map.current; if (!m || !ready) return;
    const set = (id: string, d: FeatureCollection) => (m.getSource(id) as GeoJSONSource).setData(d);
    for (const id of ['districts', 'bairros', 'streets'] as const) set(id, p.layers[id]?.data ?? EMPTY);
    const pts: FeatureCollection = { type: 'FeatureCollection', features: p.businesses.filter(b => b.lat !== null && b.lng !== null).map(b => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [b.lng!, b.lat!] }, properties: { id: b.id, color: stageColor(b.stage) } })) };
    set('companies', pts); set('heat', pts);
  }, [ready, p.businesses, p.layers]);

  useEffect(() => {
    const m = map.current; if (!m || !ready) return;
    const vis = (ids: string[], on: boolean) => ids.forEach(i => m.getLayer(i) && m.setLayoutProperty(i, 'visibility', on ? 'visible' : 'none'));
    for (const k of ['districts', 'bairros'] as const) vis([`${k}-fill`, `${k}-line`, `${k}-glow`], show[k]);
    vis(['streets-line', 'streets-glow'], show.streets); vis(['clusters', 'cluster-count', 'pins'], show.companies); vis(['heat'], show.heat); vis(['sat'], show.sat);
  }, [ready, show]);

  useEffect(() => {
    const m = map.current, f = p.focus; if (!m || !ready || !f) return;
    m.setFilter('districts-glow', ['==', ['get', 'name'], f.district || '']);
    m.setFilter('bairros-glow', ['==', ['get', 'name'], f.bairro || '']);
    m.setFilter('streets-glow', ['==', ['get', 'key'], f.street || '']);
    const find = (id: 'districts' | 'bairros' | 'streets', key: string, val?: string): Feature | undefined => val ? p.layers[id]?.data.features.find(x => norm(x.properties?.[key]) === norm(val)) : undefined;
    const shape = find('streets', 'key', f.street) || find('bairros', 'name', f.bairro) || find('districts', 'name', f.district);
    if (f.point) m.flyTo({ center: f.point, zoom: 17, duration: 1500 });
    else if (shape) m.fitBounds(bounds(shape), { padding: window.innerWidth < 860 && box.current ? { top: 90, left: 30, right: 30, bottom: Math.round(box.current.clientHeight * 0.66) } : { top: 90, left: 40, right: window.innerWidth >= 860 ? 430 : 40, bottom: 40 }, duration: 1500, maxZoom: 17 });
    else { const d = DISTRICTS.find(x => x.name === f.district || (f.bairro && x.bairros.includes(f.bairro))); if (d) m.flyTo({ center: d.center, zoom: d.zoom, duration: 1800 }); }
  }, [ready, p.focus?.n]);

  const toggle = (k: keyof typeof show, label: string) => <label key={k}><input type="checkbox" checked={show[k]} onChange={e => setShow({ ...show, [k]: e.target.checked })} />{label}</label>;
  const locateMe = () => {
    if (!navigator.geolocation) return setMsg('Este dispositivo não dá a localização.');
    navigator.geolocation.getCurrentPosition(pos => { setMsg(''); map.current?.flyTo({ center: [pos.coords.longitude, pos.coords.latitude], zoom: 17 }); p.pick?.(pos.coords.latitude, pos.coords.longitude); }, () => setMsg('Localização não autorizada ou indisponível.'), { enableHighAccuracy: true, timeout: 15000 });
  };
  return <div className="mapwrap">
    <div ref={box} className="map" />
    {p.pick && <span className="crosshair" />}
    <div className="maptools">
      <button type="button" className="btn" onClick={locateMe}>Onde estou</button>
      {!p.pick && <button type="button" className="btn" aria-expanded={panel} onClick={() => setPanel(!panel)}>Camadas</button>}
    </div>
    {panel && <div className="card layers">
      {toggle('districts', 'Distritos')}{toggle('bairros', 'Bairros')}{toggle('streets', 'Ruas')}{toggle('companies', 'Empresas')}{toggle('heat', 'Calor (densidade de empresas)')}{SAT && toggle('sat', 'Satélite')}
      {!p.layers.districts && <small>Sem limites importados: ver Configurações › Dados geográficos.</small>}
      <div className="legend">{[['Identificada', 'Por visitar'], ['Contactada', 'Em curso'], ['Em negociação', 'Negociação'], ['Cliente', 'Cliente'], ['Perdida', 'Perdida']].map(([s, l]) => <span key={s}><i style={{ background: stageColor(s as any) }} />{l}</span>)}</div>
    </div>}
    {msg && <div role="status" className="mapmsg">{msg}</div>}
  </div>;
}
