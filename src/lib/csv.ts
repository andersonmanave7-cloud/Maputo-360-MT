/** Importação controlada: nada entra sem pré-visualização; duplicados e linhas inválidas ficam de fora. */
import { Business, DB, SECTORS } from '../types';
import { DISTRICTS, norm } from '../data/territory';
import { blankBusiness, districtOf, duplicates, now, uid } from './store';

export function parseCsv(text: string): string[][] {
  const t = text.replace(/^\ufeff/, ''); const sep = (t.split('\n')[0].match(/;/g)?.length ?? 0) >= (t.split('\n')[0].match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = []; let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) { if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; }
    else if (c === '"') quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim()));
}
const COLUMNS: Record<string, keyof Business> = { nome: 'name', nomelegal: 'legalName', sector: 'sector', subsector: 'subsector', bairro: 'bairro', rua: 'street', telefone: 'phone', whatsapp: 'whatsapp', email: 'email', website: 'website', contacto: 'contact', latitude: 'lat', longitude: 'lng', origem: 'origin', observacoes: 'notes' };
export function planImport(db: DB, text: string) {
  const [head, ...rows] = parseCsv(text);
  const keys = (head || []).map(h => COLUMNS[norm(h)]);
  if (!keys.includes('name') || !keys.includes('bairro')) throw new Error('O CSV precisa das colunas "Nome" e "Bairro".');
  const bairros = new Map([...DISTRICTS.flatMap(d => d.bairros), ...db.extraBairros.map(x => x.name)].map(b => [norm(b), b]));
  const items: Business[] = []; let invalid = 0, dup = 0; let probe = db;
  for (const r of rows) {
    const b: any = { ...blankBusiness(), origin: 'Importação CSV' };
    keys.forEach((k, i) => { if (k && r[i]?.trim()) b[k] = r[i].trim().replace(/^'(?=[=+\-@])/, ''); });
    const bairro = bairros.get(norm(b.bairro));
    if (!b.name || !bairro) { invalid++; continue; }
    const coord = (v: unknown, max: number) => { const n = v === null || v === '' ? NaN : Number(String(v).replace(',', '.')); return Math.abs(n) <= max ? n : null; };
    const item: Business = { ...b, id: uid(), bairro, district: districtOf(bairro) || db.extraBairros.find(x => x.name === bairro)?.district || '', lat: coord(b.lat, 90), lng: coord(b.lng, 180), sector: SECTORS.find(s => norm(s) === norm(b.sector)) ?? 'Outros', validation: 'Importada', createdAt: now(), updatedAt: now(), history: [{ at: now(), text: 'Importada de CSV' }] };
    if (duplicates(probe, item).length) { dup++; continue; }
    items.push(item); probe = { ...probe, businesses: [...probe.businesses, item] };
  }
  return { items, invalid, duplicates: dup };
}
