export interface District { code: string; name: string; center: [number, number]; zoom: number; bairros: string[] }
const d = (code: string, name: string, center: [number, number], zoom: number, bairros: string): District =>
  ({ code, name, center, zoom, bairros: bairros.split('|') });
/** Catálogo herdado da versão anterior. Centros são aproximados (só para enquadrar o mapa), não são limites. */
export const DISTRICTS: District[] = [
  d('KPF', 'KaMpfumu', [32.589, -25.969], 13.5, 'Alto Maé A|Alto Maé B|Central A|Central B|Central C|Coop|Malhangalene A|Malhangalene B|Polana Cimento A|Polana Cimento B|Sommerschield'),
  d('NLH', 'Nlhamankulu', [32.559, -25.955], 13.5, 'Aeroporto A|Aeroporto B|Chamanculo A|Chamanculo B|Chamanculo C|Chamanculo D|Malanga|Minkadjuine|Munhuana|Unidade 7|Xipamanine'),
  d('KMX', 'KaMaxakeni', [32.602, -25.938], 13.5, 'Mafalala|Maxaquene A|Maxaquene B|Maxaquene C|Maxaquene D|Polana Caniço A|Polana Caniço B|Urbanização'),
  d('KMV', 'KaMavota', [32.625, -25.886], 12.5, '3 de Fevereiro|Albazine|Costa do Sol|F.P.L.M.|Ferroviário|Hulene A|Hulene B|Laulane|Mahotas|Mavalane A|Mavalane B'),
  d('KMB', 'KaMubukwana', [32.535, -25.905], 12.5, '25 de Junho A|25 de Junho B|Bagamoyo|George Dimitrov|Inhagóia A|Inhagóia B|Jardim|Luis Cabral|Magoanine A|Magoanine B|Magoanine C|Malhazine|Nsalene|Zimpeto'),
  d('KTB', 'KaTembe', [32.55, -26.03], 11.8, 'Inguide|Incassane|Guachene|Chali|Chamissava'),
  d('KNY', 'KaNyaka', [32.94, -26.01], 11.8, 'Ribzwene|Inguane|Nhanquene'),
];
export const CITY_CENTER: [number, number] = [32.583, -25.95];
export const norm = (s: string) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
