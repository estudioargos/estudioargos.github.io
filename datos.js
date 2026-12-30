// Datos: el navegador guarda una copia de trabajo (IndexedDB). Con cuenta de Google, nube.js la lleva al Drive de la persona.
export const ALM = ['docs', 'archivos', 'texto', 'marcas', 'resumenes', 'temas', 'tarjetas', 'ajustes', 'compartidos', 'lecturas', 'tareas', 'materias'];
export const SINC = ['docs', 'marcas', 'resumenes', 'temas', 'tarjetas', 'ajustes', 'compartidos', 'lecturas', 'tareas', 'materias'];
export const gancho = { cambio: null };
let bd;
export function abrir() {
  return new Promise((ok, mal) => {
    const r = indexedDB.open('argos-estudio', 3);
    r.onupgradeneeded = () => [...ALM, 'borrados', 'local'].forEach((a) => {
      if (r.result.objectStoreNames.contains(a)) return;
      const s = r.result.createObjectStore(a, { keyPath: 'id' });
      if (a === 'texto') s.createIndex('doc', 'doc');
    });
    r.onsuccess = () => { bd = r.result; bd.onversionchange = () => bd.close(); bd.onclose = () => { bd = null; }; ok(); };
    r.onerror = (e) => { e.preventDefault(); mal(r.error); };
  });
}
const pedir = (r) => new Promise((ok, mal) => { r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); });
// Firefox a veces falla al leer o escribir (UnknownError) o cierra la base sola: se vuelve a abrir y se intenta otra vez
export const roto = (e) => ['UnknownError', 'InvalidStateError', 'TransactionInactiveError', 'NotReadableError', 'NotFoundError'].includes(e?.name) || (e instanceof TypeError && !bd);
async function firme(f) { for (let n = 0; ; n++) try { if (!bd) await abrir(); return await f(); } catch (e) { if (n > 1 || !roto(e)) throw e; await new Promise((ok) => setTimeout(ok, 150 * (n + 1))); try { bd?.close(); } catch { /* ya cerrada */ } bd = null; } }
export const leer = (a, id) => firme(() => pedir(bd.transaction(a).objectStore(a).get(id)));
// El texto de cada página se guarda apretado (palabras en una sola cadena y posiciones en binario): ocupa varias veces menos
const aprieta = (x) => { if (!Array.isArray(x.pal)) return x; const { pal, ...q } = x, c = new Float32Array(pal.length * 4); let g = []; pal.forEach((w, k) => { c.set([w.x, w.y, w.w, w.h], k * 4); if (w.g) g.push(k); }); return { ...q, tx: pal.map((w) => String(w.t).replace(/\n/g, ' ')).join('\n'), xy: c, ne: g }; };
const R5 = (n) => Math.round(n * 1e5) / 1e5, suelta = (x) => { if (!x?.xy) return x; const { tx, xy, ne, ...q } = x, g = new Set(ne); return { ...q, pal: xy.length ? tx.split('\n').map((t, k) => ({ t, x: R5(xy[k * 4]), y: R5(xy[k * 4 + 1]), w: R5(xy[k * 4 + 2]), h: R5(xy[k * 4 + 3]), ...(g.has(k) ? { g: 1 } : {}) })) : [] }; };
export const claves = (a) => firme(() => pedir(bd.transaction(a).objectStore(a).getAllKeys()));
export const todos = async (a) => { const l = await firme(() => pedir(bd.transaction(a).objectStore(a).getAll())); return a === 'texto' ? l.map(suelta) : l; };
/** Pasa al formato chico el texto guardado por versiones anteriores. */
export async function compactar(docs) { if ((await leer('local', 'compacto'))?.v) return; for (const d of docs) { const l = (await firme(() => pedir(bd.transaction('texto').objectStore('texto').index('doc').getAll(d)))).filter((x) => x.pal); for (let i = 0; i < l.length; i += 40) await escribir('texto', ...l.slice(i, i + 40)); } await escribir('local', { id: 'compacto', v: 1 }); }
export const huella = async (b) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', b)), (x) => x.toString(16).padStart(2, '0')).join('');
export const textosDe = async (doc) => (await firme(() => pedir(bd.transaction('texto').objectStore('texto').index('doc').getAll(doc)))).map(suelta);
/** Contenido de un libro, o null si el navegador ya no lo puede leer. */
export async function bytesDe(id) { try { const a = await leer('archivos', id); return a ? new Uint8Array(await a.blob.arrayBuffer()) : null; } catch (e) { if (!roto(e)) throw e; return null; } }
/** Lee registro por registro lo que todavía se pueda; mal = claves que no se pudieron leer. */
export async function rescatar(a) { const mal = [], bien = []; for (const k of await firme(() => pedir(bd.transaction(a).objectStore(a).getAllKeys()))) try { const x = await pedir(bd.transaction(a).objectStore(a).get(k)); if (x?.blob) x.blob = new Blob([await x.blob.arrayBuffer()], { type: x.blob.type }); bien.push(x); } catch { mal.push(k); if (!bd) await abrir(); } return { bien, mal }; }
/** Borra la base dañada y la vuelve a crear con lo rescatado. */
export async function rehacer(r) {
  bd?.close(); bd = null; await new Promise((ok, mal) => { const q = indexedDB.deleteDatabase('argos-estudio'); q.onsuccess = ok; q.onerror = (e) => { e.preventDefault(); mal(q.error); }; q.onblocked = () => mal(new Error('Cierre las otras pestañas de Argos Estudio y vuelva a intentar.')); });
  await abrir(); for (const [a, l] of Object.entries(r || {})) for (let i = 0; i < l.length; i += a === 'archivos' ? 1 : 40) await escribir(a, ...l.slice(i, i + (a === 'archivos' ? 1 : 40)));
}
export const ALMACENES = [...ALM, 'borrados', 'local'];
export async function guardar(a, ...xs) { await escribir(a, ...xs); if (SINC.includes(a) || a === 'texto') gancho.cambio?.(a, xs); }
export const escribir = (a, ...xs) => firme(() => new Promise((ok, mal) => {
  const t = bd.transaction(a, 'readwrite'); let er; xs.forEach((x) => { const q = t.objectStore(a).put(a === 'texto' ? aprieta(x) : x); q.onerror = () => { er = q.error; }; });
  t.oncomplete = () => ok(); t.onabort = () => mal(er || t.error || new DOMException('No se pudo guardar', 'UnknownError'));
}));
export async function borrar(a, ...ids) { if (SINC.includes(a) && ids.length) await escribir('borrados', ...ids.map((x) => ({ id: `${a}|${x}`, mod: Date.now() }))); await sacar(a, ...ids); if (SINC.includes(a)) gancho.cambio?.(a, []); }
export const vaciar = () => new Promise((ok, mal) => { const n = [...ALM, 'borrados', 'local'], t = bd.transaction(n, 'readwrite'); n.forEach((a) => t.objectStore(a).clear()); t.oncomplete = () => ok(); t.onerror = () => mal(t.error); });
export const sacar = (a, ...ids) => firme(() => new Promise((ok, mal) => {
  const t = bd.transaction(a, 'readwrite'); ids.forEach((x) => t.objectStore(a).delete(x));
  t.oncomplete = () => ok(); t.onabort = () => mal(t.error || new DOMException('No se pudo borrar', 'UnknownError'));
}));
export const nuevoId = () => crypto.randomUUID();
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Sin tildes y en minúsculas, conservando el largo, para poder ubicar lo encontrado (misma idea que en Argos)
export const norma = (s) => Array.from(s || '', (c) => (c.normalize('NFKD')[0] || c).toLowerCase()[0] || c).join('');
export const hoy = (mas = 0) => { const d = new Date(); d.setDate(d.getDate() + mas); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const fecha = (iso) => iso ? new Date(iso + 'T12:00').toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';

// Solo se admiten estas etiquetas en los resúmenes, vengan de donde vengan
const OK = { P: 'p', DIV: 'p', H1: 'h2', H2: 'h2', H3: 'h3', H4: 'h3', B: 'b', STRONG: 'b', I: 'i', EM: 'i', U: 'u', UL: 'ul', OL: 'ol', LI: 'li', BR: 'br' };
// Origen de cada párrafo (ver origen.js)
const ab = (n) => /^\d{1,6}$/.test(n.dataset.a) && /^\d{1,6}$/.test(n.dataset.b) ? ` data-a="${n.dataset.a}" data-b="${n.dataset.b}"` : '';
const orig = (n) => `${/^[txmco]$/.test(n.dataset.t) ? ` data-t="${n.dataset.t}"` : ''}${/^[\w:-]{1,90}$/.test(n.dataset.o) && +n.dataset.op > 0 ? ` data-o="${n.dataset.o}" data-op="${parseInt(n.dataset.op, 10)}"${ab(n)}` : ''}`;
export function limpiar(html) {
  const d = new DOMParser().parseFromString(html || '', 'text/html');
  const v = (n) => {
    if (n.nodeType === 3) return esc(n.data);
    if (n.nodeType !== 1 || /^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT)$/.test(n.tagName)) return '';
    const h = [...n.childNodes].map(v).join('');
    if (n.tagName === 'SPAN' && n.classList.contains('ci')) return `<span class="ci" contenteditable="false" data-doc="${esc(n.dataset.doc)}" data-p="${parseInt(n.dataset.p, 10) || 1}"${ab(n)}>${esc(n.textContent)}</span>`;
    const t = OK[n.tagName]; return !t ? h : t === 'br' ? '<br>' : `<${t}${/^(p|h2|h3|li)$/.test(t) ? orig(n) : ''}>${h}</${t}>`;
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
// Word: Calibri 11, interlineado 1,5, sin espacio antes ni después, justificado, con sangría. Las citas van como notas al pie.
export function aWord(titulo, html, { sub = '', partes } = {}) {
  const X = (s) => esc(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, ''), notas = []; let nums = 0; const listas = [];
  const run = (t, f) => t ? `<w:r><w:rPr>${f.b ? '<w:b/>' : ''}${f.i ? '<w:i/>' : ''}${f.u ? '<w:u w:val="single"/>' : ''}</w:rPr><w:t xml:space="preserve">${X(t)}</w:t></w:r>` : '';
  const nota = (t) => { notas.push(t); return `<w:r><w:rPr><w:rStyle w:val="FootnoteReference"/></w:rPr><w:footnoteReference w:id="${notas.length + 1}"/></w:r>`; };
  const dentro = (n, f) => { let o = ''; for (const c of n.childNodes) {
    if (c.nodeType === 3) o += run(c.data.replace(/[\s\u00a0]+/g, ' '), f); else if (c.nodeType !== 1 || /^(UL|OL)$/.test(c.tagName)) continue; else if (c.tagName === 'BR') o += '<w:r><w:br/></w:r>';
    else if (c.classList.contains('ci')) o = o.replace(/\s+(<\/w:t><\/w:r>)$/, '$1') + nota(c.textContent.replace(/\.?$/, '.'));
    else o += dentro(c, { b: f.b || c.tagName === 'B', i: f.i || c.tagName === 'I', u: f.u || c.tagName === 'U' });
  } return o; };
  const vacio = (r) => !/<w:t[ >](?!<)/.test(r.replace(/<w:t xml:space="preserve">\s*<\/w:t>/g, '')) && !/footnoteReference /.test(r), par = (r, est = '', pp = '') => vacio(r) ? '' : `<w:p><w:pPr>${est ? `<w:pStyle w:val="${est}"/>` : ''}${pp}</w:pPr>${r}</w:p>`;
  const BL = /^(P|H2|H3|UL|OL)$/; let cu = '', suelto = ''; const suelta = () => { cu += par(suelto, 'Texto'); suelto = ''; };
  const lista = (n, niv, id) => { if (!id) { id = ++nums; listas.push(n.tagName === 'OL'); } for (const li of n.children) { if (li.tagName !== 'LI') continue; cu += par(dentro(li, {}), 'Lista', `<w:numPr><w:ilvl w:val="${Math.min(niv, 2)}"/><w:numId w:val="${id}"/></w:numPr>`); [...li.querySelectorAll(':scope>ul,:scope>ol')].forEach((x) => lista(x, niv + 1, x.tagName === n.tagName ? id : 0)); } };
  // títulos: con varias partes, cada uno lleva una marca para que el índice encuentre su página
  const indice = [], titu = (r, h, t, corte) => { if (!partes) return par(r, 'Heading' + h); if (vacio(r)) return ''; const k = indice.length + 1; indice.push([h, t]); return `<w:p><w:pPr><w:pStyle w:val="Heading${h}"/>${corte ? '<w:pageBreakBefore/>' : ''}</w:pPr><w:bookmarkStart w:id="${k}" w:name="_Toc${1000 + k}"/>${r}<w:bookmarkEnd w:id="${k}"/></w:p>`; };
  const rec = (n) => { for (const c of n.childNodes) {
    if (c.nodeType === 1 && BL.test(c.tagName)) { suelta(); if (/L$/.test(c.tagName)) lista(c, 0); else if (c.querySelector('p,h2,h3,ul,ol')) rec(c); else { const r = dentro(c, {}), h = /^H/.test(c.tagName) ? +c.tagName[1] - (partes ? 0 : 1) : 0; cu += h ? titu(r, h, c.textContent.trim()) : par(r, 'Texto'); } }
    else { const w = document.createElement('div'); w.append(c.cloneNode(true)); suelto += dentro(w, {}); }
  } suelta(); }; const lee = (x) => rec(new DOMParser().parseFromString(limpiar(x), 'text/html').body); if (partes) for (const p of partes) { cu += titu(run(p.titulo, {}), 1, p.titulo, true); lee(p.html); } else lee(html);
  const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"', H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', P = 'http://schemas.openxmlformats.org/package/2006/', O = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', b = fflate.strToU8, V = 'application/vnd.openxmlformats-officedocument.wordprocessingml.', AZ = '193F7E';
  const est = (id, n, pp, rp, base = 'Normal') => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${n}"/><w:basedOn w:val="${base}"/><w:qFormat/><w:pPr>${pp}</w:pPr><w:rPr>${rp}</w:rPr></w:style>`, campo = (c, v = '1') => `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${c} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t xml:space="preserve">${v}</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;
  const pie = `${H}<w:ftr ${NS}><w:p><w:pPr><w:pStyle w:val="Footer"/><w:jc w:val="center"/></w:pPr>${campo('PAGE')}<w:r><w:t xml:space="preserve"> de </w:t></w:r>${campo('NUMPAGES')}</w:p></w:ftr>`;
  const nivel = (k, ol) => `<w:lvl w:ilvl="${k}"><w:start w:val="1"/><w:numFmt w:val="${ol ? ['decimal', 'lowerLetter', 'lowerRoman'][k] : 'bullet'}"/><w:lvlText w:val="${ol ? `%${k + 1}${k ? ')' : '.'}` : ['•', '–', '•'][k]}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${567 + 425 * (k + 0)}" w:hanging="340"/></w:pPr></w:lvl>`;
  const rel = (id, t, f) => `<Relationship Id="${id}" Type="${O}/${t}" Target="${f}"/>`, ov = (f, t) => `<Override PartName="/word/${f}.xml" ContentType="${V}${t}+xml"/>`;
  return fflate.zipSync({
    '[Content_Types].xml': b(`${H}<Types xmlns="${P}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${ov('document', 'document.main')}${ov('styles', 'styles')}${ov('numbering', 'numbering')}${ov('footnotes', 'footnotes')}${ov('settings', 'settings')}${ov('header1', 'header')}${ov('header2', 'header')}${ov('footer1', 'footer')}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`),
    '_rels/.rels': b(`${H}<Relationships xmlns="${P}relationships">${rel('r1', 'officeDocument', 'word/document.xml')}<Relationship Id="r2" Type="${P}relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`),
    'docProps/core.xml': b(`${H}<cp:coreProperties xmlns:cp="${P}metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${X(titulo)}</dc:title></cp:coreProperties>`),
    'word/_rels/document.xml.rels': b(`${H}<Relationships xmlns="${P}relationships">${rel('r1', 'styles', 'styles.xml')}${rel('r2', 'numbering', 'numbering.xml')}${rel('r3', 'footnotes', 'footnotes.xml')}${rel('r4', 'settings', 'settings.xml')}${rel('r5', 'header', 'header1.xml')}${rel('r7', 'header', 'header2.xml')}${rel('r6', 'footer', 'footer1.xml')}</Relationships>`),
    'word/settings.xml': b(`${H}<w:settings ${NS}>${partes ? '<w:updateFields w:val="true"/>' : ''}<w:autoHyphenation w:val="false"/><w:footnotePr><w:footnote w:id="0"/><w:footnote w:id="1"/></w:footnotePr><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`),
    'word/styles.xml': b(`${H}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="es-AR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:before="0" w:after="0" w:line="360" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${est('Texto', 'Texto', '<w:widowControl/><w:ind w:firstLine="567"/><w:jc w:val="both"/>', '')}${est('Lista', 'Lista', '<w:widowControl/><w:jc w:val="both"/>', '')}${est('Title', 'Title', '<w:keepNext/><w:jc w:val="center"/>', `<w:b/><w:color w:val="${AZ}"/><w:sz w:val="32"/>`)}${est('Subtitle', 'Subtitle', `<w:keepNext/><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="6" w:color="${AZ}"/></w:pBdr><w:jc w:val="center"/>`, '<w:color w:val="56627A"/>')}${est('Heading1', 'heading 1', '<w:keepNext/><w:outlineLvl w:val="0"/>', `<w:b/><w:color w:val="${AZ}"/><w:sz w:val="28"/>`)}${est('Heading2', 'heading 2', '<w:keepNext/><w:outlineLvl w:val="1"/>', `<w:b/><w:color w:val="${AZ}"/><w:sz w:val="24"/>`)}${est('Heading3', 'heading 3', '<w:keepNext/><w:outlineLvl w:val="2"/>', `<w:b/><w:color w:val="${AZ}"/>`)}${est('Indice', 'Título del índice', '<w:keepNext/>', `<w:b/><w:color w:val="${AZ}"/><w:sz w:val="28"/>`)}${est('TOC1', 'toc 1', '<w:tabs><w:tab w:val="right" w:leader="dot" w:pos="9070"/></w:tabs><w:ind w:right="567"/>', '<w:b/>')}${est('TOC2', 'toc 2', '<w:tabs><w:tab w:val="right" w:leader="dot" w:pos="9070"/></w:tabs><w:ind w:left="340" w:right="567"/>', '')}${est('Header', 'header', `<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="4" w:color="B9C5D8"/></w:pBdr><w:tabs><w:tab w:val="right" w:pos="9070"/></w:tabs><w:spacing w:line="240" w:lineRule="auto"/>`, '<w:color w:val="56627A"/><w:sz w:val="18"/>')}${est('Footer', 'footer', '<w:spacing w:line="240" w:lineRule="auto"/>', '<w:color w:val="56627A"/><w:sz w:val="18"/>')}${est('FootnoteText', 'footnote text', '<w:spacing w:line="240" w:lineRule="auto"/><w:jc w:val="both"/>', '<w:sz w:val="18"/>')}<w:style w:type="character" w:styleId="FootnoteReference"><w:name w:val="footnote reference"/><w:rPr><w:vertAlign w:val="superscript"/></w:rPr></w:style></w:styles>`),
    'word/numbering.xml': b(`${H}<w:numbering ${NS}>${[0, 1].map((o) => `<w:abstractNum w:abstractNumId="${o}"><w:multiLevelType w:val="hybridMultilevel"/>${[0, 1, 2].map((k) => nivel(k, o)).join('')}</w:abstractNum>`).join('')}${listas.map((o, k) => `<w:num w:numId="${k + 1}"><w:abstractNumId w:val="${o ? 1 : 0}"/>${o ? [0, 1, 2].map((q) => `<w:lvlOverride w:ilvl="${q}"><w:startOverride w:val="1"/></w:lvlOverride>`).join('') : ''}</w:num>`).join('')}</w:numbering>`),
    'word/footnotes.xml': b(`${H}<w:footnotes ${NS}><w:footnote w:type="separator" w:id="0"><w:p><w:pPr><w:spacing w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:separator/></w:r></w:p></w:footnote><w:footnote w:type="continuationSeparator" w:id="1"><w:p><w:pPr><w:spacing w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:continuationSeparator/></w:r></w:p></w:footnote>${notas.map((t, k) => `<w:footnote w:id="${k + 2}"><w:p><w:pPr><w:pStyle w:val="FootnoteText"/></w:pPr><w:r><w:rPr><w:rStyle w:val="FootnoteReference"/></w:rPr><w:footnoteRef/></w:r><w:r><w:t xml:space="preserve"> ${X(t)}</w:t></w:r></w:p></w:footnote>`).join('')}</w:footnotes>`),
    'word/header2.xml': b(`${H}<w:hdr ${NS}><w:p/></w:hdr>`),
    'word/header1.xml': b(`${H}<w:hdr ${NS}><w:p><w:pPr><w:pStyle w:val="Header"/></w:pPr><w:r><w:t>${X(titulo.length > 60 ? titulo.slice(0, 58) + '…' : titulo)}</w:t></w:r>${sub && sub.length < 60 ? `<w:r><w:tab/></w:r><w:r><w:t>${X(sub.split(' · ')[0])}</w:t></w:r>` : ''}</w:p></w:hdr>`),
    'word/footer1.xml': b(pie),
    'word/document.xml': b(`${H}<w:document ${NS}><w:body>${par(run(titulo, {}), 'Title')}${par(run(sub || new Date().toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' }), {}), 'Subtitle')}${partes ? par(run('Índice', {}), 'Indice') + indice.map(([h, t], k) => h > 2 ? '' : `<w:p><w:pPr><w:pStyle w:val="TOC${h}"/></w:pPr><w:hyperlink w:anchor="_Toc${1001 + k}">${run(t, {})}<w:r><w:tab/></w:r>${campo(`PAGEREF _Toc${1001 + k} \\h`, ' ')}</w:hyperlink></w:p>`).join('') : ''}${cu}<w:sectPr><w:headerReference w:type="default" r:id="r5"/><w:headerReference w:type="first" r:id="r7"/><w:footerReference w:type="default" r:id="r6"/><w:footerReference w:type="first" r:id="r6"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1418" w:right="1418" w:bottom="1418" w:left="1418" w:header="709" w:footer="709" w:gutter="0"/><w:titlePg/></w:sectPr></w:body></w:document>`),
  });
}
// Copia de seguridad: un .zip con los datos y los archivos originales
export async function copia(avance) {
  const d = {}; for (const a of ALM) if (a !== 'archivos') d[a] = await todos(a);
  const trozos = []; let ok, mal; const fin = new Promise((a, b) => { ok = a; mal = b; });
  const z = new fflate.Zip((e, t, u) => { if (e) return mal(e); trozos.push(new Blob([t])); if (u) ok(); });
  const pone = (n, b, m) => { const f = m ? new fflate.ZipDeflate(n, { level: 6 }) : new fflate.ZipPassThrough(n); z.add(f); f.push(b, true); };
  pone('datos.json', fflate.strToU8(JSON.stringify({ programa: 'Argos Estudio', version: 1, fecha: new Date().toISOString(), datos: d })), true);
  let i = 0; for (const x of d.docs) { avance?.(++i, d.docs.length); const a = await bytesDe(x.id); if (a) pone('archivos/' + x.id, a); }
  z.end(); await fin; return new Blob(trozos, { type: 'application/zip' });
}
export async function restaurar(f) {
  let z; try { z = fflate.unzipSync(new Uint8Array(await f.arrayBuffer())); } catch { throw new Error('Ese archivo no es una copia de Argos Estudio.'); }
  if (!z['datos.json']) throw new Error('Ese archivo no es una copia de Argos Estudio.');
  const j = JSON.parse(fflate.strFromU8(z['datos.json']));
  if (j.programa !== 'Argos Estudio' || j.version > 1) throw new Error('Esa copia es de una versión más nueva del programa.');
  let n = 0;
  for (const a of ALM) {
    if (a === 'archivos') continue;
    const xs = (Array.isArray(j.datos[a]) ? j.datos[a] : []).map((x) => sanear(a, x)).filter(Boolean);
    const ya = new Map((await todos(a)).map((x) => [x.id, x]));
    // si está en los dos lados, queda el modificado más tarde
    const va = xs.filter((x) => { const y = ya.get(x.id); if (!y && a !== 'texto') x.mod = Date.now(); if (!y && a === 'docs') { delete x.drive; delete x.txt; delete x.txtv; } return !y || (x.mod || 0) > (y.mod || 0); });
    if (va.length) { await guardar(a, ...va); if (a !== 'texto') n += va.length; }
  }
  for (const x of j.datos.docs || []) { const b = z['archivos/' + x.id]; if (b && ID.test(x.id) && !(await leer('archivos', x.id))) await guardar('archivos', { id: x.id, blob: new Blob([b], { type: x.mime || '' }) }); }
  return n;
}

import { esResolucion } from './resol.mjs';
export const TIPOS = ['Doctrina', 'Resolución', 'Norma', 'Fallo', 'Apunte', 'Caso'];
/** Cómo se llama cada tipo en la pantalla. Por dentro se conserva el nombre de siempre para no romper lo ya guardado. */
export const TIPON = { Doctrina: 'Doctrina', 'Resolución': 'Resoluciones', Norma: 'Legislación', Fallo: 'Jurisprudencia', Apunte: 'Notas y apuntes', Caso: 'Exámenes y casos' };
/** Tipo de documento según el nombre. */
export const detectarViejo = (n) => { n = n.toLowerCase().replace(/_/g, ' '); return /fallo|sentencia|c\.? ?s\.? ?j\b|c[aá]mara|recurso| c\/ | s\/ /.test(n) ? 'Fallo' : /\bley(es)?\b|decreto|resoluci|constituci|c[oó]digo|reglamento/.test(n) ? 'Norma' : /examen|\bcasos?\b|oposici|consigna/.test(n) ? 'Caso' : /art[ií]culo|libro|revista|doctrina|cap[ií]tulo|manual|tratado|derecho/.test(n) ? 'Doctrina' : 'Apunte'; };
export const detectar = (n, pags = 0) => { if (esResolucion(n)) return 'Resolución'; n = n.toLowerCase().replace(/_/g, ' '); if (/coment(ad|ari)|tratado|manual|garant[ií]as|parte (general|especial)|garantismo|curso de/.test(n) && !/^(ley|decreto)\b/.test(n)) return 'Doctrina'; const v = detectarViejo(n);
  if (v === 'Norma' && !/^\s*(texto |nueva? )?(c[oó]digo|constituci[oó]n|ley|decreto|resoluci|reglamento)|\b(ley|decreto|resoluci[oó]n)\s*(provincial |nacional )?(n[°ºo.]*\s*)?\d/.test(n)) return pags > 60 ? 'Doctrina' : 'Apunte'; return v === 'Apunte' && pags >= 60 && !/apunte|resumen|clase|notas/.test(n) || (v === 'Apunte' && pags >= 30 && / - /.test(n)) ? 'Doctrina' : v; };

/* Lo que viene de afuera (copias, Drive, otras personas) se rearma campo por campo: nada más entra. */
const ID = /^[\w:-]{1,90}(\|\d{1,6})?$/, id_ = (x) => typeof x === 'string' && ID.test(x) ? x : '', T = (x, n = 2e5) => typeof x === 'string' ? x.slice(0, n) : '', N = (x, d = 0) => Number.isFinite(+x) && x !== null ? +x : d, FE = (x) => /^\d{4}-\d\d-\d\d$/.test(x) ? x : '';
const en = (x, a, b, d) => { const n = Math.round(N(x, d)); return n >= a && n <= b ? n : d; }, dr = (x) => typeof x === 'string' && /^[\w-]{10,120}$/.test(x) ? x : undefined;
const tram = (l, n) => (Array.isArray(l) ? l : []).slice(0, n).filter((q) => Array.isArray(q) && q[0] >= 1 && q[1] >= q[0] && q[1] < 1e5).map((q) => [Math.round(q[0]), Math.round(q[1])]);
const PLN = (p) => p && Array.isArray(p.dias) && p.dias.length ? { dias: p.dias.filter((d) => [0, 1, 2, 3, 4, 5, 6].includes(d)), rep: en(p.rep, 0, 60, 0), ex: Object.fromEntries(Object.entries(p.ex || {}).filter(([k]) => id_(k)).slice(0, 300).map(([k, v]) => [k, v === 0 ? 0 : tram([v], 1)[0] || 0])), dia: FE(p.dia), resto: en(p.resto, 0, 1e6, 0) } : undefined;
/** Nombres de las cinco marcas; vacío = el de fábrica. */
export const nombresCol = (v) => [0, 1, 2, 3, 4].map((n) => String(Array.isArray(v) && v[n] || '').replace(/[<>&"'`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 22));
const LIBRO = (r) => r && typeof r === 'object' ? { a: T(r.a, 200) || undefined, t: T(r.t, 250) || undefined, e: en(r.e, 1, 60, 0) || undefined, y: en(r.y, 1850, 2100, 0) || undefined, ed: T(r.ed, 100) || undefined, i: /^[\dX]{10,13}$/.test(r.i) ? r.i : undefined, m: r.m ? 1 : undefined } : undefined;
const FALO = (r) => r && typeof r === 'object' && ['csjn', 'csjsf'].includes(r.t) ? { t: r.t, n: en(r.n, 1, 99999, 0) || undefined, an: en(r.an, 1900, 2100, 0) || undefined, fe: FE(r.fe) || undefined, c: T(r.c, 900) || undefined, r: /^[paqixcdmo]$/.test(r.r) ? r.r : undefined } : undefined;
const RESO = (r) => r && typeof r === 'object' ? { cl: r.cl === 'i' ? 'i' : undefined, o: /^(fg|fr[1-5])$/.test(r.o) ? r.o : undefined, nu: en(r.nu, 1, 9999, 0) || undefined, an: en(r.an, 2000, 2100, 0) || undefined, fe: FE(r.fe) || undefined, fm: T(r.fm, 120) || undefined, cf: ['f', 'c', 'm'].includes(r.cf) ? r.cf : undefined, ps: Array.isArray(r.ps) ? r.ps.slice(0, 4).map((q) => T(q, 120)) : undefined, sf: r.sf ? 1 : undefined, du: r.du ? 1 : undefined, m: r.m ? 1 : undefined } : undefined;
export function sanear(a, x) {
  if (!x || typeof x !== 'object') return null; const id = a === 'ajustes' || a === 'borrados' ? (/^[\w:|-]{1,140}$/.test(x.id) ? x.id : '') : id_(x.id); if (!id) return null; const b = { id, mod: N(x.mod) }; if (x.de) b.de = T(x.de, 120); if (x.imp) b.imp = N(x.imp);
  switch (a) {
    case 'docs': return { ...b, nombre: T(x.nombre, 300) || 'Documento', obra: T(x.obra, 200), tomo: en(x.tomo, 0, 999, 0), suelto: x.suelto ? 1 : undefined, tg: T(x.tg, 210) || undefined, priv: x.priv ? 1 : undefined, leidas: tram(x.leidas, 2000), huella: /^[0-9a-f]{64}$/.test(x.huella) ? x.huella : undefined, ext: /^[a-z]{3,4}$/.test(x.ext) ? x.ext : 'pdf', mime: T(x.mime, 120), tam: N(x.tam), creado: N(x.creado), visto: N(x.visto) || undefined, ultima: en(x.ultima, 1, 1e5, 1), paginas: en(x.paginas, 1, 1e5, 1), temas: (Array.isArray(x.temas) ? x.temas : []).map(id_).filter(Boolean), mats: (Array.isArray(x.mats) ? x.mats : []).map(id_).filter(Boolean), tipo: TIPOS.includes(x.tipo) ? x.tipo : '', fav: x.fav ? 1 : undefined, res: RESO(x.res), fal: FALO(x.fal), lib: LIBRO(x.lib), arch: T(x.arch, 300) || undefined, tapa: /^data:image\/jpeg;base64,[\w+/=]+$/.test(x.tapa) ? x.tapa : '', drive: dr(x.drive), propio: x.propio ? 1 : 0, txt: dr(x.txt), txtv: N(x.txtv) || undefined };
    case 'marcas': return { ...b, doc: id_(x.doc), p: en(x.p, 1, 1e5, 1), color: en(x.color, 1, 5, 1), rec: x.rec ? 1 : 0, r: (Array.isArray(x.r) ? x.r : []).filter((q) => Array.isArray(q) && q.length === 4).map((q) => q.map((n) => N(n))), t: T(x.t), nota: T(x.nota), tema: id_(x.tema), creado: N(x.creado) };
    case 'resumenes': return { ...b, titulo: T(x.titulo, 300), html: limpiar(T(x.html, 5e6)), mats: (Array.isArray(x.mats) ? x.mats : []).map(id_).filter(Boolean), doc: id_(x.doc), tema: id_(x.tema), creado: N(x.creado) };
    case 'temas': return { ...b, conc: en(x.conc, 0, 2, 1), nombre: T(x.nombre, 300), av: [0, 25, 50, 75, 100].includes(x.av) ? x.av : 0, orden: N(x.orden) };
    case 'tarjetas': return { ...b, preg: T(x.preg), resp: T(x.resp), tema: id_(x.tema), doc: id_(x.doc), pag: en(x.pag, 0, 1e5, 0), vence: FE(x.vence) || hoy(), int: N(x.int), fac: N(x.fac, 2.5), reps: N(x.reps) };
    case 'ajustes': { const k = { examen: FE, titulo: FE, concurso: (v) => en(v, 0, 2, 1), pide: (v) => [0, 1, 2].map((i) => v?.[i] == null ? null : N(v[i])), copia: N, modo: (v) => en(v, 0, 2, 2), vistos: (v) => (Array.isArray(v) ? v : []).slice(-400).map((q) => T(q, 200)), meta: (v) => (Array.isArray(v) ? v : []).filter((q) => FE(q?.desde)).map((q) => ({ desde: q.desde, min: en(q.min, 5, 600, 30) })), semana: (v) => [0, 1, 2, 3, 4, 5, 6].map((i) => T(v?.[i], 200)), ancho: (v) => en(v, 24, 68, 50), planc: PLN, auto: (v) => (Array.isArray(v) ? v : []).filter((q) => dr(q?.g)).slice(0, 50).map((q) => ({ g: q.g, ti: (Array.isArray(q.ti) ? q.ti : []).filter((t) => TIPOS.includes(t)), ya: (Array.isArray(q.ya) ? q.ya : []).map(id_).filter(Boolean).slice(0, 5000), con: (Array.isArray(q.con) ? q.con : []).slice(0, 200).map((c) => T(c, 200)) })), notas: (v) => en(v, 0, 3, 1), favn: (v) => (Array.isArray(v) ? v : []).map(id_).filter(Boolean).slice(0, 3000), cols: (v) => nombresCol(v), ord: (v) => /^[a-z]{0,8}\|-?1$/.test(v) ? v : '|1', vista: (v) => ['grande', 'lista', 'detalle'].includes(v) ? v : 'grande', letn: (v) => en(v, 14, 26, 18), fsf: FE, chatv: (v) => (Array.isArray(v) ? v : []).filter((q) => dr(q?.g) && N(q.f)).slice(0, 100).map((q) => ({ g: q.g, f: N(q.f) })), gmar: (v) => (Array.isArray(v) ? v : []).filter((q) => /^[\w-]{10,120}\|[0-9a-f]{64}$/.test(q)).slice(0, 2000), grupos: (v) => (Array.isArray(v) ? v : []).filter((q) => dr(q?.f)).slice(0, 100).map((q) => ({ f: q.f, n: T(q.n, 120), mio: q.mio ? 1 : 0 })) }[id]; return k ? { ...b, v: k(x.v) } : null; }
    case 'compartidos': return { ...b, titulo: T(x.titulo, 300), con: (Array.isArray(x.con) ? x.con : []).map((c) => T(c, 200)), que: T(x.que, 600), file: dr(x.file), fecha: N(x.fecha) };
    case 'texto': return { ...b, doc: id_(x.doc), p: en(x.p, 1, 1e5, 1), r: N(x.r, 1.414), ocr: x.ocr ? 1 : undefined, pal: (Array.isArray(x.pal) ? x.pal : []).map((w) => ({ t: T(w?.t, 400), x: N(w?.x), y: N(w?.y), w: N(w?.w), h: N(w?.h), ...(w?.g ? { g: 1 } : {}) })) };
    case 'lecturas': return FE(x.fecha) ? { ...b, fecha: x.fecha, min: en(x.min, 0, 1440, 0), tema: T(x.tema, 1000), doc: id_(x.doc), pag: en(x.pag, 0, 1e5, 0), pags: en(x.pags, 0, 1e5, 0), auto: x.auto ? 1 : 0 } : null;
    case 'tareas': return { ...b, titulo: T(x.titulo, 300), vence: FE(x.vence), nota: T(x.nota, 5000), hecha: FE(x.hecha) };
    case 'materias': return { ...b, carr: T(x.carr, 200), clave: /^[a-z]{0,6}$/.test(x.clave) ? x.clave : '', tipo: x.tipo === 'u' ? 'u' : 'p', modal: T(x.modal, 200), anio: en(x.anio, 0, 9, 1), nombre: T(x.nombre, 300), horas: en(x.horas, 0, 2000, 0), est: ['', 'cursando', 'rendir', 'aprobada'].includes(x.est) ? x.est : '', nota: T(x.nota, 20), desde: FE(x.desde), hasta: FE(x.hasta), examen: FE(x.examen), hora: /^\d\d:\d\d$/.test(x.hora) ? x.hora : '', recu: FE(x.recu), fap: FE(x.fap), prox: N(x.prox), plan: PLN(x.plan), prog: (Array.isArray(x.prog) ? x.prog : []).slice(0, 300).filter((q) => id_(q?.id)).map((q) => ({ id: q.id, t: T(q.t, 600), n: q.n ? 1 : 0, doc: id_(q.doc), a: en(q.a, 0, 1e5, 0), b: en(q.b, 0, 1e5, 0), ok: q.ok ? 1 : 0, ...(q.sug ? { sug: 1 } : {}) })), obs: T(x.obs, 3000), orden: N(x.orden) };
    case 'borrados': return b;
  } return null;
}
