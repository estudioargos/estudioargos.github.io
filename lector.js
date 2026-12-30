// Lectura de documentos: cada página termina siendo un dibujo más la lista de sus palabras con su lugar (0 a 1).
import * as pdfjs from './lib/pdf.min.mjs';
import { bytesDe, guardar, textosDe, norma, nuevoId, detectar } from './datos.js';
const base = new URL('./lib/', import.meta.url).href;
pdfjs.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.mjs';
export const ACEPTA = '.pdf,.docx,.odt,.txt,.jpg,.jpeg,.png,.webp,.bmp';
const ext = (n) => (n.split('.').pop() || '').toLowerCase();
const IMG = ['jpg', 'jpeg', 'png', 'webp', 'bmp'];
const lienzo = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.round(w), height: Math.round(h) });
const med = lienzo(10, 10).getContext('2d');

/* ---------- Word, ODT y texto: se arman páginas propias ---------- */
const PW = 800, PH = 1130, MG = 84, FU = 'Serif4, Georgia, serif';
function parrafos(nombre, u8) {
  if (ext(nombre) === 'txt') { let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(u8); } catch { t = new TextDecoder('windows-1252').decode(u8); } return t.split(/\r?\n/).map((x) => ({ t: x })); }
  const docx = ext(nombre) === 'docx', z = fflate.unzipSync(u8, { filter: (f) => f.name === (docx ? 'word/document.xml' : 'content.xml') });
  const x = Object.values(z)[0]; if (!x) throw new Error('No se pudo leer el documento.');
  const d = new DOMParser().parseFromString(fflate.strFromU8(x), 'application/xml'), out = [];
  if (docx) for (const p of d.getElementsByTagName('w:p')) {
    let t = ''; for (const r of p.getElementsByTagName('*')) { if (r.tagName === 'w:t') t += r.textContent; else if (r.tagName === 'w:tab' && r.parentNode.tagName === 'w:r') t += ' '; else if (r.tagName === 'w:br') t += ' '; }
    out.push({ t, h: /heading|t[ií]tulo|title/i.test(p.getElementsByTagName('w:pStyle')[0]?.getAttribute('w:val') || '') });
  } else for (const p of d.getElementsByTagName('*')) if (p.tagName === 'text:p' || p.tagName === 'text:h') out.push({ t: p.textContent, h: p.tagName === 'text:h' });
  return out;
}
function componer(ps) {
  const pag = [[]]; let y = MG;
  for (const p of ps) {
    const al = p.h ? 21 : 17.5, li = al * 1.55, w = p.t.split(/\s+/).filter(Boolean); if (!w.length) { y += 9; continue; }
    med.font = `${p.h ? '600' : '400'} ${al}px ${FU}`; const es = med.measureText(' ').width; let x = MG; if (p.h) y += 10;
    const baja = () => { x = MG; y += li; if (y + li > PH - MG) { pag.push([]); y = MG; } };
    if (y + li > PH - MG) { pag.push([]); y = MG; }
    for (let q of w) while (q) {
      let k = q, an = med.measureText(k).width;
      while (an > PW - 2 * MG) { k = k.slice(0, -1); an = med.measureText(k).width; }
      if (x + an > PW - MG) baja();
      pag.at(-1).push({ t: k, x: x / PW, y: y / PH, w: an / PW, h: (al * 1.25) / PH, g: p.h ? 1 : 0 }); x += an + es; q = q.slice(k.length);
    }
    y += li + 7;
  }
  return pag;
}

/* ---------- agregar ---------- */
export async function agregar(file, avance, extra = {}) {
  const e = ext(file.name); if (!ACEPTA.split(',').includes('.' + e)) throw new Error(`«${file.name}»: ese tipo de archivo no se puede abrir.`);
  const id = nuevoId(), ahora = Date.now(), nombre = file.name.replace(/\.[^.]+$/, '').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();
  const d = { id, nombre, ext: e, mime: file.type, tam: file.size, creado: ahora, mod: ahora, ultima: 1, temas: [], tipo: detectar(nombre), ...extra }, txt = [];
  const p = { id: '', doc: id };
  if (e === 'pdf') {
    let pdf; try { pdf = await pdfjs.getDocument(opc(new Uint8Array(await file.arrayBuffer()))).promise; } catch (x) { throw new Error(x?.name === 'PasswordException' ? `«${file.name}» tiene contraseña.` : `«${file.name}» está dañado o no es un PDF.`); }
    d.paginas = pdf.numPages; if (!extra.tipo) d.tipo = detectar(nombre, d.paginas); const c = await dibujarPdf(pdf, 1, 260); d.tapa = c.toDataURL('image/jpeg', .75);
    for (let n = 1; n <= pdf.numPages; n++) { avance?.(n, pdf.numPages); const g = await pdf.getPage(n), v = g.getViewport({ scale: 1 }); const w = await palabrasPdf(g, v); txt.push({ ...p, id: `${id}|${n}`, p: n, r: v.height / v.width, pal: w }); g.cleanup(); if (txt.length === 40) await guardar('texto', ...txt.splice(0)); }
    pdf.loadingTask.destroy();
  } else if (IMG.includes(e)) {
    let im; try { im = await createImageBitmap(file); } catch { throw new Error(`«${file.name}» no se pudo abrir.`); }
    d.paginas = 1; const c = lienzo(260, 260 * im.height / im.width); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); d.tapa = c.toDataURL('image/jpeg', .75); txt.push({ ...p, id: `${id}|1`, p: 1, r: im.height / im.width, pal: [] });
  } else {
    await document.fonts.load(`400 17px Serif4`); await document.fonts.load(`600 17px Serif4`);
    const pg = componer(parrafos(file.name, new Uint8Array(await file.arrayBuffer()))); if (!pg[0].length) throw new Error(`«${file.name}» no tiene texto.`);
    d.paginas = pg.length; pg.forEach((w, i) => txt.push({ ...p, id: `${id}|${i + 1}`, p: i + 1, r: PH / PW, pal: w })); const c = lienzo(260, 260 * PH / PW); pintarTexto(c, pg[0]); d.tapa = c.toDataURL('image/jpeg', .75);
  }
  if (txt.length) await guardar('texto', ...txt);
  await guardar('archivos', { id, blob: new Blob([await file.arrayBuffer()], { type: file.type }) }); await guardar('docs', d);
  return d;
}
/** Renglones de un PDF con texto, para leerlo por partes. corto: el renglón no llega al margen, así que ahí termina el párrafo. */
export async function renglonesPdf(u8, avance) {
  const pdf = await pdfjs.getDocument(opc(u8)).promise, out = []; try { for (let p = 1; p <= pdf.numPages; p++) { avance?.(p, pdf.numPages); const g = await pdf.getPage(p), its = (await g.getTextContent()).items.filter((i) => i.str).map((i) => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width, h: Math.hypot(i.transform[2], i.transform[3]) || 10 })), ls = []; g.cleanup();
    for (const i of its) { const l = ls.find((q) => Math.abs(q.y - i.y) < Math.max(q.h, i.h) * .45); if (l) { l.i.push(i); l.h = Math.max(l.h, i.h); } else ls.push({ y: i.y, h: i.h, i: [i] }); }
    ls.sort((a, b) => b.y - a.y); let y0 = 0, h0 = 0; for (const l of ls) { l.i.sort((a, b) => a.x - b.x); let t = '', f = null; for (const i of l.i) { if (f !== null && i.x - f > l.h * .16 && !/\s$/.test(t) && !/^\s/.test(i.s)) t += ' '; t += i.s; f = i.x + i.w; } t = t.replace(/\s+/g, ' ').trim(); if (!t) continue; if (y0 && y0 - l.y > Math.max(h0, l.h) * 2.1) out.push({ t: '', p }); out.push({ t, p, x1: Math.max(...l.i.filter((i) => i.s.trim()).map((i) => i.x + i.w)) }); y0 = l.y; h0 = l.h; } } } finally { pdf.loadingTask.destroy(); }
  const m = out.filter((l) => l.x1).map((l) => l.x1).sort((a, b) => a - b), der = m[Math.floor(m.length * .9)] || 0; return out.map(({ t, p, x1 }) => ({ t, p, corto: x1 === undefined ? undefined : x1 < der * .88 }));
}
const opc = (data) => ({ data, standardFontDataUrl: base + 'standard_fonts/', isEvalSupported: false, enableXfa: false });
async function palabrasPdf(g, v) {
  const t = await g.getTextContent(), out = [];
  for (const it of t.items) {
    if (!it.str?.trim()) continue;
    const m = pdfjs.Util.transform(v.transform, it.transform), al = Math.hypot(m[2], m[3]) || 10, an = it.width, f = t.styles[it.fontName]?.fontFamily || 'serif';
    const ux = m[0] / (Math.hypot(m[0], m[1]) || 1), uy = m[1] / (Math.hypot(m[0], m[1]) || 1); med.font = `20px ${f}`;
    const tot = med.measureText(it.str).width || 1; let a = 0;
    for (const q of it.str.matchAll(/\S+/g)) {
      a = med.measureText(it.str.slice(0, q.index)).width / tot * an; const w = med.measureText(q[0]).width / tot * an;
      if (Math.abs(ux) > .9) out.push({ t: q[0], x: (m[4] + (ux > 0 ? a : -a - w)) / v.width, y: (m[5] - al * (ux > 0 ? .86 : .24)) / v.height, w: w / v.width, h: al * 1.1 / v.height });
      else out.push({ t: q[0], x: (m[4] - (uy < 0 ? al * .86 : al * .24)) / v.width, y: (m[5] + (uy > 0 ? a : -a - w)) / v.height, w: al * 1.1 / v.width, h: w / v.height });
    }
  }
  return out.map((o) => ({ ...o, x: +o.x.toFixed(4), y: +o.y.toFixed(4), w: +o.w.toFixed(4), h: +o.h.toFixed(4) }));
}
async function dibujarPdf(pdf, n, ancho) {
  const g = await pdf.getPage(n), v0 = g.getViewport({ scale: 1 }), v = g.getViewport({ scale: ancho / v0.width }), c = lienzo(v.width, v.height);
  await g.render({ canvasContext: c.getContext('2d'), viewport: v }).promise; g.cleanup(); return c;
}
function pintarTexto(c, pal) {
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.scale(c.width / PW, c.width / PW); x.fillStyle = '#20242c'; x.textBaseline = 'alphabetic';
  for (const w of pal) { const al = w.h * PH / 1.25; x.font = `${w.g ? '600' : '400'} ${al}px ${FU}`; x.fillText(w.t, w.x * PW, w.y * PH + al * .98); }
}

/* ---------- abrir ---------- */
export class Doc {
  static async abrir(d) {
    const o = new Doc(); o.d = d; const a = await bytesDe(d.id); if (!a) throw Object.assign(new Error('El navegador perdió el archivo de este libro. Sus marcas y resúmenes siguen guardados.'), { falta: true });
    o.txt = new Map((await textosDe(d.id)).map((t) => [t.p, t]));
    if (d.ext === 'pdf') o.pdf = await pdfjs.getDocument(opc(a)).promise; else if (IMG.includes(d.ext)) o.img = await createImageBitmap(new Blob([a], { type: d.mime }));
    // ancho de la página a tamaño real, en píxeles de pantalla; un escaneo mal medido o una foto se toman como una hoja A4
    o.real = 794; if (o.pdf) try { const g = await o.pdf.getPage(Math.min(d.paginas || 1, 2)), w = g.getViewport({ scale: 96 / 72 }).width; if (w > 260 && w < 1700) o.real = w; } catch (e) { console.warn(e); }
    return o;
  }
  razon(p) { return this.txt.get(p)?.r || 1.414; }
  pal(p) { return this.txt.get(p)?.pal || []; }
  sinTexto(p) { const t = this.txt.get(p); return !!t && !t.ocr && (this.pdf || this.img) && t.pal.reduce((s, w) => s + w.t.length, 0) < 25; }
  async dibujo(p, ancho) {
    if (this.pdf) return dibujarPdf(this.pdf, p, ancho);
    const c = lienzo(ancho, ancho * this.razon(p));
    if (this.img) c.getContext('2d').drawImage(this.img, 0, 0, c.width, c.height); else pintarTexto(c, this.pal(p)); return c;
  }
  cerrar() { this.cerrado = true; this.pdf?.loadingTask.destroy(); this.img?.close(); }
  /** Lee con OCR una página escaneada y guarda sus palabras. */
  async ocr(p) {
    const c = await this.dibujo(p, 2200), W = await motor(), r = await (cola = cola.catch(() => {}).then(() => W.recognize(c)));
    const t = this.txt.get(p); t.pal = (r.data.words || []).filter((w) => w.text.trim() && w.confidence > 20).map((w) => ({ t: w.text, x: w.bbox.x0 / c.width, y: w.bbox.y0 / c.height, w: (w.bbox.x1 - w.bbox.x0) / c.width, h: (w.bbox.y1 - w.bbox.y0) / c.height }));
    t.ocr = 1; await guardar('texto', t); return t.pal.length;
  }
}
let cola = Promise.resolve(), mot;
const motor = () => mot ||= Tesseract.createWorker('spa', 1, { workerPath: base + 'worker.min.js', corePath: base.replace(/\/$/, ''), langPath: base.replace(/\/$/, ''), gzip: false, workerBlobURL: false }).catch((e) => { mot = null; throw new Error('No se pudo iniciar el OCR. ' + (e?.message || e)); });

/* ---------- selección y búsqueda ---------- */
/** Une palabras seguidas en renglones: [[x,y,w,h]…] */
export function renglones(ws) {
  const out = [];
  for (const w of ws) { const u = out.at(-1);
    if (u && Math.abs((u[1] + u[3] / 2) - (w.y + w.h / 2)) < Math.max(u[3], w.h) * .5 && w.x >= u[0] - .01 && w.x - (u[0] + u[2]) < .06) { const y = Math.min(u[1], w.y), b = Math.max(u[1] + u[3], w.y + w.h); u[2] = Math.max(u[0] + u[2], w.x + w.w) - u[0]; u[1] = y; u[3] = b - y; } else out.push([w.x, w.y, w.w, w.h]); }
  return out;
}
/** Texto de las palabras; une las cortadas con guion al final del renglón. */
export function texto(ws) {
  let s = '', ant = null;
  for (const w of ws) { const salto = ant && w.y > ant.y + ant.h * .6; if (salto && /[a-záéíóúñü]-$/i.test(s) && /^[a-záéíóúñü]/.test(w.t)) s = s.slice(0, -1) + w.t; else if (ant && !salto && Math.abs(w.x - (ant.x + ant.w)) < .0012) s += w.t; else s += (s ? ' ' : '') + w.t; ant = w; }
  return s;
}
/** Busca en una página: todas las palabras cerca, sin importar tildes. Devuelve [{a,b}] (índices de palabras). */
export function buscarEn(pal, q) {
  const ps = norma(q).split(/\s+/).filter(Boolean); if (!ps.length) return [];
  const n = pal.map((w) => norma(w.t)), out = []; let fin = -1;
  n.forEach((t, i) => {
    if (i <= fin || !t.includes(ps[0])) return; let a = i, b = i;
    for (const x of ps.slice(1)) { let h = -1; for (let k = 1; k <= 14; k++) { if (n[i + k]?.includes(x)) { h = i + k; break; } if (n[i - k]?.includes(x)) { h = i - k; break; } } if (h < 0) return; a = Math.min(a, h); b = Math.max(b, h); }
    out.push({ a, b }); fin = b;
  });
  return out;
}
