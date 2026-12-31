import { useEffect, useRef, useState } from 'react';
import maplibregl, { Map as MLMap, GeoJSONSource } from 'maplibre-gl';
import type { FeatureCollection, Feature } from 'geojson';
import { Business, Mark } from '../types';
import { CITY_CENTER, DISTRICTS, norm } from '../data/territory';
import { Layers, bounds } from '../lib/geo';
import { SELECTED, STATUS, Status } from '../lib/expansion';
import { Legend } from '../screens/Expansion';
import { stageColor } from '../lib/metrics';
import { Camera, read, write } from '../lib/ui';
import { area, distance, metres, Point, squareMetres } from '../lib/measure';

export interface Flags { verified: boolean; opportunity: boolean; visited: boolean; pending: boolean; client: boolean; tocontact: boolean; issue: boolean }
export interface Focus { district?: string; bairro?: string; street?: string; point?: [number, number]; n: number }
interface Props { restore?: { camera?: Camera; layers?: Record<string, boolean>; n: number }; onCamera?: (c: Camera, layers: Record<string, boolean>) => void; markNow?: number; fullscreen?: () => void; marks?: Mark[]; saveMark?: (m: Partial<Mark>, log: string) => boolean; statuses?: { districts: Record<string, Status>; bairros: Record<string, Status> }; flags?: Record<string, Flags>; surveys?: Record<string, string>; selected?: { district?: string; bairro?: string }; businesses: Business[]; layers: Layers; focus?: Focus; onOpen?: (id: string) => void; onSelect?: (s: { district?: string; bairro?: string; street?: string }) => void; pick?: (lat: number, lng: number) => void; start?: [number, number]; onView?: (bbox: [number, number, number, number]) => void }

const STYLE = 'https://tiles.openfreemap.org/styles/dark';
const SAT = import.meta.env.VITE_SATELLITE_TILES as string | undefined;
const statusColor: any = ['match', ['coalesce', ['feature-state', 'status'], 'NOT_STARTED'], 'IN_PROGRESS', STATUS.IN_PROGRESS.color, 'COMPLETED', STATUS.COMPLETED.color, 'PENDING', STATUS.PENDING.color, STATUS.NOT_STARTED.color];
/** Círculo em metros à volta de um ponto. */
const circle = (lng: number, lat: number, m: number, props: object = {}): Feature => {
  const dy = m / 111320, dx = dy / Math.cos((lat * Math.PI) / 180);
  const ring = Array.from({ length: 49 }, (_, i) => [lng + dx * Math.cos((i / 48) * 2 * Math.PI), lat + dy * Math.sin((i / 48) * 2 * Math.PI)]);
  return { type: 'Feature', properties: props, geometry: { type: 'Polygon', coordinates: [ring] } };
};
const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] };

export default function MapView(p: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const props = useRef(p); props.current = p;
  const [ready, setReady] = useState(false);
  const [msg, setMsg] = useState('A carregar o mapa…');
  const [panel, setPanel] = useState(false);
  const [show, setShow] = useState(() => ({ districts: true, bairros: true, streets: true, companies: true, verified: false, opportunity: false, visited: false, pending: false, client: false, tocontact: false, issue: false, heat: false, COMPLETED: true, IN_PROGRESS: true, PENDING: true, sat: false, marks: true, ...(p.pick ? {} : read('layers', {})) }));
  const showRef = useRef(show); showRef.current = show;
  const [measure, setMeasure] = useState<Point[]>(); const measuring = useRef(false); measuring.current = !!measure;
  const [tilt, setTilt] = useState(false);
  // Posição em tempo real: só existe neste ecrã, não é gravada nem enviada.
  const [me, setMe] = useState<{ lng: number; lat: number; acc: number }>();
  const [tracking, setTracking] = useState(false);
  const [follow, setFollow] = useState(true);
  const [draft, setDraft] = useState<Partial<Mark>>();
  const meMarker = useRef<maplibregl.Marker | null>(null);

  useEffect(() => {
    let m: MLMap;
    const last = p.pick ? undefined : read<Camera | undefined>('camera', undefined);
    try { m = new maplibregl.Map({ container: box.current!, style: STYLE, center: p.start ?? last?.center ?? CITY_CENTER, zoom: p.start ? 16 : last?.zoom ?? 11.5, pitch: last?.pitch ?? 0, bearing: last?.bearing ?? 0, attributionControl: { compact: true } }); }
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
      for (const [k, c, r] of [['verified', '#2ee6a6', 11], ['opportunity', '#E9A321', 14], ['visited', '#7db4ff', 17], ['pending', '#ff6b6b', 20], ['client', '#72B99A', 13], ['tocontact', '#c4b5fd', 16], ['issue', '#ff3d81', 23]] as const)
        m.addLayer({ id: `flag-${k}`, type: 'circle', source: 'companies', filter: ['all', ['!', ['has', 'point_count']], ['==', ['get', k], true]], layout: { visibility: 'none' }, paint: { 'circle-color': 'transparent', 'circle-radius': r, 'circle-stroke-width': 2, 'circle-stroke-color': c } });
      src('me-area'); src('marks'); src('mark-points');
      m.addLayer({ id: 'me-area', type: 'fill', source: 'me-area', paint: { 'fill-color': '#22d3ee', 'fill-opacity': 0.14 } });
      m.addLayer({ id: 'marks-fill', type: 'fill', source: 'marks', paint: { 'fill-color': '#A855F7', 'fill-opacity': 0.18 } });
      m.addLayer({ id: 'marks-line', type: 'line', source: 'marks', paint: { 'line-color': '#c084fc', 'line-width': 2, 'line-dasharray': [2, 1.5] } });
      m.addLayer({ id: 'marks-dot', type: 'circle', source: 'mark-points', paint: { 'circle-color': '#A855F7', 'circle-radius': 8, 'circle-stroke-width': 2, 'circle-stroke-color': '#fff' } });
      m.addLayer({ id: 'marks-name', type: 'symbol', source: 'mark-points', layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-offset': [0, 1.4] }, paint: { 'text-color': '#e9d5ff', 'text-halo-color': '#06090d', 'text-halo-width': 1.6 } });
      src('measure');
      m.addLayer({ id: 'measure-line', type: 'line', source: 'measure', paint: { 'line-color': '#fff', 'line-width': 2.5, 'line-dasharray': [2, 1] } });
      m.addLayer({ id: 'measure-dot', type: 'circle', source: 'measure', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-color': '#fff', 'circle-radius': 5, 'circle-stroke-width': 2, 'circle-stroke-color': '#1677ff' } });
      // Edifícios em 3D, quando o mapa base os fornece.
      if (m.getSource('openmaptiles')) m.addLayer({ id: 'buildings-3d', type: 'fill-extrusion', source: 'openmaptiles', 'source-layer': 'building', minzoom: 14, layout: { visibility: 'none' }, paint: { 'fill-extrusion-color': '#2b3a4d', 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 6], 'fill-extrusion-opacity': 0.8 } });
      m.on('click', 'marks-dot', e => { if (measuring.current) return; const found = props.current.marks?.find(x => x.id === e.features![0].properties.id); if (found) setDraft(found); });
      m.on('dragstart', () => setFollow(false));
      m.on('click', 'clusters', async e => { if (measuring.current) return; const f: any = e.features![0]; const zoom = await (m.getSource('companies') as GeoJSONSource).getClusterExpansionZoom(f.properties.cluster_id); m.easeTo({ center: f.geometry.coordinates, zoom }); });
      m.on('click', 'pins', e => !measuring.current && props.current.onOpen?.(String(e.features![0].properties.id)));
      // Um único clique: empresa > rua > bairro do distrito aberto > distrito.
      m.on('click', e => {
        if (measuring.current) { setMeasure(x => [...(x ?? []), [e.lngLat.lng, e.lngLat.lat]]); return; }
        const at = (l: string) => (m.getLayer(l) ? m.queryRenderedFeatures(e.point, { layers: [l] })[0]?.properties : undefined);
        if (at('pins') || at('clusters') || at('marks-dot')) return;
        const street = at('streets-line'); if (street) return props.current.onSelect?.({ street: street.key });
        const district = at('districts-fill')?.name, bairro = at('bairros-fill')?.name, sel = props.current.selected;
        if (bairro && (m.getZoom() >= 12.3 || (sel?.district && (!district || district === sel.district)))) return props.current.onSelect?.({ bairro });
        if (district) props.current.onSelect?.({ district });
      });
      for (const l of ['clusters', 'pins', 'streets-line', 'marks-dot']) { m.on('mouseenter', l, () => { m.getCanvas().style.cursor = 'pointer'; }); m.on('mouseleave', l, () => { m.getCanvas().style.cursor = ''; }); }
      setReady(true);
    });
    m.on('moveend', (e: any) => {
      const b = m.getBounds(); props.current.onView?.([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]);
      if (!props.current.pick) { const c = m.getCenter(), cam: Camera = { center: [c.lng, c.lat], zoom: m.getZoom(), pitch: m.getPitch(), bearing: m.getBearing() }; write('camera', cam); props.current.onCamera?.(cam, showRef.current); }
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

  useEffect(() => {
    if (!tracking) return;
    if (!navigator.geolocation) { setMsg('Este dispositivo não dá a localização.'); setTracking(false); return; }
    const watch = navigator.geolocation.watchPosition(
      pos => { setMsg(''); setMe({ lng: pos.coords.longitude, lat: pos.coords.latitude, acc: pos.coords.accuracy }); },
      err => { if (err.code === err.PERMISSION_DENIED) { setMsg('Localização não autorizada. Autorize nas definições do navegador.'); setTracking(false); } else setMsg('À procura do sinal de localização…'); },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
    return () => { navigator.geolocation.clearWatch(watch); setMe(undefined); };
  }, [tracking]);

  useEffect(() => {
    const m = map.current; if (!m || !ready) return;
    (m.getSource('me-area') as GeoJSONSource).setData({ type: 'FeatureCollection', features: me ? [circle(me.lng, me.lat, me.acc)] : [] });
    if (!me) { meMarker.current?.remove(); meMarker.current = null; return; }
    if (!meMarker.current) {
      const el = document.createElement('div'); el.className = 'me'; el.innerHTML = '<b>Eu</b>';
      meMarker.current = new maplibregl.Marker({ element: el }).setLngLat([me.lng, me.lat]).addTo(m);
      m.flyTo({ center: [me.lng, me.lat], zoom: Math.max(m.getZoom(), 16.5) });
    } else { meMarker.current.setLngLat([me.lng, me.lat]); if (follow) m.easeTo({ center: [me.lng, me.lat], duration: 600 }); }
  }, [ready, me]);

  useEffect(() => {
    const m = map.current; if (!m || !ready) return;
    const list = [...(p.marks ?? []).filter(x => x.id !== draft?.id), ...(draft ? [draft as Mark] : [])];
    (m.getSource('marks') as GeoJSONSource).setData({ type: 'FeatureCollection', features: list.map(x => circle(x.lng, x.lat, x.radius)) });
    (m.getSource('mark-points') as GeoJSONSource).setData({ type: 'FeatureCollection', features: list.map(x => ({ type: 'Feature', properties: { id: x.id ?? '', name: x.name }, geometry: { type: 'Point', coordinates: [x.lng, x.lat] } })) });
  }, [ready, p.marks, draft]);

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
    vis(['streets-line', 'streets-glow'], show.streets); vis(['clusters', 'cluster-count', 'pins'], show.companies); vis(['heat'], show.heat); vis(['marks-fill', 'marks-line', 'marks-dot', 'marks-name'], show.marks); vis(['sat'], show.sat);
    for (const k of ['verified', 'opportunity', 'visited', 'pending', 'client', 'tocontact', 'issue'] as const) vis([`flag-${k}`], show[k]);
  }, [ready, show]);

  useEffect(() => {
    if (p.pick) return; write('layers', show);
    const m = map.current; if (m && ready) { const c = m.getCenter(); p.onCamera?.({ center: [c.lng, c.lat], zoom: m.getZoom(), pitch: m.getPitch(), bearing: m.getBearing() }, show); }
  }, [ready, show]);
  useEffect(() => {
    const m = map.current, r = p.restore; if (!m || !ready || !r) return;
    if (r.layers) setShow(s => ({ ...s, ...r.layers }));
    if (r.camera) m.jumpTo(r.camera);
  }, [ready, p.restore?.n]);
  useEffect(() => { if (p.markNow && ready) newMark(); }, [ready, p.markNow]);
  useEffect(() => {
    const m = map.current; if (!m || !ready) return;
    const pts = measure ?? [];
    (m.getSource('measure') as GeoJSONSource).setData({ type: 'FeatureCollection', features: [
      ...pts.map(c => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'Point' as const, coordinates: c } })),
      ...(pts.length > 1 ? [{ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: pts.length > 2 ? [...pts, pts[0]] : pts } }] : []),
    ] });
  }, [ready, measure]);
  useEffect(() => {
    const m = map.current; if (!m || !ready || p.pick) return;
    if (m.getLayer('buildings-3d')) m.setLayoutProperty('buildings-3d', 'visibility', tilt ? 'visible' : 'none');
  }, [ready, tilt]);
  useEffect(() => { if (p.selected) setPanel(false); }, [p.selected?.district, p.selected?.bairro]);
  const toggle3d = () => { setTilt(!tilt); map.current?.easeTo({ pitch: tilt ? 0 : 60, duration: 700 }); };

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
  const followMe = () => { if (!tracking) { setFollow(true); setTracking(true); } else if (!follow && me) { setFollow(true); map.current?.easeTo({ center: [me.lng, me.lat] }); } else setTracking(false); };
  const newMark = () => {
    const c = me ?? map.current?.getCenter(); if (!c) return;
    setPanel(false); setShow(s => ({ ...s, marks: true })); setDraft({ name: '', note: '', radius: 100, lat: c.lat, lng: c.lng });
  };
  const storeMark = (patch: Partial<Mark>, log: string) => { if (p.saveMark?.(patch, log)) setDraft(undefined); };
  return <div className="mapwrap">
    <div ref={box} className="map" />
    {p.pick && <span className="crosshair" />}
    <div className="maptools">
      {p.pick ? <button type="button" className="btn" onClick={locateMe}>Onde estou</button> : <button type="button" className="btn" aria-pressed={tracking} onClick={followMe}>{!tracking ? 'Seguir-me' : !follow ? 'Centrar em mim' : 'Parar'}</button>}
      {p.saveMark && <button type="button" className="btn" onClick={newMark}>Marcar zona</button>}
      {!p.pick && <><button type="button" className="btn" aria-pressed={!!measure} onClick={() => setMeasure(measure ? undefined : [])}>Medir</button>
        <button type="button" className="btn" aria-pressed={tilt} onClick={toggle3d}>3D</button>
        {p.fullscreen && <button type="button" className="btn" aria-label="Ecrã completo" onClick={p.fullscreen}>⛶</button>}</>}
      {!p.pick && <button type="button" className="btn" aria-expanded={panel} onClick={() => setPanel(!panel)}>Camadas</button>}
    </div>
    {panel && <div className="card layers">
      {toggle('districts', 'Distritos')}{toggle('bairros', 'Bairros')}{toggle('streets', 'Ruas')}{toggle('companies', 'Empresas registadas')}{toggle('verified', 'Empresas verificadas')}{toggle('opportunity', 'Oportunidades')}{toggle('visited', 'Visitas realizadas')}{toggle('pending', 'Visitas pendentes')}{toggle('client', 'Clientes')}{toggle('tocontact', 'Por contactar')}{toggle('issue', 'Empresas com tarefas abertas')}{toggle('heat', 'Densidade empresarial')}{toggle('marks', 'Zonas marcadas')}{toggle('COMPLETED', 'Territórios concluídos')}{toggle('IN_PROGRESS', 'Territórios em expansão')}{toggle('PENDING', 'Territórios com pendências')}{SAT && toggle('sat', 'Satélite')}
    </div>}
    {draft && <form className="card markform stack" onSubmit={e => { e.preventDefault(); storeMark({ ...draft, name: draft.name!.trim() }, `Zona marcada: ${draft.name!.trim()}`); }}>
      <b>{draft.id ? 'Zona marcada' : me ? 'Marcar onde estou' : 'Marcar o centro do mapa'}</b>
      <input aria-label="Nome da zona" placeholder="Nome da zona" value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} />
      <select aria-label="Raio" value={draft.radius} onChange={e => setDraft({ ...draft, radius: Number(e.target.value) })}>{[50, 100, 250, 500, 1000].map(r => <option key={r} value={r}>Raio de {r} m</option>)}</select>
      <input aria-label="Nota" placeholder="Nota (opcional)" value={draft.note} onChange={e => setDraft({ ...draft, note: e.target.value })} />
      <small>Não entra na expansão nem muda as cores dos territórios.</small>
      <div className="row wrap"><button className="btn go" disabled={!draft.name?.trim()}>Guardar zona</button><button type="button" className="btn" onClick={() => setDraft(undefined)}>Cancelar</button>
        {draft.id && <button type="button" className="btn bad" onClick={() => confirm('Remover esta zona?') && storeMark({ id: draft.id, deleted: true }, `Zona removida: ${draft.name}`)}>Remover</button>}</div>
    </form>}
    {measure && <div className="card measure" role="status">
      <b>{measure.length < 2 ? 'Toque no mapa para medir' : `Distância: ${metres(distance(measure))}`}</b>
      {measure.length > 2 && <span>Área: {squareMetres(area(measure))} · perímetro {metres(distance([...measure, measure[0]]))}</span>}
      <div className="row"><button type="button" className="btn" disabled={!measure.length} onClick={() => setMeasure(measure.slice(0, -1))}>Anular ponto</button><button type="button" className="btn" onClick={() => setMeasure(undefined)}>Terminar</button></div>
    </div>}
    {!p.pick && <div className="card maplegend"><Legend />{!!p.marks?.length && <small><i className="markdot" />Zona marcada</small>}{!p.layers.districts && <small>Sem polígonos: carregue os limites em Configurações.</small>}</div>}
    {msg && <div role="status" className="mapmsg">{msg}</div>}
  </div>;
}
