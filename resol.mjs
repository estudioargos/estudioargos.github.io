// Resoluciones e instrucciones: número, año, fecha, de qué fiscalía son y quién firma. Lo usan la aplicación y el robot.
const MES = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');
const llano = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Quién ocupó cada cargo y desde cuándo. Una misma persona puede haber pasado por más de uno. */
export const CARGOS = [
  { o: 'fg', n: 'Julio de Olazábal', a: 'olazabal', d: '2011-04-05', h: '2017-04-19' },
  { o: 'fg', n: 'Jorge Baclini', a: 'baclini', d: '2017-04-20', h: '2023-04-19' },
  { o: 'fg', n: 'María Cecilia Vranicich', a: 'vranicich', d: '2023-04-20', h: '' },
  { o: 'fr2', n: 'Jorge Baclini', a: 'baclini', d: '2011-04-05', h: '2017-04-19' },
  { o: 'fr2', n: 'Patricio Serjal', a: 'serjal', d: '2017-04-20', h: '2020-08-01' },
  { o: 'fr2', n: 'María Eugenia Iribarren', a: 'iribarren', d: '2020-08-13', h: '2024-08-31' },
  { o: 'fr2', n: 'Matías Merlo', a: 'merlo', d: '2024-03-19', h: '' },
  { o: 'fr3', n: 'Matías Merlo', a: 'merlo', d: '', h: '2025-08-31' },
  { o: 'fr1', n: 'Jorge Nessier', a: 'nessier', d: '', h: '' },
];
export const OFI = { fg: 'FG', fr1: 'FR1', fr2: 'FR2', fr3: 'FR3', fr4: 'FR4', fr5: 'FR5' };
export const OFICINAS = { fg: 'Fiscalía General', fr1: 'Fiscalía Regional 1 (Santa Fe)', fr2: 'Fiscalía Regional 2 (Rosario)', fr3: 'Fiscalía Regional 3 (Venado Tuerto)', fr4: 'Fiscalía Regional 4 (Reconquista)', fr5: 'Fiscalía Regional 5 (Rafaela)' };
export const FIRMANTES = [...new Set(CARGOS.map((c) => c.n))];
const en = (c, f) => (!c.d || c.d <= f) && (!c.h || f <= c.h);
/** Hasta una letra de diferencia: el OCR confunde letras cuando la firma pisa el sello. */
function parecida(a, b) { if (a === b) return true; if (Math.abs(a.length - b.length) > 1 || b.length < 5) return false; let i = 0; while (i < a.length && a[i] === b[i]) i++; let j = 0; while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++; return Math.max(a.length, b.length) - i - j <= 1; }
/** Quién tenía el cargo en esa fecha, si hay uno solo. */
export const quienFirma = (o, f) => { const v = o && f ? CARGOS.filter((c) => c.o === o && c.d && en(c, f)) : []; return v.length === 1 ? v[0].n : ''; };
const anio = (x) => { const n = +x < 100 ? 2000 + +x : +x; return n >= 2009 && n <= 2060 ? n : 0; };
const numero = (t, re) => { for (const m of t.matchAll(re)) { const a = anio(m[2]); if (a && +m[1]) return [+m[1], a]; } return null; };
const ORD = { primera: 1, segunda: 2, tercera: 3, cuarta: 4, quinta: 5 }, SEDE = { rosario: 2, 'venado tuerto': 3, reconquista: 4, rafaela: 5 };
const regional = (t) => { const m = t.match(/fiscal(?:ia)?\s+regional\s*(?:n\W{0,3}|de\s+la\s+)?([1-5])(?!\d)|\bfr\s?([1-5])\b|([1-5])\s*[ªº°a]?\s*(?:da|ra|ta|er)?\W{0,3}circunscrip|(primera|segunda|tercera|cuarta|quinta)\s+circunscrip/); return m ? +(m[1] || m[2] || m[3] || ORD[m[4]]) : 0; };
/** Lugar del «RESUELVE» de quien firma: la palabra también puede aparecer en los considerandos. */
const dondeResuelve = (t) => [...t.matchAll(/resuelve|dispone\s*:/g)].map((m) => m.index).find((k) => /fiscal\s+(general|regional)/.test(t.slice(Math.max(0, k - 160), k))) ?? -1;
/** ¿El texto es una resolución o instrucción de una fiscalía? */
export const esResolucion = (nombre, texto = '') => {
  const n = llano(nombre).replace(/_/g, ' '), t = llano(texto).replace(/\s+/g, ' ');
  if (/^\s*(res(ol)?\b|resoluci|r\.? ?a\.? ?\d|r\.a\.|instrucci[o]n(es)?\b.*\b(fg|fiscal|general|n\W{0,2}\s?\d|\d))/.test(n) || /\bresoluci[o]n(es)?\b.*\b(fg|fr ?\d|fiscal|mpa)\b|\b(fg|fr ?\d)\b.*\bresoluci/.test(n)) return true;
  return dondeResuelve(t) > 0;
};
/** Lee los datos. ocr: el texto salió de un escaneo, así que no encontrar la firma no significa que falte. */
export function leerRes(nombre, texto = '', ocr = false) {
  const n = llano(nombre).replace(/_/g, ' '), t = llano(texto).replace(/\s+/g, ' ').trim(), cab = t.slice(0, 1500), r = {};
  if (/instrucci/.test(n) || /^.{0,300}\binstrucci[o]n\s+(fg|general|n\W)/.test(cab)) r.cl = 'i';
  // el número puede estar escrito a mano: si el nombre del archivo lo dice, manda
  const nu = numero(n, /(?:^|[^\d])(\d{1,4})\s?[ /\-.]\s?(\d{4}|\d{2})(?!\d)/g) || numero(cab, /(?:resoluci[o]n|instrucci[o]n|r\.?\s?a\.?)\b[^\d]{0,30}?(\d{1,4})\s*\/\s*(\d{4}|\d{2})(?!\d)/g); if (nu) [r.nu, r.an] = nu;
  const f = cab.match(new RegExp(`(?:rosario|santa fe|venado tuerto|reconquista|rafaela)\\W{1,60}?(\\d{1,2})\\W{0,3}\\s*(?:de\\s+)?(${MES.join('|')}|setiembre)\\s*(?:del?\\s+(?:ano\\s+)?)?(\\d{4})`)); if (f && anio(f[3])) { r.fe = `${f[3]}-${String((MES.indexOf(f[2]) + 1) || 9).padStart(2, '0')}-${f[1].padStart(2, '0')}`; r.an ||= +f[3]; }
  // 1) el cargo de quien resuelve; 2) membrete y numeración; 3) el sello del final
  const kf = dondeResuelve(t), k = kf > 0 ? kf : t.search(/resuelve\s*:/), antes = k > 0 ? t.slice(Math.max(0, k - 220), k) : '', ult = [...antes.matchAll(/fiscal\s+(general|regional)/g)].pop(), art = Math.max(t.lastIndexOf('articulo '), t.lastIndexOf('registrese'), t.lastIndexOf('art. ')), cola = t.slice(k > 0 ? Math.max(k, art) : Math.max(0, t.length - 700)).slice(0, 1500), fin = t.slice(-900);
  const zona = k > 0 ? t.slice(k) : fin, sello = [...zona.matchAll(/fiscal\s+(general|regional)(?!\s+(?:un|el|la|los|las|a)\b)/g)].pop();
  const cual = (s, i) => regional(t.slice(i, i + 160)) || regional(cab) || SEDE[Object.keys(SEDE).find((x) => new RegExp(`${x}\\W{1,60}?\\d{1,2}`).test(cab))] || regional(t) || (/santa fe\W{1,60}?\d{1,2}/.test(cab) ? 1 : 0);
  let o = '', via = ''; const pone = (m, i) => { if (m === 'general') o = 'fg'; else { const q = cual(t, i); o = q ? 'fr' + q : 'fr'; } via = 'cargo'; };
  if (ult) pone(ult[1], Math.max(0, k - 220) + ult.index);
  else if (/\b(resoluci|instrucci)[o]n\s+fg\b/.test(cab) || /\bfg\b/.test(n)) { o = 'fg'; via = 'numero'; } else if (/\bfr\s?[1-5]\b/.test(cab.slice(0, 400) + ' ' + n)) { o = 'fr' + (cab.slice(0, 400) + ' ' + n).match(/\bfr\s?([1-5])\b/)[1]; via = 'numero'; }
  else if (sello) pone(sello[1], (k > 0 ? k : t.length - fin.length) + sello.index);
  if (o === 'fr') o = '';
  // firmante: el nombre en el cierre del documento; el nombre solo nunca decide la fiscalía
  const pal = (cola + ' ' + (sello ? zona.slice(Math.max(0, sello.index - 80), sello.index + 40) : '')).match(/[a-z]{4,}/g) || [], hallado = CARGOS.find((c) => pal.some((w) => parecida(w, c.a)));
  const fe = r.fe || (r.an ? `${r.an}-07-01` : ''), exacta = !!r.fe;
  if (hallado) { r.fm = hallado.n; r.cf = 'f'; const l = CARGOS.filter((c) => c.a === hallado.a), v = fe ? l.filter((c) => en(c, fe)) : []; if (!o) { if (v.length === 1 && (exacta || l.length === 1)) o = v[0].o; else if (l.length === 1) o = l[0].o; else r.du = 1; } else if (!l.some((c) => c.o === o) || (fe && exacta && !v.some((c) => c.o === o))) r.du = 1; }
  else { if (t && !ocr) r.sf = 1; if (o && fe) { let v = CARGOS.filter((c) => c.o === o && en(c, fe)); if (!exacta && r.an) v = CARGOS.filter((c) => c.o === o && c.d && c.d <= `${r.an}-12-31` && (!c.h || c.h >= `${r.an}-01-01`)); if (v.length === 1) { r.fm = v[0].n; r.cf = 'c'; } else if (v.length) { r.ps = v.map((c) => c.n); r.du = 1; } } }
  if (o) r.o = o; else r.du = 1; return r;
}
export const etiqueta = (r) => r ? [`${r.cl === 'i' ? 'Instrucción' : 'Res.'}${r.nu ? ` ${r.nu}/${r.an}` : ' sin número'}`, OFI[r.o] || 'Sin clasificar', r.fm].filter(Boolean).join(' · ') : '';
