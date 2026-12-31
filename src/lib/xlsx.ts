/** Folha de cálculo .xlsx mínima (ZIP sem compressão), sem bibliotecas. Texto vai como texto: não há fórmulas. */
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b: Uint8Array) => (b.reduce((c, x) => CRC[(c ^ x) & 255] ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;
const xml = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

function zip(files: [string, string][]): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder(), local: number[] = [], central: number[] = [];
  const n = (l: number[], v: number, bytes: number) => { for (let i = 0; i < bytes; i++) l.push((v >>> (8 * i)) & 255); };
  const add = (l: number[], b: Uint8Array) => { for (const x of b) l.push(x); };
  for (const [name, text] of files) {
    const nm = enc.encode(name), data = enc.encode(text), c = crc(data), offset = local.length;
    n(local, 0x04034b50, 4); n(local, 20, 2); n(local, 0x0800, 2); n(local, 0, 2); n(local, 0, 4); n(local, c, 4); n(local, data.length, 4); n(local, data.length, 4); n(local, nm.length, 2); n(local, 0, 2); add(local, nm); add(local, data);
    n(central, 0x02014b50, 4); n(central, 20, 2); n(central, 20, 2); n(central, 0x0800, 2); n(central, 0, 2); n(central, 0, 4); n(central, c, 4); n(central, data.length, 4); n(central, data.length, 4); n(central, nm.length, 2); n(central, 0, 2); n(central, 0, 2); n(central, 0, 2); n(central, 0, 2); n(central, 0, 4); n(central, offset, 4); add(central, nm);
  }
  const end: number[] = [];
  n(end, 0x06054b50, 4); n(end, 0, 4); n(end, files.length, 2); n(end, files.length, 2); n(end, central.length, 4); n(end, local.length, 4); n(end, 0, 2);
  const out = new Uint8Array(local.length + central.length + end.length);
  out.set(local); out.set(central, local.length); out.set(end, local.length + central.length);
  return out;
}

export function xlsx(head: string[], rows: (string | number)[][]): Uint8Array<ArrayBuffer> {
  const cell = (v: string | number) => (typeof v === 'number' && Number.isFinite(v) ? `<c><v>${v}</v></c>` : `<c t="inlineStr"><is><t xml:space="preserve">${xml(String(v ?? ''))}</t></is></c>`);
  const sheet = [head, ...rows].map(r => `<row>${r.map(cell).join('')}</row>`).join('');
  const x = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  return zip([
    ['[Content_Types].xml', `${x}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${type}.worksheet+xml"/></Types>`],
    ['_rels/.rels', `${x}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${x}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${rel}"><sheets><sheet name="Relatorio" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${x}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`],
    ['xl/worksheets/sheet1.xml', `${x}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheet}</sheetData></worksheet>`],
  ]);
}
