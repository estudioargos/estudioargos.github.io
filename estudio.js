// Plan hasta el examen, programa de la materia y resumen unificado.
import * as D from './datos.js';
import * as NU from './nube.js';
const { esc, hoy, norma, nuevoId } = D;
let C; export const montar = (x) => { C = x; };
const DS = ['D', 'L', 'M', 'X', 'J', 'V', 'S'], DN = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const dow = (f) => new Date(f + 'T12:00').getDay(), corta = (f) => new Date(f + 'T12:00').toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' });

/* ---------- páginas leídas: tramos [desde, hasta] ---------- */
export const leida = (d, p) => (d.leidas || []).some(([a, b]) => p >= a && p <= b);
export function sumaLeidas(d, a, b) { const l = [...(d.leidas || []), [a, b]].sort((x, y) => x[0] - y[0]), o = []; for (const [x, y] of l) { const u = o.at(-1); if (u && x <= u[1] + 1) u[1] = Math.max(u[1], y); else o.push([x, y]); } d.leidas = o; }
const quitaDesde = (d, p) => { d.leidas = (d.leidas || []).filter(([a]) => a <= p).map(([a, b]) => [a, Math.min(b, p)]); };

/* ---------- plan ---------- */
/** Una materia, o el concurso elegido (id «concurso»), con lo que el plan necesita. */
export function sujeto(id) {
  const { S } = C; if (id === 'concurso') { const c = S.aj.concurso ?? 1, ts = new Set(S.temas.filter((t) => t.conc === c).map((t) => t.id)); return { id, nombre: C.CONC[c], examen: S.aj.examen >= hoy() ? S.aj.examen : '', plan: S.aj.planc, prog: [], docs: S.docs.filter((d) => d.temas.some((t) => ts.has(t))), guarda: (p) => C.ajuste('planc', p), href: '#temario' }; }
  const m = C.nom('materias', id); if (!m) return null;
  return { id, nombre: m.nombre, examen: [m.examen, m.recu].filter((x) => x && x >= hoy()).sort()[0] || '', plan: m.plan, prog: m.prog || [], docs: S.docs.filter((d) => (d.mats || []).includes(id)), guarda: (p) => C.pon('materias', { ...C.nom('materias', id), plan: p }), href: `#materia/${id}` };
}
const ordDoc = (a, b) => (a.obra || a.nombre).localeCompare(b.obra || b.nombre, 'es', { numeric: true }) || (a.tomo || 0) - (b.tomo || 0);
function tramos(s) {
  const pr = s.prog.filter((x) => x.doc && x.a && !x.ok && s.docs.some((d) => d.id === x.doc)); if (pr.length) return pr.map((x) => ({ d: C.nom('docs', x.doc), a: x.a, b: Math.min(x.b || x.a, C.nom('docs', x.doc).paginas) }));
  if (s.prog.some((x) => x.doc && x.a)) return []; const ex = s.plan?.ex || {}; return [...s.docs].sort(ordDoc).filter((d) => ex[d.id] !== 0).map((d) => ({ d, a: ex[d.id]?.[0] || 1, b: Math.min(ex[d.id]?.[1] || d.paginas, d.paginas) }));
}
/** Lista de páginas pendientes, en orden y sin repetir. */
function faltan(s) { const v = new Set(), o = []; let t = 0; for (const { d, a, b } of tramos(s)) for (let p = a; p <= b; p++) { const k = d.id + p; if (v.has(k)) continue; v.add(k); t++; if (!leida(d, p)) o.push([d, p]); } return { o, t }; }
const enTramos = (l) => { const o = []; for (const [d, p] of l) { const u = o.at(-1); if (u && u.d === d && p === u.b + 1) u.b = p; else o.push({ d, a: p, b: p }); } return o; };
const tramoTxt = ({ d, a, b }, link) => { const t = `${esc(d.obra && d.tomo ? `${d.obra}, tomo ${d.tomo}` : d.nombre)}, ${a === b ? `p. ${a}` : `pp. ${a} a ${b}`}`; return link ? `<a href="#leer/${d.id}/${a}">${t}</a>` : t; };
export function calcula(s) {
  const pl = s.plan, { o, t } = faltan(s), fin = s.examen ? C.mas(s.examen, -1 - (pl.rep || 0)) : '', dias = []; for (let f = hoy(); fin && f <= fin && dias.length < 800; f = C.mas(f, 1)) if (pl.dias.includes(dow(f))) dias.push(f);
  let ini = pl.dia === hoy() && pl.resto >= o.length ? pl.resto : o.length; const n = dias.length, cuota = n ? Math.ceil(ini / n) : 0, toca = dias[0] === hoy(), hecho = ini - o.length, hoyF = toca ? Math.max(0, cuota - hecho) : 0;
  const cal = []; let i = 0; dias.forEach((f, k) => { const c = f === hoy() ? hoyF : Math.ceil((o.length - i) / (n - k)); if (c > 0) cal.push({ f, l: enTramos(o.slice(i, i + c)), c }); i += c; });
  return { o, t, n, cuota, toca, hecho, hoyF, cal, ini, fin };
}
const ritmo = () => { const l = C.S.lecturas.filter((x) => x.auto && x.pags > 1), p = l.reduce((n, x) => n + x.pags, 0); return p > 25 ? Math.min(12, l.reduce((n, x) => n + x.min, 0) / p) : 0; };
const minutos = (p) => { const r = ritmo(); return r && p ? `, unos ${C.horas(Math.max(5, Math.round(p * r / 5) * 5))}` : ''; };
function fijaDia(s, c) { if (s.plan.dia === hoy() && s.plan.resto === c.ini) return; s.guarda({ ...s.plan, dia: hoy(), resto: c.ini }).catch(() => {}); }
/** Renglón para Inicio y Plan. */
export function filaHoy(id) {
  const s = sujeto(id); if (!s?.plan || !s.examen) return ''; const c = calcula(s); fijaDia(s, c); const t = c.cal[0]?.f === hoy() ? c.cal[0].l : [];
  return `<div class="row"><i class="dot ${!c.o.length || (c.toca && !c.hoyF) ? 'd4' : 'd2'}"></i><span style="flex:1"><small>${esc(s.nombre)}</small><br>${!c.o.length ? 'Terminó de leer todo: toca repasar' : !c.n ? 'Ya son los días de repaso' : !c.toca ? 'Hoy no hay lectura prevista' : !c.hoyF ? `<b>Lo de hoy está hecho</b> (${c.hecho} págs.)` : t.map((x) => tramoTxt(x, 1)).join('<br>')}</span></div>`;
}
export const conPlan = () => C.modo() === 2 ? (C.S.aj.planc ? ['concurso'] : []) : C.S.materias.filter((m) => m.plan && m.est !== 'aprobada' && (m.tipo || 'p') === C.letra()).sort((a, b) => (a.prox || 99) - (b.prox || 99)).map((m) => m.id);
export function cajaHoy() { const h = conPlan().map(filaHoy).join(''); return h ? `<div class="blk"><h3>Para leer hoy</h3>${h}</div>` : ''; }
export function cajaPlan(id) {
  const s = sujeto(id); if (!s) return ''; const cabe = (x) => `<div class="blk"><div class="f"><h3>Plan hasta el examen</h3>${s.plan ? `<button class="lk sep" data-a="armaplan" data-id="${id}">Cambiar</button>` : ''}</div>${x}</div>`;
  if (!s.plan) return cabe(`<p class="s" style="margin:8px 0 12px">Reparte las páginas entre los días que quedan. Si se atrasa o se adelanta, lo vuelve a calcular solo.</p><button class="btn" data-a="armaplan" data-id="${id}">Armar el plan</button>`);
  if (!s.examen) return cabe('<p class="s" style="margin-top:8px">Ponga la fecha del examen para calcularlo.</p>'); if (!s.docs.length) return cabe('<p class="s" style="margin-top:8px">Vincule los libros que tiene que leer.</p>');
  const c = calcula(s); fijaDia(s, c); const le = c.t - c.o.length, h = c.cal[0]?.f === hoy() ? c.cal[0] : null;
  return cabe(`<div class="f" style="margin:10px 0 4px"><b class="nw">${le} de ${c.t} págs.</b><div class="bar" style="flex:1"><i style="width:${c.t ? le / c.t * 100 : 0}%"></i></div></div><p class="s">Examen: ${D.fecha(s.examen)}${s.plan.rep ? `. Los últimos ${s.plan.rep} días, para repasar` : ''}</p>${!c.o.length ? '<p style="margin-top:10px"><b>Terminó de leer todo.</b> Toca repasar.</p>' : !c.n ? `<p style="margin-top:10px;color:var(--rojo)"><b>Quedan ${c.o.length} páginas y no hay días de lectura.</b> Cambie los días o deje afuera algún libro.</p>` : `<div class="hoyp"><small>Hoy</small>${!c.toca ? '<p>No hay lectura prevista.</p>' : h ? `<p><b>${C.sg(c.hoyF, 'página', 'páginas')}</b>${minutos(c.hoyF)}</p>${h.l.map((x) => `<p>${tramoTxt(x, 1)}</p>`).join('')}` : `<p><b>Lo de hoy está hecho.</b> Leyó ${C.sg(c.hecho, 'página', 'páginas')}.</p>`}</div>${c.cuota > 60 ? `<p style="color:var(--rojo);margin-top:8px">Son ${c.cuota} páginas por día. Es mucho: sume días o deje afuera lo que no entra.</p>` : ''}<details style="margin-top:10px"><summary>Próximos días</summary>${c.cal.filter((x) => x.f > hoy()).slice(0, 21).map((x) => `<div class="row"><small style="width:82px;flex:none">${corta(x.f)}</small><span>${x.l.map((y) => tramoTxt(y)).join('<br>')}</span></div>`).join('') || '<p class="s">No quedan más días.</p>'}</details>`}<details style="margin-top:8px"><summary>Lo leído en cada libro</summary>${s.docs.map((d) => `<div class="row"><span style="flex:1">${esc(d.nombre)}<br><small>${(d.leidas || []).reduce((n, [a, b]) => n + b - a + 1, 0)} de ${d.paginas} págs.</small></span><button class="btn" data-a="leihasta" data-id="${d.id}">Leí hasta…</button></div>`).join('')}<p class="s" style="margin-top:6px">Las páginas se anotan solas mientras lee aquí. Si leyó en papel, indíquelo.</p></details>`);
}
export async function armaPlan(id) {
  const s = sujeto(id), pl = s.plan || { dias: [1, 2, 3, 4, 5, 6], rep: 0, ex: {} }, conP = s.prog.some((x) => x.doc && x.a), q = s.examen ? Math.round((new Date(s.examen) - new Date(hoy())) / 864e5) : 0; if (!s.docs.length) return C.aviso(id === 'concurso' ? 'Primero vincule libros con los temas del temario.' : 'Primero vincule los libros de esta materia.', { mal: true });
  const r = await C.ventana(`<h2>Plan de ${esc(s.nombre)}</h2>${s.examen ? `<p>Examen: ${D.fecha(s.examen)}</p>` : '<label>Fecha del examen<input type="date" name="x" required></label>'}<div><b>Días de lectura</b><div class="f fw" style="margin-top:6px">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<label class="r dsem"><input type="checkbox" name="d${d}" ${pl.dias.includes(d) ? 'checked' : ''}>${DN[d]}</label>`).join('')}</div></div><label>Días antes del examen solo para repasar<input type="number" name="rep" min="0" max="60" value="${s.plan ? pl.rep : q > 20 ? 5 : q > 8 ? 2 : 0}"></label>${conP ? '<p class="s">Se leen las páginas de cada punto del programa, en ese orden. Para cambiarlas, abra el programa.</p>' : `<b>Qué hay que leer</b><div class="lm" style="max-height:36vh">${[...s.docs].sort(ordDoc).map((d, k) => `<div class="f fw"><label class="r" style="flex:1 1 220px"><input type="checkbox" name="s${k}" ${pl.ex?.[d.id] === 0 ? '' : 'checked'}>${esc(d.nombre)}</label><span class="f nw s">de la <input type="number" class="nn" name="a${k}" min="1" max="${d.paginas}" value="${pl.ex?.[d.id]?.[0] || 1}" aria-label="Desde la página"> a la <input type="number" class="nn" name="b${k}" min="1" max="${d.paginas}" value="${pl.ex?.[d.id]?.[1] || d.paginas}" aria-label="Hasta la página"></span></div>`).join('')}</div>`}`, { grande: true, ok: 'Guardar el plan', extra: s.plan ? '<button class="btn x" value="borra" formnovalidate style="margin-right:auto">Quitar el plan</button>' : '' });
  if (C.dlg.returnValue === 'borra') { await s.guarda(undefined); return C.ir(); } if (!r) return;
  const dias = [0, 1, 2, 3, 4, 5, 6].filter((d) => r['d' + d]); if (!dias.length) return C.aviso('Elija al menos un día de lectura.', { mal: true }); const ex = { ...pl.ex };
  if (!conP) [...s.docs].sort(ordDoc).forEach((d, k) => { const a = Math.max(1, +r['a' + k] || 1), b = Math.min(d.paginas, +r['b' + k] || d.paginas); if (!r['s' + k]) ex[d.id] = 0; else if (a > 1 || b < d.paginas) ex[d.id] = [Math.min(a, b), Math.max(a, b)]; else delete ex[d.id]; });
  if (r.x) { if (id === 'concurso') await C.ajuste('examen', r.x); else await C.pon('materias', { ...C.nom('materias', id), examen: r.x }); }
  await sujeto(id).guarda({ dias, rep: Math.min(60, +r.rep || 0), ex, dia: '', resto: 0 }); C.ir();
}
export async function leiHasta(id) {
  const d = C.nom('docs', id), r = await C.ventana(`<h2>${esc(d.nombre)}</h2><label>Leí hasta la página<input type="number" name="p" min="0" max="${d.paginas}" value="${(d.leidas || []).at(-1)?.[1] || d.ultima || 1}" required></label><p class="s">Se marcan como leídas todas las anteriores y como pendientes las que siguen.</p>`); if (!r) return;
  const p = Math.min(d.paginas, Math.max(0, +r.p || 0)); quitaDesde(d, p); if (p) sumaLeidas(d, 1, p); await C.pon('docs', d); C.ir();
}

/* ---------- programa ---------- */
const UNI = /^\s*(unidad|bolilla|m[oó]dulo|eje|cap[ií]tulo|parte|tema|bloque)\s*(tem[aá]tic[oa]\s*)?(n[°ºo.]*\s*)?[\divxlc]+\b/i, NUM = /^\s*(\d{1,2}([.)]\d{0,2})*[.)\-–]|[a-zñ]\)|[ivx]{1,5}[.)\-–]|[•·▪*\-–])\s*/i;
export function leerPrograma(txt) {
  const o = []; for (let l of txt.replace(/\r/g, '').split('\n').map((x) => x.replace(/\s+/g, ' ').trim())) {
    if (!l || /^(programa|contenidos?( m[ií]nimos)?|bibliograf[ií]a|temario)( anal[ií]tico| de la materia| de examen)?:?$/i.test(l)) continue; const u = UNI.test(l), n = NUM.test(l), a = o.at(-1);
    if (a && !u && !n && (/^[a-záéíóúñ(,;]/.test(l) || (a.u && !a.t.replace(UNI, '').replace(/[\s:.\-–]/g, '')))) { a.t = `${a.t.replace(/[\s:.\-–]+$/, '')}${a.u && !a.t.replace(UNI, '').replace(/[\s:.\-–]/g, '') ? ': ' : ' '}${l}`; continue; }
    if (!u) l = l.replace(NUM, (x) => /[•·▪*\-–]/.test(x) ? '' : x); if (l.length > 2) o.push({ t: l, u });
  } const hayU = o.some((x) => x.u); return o.slice(0, 300).map((x) => ({ id: nuevoId(), t: x.t.slice(0, 600), n: hayU && !x.u ? 1 : 0, doc: '', a: 0, b: 0, ok: 0 }));
}
const VAC = new Set('unidad bolilla modulo capitulo parte tema bloque concepto conceptos nocion nociones para como entre sobre segun desde hasta esta este estos estas otros otras distintos distintas general generales especial derecho introduccion definicion caracteres clases aspectos principales regimen'.split(' ')), raiz = (w) => w.slice(0, 7), palabras = (t) => [...new Set(norma(t).split(/[^a-z0-9ñ]+/).filter((w) => w.length > 3 && !VAC.has(w)).map(raiz))];
/** Busca en qué páginas se trata cada punto. Es una propuesta, para revisar. */
export function proponer(puntos, libros) {
  const pg = []; for (const { doc, hojas } of libros) for (const h of hojas) { const m = new Map(); for (const w of h.pal) { const x = raiz(norma(w.t).replace(/[^a-z0-9ñ]/g, '')); if (x.length > 3) m.set(x, (m.get(x) || 0) + 1); } pg.push({ doc, p: h.p, m }); }
  if (!pg.length) return puntos.map(() => null); const df = new Map(); for (const x of pg) for (const w of x.m.keys()) df.set(w, (df.get(w) || 0) + 1); const idf = (w) => df.has(w) ? Math.log(1 + pg.length / df.get(w)) : Math.log(1 + pg.length);
  const ps = puntos.map((x) => { const ws = palabras(x.t).slice(0, 24), tot = ws.reduce((n, w) => n + idf(w), 0) || 1; return { ws, sc: pg.map((g) => ws.reduce((n, w) => n + (g.m.has(w) ? idf(w) * (1 + Math.min(3, g.m.get(w) - 1) * .2) : 0), 0) / tot) }; });
  // las páginas del índice nombran casi todo: no cuentan
  const con = ps.filter((x) => x.ws.length), indice = pg.map((_, k) => con.length > 3 && con.filter((x) => x.sc[k] >= .6).length > Math.max(3, con.length * .35));
  const r = ps.map(({ ws, sc }) => { if (!ws.length) return null; let mk = -1, mv = 0; sc.forEach((v, k) => { if (indice[k]) return; const z = v + .25 * ((pg[k + 1]?.doc === pg[k].doc && sc[k + 1]) || 0); if (z > mv) { mv = z; mk = k; } }); if (mk < 0 || sc[mk] < .55) return null; let a = mk, b = mk; const L = sc[mk] * .5; while (a > 0 && pg[a - 1].doc === pg[mk].doc && !indice[a - 1] && sc[a - 1] >= L && mk - a < 15) a--; while (b + 1 < pg.length && pg[b + 1].doc === pg[mk].doc && (sc[b + 1] >= L || (pg[b + 2]?.doc === pg[mk].doc && sc[b + 2] >= L)) && b - mk < 30) b++; return { doc: pg[mk].doc, a: pg[a].p, b: pg[b].p }; });
  puntos.forEach((x, k) => { if (!x.n && puntos[k + 1]?.n) r[k] = null; }); r.forEach((x, k) => { const s = r[k + 1]; if (x && s && s.doc === x.doc && s.a > x.a && s.a - x.a < 60) x.b = Math.max(x.a, s.a - 1); }); return r;
}
// una unidad con puntos adentro es solo un título
const puntos = (l) => l.filter((x, k) => !(!x.n && l[k + 1]?.n));
const avance = (x) => { const d = x.doc && C.nom('docs', x.doc); if (x.ok) return [1, 'Lo sé']; if (!d || !x.a) return [0, 'Sin páginas']; let n = 0; const b = Math.min(x.b || x.a, d.paginas); for (let p = x.a; p <= b; p++) if (leida(d, p)) n++; const v = n / (b - x.a + 1); return [v, v >= 1 ? 'Leído' : v ? `${Math.round(v * 100)}% leído` : 'Pendiente']; };
export function cajaPrograma(m) {
  const l = m.prog || []; if (!l.length) return `<div class="blk"><h3>Programa</h3><p class="s" style="margin:8px 0 12px">Pegue el programa y vincule cada punto con sus páginas: así ve qué le falta estudiar.</p><button class="btn" data-a="pegaprog" data-id="${m.id}">Pegar el programa</button></div>`;
  const q = puntos(l), li = q.filter((x) => avance(x)[0] >= 1).length, sin = q.filter((x) => !x.ok && !x.a).length; return `<div class="blk"><h3>Programa</h3><div class="f" style="margin:10px 0 6px"><b class="nw">${li} de ${C.sg(q.length, 'punto', 'puntos')}</b><div class="bar" style="flex:1"><i style="width:${li / q.length * 100}%"></i></div></div>${sin ? `<p class="s">${C.sg(sin, 'punto', 'puntos')} sin páginas</p>` : ''}<a class="btn" style="text-decoration:none;margin-top:8px" href="#programa/${m.id}">Ver el programa</a></div>`;
}
export function verPrograma(id) {
  const m = C.nom('materias', id); if (!m) { location.hash = 'materias'; return; } const l = m.prog || [], ds = C.S.docs.filter((d) => (d.mats || []).includes(id)).sort(ordDoc), q = puntos(l), li = q.filter((x) => avance(x)[0] >= 1).length;
  C.main.innerHTML = C.cab(`Programa · ${esc(m.nombre)}`, `<a class="btn" style="text-decoration:none" href="#materia/${id}">Volver a la materia</a><button class="btn" data-a="pegaprog" data-id="${id}">${l.length ? 'Cambiar el programa' : 'Pegar el programa'}</button>${l.length ? `<button class="btn p" data-a="propone" data-id="${id}">Buscar las páginas</button>` : ''}`) + `<div class="pg"><div class="an" style="max-width:1000px">${!l.length ? '<div class="vacio"><h2>Todavía no cargó el programa</h2><p class="s">Péguelo tal como se lo dieron: cada renglón o punto queda como un tema.</p></div>' : `<div class="blk"><div class="f" style="margin-bottom:10px"><b class="nw">${li} de ${C.sg(q.length, 'punto', 'puntos')}</b><div class="bar" style="flex:1"><i style="width:${li / q.length * 100}%"></i></div></div>${ds.length ? '' : '<p class="s">Vincule libros con esta materia para poder indicar las páginas.</p>'}${l.map((x) => { if (!q.includes(x)) return `<h3 class="pru">${esc(x.t)}</h3>`; const [v, t] = avance(x); return `<div class="row pr ${x.n ? 'n1' : ''}" data-p="${x.id}"><span class="prt"><i class="dot ${v >= 1 ? 'd4' : v ? 'd2' : x.a ? 'd1' : ''}"></i><span>${x.a ? `<a href="#leer/${x.doc}/${x.a}">${esc(x.t)}</a>` : esc(x.t)}<br><small>${t}${x.sug ? ' · páginas propuestas, para revisar' : ''}</small></span></span><span class="f prp"><select data-c="doc" aria-label="Libro"><option value="">Sin libro</option>${ds.map((d) => `<option value="${d.id}" ${d.id === x.doc ? 'selected' : ''}>${esc(d.nombre)}</option>`).join('')}</select><input type="number" class="nn" data-c="a" min="1" value="${x.a || ''}" placeholder="de" aria-label="Desde la página"><input type="number" class="nn" data-c="b" min="1" value="${x.b || ''}" placeholder="a" aria-label="Hasta la página"><label class="r nw s"><input type="checkbox" data-c="ok" ${x.ok ? 'checked' : ''}>Lo sé</label></span></div>`; }).join('')}</div>`}</div></div>`;
}
export async function cambiaPrograma(t) {
  const f = t.closest('[data-p]'), id = location.hash.split('/')[1], m = C.nom('materias', id), c = t.dataset.c; if (!f || !m || !c) return; const prog = m.prog.map((x) => ({ ...x })), x = prog.find((y) => y.id === f.dataset.p); delete x.sug;
  if (c === 'ok') x.ok = t.checked ? 1 : 0; else if (c === 'doc') { x.doc = t.value; if (!t.value) x.a = x.b = 0; } else { const d = x.doc && C.nom('docs', x.doc); if (!d) { t.value = ''; return C.aviso('Primero elija el libro.', { mal: true }); } x[c] = Math.min(d.paginas, Math.max(0, +t.value || 0)); if (x.a && (!x.b || x.b < x.a)) { if (c === 'b' && x.b) x.a = x.b; else x.b = x.a; } if (c === 'b' && !x.a && x.b) x.a = x.b; }
  await C.pon('materias', { ...m, prog }); const pg = C.$('.pg'), y = pg.scrollTop, k = [f.dataset.p, c]; verPrograma(id); C.$('.pg').scrollTop = y; C.$(`[data-p="${k[0]}"] [data-c="${k[1]}"]`)?.focus({ preventScroll: true });
}
export async function pegaPrograma(id) {
  const m = C.nom('materias', id), v = m.prog || [], r = await C.ventana(`<h2>Programa de ${esc(m.nombre)}</h2><label>Pegue el programa<textarea name="t" rows="14" required placeholder="Unidad 1: …">${esc(v.map((x) => x.t).join('\n'))}</textarea></label><p class="s">${v.length ? 'Los puntos que no cambien conservan sus páginas.' : 'Cada renglón queda como un punto. Puede corregirlo aquí antes de guardar.'}</p>`, { grande: true }); if (!r) return;
  const l = leerPrograma(r.t); if (!l.length) return C.aviso('No se encontró ningún punto.', { mal: true }); const ya = new Map(v.map((x) => [norma(x.t), x])); await C.pon('materias', { ...m, prog: l.map((x) => { const y = ya.get(norma(x.t)); return y ? { ...y, n: x.n } : x; }) });
  if (location.hash === `#programa/${id}`) verPrograma(id); else location.hash = `programa/${id}`; if (C.S.docs.some((d) => (d.mats || []).includes(id)) && l.some((x) => !ya.get(norma(x.t)))) setTimeout(() => propone(id).catch(C.falla), 60);
}
export async function propone(id) {
  const m = C.nom('materias', id), ds = C.S.docs.filter((d) => (d.mats || []).includes(id)); if (!ds.length) return C.aviso('Primero vincule los libros de esta materia.', { mal: true }); const a = C.aviso('Buscando cada punto en los libros…'), fijos = (x) => x.ok || (x.a && !x.sug);
  try { await NU.traerTextos(ds); const lib = []; for (const d of [...ds].sort(ordDoc)) lib.push({ doc: d.id, hojas: (await D.textosDe(d.id)).sort((x, y) => x.p - y.p) }); if (!lib.some((x) => x.hojas.some((h) => h.pal.length))) return C.aviso('Esos libros todavía no tienen texto: use «Leer el texto» al abrirlos.', { mal: true });
    const r = proponer(m.prog, lib); let n = 0; const pt = puntos(m.prog), prog = m.prog.map((x, k) => { if (!pt.includes(x)) return { ...x, doc: '', a: 0, b: 0, sug: undefined }; if (fijos(x)) return x; if (!r[k]) return { ...x, doc: '', a: 0, b: 0, sug: undefined }; n++; return { ...x, ...r[k], sug: 1 }; }); await C.pon('materias', { ...C.nom('materias', id), prog }); if (location.hash === `#programa/${id}`) verPrograma(id); C.aviso(n ? `Se propusieron páginas para ${C.sg(n, 'punto', 'puntos')}. Revíselas.` : 'No se encontraron páginas claras. Indíquelas a mano.');
  } finally { a.remove(); }
}

/* ---------- resumen unificado ---------- */
export async function unificado(id) {
  const m = C.nom('materias', id), di = new Set(C.S.docs.filter((d) => (d.mats || []).includes(id)).map((d) => d.id)); let l = C.S.resumenes.filter((r) => ((r.mats || []).includes(id) || di.has(r.doc)) && r.html.replace(/<[^>]*>/g, '').trim()).sort((a, b) => (a.titulo || '').localeCompare(b.titulo || '', 'es', { numeric: true })); const con = new Set(l.map((r) => r.id)); if (!l.length) return C.aviso('Esta materia todavía no tiene resúmenes escritos.', { mal: true });
  const r = await C.ventana(`<h2>Resumen de toda la materia</h2><p class="s">Un solo Word, con índice y cada resumen como capítulo. Ordénelos como quiera.</p><label>Título<input name="t" required value="${esc(m.nombre)}"></label><div class="lm" id="ur" style="max-height:44vh"></div>`, { ok: 'Descargar el Word', grande: true, listo: (f) => { const z = C.$('#ur', f), pinta = () => { z.innerHTML = l.map((x, k) => `<div class="f"><label class="r" style="flex:1"><input type="checkbox" data-r="${x.id}" ${con.has(x.id) ? 'checked' : ''}>${esc(x.titulo || 'Sin título')}</label><button type="button" class="ic" data-s="${k}" aria-label="Subir ${esc(x.titulo)}" ${k ? '' : 'disabled'}>↑</button></div>`).join(''); }; pinta(); z.onchange = (e) => { const q = e.target.dataset.r; e.target.checked ? con.add(q) : con.delete(q); }; z.onclick = (e) => { const b = e.target.closest('[data-s]'); if (!b) return; const k = +b.dataset.s; [l[k - 1], l[k]] = [l[k], l[k - 1]]; pinta(); C.$(`[data-s="${k - 1}"]`, z)?.focus(); }; } }); if (!r) return;
  const p = l.filter((x) => con.has(x.id)).map((x) => ({ titulo: x.titulo || 'Sin título', html: x.html })); if (!p.length) return C.aviso('No eligió ningún resumen.', { mal: true });
  D.bajar(D.aWord(r.t.trim() || m.nombre, '', { sub: m.carr, partes: p }), `${r.t.trim() || m.nombre} - resumen completo.docx`, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'); C.aviso('Si el índice aparece sin números, acepte actualizar los campos al abrirlo.');
}
