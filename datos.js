// Datos: todo queda en el navegador de esta computadora (IndexedDB). Nada se envía a internet.
export const ALM = ['docs', 'archivos', 'texto', 'marcas', 'resumenes', 'temas', 'tarjetas', 'ajustes'];
let bd;
export function abrir() {
  return new Promise((ok, mal) => {
    const r = indexedDB.open('argos-estudio', 1);
    r.onupgradeneeded = () => ALM.forEach((a) => {
      if (r.result.objectStoreNames.contains(a)) return;
      const s = r.result.createObjectStore(a, { keyPath: 'id' });
      if (a === 'texto') s.createIndex('doc', 'doc');
    });
    r.onsuccess = () => { bd = r.result; bd.onversionchange = () => bd.close(); ok(); };
    r.onerror = () => mal(r.error);
  });
}
const pedir = (r) => new Promise((ok, mal) => { r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); });
export const leer = (a, id) => pedir(bd.transaction(a).objectStore(a).get(id));
export const todos = (a) => pedir(bd.transaction(a).objectStore(a).getAll());
export const textosDe = (doc) => pedir(bd.transaction('texto').objectStore('texto').index('doc').getAll(doc));
export function guardar(a, ...xs) {
  return new Promise((ok, mal) => {
    const t = bd.transaction(a, 'readwrite'); xs.forEach((x) => t.objectStore(a).put(x));
    t.oncomplete = () => ok(); t.onerror = t.onabort = () => mal(t.error);
  });
}
export function borrar(a, ...ids) {
  return new Promise((ok, mal) => {
    const t = bd.transaction(a, 'readwrite'); ids.forEach((x) => t.objectStore(a).delete(x));
    t.oncomplete = () => ok(); t.onerror = t.onabort = () => mal(t.error);
  });
}
export const nuevoId = () => crypto.randomUUID();
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Sin tildes y en minúsculas, conservando el largo, para poder ubicar lo encontrado (misma idea que en Argos)
export const norma = (s) => Array.from(s || '', (c) => (c.normalize('NFKD')[0] || c).toLowerCase()[0] || c).join('');
export const hoy = (mas = 0) => { const d = new Date(); d.setDate(d.getDate() + mas); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const fecha = (iso) => iso ? new Date(iso + 'T12:00').toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';

// Solo se admiten estas etiquetas en los resúmenes, vengan de donde vengan
const OK = { P: 'p', DIV: 'p', H1: 'h2', H2: 'h2', H3: 'h3', H4: 'h3', B: 'b', STRONG: 'b', I: 'i', EM: 'i', U: 'u', UL: 'ul', OL: 'ol', LI: 'li', BR: 'br' };
export function limpiar(html) {
  const d = new DOMParser().parseFromString(html || '', 'text/html');
  const v = (n) => {
    if (n.nodeType === 3) return esc(n.data);
    if (n.nodeType !== 1 || /^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT)$/.test(n.tagName)) return '';
    const h = [...n.childNodes].map(v).join('');
    if (n.tagName === 'SPAN' && n.classList.contains('ci')) return `<span class="ci" contenteditable="false" data-doc="${esc(n.dataset.doc)}" data-p="${parseInt(n.dataset.p, 10) || 1}">${esc(n.textContent)}</span>`;
    const t = OK[n.tagName]; return !t ? h : t === 'br' ? '<br>' : `<${t}>${h}</${t}>`;
  };
  return [...d.body.childNodes].map(v).join('');
}
// Texto con formato simple (la respuesta de Claude) a html
export function deTexto(t) {
  const li = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|\s)\*([^*\s][^*]*)\*/g, '$1<i>$2</i>');
  let out = '', l = '';
  const cierra = () => { if (l) out += `</${l}>`; l = ''; };
  for (const r of (t || '').split(/\r?\n/)) {
    let m;
    if (!r.trim() || /^\s*(-{3,}|\*{3,})\s*$/.test(r)) { cierra(); continue; }
    if ((m = r.match(/^\s*(#{1,6})\s+(.*)/))) { cierra(); out += m[1].length < 3 ? `<h2>${li(m[2])}</h2>` : `<h3>${li(m[2])}</h3>`; continue; }
    if ((m = r.match(/^\s*(?:[-*•])\s+(.*)/)) || (m = r.match(/^\s*\d+[.)]\s+(.*)/))) {
      const q = /^\s*\d/.test(r) ? 'ol' : 'ul'; if (l !== q) { cierra(); l = q; out += `<${q}>`; } out += `<li>${li(m[1])}</li>`; continue;
    }
    cierra(); out += `<p>${li(r.trim())}</p>`;
  }
  cierra(); return out;
}
export const plano = (html) => { const d = new DOMParser().parseFromString(html || '', 'text/html'); d.querySelectorAll('p,h2,h3,li,br').forEach((e) => e.append('\n')); return d.body.textContent.trim(); };

export function bajar(datos, nombre, tipo) {
  const u = URL.createObjectURL(new Blob([datos], { type: tipo })), a = document.createElement('a');
  a.href = u; a.download = nombre.replace(/[\\/:*?"<>|#%]/g, ' ').replace(/\s+/g, ' ').trim(); a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000);
}
// Word: se arma el .docx a mano (títulos, negrita, cursiva, listas)
export function aWord(titulo, html) {
  const X = (s) => esc(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '');
  const run = (t, f) => t ? `<w:r><w:rPr>${f.b ? '<w:b/>' : ''}${f.i ? '<w:i/>' : ''}${f.u ? '<w:u w:val="single"/>' : ''}${f.c ? '<w:color w:val="193F7E"/><w:sz w:val="19"/>' : ''}</w:rPr><w:t xml:space="preserve">${X(t)}</w:t></w:r>` : '';
  const dentro = (n, f) => [...n.childNodes].map((c) => c.nodeType === 3 ? run(c.data.replace(/\s+/g, ' '), f) : c.nodeType !== 1 || /^(UL|OL)$/.test(c.tagName) ? '' : c.tagName === 'BR' ? '<w:r><w:br/></w:r>'
    : c.classList.contains('ci') ? run(`(${c.textContent})`, { ...f, c: 1 }) : dentro(c, { b: f.b || c.tagName === 'B', i: f.i || c.tagName === 'I', u: f.u || c.tagName === 'U' })).join('');
  const par = (r, est = '', ind = '') => `<w:p><w:pPr>${est ? `<w:pStyle w:val="${est}"/>` : ''}${ind}</w:pPr>${r}</w:p>`;
  const BL = /^(P|H2|H3|UL|OL)$/; let cu = '', suelto = '';
  const suelta = () => { if (suelto) cu += par(suelto); suelto = ''; };
  const lista = (n, niv) => { let k = 0; for (const li of n.children) { if (li.tagName !== 'LI') continue; k++;
    cu += par(run(n.tagName === 'OL' ? `${k}. ` : '•  ', {}) + dentro(li, {}), '', `<w:ind w:left="${niv * 400}" w:hanging="300"/>`); [...li.querySelectorAll(':scope>ul,:scope>ol')].forEach((s) => lista(s, niv + 1)); } };
  const d = new DOMParser().parseFromString(limpiar(html), 'text/html');
  const rec = (n) => { for (const c of n.childNodes) {
    if (c.nodeType === 1 && BL.test(c.tagName)) { suelta(); if (/L$/.test(c.tagName)) lista(c, 1); else if (c.querySelector('p,h2,h3,ul,ol')) rec(c); else cu += par(dentro(c, {}), { H2: 'Heading1', H3: 'Heading2' }[c.tagName]); }
    else { const w = document.createElement('div'); w.append(c.cloneNode(true)); suelto += dentro(w, {}); }
  } suelta(); }; rec(d.body);
  const est = (id, n, sz, x = '') => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${n}"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="100"/>${x}</w:pPr><w:rPr><w:b/><w:color w:val="193F7E"/><w:sz w:val="${sz}"/></w:rPr></w:style>`;
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"', H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', P = 'http://schemas.openxmlformats.org/package/2006/', O = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', b = fflate.strToU8, V = 'application/vnd.openxmlformats-officedocument.wordprocessingml.';
  return fflate.zipSync({
    '[Content_Types].xml': b(`${H}<Types xmlns="${P}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${V}document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${V}styles+xml"/></Types>`),
    '_rels/.rels': b(`${H}<Relationships xmlns="${P}relationships"><Relationship Id="r1" Type="${O}/officeDocument" Target="word/document.xml"/></Relationships>`),
    'word/_rels/document.xml.rels': b(`${H}<Relationships xmlns="${P}relationships"><Relationship Id="r1" Type="${O}/styles" Target="styles.xml"/></Relationships>`),
    'word/styles.xml': b(`${H}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="23"/><w:lang w:val="es-AR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${est('Title', 'Title', 38)}${est('Heading1', 'heading 1', 29, '<w:outlineLvl w:val="0"/>')}${est('Heading2', 'heading 2', 25, '<w:outlineLvl w:val="1"/>')}</w:styles>`),
    'word/document.xml': b(`${H}<w:document ${W}><w:body>${par(run(titulo, {}), 'Title')}${cu}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1300" w:right="1300" w:bottom="1300" w:left="1300" w:header="700" w:footer="700" w:gutter="0"/></w:sectPr></w:body></w:document>`),
  });
}
// Copia de seguridad: un .zip con los datos y los archivos originales
export async function copia(avance) {
  const d = {}; for (const a of ALM) if (a !== 'archivos') d[a] = await todos(a);
  const trozos = []; let ok, mal; const fin = new Promise((a, b) => { ok = a; mal = b; });
  const z = new fflate.Zip((e, t, u) => { if (e) return mal(e); trozos.push(new Blob([t])); if (u) ok(); });
  const pone = (n, b, m) => { const f = m ? new fflate.ZipDeflate(n, { level: 6 }) : new fflate.ZipPassThrough(n); z.add(f); f.push(b, true); };
  pone('datos.json', fflate.strToU8(JSON.stringify({ programa: 'Argos Estudio', version: 1, fecha: new Date().toISOString(), datos: d })), true);
  let i = 0; for (const x of d.docs) { avance?.(++i, d.docs.length); const a = await leer('archivos', x.id); if (a) pone('archivos/' + x.id, new Uint8Array(await a.blob.arrayBuffer())); }
  z.end(); await fin; return new Blob(trozos, { type: 'application/zip' });
}
export async function restaurar(f) {
  let z; try { z = fflate.unzipSync(new Uint8Array(await f.arrayBuffer())); } catch { throw new Error('Ese archivo no es una copia de Argos Estudio.'); }
  if (!z['datos.json']) throw new Error('Ese archivo no es una copia de Argos Estudio.');
  const j = JSON.parse(fflate.strFromU8(z['datos.json']));
  if (j.programa !== 'Argos Estudio' || j.version > 1) throw new Error('Esa copia es de una versión más nueva del programa.');
  const ID = /^[\w:|-]{1,80}$/; let n = 0;
  for (const a of ALM) {
    if (a === 'archivos') continue;
    const xs = (Array.isArray(j.datos[a]) ? j.datos[a] : []).filter((x) => x && ID.test(x.id));
    const ya = new Map((await todos(a)).map((x) => [x.id, x]));
    // si está en los dos lados, queda el modificado más tarde
    const va = xs.filter((x) => { const y = ya.get(x.id); return !y || (x.mod || 0) > (y.mod || 0); });
    if (a === 'resumenes') va.forEach((x) => { x.html = limpiar(x.html); });
    if (va.length) { await guardar(a, ...va); if (a !== 'texto') n += va.length; }
  }
  for (const x of j.datos.docs || []) { const b = z['archivos/' + x.id]; if (b && ID.test(x.id) && !(await leer('archivos', x.id))) await guardar('archivos', { id: x.id, blob: new Blob([b], { type: x.mime || '' }) }); }
  return n;
}
