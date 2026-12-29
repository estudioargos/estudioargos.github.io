// De dónde sale cada idea: vínculo de cada párrafo con la página, notas sobre el libro y «Qué saqué de acá».
// En los resúmenes, cada bloque puede llevar: data-t (t textual, x textual modificado, m propia, c Claude, o de otra persona),
// data-o / data-op (libro y página que estaban abiertos) y data-a / data-b (palabras exactas de esa página).
import * as D from './datos.js';
const { esc, norma } = D;
let C; export const montar = (x) => { C = x; };
export const TIP = { t: 'Textual', x: 'Textual, modificado', m: 'Idea mía', c: 'De Claude', o: 'De otra persona' };
const BL = 'p,h2,h3,li', modo = () => C.S.aj.notas ?? 1, limpia = (t) => norma(t).replace(/[^a-z0-9ñ]/g, '');

/* ---------- mientras escribe ---------- */
const nuevos = new WeakSet(); let vacioEd = false;
const bloque = (n, ed) => { const e = n?.nodeType === 1 ? n : n?.parentElement, b = e?.closest(BL); return b && ed.contains(b) && b !== ed ? b : null; };
export const actual = (ed) => { const s = getSelection(); return s.rangeCount && ed.contains(s.anchorNode) ? bloque(s.anchorNode, ed) : null; };
const vacio = (b) => !b.textContent.replace(/\u200b/g, '').trim() && !b.querySelector('.ci');
const desnuda = (b) => { for (const k of ['t', 'o', 'op', 'a', 'b']) delete b.dataset[k]; nuevos.add(b); };
export function pon(b) { // vincula el párrafo con lo que está abierto
  const L = C.LEC; b.dataset.t = 'm'; if (!L.d || !L.o) return; const s = L.sel && !L.sel.zona ? L.sel : null; b.dataset.o = L.d.id; b.dataset.op = s ? s.p : L.fija || L.pag; if (s) { b.dataset.a = s.a; b.dataset.b = s.b; }
}
export function antes(ed) { const b = actual(ed); if (b) { if (vacio(b)) desnuda(b); else if (b.dataset.t === 't') b._t = b.textContent; } else vacioEd = !ed.textContent.trim(); }
export function escribe(ed, tipo) {
  let b = actual(ed); if (!b && vacioEd && ed.textContent.trim()) { document.execCommand('formatBlock', false, 'p'); b = actual(ed); if (b) nuevos.add(b); } vacioEd = false; if (!b) return;
  if (tipo === 'insertParagraph') { for (const x of [b, b.previousElementSibling]) if (x?.matches?.(BL) && vacio(x)) desnuda(x); return; }
  if (nuevos.has(b)) { if (!vacio(b)) { nuevos.delete(b); if (!b.dataset.t) pon(b); } } else if (b.dataset.t === 't' && b._t !== undefined && b._t !== b.textContent) b.dataset.t = 'x';
}
/** Página donde la persona se detuvo: pasar de largo no cuenta. */
export function detenida() { const L = C.LEC; clearTimeout(L.tf); L.fija ??= L.pag; L.tf = setTimeout(() => { if (L.d) L.fija = L.pag; }, 4000); }
/** Etiqueta chica al costado del párrafo y ventana para corregirla. */
export function etiqueta(ed, cambio) {
  const z = ed.parentElement, e = document.createElement('button'); e.id = 'pgo'; e.type = 'button'; e.hidden = true; z.append(e); let b = null, t;
  const txt = (x) => [x.dataset.o && C.nom('docs', x.dataset.o) && C.lugar(x.dataset.o, +x.dataset.op), TIP[x.dataset.t]].filter(Boolean).join(' · '), va = (x) => { if (x && !x.dataset.t && !x.dataset.o) x = null; b = x; e.hidden = !x; if (!x) return; e.textContent = txt(x) || 'Origen'; e.style.top = x.offsetTop - 15 + 'px'; };
  ed.addEventListener('pointermove', (m) => { if (m.pointerType === 'mouse') va(bloque(m.target, ed)); }); ed.addEventListener('pointerup', () => { clearTimeout(t); t = setTimeout(() => va(actual(ed)), 30); }); z.addEventListener('pointerleave', () => { e.hidden = true; }); ed.addEventListener('input', () => va(actual(ed)));
  e.onclick = async () => { const x = b; if (!x) return; const d = x.dataset, li = C.nom('docs', d.o) || C.LEC.d || C.nom('docs', x.querySelector('.ci')?.dataset.doc); e.hidden = true;
    const r = await C.ventana(`<h2>Origen de este párrafo</h2><p class="s">${esc(x.textContent.slice(0, 160))}</p><label>Qué es<select name="t"><option value="">Sin indicar</option>${Object.entries(TIP).map(([k, n]) => `<option value="${k}" ${k === d.t ? 'selected' : ''}>${n}</option>`).join('')}</select></label>${li ? `<label>Página de «${esc(li.nombre)}» que estaba leyendo<input type="number" name="p" min="1" max="${li.paginas}" value="${d.o ? d.op : ''}" placeholder="Sin vincular"></label><label class="r"><input type="checkbox" name="cita">Agregar como cita: sale al pie en el Word</label>` : ''}`, { extra: d.o ? '<button class="btn" value="borra" formnovalidate style="margin-right:auto">Ir a la página</button>' : '' });
    if (C.dlg.returnValue === 'borra') return C.irCita(d.o, +d.op, d.a, d.b); if (!r) return; if (r.t) d.t = r.t; else delete d.t; if (li) { const p = Math.min(li.paginas, Math.max(0, +r.p || 0)); if (p !== +d.op) { delete d.a; delete d.b; } if (p) { d.o = li.id; d.op = p; if (r.cita) { x.insertAdjacentHTML('beforeend', ` ${C.htmlCita(li.id, p, d.a, d.b)}`); } } else { delete d.o; delete d.op; } } cambio(); };
}
/** La respuesta de Claude: queda marcada como tal, y sus citas «(Libro, p. 3)» pasan a ser enlaces. */
export function deClaude(html) {
  const d = new DOMParser().parseFromString(html, 'text/html'), l = [...C.S.docs].sort((a, b) => b.nombre.length - a.nombre.length); d.querySelectorAll(BL).forEach((b) => { b.dataset.t = 'c'; let h = b.innerHTML; for (const x of l) { const n = esc(x.nombre).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); h = h.replace(new RegExp(`[(\\[]\\s*(?:<[bi]>)?${n}(?:</[bi]>)?,?\\s*(?:p[áa]g(?:ina)?s?|pp?)\\.?\\s*(\\d{1,5})(?:\\s*(?:-|a|y)\\s*\\d+)?\\s*[)\\]]`, 'gi'), (_, p) => +p >= 1 && +p <= x.paginas ? C.htmlCita(x.id, +p) : _); } b.innerHTML = h; }); return d.body.innerHTML;
}

/* ---------- qué hay escrito sobre cada página ---------- */
/** Ubica un texto entre las palabras de una página. */
export function ubica(pal, t) {
  const W = pal.map((w) => limpia(w.t)), K = (t || '').split(/\s+/).map(limpia).filter(Boolean); if (!K.length || !W.length) return null; const n = Math.min(4, K.length);
  for (let s = 0; s <= Math.min(6, K.length - n); s++) for (let i = 0; i + n <= W.length; i++) { let k = 0; while (k < n && W[i + k] === K[s + k]) k++; if (k === n && (n > 1 || K[0].length > 4)) return { a: i, b: Math.min(W.length - 1, i + K.length - 1 - s) }; } return null;
}
export const sinCita = (b) => { const c = b.cloneNode(true); c.querySelectorAll('.ci').forEach((x) => x.remove()); if (b.matches('li')) c.querySelectorAll('ul,ol').forEach((x) => x.remove()); return c.textContent.replace(/\s+/g, ' ').trim(); };
export function items(id, todo) {
  const o = [], S = C.S; for (const m of [...S.marcas, ...C.marcasDe(C.nom('docs', id))]) if (m.doc === id && (todo || m.nota.trim())) o.push({ p: m.p, y: m.r[0]?.[1] || 0, tx: todo ? m.t || 'Recuadro' : m.nota, nota: todo ? m.nota : '', k: todo ? C.COL[m.color] : 'Comentario', c: m.color, tipo: 'm', id: m.id, de: m.de });
  for (const r of S.resumenes) { if (!r.html.includes(id)) continue; const d = new DOMParser().parseFromString(r.html, 'text/html'); d.querySelectorAll(BL).forEach((b, n) => { const ci = [...b.querySelectorAll('.ci')].filter((x) => x.dataset.doc === id && x.closest(BL) === b), tx = sinCita(b), w = { tx, k: `En «${r.titulo || 'Sin título'}»`, tipo: 'r', id: r.id, n, t: b.dataset.t, de: r.de }; if (!tx) return;
    if (ci.length) ci.forEach((x) => o.push({ ...w, p: +x.dataset.p, a: x.dataset.a, b: x.dataset.b, q: tx.replace(/^(Regla|Excepción|Plazo|Jurisprudencia|Duda):\s*/, '') })); else if (b.dataset.o === id) o.push({ ...w, p: +b.dataset.op, a: b.dataset.a, b: b.dataset.b, solo: 1 }); }); }
  for (const t of S.tarjetas) if (t.doc === id && t.pag) o.push({ p: t.pag, q: t.resp, tx: t.preg, k: 'Tarjeta', tipo: 't', id: t.id, de: t.de }); return o;
}
let cache = null, reloj;
const mapa = () => { if (cache) return cache; cache = new Map(); const de = modo() === 3; for (const x of items(C.LEC.d.id)) { if (x.de && !de) continue; if (!cache.has(x.p)) cache.set(x.p, []); cache.get(x.p).push(x); } return cache; };
function grupos(p) {
  const pal = C.LEC.o.pal(p), l = (mapa().get(p) || []).map((x) => { if (x.tipo === 'm') return x; const u = x.a !== undefined && pal[+x.a] ? { a: +x.a, b: Math.min(+x.b, pal.length - 1) } : x.q ? ubica(pal, x.q) : null; return { ...x, u, y: u ? pal[u.a].y : 0 }; }).sort((a, b) => a.y - b.y), g = []; for (const x of l) { const u = g.at(-1); if (u && x.y - u.y < .04) u.l.push(x); else g.push({ y: x.y, l: [x] }); } return g;
}
const amplio = () => C.$('#vis').clientWidth > 620; export const lado = () => modo() > 1 && amplio() ? 250 : 0;
const ficha = (l, p, g) => l.map((x, k) => `<button class="nit" data-nit="${p}|${g}|${k}"><small>${esc(x.k)}${x.t && x.t !== 'm' ? ` · ${TIP[x.t].toLowerCase()}` : ''}${x.solo && x.a === undefined ? ' · leyendo esta página' : ''}${x.de ? ` · ${esc(x.de)}` : ''}</small>${esc(x.tx.length > 190 ? x.tx.slice(0, 188) + '…' : x.tx)}</button>`).join('');
export function pagina(p) {
  const h = C.$(`.hoja[data-p="${p}"]`); if (!h || !C.LEC.o) return; C.$$('.nse,.nca,.nlat', h).forEach((x) => x.remove()); const m = modo(); if (!m) return; const g = grupos(p); if (!g.length) return;
  if (!lado()) { g.forEach((x, k) => h.insertAdjacentHTML('beforeend', `<button class="nse" data-g="${k}" style="top:calc(${Math.min(97, x.y * 100)}% - 4px)" aria-expanded="false" aria-label="${C.sg(x.l.length, 'nota', 'notas')} en este lugar">${x.l.length}</button>`)); return; }
  let y = 0; g.forEach((x, k) => { h.insertAdjacentHTML('beforeend', `<div class="nlat">${ficha(x.l, p, k)}</div>`); const e = h.lastElementChild, q = Math.max(y, x.y * h.offsetHeight); e.style.top = q + 'px'; y = q + e.offsetHeight + 8; });
}
export const repinta = () => { cache = null; clearTimeout(reloj); reloj = setTimeout(() => { if (C.LEC.o && C.$('#vis')) { C.$('#vis').classList.toggle('nab', !!lado()); [...C.LEC.vis.keys()].forEach(pagina); } }, 120); };
export function selector() { const o = C.marcasDe(C.LEC.d).length || C.gruposDe(C.LEC.d).length || C.S.marcas.some((m) => m.de && m.doc === C.LEC.d.id) || C.S.resumenes.some((r) => r.de && r.html.includes(C.LEC.d.id)); return `<select id="nmo" aria-label="Notas en la página" title="Notas en la página (tecla N)">${['Sin notas', 'Notas: señales', 'Notas abiertas', ...(o ? ['Abiertas, con las de otros'] : [])].map((t, k) => `<option value="${k}" ${k === modo() ? 'selected' : ''}>${t}</option>`).join('')}</select>`; }
export async function cambiaModo(v) { const n = C.$('#nmo')?.options.length || 3; v ??= (modo() + 1) % n; await C.ajuste('notas', +v); const s = C.$('#nmo'); if (s) s.value = v; cache = null; C.$('#vis')?.classList.toggle('nab', !!lado()); C.medir(); repinta(); }
const senala = (x) => { if (x.u) { const v = C.LEC.enc; C.LEC.enc = [{ p: x.p, ...x.u }]; v.forEach((e) => C.capa(e.p)); C.capa(x.p); } };
/** Toques sobre las señales y las notas. Devuelve true si era para acá. */
export function toque(e) {
  const s = e.target.closest('.nse'), n = e.target.closest('.nit'); if (!s && !n) { if (!e.target.closest('.nca')) cierra(); return false; } const h = e.target.closest('.hoja'), p = +h.dataset.p;
  if (s) { const ab = s.getAttribute('aria-expanded') === 'true'; cierra(); if (ab) return true; const g = grupos(p)[+s.dataset.g]; if (!g) return true; s.setAttribute('aria-expanded', 'true'); h.insertAdjacentHTML('beforeend', `<div class="nca">${ficha(g.l, p, s.dataset.g)}</div>`); const c = h.lastElementChild; c.style.top = Math.max(4, Math.min(h.offsetHeight - c.offsetHeight - 4, g.y * h.offsetHeight - 4)) + 'px'; const x = g.l.find((q) => q.u); if (x) senala(x); return true; }
  const [, g, k] = n.dataset.nit.split('|').map(Number), x = grupos(p)[g]?.l[k]; if (x) { senala(x); abre(x).catch(C.falla); } return true;
}
const cierra = () => { C.$$('.nca').forEach((x) => x.remove()); C.$$('.nse[aria-expanded=true]').forEach((x) => x.setAttribute('aria-expanded', 'false')); };
async function abre(x) { const L = C.LEC; if (x.tipo === 't') return C.tarjeta(C.nom('tarjetas', x.id)); if (x.tipo === 'm') { L.tab = 'marcas'; L.filtro = 0; C.activa(x.id, true); if (C.angosto.matches) C.verPan(true); return; }
  const r = C.nom('resumenes', x.id); if (!r) return; await C.guardaRes(); if (r.doc === L.d?.id) { L.tab = 'resumen'; L.res = r.id; C.panel(); if (C.angosto.matches) C.verPan(true); } else { L.muestra = [r.id, x.n]; location.hash = 'resumen/' + r.id; return; } muestra(x.n); }
export function muestra(n) { const b = C.$$(`#ed ${BL.split(',').join(',#ed ')}`)[n]; if (!b) return; b.scrollIntoView({ block: 'center' }); b.classList.add('luz'); setTimeout(() => b.classList.remove('luz'), 2200); }

/* ---------- qué saqué de acá ---------- */
export const hay = (id) => C.S.marcas.some((m) => m.doc === id) || C.S.tarjetas.some((t) => t.doc === id && t.pag) || C.S.resumenes.some((r) => r.html.includes(id));
export function verOrigen(id) {
  const d = C.nom('docs', id); if (!d) { location.hash = 'biblioteca'; return; } const l = items(id, true).sort((a, b) => a.p - b.p || (a.y || 0) - (b.y || 0)), pg = [...new Set(l.map((x) => x.p))], n = (t) => l.filter((x) => x.tipo === t).length;
  C.main.innerHTML = C.cab('Qué saqué de acá', `<a class="btn p" style="text-decoration:none" href="#leer/${id}">Abrir el libro</a>`) + `<div class="pg"><div class="an" style="max-width:900px"><h1 style="font-size:24px">${esc(d.nombre)}</h1><p class="s" style="margin:6px 0 18px">${l.length ? `${C.sg(n('m'), 'marca', 'marcas')} · ${C.sg(n('r'), 'párrafo en resúmenes', 'párrafos en resúmenes')} · ${C.sg(n('t'), 'tarjeta', 'tarjetas')} · ${C.sg(pg.length, 'página', 'páginas')}` : 'Todavía no sacó nada de este libro.'}</p>${l.length ? `<div class="blk" style="padding:4px 20px">${pg.map((p) => `<div class="row" style="align-items:flex-start"><a class="nw" style="width:64px;flex:none" href="#leer/${id}/${p}">p. ${p}</a><div style="flex:1;min-width:0" class="g">${l.filter((x) => x.p === p).map((x) => `<div><small>${x.tipo === 'm' ? `<i class="dot d${x.c}" style="display:inline-block"></i> ${x.k}` : x.tipo === 'r' ? `<a href="#resumen/${x.id}">${esc(x.k)}</a>${x.solo ? ' · escrito mientras leía esta página' : ''}${x.t ? ` · ${TIP[x.t].toLowerCase()}` : ''}` : 'Tarjeta'}${x.de ? ` · de ${esc(x.de)}` : ''}</small><p style="overflow-wrap:anywhere">${esc(x.tx.slice(0, 600))}</p>${x.nota ? `<p class="nota">${esc(x.nota)}</p>` : ''}</div>`).join('')}</div></div>`).join('')}</div>` : ''}</div></div>`;
}

/* ---------- temario propuesto ---------- */
const PG = 'parte general|acci[oó]n finalista|nuevo sistema|teor[ií]a del delito', PE = 'parte especial|comentarios al c[oó]digo penal|delitos? (contra|en particular)', LI = 'litigaci[oó]n|juicio oral|interrogatorio|contraexamen|alegato', GA = 'garant[ií]|garantismo|derecho y raz[oó]n|derechos humanos', DI = 'digital|inform[aá]tic|cibercrimen|evidencia|transnacional', PR = 'procesal|procedimiento|proceso penal|12\\.?734', MP = '13\\.?013|13\\.?695|13\\.?807|org[aá]nica|ministerio p[uú]blico|constituci[oó]n (de|provincial)';
export const TEMAS = [
  ['El MPA y la Constitución provincial de 2025', MP], ['Garantías constitucionales y estándares internacionales', GA], ['Ley penal: validez temporal y espacial', PG], ['Acción y tipicidad dolosa y culposa', PG], ['Antijuridicidad y causas de justificación', PG], ['Culpabilidad, error e imputabilidad', PG], ['Tentativa, autoría y participación', PG], ['Concursos de delitos y penas', PG],
  ['Delitos contra las personas y violencia de género', PE], ['Delitos contra la integridad sexual', PE], ['Delitos contra la propiedad', PE], ['Armas, asociación ilícita y seguridad pública', PE], ['Delitos contra la administración pública', PE], ['Lavado de activos y criminalidad económica', 'lavado|compliance|econ[oó]mic|corrupci'], ['Microtráfico: leyes 23.737, 26.052 y 14.239', 'microtr|narcomenud|estupefac|14\\.?239|23\\.?737'],
  ['Inicio de la investigación, detención y requisa', PR], ['Allanamientos, celulares y evidencia digital', `${PR}|${DI}`], ['Audiencia imputativa y medidas cautelares', `${PR}|prisi[oó]n preventiva`], ['Criterios de oportunidad, probation y abreviado', PR], ['Acusación y audiencia preliminar', `${PR}|litigaci[oó]n`], ['Teoría del caso y litigación en juicio', LI], ['Prueba: admisión, exclusión y valoración', `prueba|${LI}`], ['Juicio por jurados: ley 14.253', 'jurado|14\\.?253'], ['Recursos y revisión', `${PR}|recurso`], ['Víctimas: derechos y participación', 'v[ií]ctima'], ['Entrevista: plan de gestión y persecución penal', `persecuci[oó]n penal|pol[ií]tica criminal|plan de gesti[oó]n|${MP}`]];
export async function proponeTemas() {
  const S = C.S, c = S.aj.concurso ?? 1, ya = new Set(S.temas.filter((t) => t.conc === c).map((t) => norma(t.nombre))), l = TEMAS.map(([n, r]) => { const x = new RegExp(r, 'i'); return { n, ds: S.docs.filter((d) => x.test(d.nombre) || x.test(d.obra || '')) }; });
  const r = await C.ventana(`<h2>Temario propuesto para ${C.CONC[c]}</h2><p class="s">No es un temario oficial: ordena lo que suele hacer falta para resolver un caso. Destilde lo que no entre y complételo con el llamado.</p><div class="lm" style="max-height:52vh">${l.map((t, k) => `<label class="r"><input type="checkbox" name="t${k}" ${ya.has(norma(t.n)) ? 'disabled' : 'checked'}><span style="flex:1">${esc(t.n)}<br><small>${ya.has(norma(t.n)) ? 'Ya está' : t.ds.length ? t.ds.length > 3 ? `${t.ds.length} libros de su biblioteca` : t.ds.map((d) => esc(d.nombre)).join(' · ') : 'Sin libros todavía'}</small></span></label>`).join('')}</div><label class="r"><input type="checkbox" name="v" checked>Vincular mis libros con estos temas</label>`, { ok: 'Cargar el temario', grande: true }); if (!r) return;
  let n = 0; const ce = new Map(); for (const [k, t] of l.entries()) { if (!r['t' + k]) continue; const x = { id: D.nuevoId(), conc: c, nombre: t.n, av: 0, orden: Date.now() + k }; await C.pon('temas', x); n++; if (r.v) t.ds.forEach((d) => ce.set(d, [...(ce.get(d) || []), x.id])); } for (const [d, q] of ce) await C.pon('docs', Object.assign(d, { temas: [...new Set([...d.temas, ...q])] })); C.ir(); C.aviso(`${C.sg(n, 'tema cargado', 'temas cargados')}${ce.size ? ` y ${C.sg(ce.size, 'libro vinculado', 'libros vinculados')}` : ''}`);
}

/* ---------- formato sin perder el origen ni el cursor ---------- */
/** Aplica un formato de bloque. Chrome deja las listas dentro de un párrafo y mueve el cursor al principio: se corrige. */
export function formato(ed, f) {
  const b0 = actual(ed), ds = { ...b0?.dataset }, tx = b0?.textContent, s = getSelection(); let n = -1; if (b0 && s.isCollapsed) { const r = document.createRange(); r.selectNodeContents(b0); r.setEnd(s.focusNode, s.focusOffset); n = r.toString().length; }
  if (/^(h2|h3|p)$/.test(f)) document.execCommand('formatBlock', false, f); else document.execCommand(f);
  if (!/List$/.test(f) && !/^(h2|h3|p)$/.test(f)) return false; let mov = false; for (const l of [...ed.querySelectorAll('p>ul,p>ol,h2>ul,h2>ol,h3>ul,h3>ol')]) { const p = l.parentElement; if (!p.matches('p,h2,h3')) continue; p.replaceWith(...p.childNodes); mov = true; }
  let nb = actual(ed); if (n >= 0 && (mov || nb?.textContent === tx || !nb)) { nb = [...ed.querySelectorAll(BL)].find((x) => x.textContent === tx && (x === nb || !nb || mov)) || nb; if (nb) { const w = document.createTreeWalker(nb, 4); let t, k = n, ok = false; while ((t = w.nextNode())) { if (k <= t.length) { s.collapse(t, k); ok = true; break; } k -= t.length; } if (!ok) { s.selectAllChildren(nb); s.collapseToEnd(); } } }
  if (nb && ds.t && !nb.dataset.t) Object.assign(nb.dataset, ds); return true;
}
