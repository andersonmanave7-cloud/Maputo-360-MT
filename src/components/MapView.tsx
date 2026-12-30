import { useEffect, useRef, useState } from 'react';
import maplibregl, { Map as MLMap, GeoJSONSource } from 'maplibre-gl';
import type { FeatureCollection, Feature } from 'geojson';
import { Business } from '../types';
import { CITY_CENTER, DISTRICTS, norm } from '../data/territory';
import { Layers, bounds } from '../lib/geo';
import { SELECTED, STATUS, Status } from '../lib/expansion';
import { Legend } from '../screens/Expansion';
import { stageColor } from '../lib/metrics';

export interface Flags { verified: boolean; opportunity: boolean; visited: boolean; pending: boolean }
export interface Focus { district?: string; bairro?: string; street?: string; point?: [number, number]; n: number }
interface Props { statuses?: { districts: Record<string, Status>; bairros: Record<string, Status> }; flags?: Record<string, Flags>; surveys?: Record<string, string>; selected?: { district?: string; bairro?: string }; businesses: Business[]; layers: Layers; focus?: Focus; onOpen?: (id: string) => void; onSelect?: (s: { district?: string; bairro?: string; street?: string }) => void; pick?: (lat: number, lng: number) => void; start?: [number, number]; onView?: (bbox: [number, number, number, number]) => void }

const STYLE = 'https://tiles.openfreemap.org/styles/dark';
const SAT = import.meta.env.VITE_SATELLITE_TILES as string | undefined;
const statusColor: any = ['match', ['coalesce', ['feature-state', 'status'], 'NOT_STARTED'], 'IN_PROGRESS', STATUS.IN_PROGRESS.color, 'COMPLETED', STATUS.COMPLETED.color, 'PENDING', STATUS.PENDING.color, STATUS.NOT_STARTED.color];
const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] };

export default function MapView(p: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const props = useRef(p); props.current = p;
  const [ready, setReady] = useState(false);
  const [msg, setMsg] = useState('A carregar o mapa…');
  const [panel, setPanel] = useState(false);
  const [show, setShow] = useState({ districts: true, bairros: true, streets: true, companies: true, verified: false, opportunity: false, visited: false, pending: false, heat: false, COMPLETED: true, IN_PROGRESS: true, PENDING: true, sat: false });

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
      src('districts', { promoteId: 'name' }); src('bairros', { promoteId: 'name' }); src('streets');
      src('companies', { cluster: true, clusterRadius: 45, clusterMaxZoom: 15 }); src('heat');
      // Ordem: estado operacional por baixo; selecção azul por cima (nunca altera o estado).
      for (const k of ['districts', 'bairros']) m.addLayer({ id: `${k}-fill`, type: 'fill', source: k, paint: { 'fill-color': statusColor, 'fill-opacity': 0.35 } });
      for (const k of ['districts', 'bairros']) m.addLayer({ id: `${k}-selected`, type: 'fill', source: k, filter: ['==', ['get', 'name'], ''], paint: { 'fill-color': SELECTED, 'fill-opacity': 0, 'fill-opacity-transition': { duration: 500 } } });
      for (const k of ['bairros', 'districts']) {
        m.addLayer({ id: `${k}-line`, type: 'line', source: k, paint: { 'line-color': '#dbe7f3', 'line-width': k === 'districts' ? 1.8 : 0.7, 'line-opacity': 0.75 } });
        m.addLayer({ id: `${k}-glow`, type: 'line', source: k, filter: ['==', ['get', 'name'], ''], paint: { 'line-color': '#7db4ff', 'line-width': 4 } });
      }
      for (const k of ['districts', 'bairros']) m.addLayer({ id: `${k}-name`, type: 'symbol', source: k, minzoom: k === 'bairros' ? 12.3 : 0, maxzoom: k === 'districts' ? 13 : 24, layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': k === 'districts' ? 13 : 11 }, paint: { 'text-color': '#fff', 'text-halo-color': '#06090d', 'text-halo-width': 1.6 } });
      m.addLayer({ id: 'streets-line', type: 'line', source: 'streets', paint: { 'line-color': ['match', ['get', 'survey'], 'Levantada', STATUS.COMPLETED.color, 'Em curso', STATUS.IN_PROGRESS.color, '#5b7ea6'], 'line-width': 1.8 } });
      m.addLayer({ id: 'streets-glow', type: 'line', source: 'streets', filter: ['==', ['get', 'key'], ''], paint: { 'line-color': '#4db2ff', 'line-width': 6, 'line-blur': 2 } });
      m.addLayer({ id: 'heat', type: 'heatmap', source: 'heat', layout: { visibility: 'none' }, paint: { 'heatmap-radius': 28, 'heatmap-opacity': 0.75 } });
      m.addLayer({ id: 'clusters', type: 'circle', source: 'companies', filter: ['has', 'point_count'], paint: { 'circle-color': '#1677ff', 'circle-radius': ['step', ['get', 'point_count'], 15, 10, 20, 50, 26], 'circle-stroke-width': 4, 'circle-stroke-color': 'rgba(22,119,255,0.3)' } });
      m.addLayer({ id: 'cluster-count', type: 'symbol', source: 'companies', filter: ['has', 'point_count'], layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Regular'], 'text-size': 12 }, paint: { 'text-color': '#fff' } });
      m.addLayer({ id: 'pins', type: 'circle', source: 'companies', filter: ['!', ['has', 'point_count']], paint: { 'circle-color': ['get', 'color'], 'circle-radius': 8, 'circle-stroke-width': 2, 'circle-stroke-color': '#fff' } });
      for (const [k, c, r] of [['verified', '#2ee6a6', 11], ['opportunity', '#E9A321', 14], ['visited', '#7db4ff', 17], ['pending', '#ff6b6b', 20]] as const)
        m.addLayer({ id: `flag-${k}`, type: 'circle', source: 'companies', filter: ['all', ['!', ['has', 'point_count']], ['==', ['get', k], true]], layout: { visibility: 'none' }, paint: { 'circle-color': 'transparent', 'circle-radius': r, 'circle-stroke-width': 2, 'circle-stroke-color': c } });
      m.on('click', 'clusters', async e => { const f: any = e.features![0]; const zoom = await (m.getSource('companies') as GeoJSONSource).getClusterExpansionZoom(f.properties.cluster_id); m.easeTo({ center: f.geometry.coordinates, zoom }); });
      m.on('click', 'pins', e => props.current.onOpen?.(String(e.features![0].properties.id)));
      // Um único clique: empresa > rua > bairro do distrito aberto > distrito.
      m.on('click', e => {
        const at = (l: string) => (m.getLayer(l) ? m.queryRenderedFeatures(e.point, { layers: [l] })[0]?.properties : undefined);
        if (at('pins') || at('clusters')) return;
        const street = at('streets-line'); if (street) return props.current.onSelect?.({ street: street.key });
        const district = at('districts-fill')?.name, bairro = at('bairros-fill')?.name, sel = props.current.selected;
        if (bairro && (m.getZoom() >= 12.3 || (sel?.district && (!district || district === sel.district)))) return props.current.onSelect?.({ bairro });
        if (district) props.current.onSelect?.({ district });
      });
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
    for (const id of ['districts', 'bairros'] as const) set(id, p.layers[id]?.data ?? EMPTY);
    const st = p.layers.streets?.data ?? EMPTY;
    set('streets', { type: 'FeatureCollection', features: st.features.map(f => ({ ...f, properties: { ...f.properties, survey: p.surveys?.[f.properties!.key] ?? 'Por levantar' } })) });
    const pts: FeatureCollection = { type: 'FeatureCollection', features: p.businesses.filter(b => b.lat !== null && b.lng !== null).map(b => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [b.lng!, b.lat!] }, properties: { id: b.id, color: stageColor(b.stage), ...p.flags?.[b.id] } })) };
    set('companies', pts); set('heat', pts);
  }, [ready, p.businesses, p.layers, p.flags, p.surveys]);

  // Estados: só se actualiza o "feature-state", sem reconstruir o mapa.
  useEffect(() => {
    const m = map.current; if (!m || !ready) return;
    for (const k of ['districts', 'bairros'] as const) for (const f of p.layers[k]?.data.features ?? []) {
      const name = f.properties!.name as string; m.setFeatureState({ source: k, id: name }, { status: p.statuses?.[k][name] ?? 'NOT_STARTED' });
    }
  }, [ready, p.statuses, p.layers]);

  useEffect(() => {
    const m = map.current; if (!m || !ready) return;
    const district = p.selected?.bairro ? '' : p.selected?.district ?? '', bairro = p.selected?.bairro ?? '';
    for (const [k, name] of [['districts', district], ['bairros', bairro]] as const) {
      m.setFilter(`${k}-selected`, ['==', ['get', 'name'], name]); m.setFilter(`${k}-glow`, ['==', ['get', 'name'], name]);
      m.setPaintProperty(`${k}-selected`, 'fill-opacity', name ? 0.72 : 0);
    }
  }, [ready, p.selected?.district, p.selected?.bairro]);

  useEffect(() => {
    const m = map.current; if (!m || !ready) return;
    const vis = (ids: string[], on: boolean) => ids.forEach(i => m.getLayer(i) && m.setLayoutProperty(i, 'visibility', on ? 'visible' : 'none'));
    for (const k of ['districts', 'bairros'] as const) vis([`${k}-fill`, `${k}-line`, `${k}-glow`, `${k}-selected`, `${k}-name`], show[k]);
    vis(['streets-line', 'streets-glow'], show.streets); vis(['clusters', 'cluster-count', 'pins'], show.companies); vis(['heat'], show.heat); vis(['sat'], show.sat);
    for (const k of ['verified', 'opportunity', 'visited', 'pending'] as const) vis([`flag-${k}`], show[k]);
  }, [ready, show]);

  // Opacidade dos preenchimentos: camadas de estado ligadas/desligadas; o distrito seleccionado fica todo azul.
  useEffect(() => {
    const m = map.current; if (!m || !ready) return;
    const by: any = ['match', ['coalesce', ['feature-state', 'status'], 'NOT_STARTED'], 'COMPLETED', show.COMPLETED ? 0.5 : 0, 'IN_PROGRESS', show.IN_PROGRESS ? 0.5 : 0, 'PENDING', show.PENDING ? 0.55 : 0, 0.22];
    m.setPaintProperty('districts-fill', 'fill-opacity', by);
    m.setPaintProperty('bairros-fill', 'fill-opacity', p.selected?.district && !p.selected.bairro ? 0 : by);
  }, [ready, show, p.selected?.district, p.selected?.bairro]);


  useEffect(() => {
    const m = map.current, f = p.focus; if (!m || !ready || !f) return;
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
      {toggle('districts', 'Distritos')}{toggle('bairros', 'Bairros')}{toggle('streets', 'Ruas')}{toggle('companies', 'Empresas registadas')}{toggle('verified', 'Empresas verificadas')}{toggle('opportunity', 'Oportunidades')}{toggle('visited', 'Visitas realizadas')}{toggle('pending', 'Visitas pendentes')}{toggle('heat', 'Densidade empresarial')}{toggle('COMPLETED', 'Territórios concluídos')}{toggle('IN_PROGRESS', 'Territórios em expansão')}{toggle('PENDING', 'Territórios com pendências')}{SAT && toggle('sat', 'Satélite')}
    </div>}
    {!p.pick && <div className="card maplegend"><Legend />{!p.layers.districts && <small>Sem polígonos: carregue os limites em Configurações.</small>}</div>}
    {msg && <div role="status" className="mapmsg">{msg}</div>}
  </div>;
}
