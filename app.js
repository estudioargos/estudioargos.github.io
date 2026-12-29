import * as D from './datos.js';
import { agregar, Doc, ACEPTA, renglones, texto, buscarEn } from './lector.js';
const { esc, guardar, borrar, nuevoId, hoy, norma } = D;
const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const main = $('#main'), dlg = $('#dlg');
const COL = [, 'Regla', 'Excepción', 'Plazo', 'Jurisprudencia', 'Duda'], CONC = ['Fiscal', 'Fiscal adjunto', 'Cargos internos'];
const AV = [[0, 'Sin empezar'], [25, 'Leyendo'], [50, 'Leído y marcado'], [75, 'Resumido'], [100, 'Dominado']];
const URLS = [['Concursos del MPA (abiertos e internos)', 'https://mpa.santafe.gov.ar/concursos'], ['Fiscales y Defensores (Consejo de la Magistratura)', 'https://www.santafe.gov.ar/index.php/web/content/view/full/164068/(subtema)']];
const S = { docs: [], marcas: [], resumenes: [], temas: [], tarjetas: [], aj: {} };
const IC = { casa: 'M3 11l9-8 9 8v10h-6v-6H9v6H3z', lib: 'M4 4h5v16H4zM9 4h5v16H9zM15 5l4-1 3 15-4 1z', tema: 'M4 6h1M4 12h1M4 18h1M9 6h11M9 12h11M9 18h11', rep: 'M4 7h13v13H4zM8 7V4h13v13h-4', con: 'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4', bus: 'M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l5 5', cla: 'M8 4h11v13H8zM5 8v12h11', rec: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4', cop: 'M12 3v12M7 10l5 5 5-5M4 20h16', mas: 'M12 5v14M5 12h14', izq: 'M15 5l-7 7 7 7', res: 'M6 3h9l4 4v14H6zM9 12h7M9 16h7' };
const i = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${IC[n]}"/></svg>`;
const nom = (a, id) => S[a].find((x) => x.id === id), sg = (n, a, b) => `${n} ${n === 1 ? a : b}`;

/* ---------- avisos y ventanas ---------- */
function aviso(t, { mal, accion, hacer } = {}) {
  const d = document.createElement('div'); d.className = mal ? 'mal' : ''; d.append(t);
  if (accion) { const b = document.createElement('button'); b.textContent = accion; b.onclick = () => { d.remove(); hacer(); }; d.append(b); }
  $('#aviso').append(d); setTimeout(() => d.remove(), mal || accion ? 9000 : 3500); return d;
}
const falla = (e) => { console.error(e); aviso(e?.name === 'QuotaExceededError' ? 'No hay más espacio en el navegador. Haga una copia y elimine algún libro.' : e?.message || String(e), { mal: true }); };
window.addEventListener('unhandledrejection', (e) => { e.preventDefault(); if (e.reason?.name !== 'AbortError' && !LEC.cerrando) falla(e.reason); });
/** Ventana con formulario: devuelve los campos, o null si se cancela. */
function ventana(html, { ok = 'Guardar', grande, listo, extra = '' } = {}) {
  dlg.className = grande ? 'gr' : ''; dlg.innerHTML = `<form method="dialog">${html}<div class="fin">${extra}<button class="btn" value="" formnovalidate>${ok ? 'Cancelar' : 'Cerrar'}</button>${ok ? `<button class="btn p" value="ok">${ok}</button>` : ''}</div></form>`;
  const f = $('form', dlg); f.onkeydown = (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && ok) { e.preventDefault(); $('.btn.p[value=ok]', f).click(); } };
  dlg.returnValue = ''; if (!dlg.open) dlg.showModal(); listo?.(f);
  return new Promise((r) => { dlg.onclose = () => r(dlg.returnValue === 'ok' ? Object.fromEntries(new FormData(f)) : null); });
}
const opTemas = (sel) => `<option value="">Sin tema</option>` + CONC.map((c, n) => { const t = S.temas.filter((x) => x.conc === n); return t.length ? `<optgroup label="${c}">${t.map((x) => `<option value="${x.id}" ${x.id === sel ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('')}</optgroup>` : ''; }).join('');

/* ---------- guardar en memoria y en disco ---------- */
async function pon(a, x) { x.mod = Date.now(); const k = S[a].findIndex((y) => y.id === x.id); if (k < 0) S[a].push(x); else S[a][k] = x; await guardar(a, x); }
async function saca(a, x, dice, despues) {
  S[a] = S[a].filter((y) => y.id !== x.id); await borrar(a, x.id); despues?.();
  aviso(dice, { accion: 'Deshacer', hacer: async () => { await pon(a, x); despues?.(); } });
}
const ajuste = async (id, v) => { S.aj[id] = v; await guardar('ajustes', { id, v, mod: Date.now() }); };
const vencen = () => S.tarjetas.filter((t) => t.vence <= hoy());

/* ---------- navegación ---------- */
const MENU = [['inicio', 'casa', 'Inicio'], ['biblioteca', 'lib', 'Biblioteca'], ['resumenes', 'res', 'Resúmenes'], ['temario', 'tema', 'Temario'], ['repaso', 'rep', 'Repaso'], ['concursos', 'con', 'Concursos']];
function nav(on) {
  const v = vencen().length;
  $('#nav').innerHTML = `<div class="marca"><img src="ojo.png" alt=""><span>Argos<small>Estudio</small></span></div>${MENU.map(([k, ic, t]) => `<a href="#${k}" class="${k === on ? 'on' : ''}" title="${t}" ${k === on ? 'aria-current="page"' : ''}>${i(ic)}<span>${t}</span>${k === 'repaso' && v ? `<b class="n">${v}</b>` : ''}</a>`).join('')}<a href="#buscar" style="margin-top:auto" title="Buscar (Ctrl + K)">${i('bus')}<span>Buscar</span></a><a href="#copia" title="Copia de seguridad">${i('cop')}<span>Copia de seguridad</span></a>`;
}
$('#nav').addEventListener('click', (e) => { const h = e.target.closest('a')?.getAttribute('href'); if (h === '#buscar') { e.preventDefault(); buscador(); } if (h === '#copia') { e.preventDefault(); copias(); } });
let pasada = 0;
async function ir() {
  const [v, id, p] = location.hash.slice(1).split('/'); const k = ++pasada;
  if (LEC.d && !(v === 'leer' && LEC.d.id === id)) await cerrarLector(); if (k !== pasada) return;
  document.body.classList.toggle('chico', v === 'leer');
  nav({ leer: 'biblioteca', tema: 'temario', resumen: 'resumenes' }[v] || v || 'inicio');
  await (({ biblioteca, temario, repaso, concursos, resumenes, leer: () => leer(id, +p || 0), tema: () => tema(id), resumen: () => verResumen(id) })[v] || inicio)();
}
window.addEventListener('hashchange', () => ir().catch(falla));
const cab = (t, b = '') => `<div class="top"><h2 class="cor">${t}</h2><span class="sep f">${b}</span></div>`;

/* ---------- inicio ---------- */
function inicio() {
  const v = vencen().length, ult = [...S.docs].filter((d) => d.visto).sort((a, b) => b.visto - a.visto)[0], c = S.aj.concurso ?? 1, ts = S.temas.filter((t) => t.conc === c), ex = S.aj.examen;
  const dias = ex ? Math.round((new Date(ex + 'T12:00') - new Date(hoy() + 'T12:00')) / 864e5) : null, dudas = S.marcas.filter((m) => m.color === 5).length;
  const viejo = S.docs.length && (Date.now() - (S.aj.copia || 0)) > 7 * 864e5;
  main.innerHTML = `<div class="pg"><div class="an"><h1>${v ? `Hoy: ${sg(v, 'tarjeta', 'tarjetas')} para repasar` : S.docs.length ? 'No hay repasos pendientes' : 'Empecemos por cargar un libro'}</h1><p class="s" style="margin:6px 0 20px;font-size:15px">${new Date().toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, (x) => x.toUpperCase())}</p>
  <div class="g ini"><div class="blk hero f fw"><div><p>${CONC[c]}</p><p class="big">${dias === null ? 'Sin fecha' : dias < 0 ? 'Ya pasó' : dias === 0 ? 'Es hoy' : sg(dias, 'día', 'días')}</p><small>${ex ? `Examen: ${D.fecha(ex)}` : 'Indique la fecha del examen para ver cuánto falta'}</small></div><span class="sep f fw"><button class="btn" data-a="examen">${ex ? 'Cambiar' : 'Poner fecha'}</button>${ult ? `<a class="btn" style="color:var(--ac);text-decoration:none" href="#leer/${ult.id}">Seguir leyendo, p. ${ult.ultima}</a>` : `<button class="btn" data-a="cargar">Agregar libros</button>`}</span></div>
  <div class="blk"><h3 style="margin-bottom:6px">Para hoy</h3><div class="row">${v ? `<a href="#repaso">Repasar ${sg(v, 'tarjeta', 'tarjetas')}</a>` : 'Sin tarjetas para hoy'}</div><div class="row"><button class="lk" data-a="dudas">${sg(dudas, 'duda marcada', 'dudas marcadas')}</button></div>${ult ? `<div class="row"><a class="cor" href="#leer/${ult.id}">${esc(ult.nombre)}</a></div>` : ''}${viejo ? `<div class="row"><i class="dot d3"></i><button class="lk" data-a="copia">${S.aj.copia ? 'Pasó más de una semana desde la última copia' : 'Todavía no hizo una copia de seguridad'}</button></div>` : ''}</div>
  <div class="blk"><h3 style="margin-bottom:6px">Temario de ${CONC[c]}</h3>${ts.length ? ts.map((t) => `<div class="row"><a style="flex:1.2" class="cor" href="#tema/${t.id}">${esc(t.nombre)}</a><div class="bar" style="flex:1"><i style="width:${t.av}%"></i></div><small style="width:42px;text-align:right">${t.av}%</small></div>`).join('') : `<p class="s" style="margin:8px 0 12px">Todavía no cargó temas.</p><a href="#temario">Armar el temario</a>`}</div>
  <div class="g">${cajaTitulo()}<div class="blk"><h3 style="margin-bottom:6px">Concursos con inscripción abierta</h3><div id="ic" class="s">Buscando…</div><a href="#concursos">Ver todos</a></div></div></div></div></div>`;
  traeConcursos().then((d) => { const z = $('#ic'); if (!z) return; const l = (d?.mpa || []).filter((c) => c.hasta >= hoy()); z.innerHTML = !d ? 'No se pudieron consultar.' : l.map((c) => `<div class="row"><i class="dot d3"></i><span><b>Hasta el ${ddmm(c.hasta)}</b><br>${esc(c.titulo)}</span></div>`).join('') || 'El MPA no tiene inscripciones abiertas.'; });
}
async function examen() {
  const r = await ventana(`<h2>Concurso y fecha del examen</h2><label>Concurso<select name="c">${CONC.map((c, n) => `<option value="${n}" ${n === (S.aj.concurso ?? 1) ? 'selected' : ''}>${c}</option>`).join('')}</select></label><label>Fecha del examen (optativa)<input type="date" name="f" value="${S.aj.examen || ''}"></label>`);
  if (r) { await ajuste('concurso', +r.c); await ajuste('examen', r.f); ir(); }
}
/* título: cuánto falta para llegar a la antigüedad que se pide */
const pide = (c) => S.aj.pide?.[c] ?? (c < 2 ? 4 : null);
const suma = (iso, a) => { const d = new Date(iso + 'T12:00'), m = d.getMonth(); d.setMonth(m + Math.round(a * 12)); if (d.getMonth() !== (m + Math.round(a * 12)) % 12) d.setDate(0); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function entre(a, b) { const x = new Date(a + 'T12:00'), y = new Date(b + 'T12:00'); let n = (y.getFullYear() - x.getFullYear()) * 12 + y.getMonth() - x.getMonth(); if (suma(a, n / 12) > b) n--; const d = Math.round((y - new Date(suma(a, n / 12) + 'T12:00')) / 864e5); return [n >= 12 && sg(Math.floor(n / 12), 'año', 'años'), n % 12 && sg(n % 12, 'mes', 'meses'), d && sg(d, 'día', 'días')].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' y $1') || '0 días'; }
const tiempoTxt = (a) => { const m = Math.round(a * 12); return [m >= 12 && sg(Math.floor(m / 12), 'año', 'años'), m % 12 && sg(m % 12, 'mes', 'meses')].filter(Boolean).join(' y ') || 'Sin mínimo'; };
function filaTitulo(c) { const a = pide(c), t = S.aj.titulo; if (a === null) return `<div class="row"><span><b>${CONC[c]}</b><br><small>Según el llamado</small></span><button class="lk sep" data-a="titulo">Indicar el tiempo</button></div>`; const f = suma(t, a), ya = f <= hoy(); return `<div class="row"><i class="dot ${ya ? 'd4' : 'd2'}"></i><span><b>${CONC[c]}</b><br><small>${tiempoTxt(a)} desde el título</small></span><span class="sep" style="text-align:right">${ya ? 'Ya cumple' : `Faltan ${entre(hoy(), f)}`}<br><small>${ya ? 'desde' : 'cumple'} el ${D.fecha(f)}</small></span></div>`; }
const cajaTitulo = () => `<div class="blk"><div class="f" style="margin-bottom:6px"><h3>¿Cuándo puedo concursar?</h3><button class="lk sep" data-a="titulo">${S.aj.titulo ? 'Cambiar' : 'Poner la fecha del título'}</button></div>${S.aj.titulo ? CONC.map((_, c) => filaTitulo(c)).join('') + `<small>Título: ${D.fecha(S.aj.titulo)}</small>` : '<p class="s">Con la fecha de su título, le indica cuánto falta para cumplir la antigüedad.</p>'}</div>`;
async function titulo() {
  const cam = (c) => { const a = pide(c), m = a === null ? null : Math.round(a * 12); return `<div class="f"><span style="flex:1">${CONC[c]}</span><label class="f s"><input type="number" min="0" max="40" name="a${c}" value="${m === null ? '' : Math.floor(m / 12)}" style="width:76px"> años</label><label class="f s"><input type="number" min="0" max="11" name="m${c}" value="${m === null ? '' : m % 12}" style="width:76px"> meses</label></div>`; };
  const r = await ventana(`<h2>Título y antigüedad</h2><label>Fecha del título<input type="date" name="t" max="${hoy()}" value="${S.aj.titulo || ''}"></label><b>Tiempo que se pide desde el título</b>${[0, 1, 2].map(cam).join('')}<p class="s">En los cargos internos cambia en cada llamado. Si lo deja vacío, se usa el que indique cada concurso.</p>`); if (!r) return;
  await ajuste('titulo', r.t); await ajuste('pide', [0, 1, 2].map((c) => r['a' + c] === '' && r['m' + c] === '' ? null : (+r['a' + c] || 0) + (+r['m' + c] || 0) / 12)); ir();
}
/* concursos: los revisa GitHub una vez por día y aquí se leen */
const CON = { d: null };
async function traeConcursos() {
  if (CON.d && Date.now() - CON.t < 6e5) return CON.d; const ok = (j) => j && Array.isArray(j.mpa) ? j : null;
  for (const u of ['https://raw.githubusercontent.com/estudioargos/estudioargos.github.io/datos/concursos.json', 'concursos.json']) { try { const r = await fetch(u, { cache: 'no-cache' }); const j = r.ok && ok(await r.json()); if (j) { CON.t = Date.now(); return (CON.d = j); } } catch { /* se prueba la siguiente */ } } return CON.d;
}
const ddmm = (x) => x ? x.split('-').reverse().slice(0, 2).join('/') : '', web = (u) => /^https:\/\//.test(u) ? esc(u) : '#';
function cumple(c) { const a = c.llamado?.anios; if (a == null) return ''; if (!S.aj.titulo) return `<p><button class="lk" data-a="titulo">Ponga la fecha de su título</button> para saber si cumple los ${tiempoTxt(a)} que se piden.</p>`; const f = suma(S.aj.titulo, a), h = c.hasta || hoy(); return `<p class="f"><i class="dot ${f <= h ? 'd4' : 'd3'}"></i><b>${f <= h ? `Cumple la antigüedad del título (${tiempoTxt(a)})` : `No llega a la antigüedad del título: cumple los ${tiempoTxt(a)} el ${D.fecha(f)}`}</b></p>`; }
function tarjetaCon(c) {
  const l = c.llamado || {}, q = c.hasta && c.hasta >= hoy() ? Math.round((new Date(c.hasta + 'T12:00') - new Date(hoy() + 'T12:00')) / 864e5) : null, li = (x) => `<ul style="margin:6px 0 0;padding-left:20px">${x.map((y) => `<li>${esc(y)}</li>`).join('')}</ul>`, det = (t, x) => `<details><summary>${t}</summary>${x}</details>`;
  return `<article class="blk g" style="gap:10px"><div class="f"><i class="dot ${q !== null ? 'd4' : 'd2'}"></i><b>${esc(c.estado)}</b><small>Concurso ${esc((c.tipo || '').toLowerCase())} · Exp. ${esc(c.exp)}</small>${q !== null ? `<b class="sep nw" style="${q < 3 ? 'color:var(--rojo)' : ''}">${q === 0 ? 'Cierra hoy' : q === 1 ? 'Cierra mañana' : `Cierra en ${q} días`}</b>` : ''}</div><h3>${esc(c.titulo)}</h3>${c.hasta ? `<p>Inscripción: ${ddmm(c.desde)} al ${ddmm(c.hasta)}</p>` : ''}${l.requisitos?.length ? `<div><b>Requisitos</b>${li(l.requisitos)}</div>${cumple(c)}` : `<p class="s">${c.enlaces.some(([t]) => /llamado/i.test(t)) ? 'Los requisitos todavía no se leyeron: consulte el llamado.' : 'Todavía no se publicó el llamado.'}</p>`}${l.evaluacion ? det('Qué se evalúa', `<p>${esc(l.evaluacion)}</p>`) : ''}${l.inscripcion ? det('Cómo inscribirse', `<p>${esc(l.inscripcion)}</p>${l.documentacion?.length ? li(l.documentacion) : ''}`) : ''}${l.examenTexto ? det(l.examen ? `Examen: ${D.fecha(l.examen)}` : 'Fecha del examen', `<p>${esc(l.examenTexto)}</p>${l.examen ? `<button class="btn" style="margin-top:8px" data-a="usaexamen" data-f="${esc(l.examen)}">Usar como mi fecha de examen</button>` : ''}`) : ''}<div class="f fw">${c.enlaces.map(([t, u]) => `<a class="btn" style="text-decoration:none" href="${web(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>`).join('')}</div>${l.requisitos ? '<small>Leído automáticamente. Antes de inscribirse, coteje los datos con el llamado original.</small>' : ''}</article>`;
}
async function concursos() {
  const k = pasada; main.innerHTML = cab('Concursos') + '<div class="pg"><p class="s">Buscando novedades…</p></div>'; const d = await traeConcursos(); if (k !== pasada) return;
  const f = (c) => CON.f === 'abiertos' ? c.hasta >= hoy() : CON.f === 'internos' ? c.tipo === 'Interno' : true, l = d ? d.mpa.filter(f) : [], viejo = d && Date.now() - new Date(d.revisado) > 3 * 864e5;
  main.innerHTML = cab('Concursos', d ? `<span class="s">Revisado: ${new Date(d.revisado).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })}</span>` : '') + `<div class="pg"><div class="an g ini"><div class="g">${!d ? '<div class="blk">No se pudieron traer los concursos. Consulte las páginas oficiales.</div>' : `${viejo || d.errores?.length ? `<div class="blk f"><i class="dot d3"></i><span>${viejo ? 'La información tiene más de 3 días.' : 'La última revisión tuvo problemas.'} Consulte también las páginas oficiales.</span></div>` : ''}<div class="f"><h2>MPA</h2><span class="sep f" style="gap:2px">${[['', 'Todos'], ['abiertos', 'Inscripción abierta'], ['internos', 'Internos']].map(([v, t]) => `<button class="chip ${(CON.f || '') === v ? 'on' : ''}" data-a="fcon" data-v="${v}">${t}</button>`).join('')}</span></div>${l.map(tarjetaCon).join('') || '<div class="blk s">No hay concursos con ese filtro.</div>'}`}</div><div class="g">${cajaTitulo()}<div class="blk"><h3>Fiscales y Defensores</h3><small>Consejo de la Magistratura. Figuran como abiertos aunque la inscripción haya terminado.</small>${(d?.magistratura || []).map((c) => `<div class="row"><span><a href="${web(c.url)}" target="_blank" rel="noopener noreferrer">${esc(c.titulo)}</a>${c.docs?.length ? `<details><summary><small>${sg(c.docs.length, 'documento', 'documentos')}</small></summary>${c.docs.map(([t, u]) => `<div><a href="${web(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a></div>`).join('')}</details>` : ''}</span></div>`).join('')}</div><div class="blk"><h3>Páginas oficiales</h3>${URLS.map(([t, u]) => `<div class="row"><a href="${u}" target="_blank" rel="noopener noreferrer">${t}</a></div>`).join('')}</div><div class="blk f"><span>${S.aj.examen ? `Mi examen: <b>${D.fecha(S.aj.examen)}</b>` : 'Sin fecha de examen'}</span><button class="btn sep" data-a="examen">Cambiar</button></div></div></div></div>`;
}

/* ---------- biblioteca ---------- */
const VIS = { q: '', tema: '' };
function biblioteca() {
  main.innerHTML = cab('Biblioteca', `<input id="bq" type="search" placeholder="Filtrar por nombre" aria-label="Filtrar por nombre" style="width:210px" value="${esc(VIS.q)}"><select id="bt" aria-label="Tema" style="width:190px">${opTemas(VIS.tema).replace('Sin tema', 'Todos los temas')}</select><button class="btn p" data-a="cargar">${i('mas')}Agregar</button>`) + `<div class="pg"><div class="an" id="bl"></div></div>`;
  const pinta = () => { const l = S.docs.filter((d) => norma(d.nombre).includes(norma(VIS.q)) && (!VIS.tema || d.temas.includes(VIS.tema))).sort((a, b) => (b.visto || b.creado) - (a.visto || a.creado));
    $('#bl').innerHTML = !S.docs.length ? `<div class="vacio"><h2>Arrastre aquí sus libros y apuntes</h2><p class="s">PDF, Word, ODT, texto o fotos. Quedan en esta computadora: no se suben a internet.</p><button class="btn p" data-a="cargar">Elegir archivos</button></div>` : !l.length ? '<p class="s">No hay libros con ese filtro.</p>' : `<div class="g libros">${l.map((d) => `<div class="blk libro"><button class="tapa" data-a="abre" data-id="${d.id}" aria-label="Abrir ${esc(d.nombre)}"><img src="${/^data:image\//.test(d.tapa) ? esc(d.tapa) : ''}" alt=""></button><div class="dat"><a href="#leer/${d.id}"><b>${esc(d.nombre)}</b></a><small>${sg(d.paginas, 'página', 'páginas')} · ${sg(S.marcas.filter((m) => m.doc === d.id).length, 'marca', 'marcas')}${d.visto ? ` · va por la ${d.ultima}` : ''}</small><small>${d.temas.map((t) => esc(nom('temas', t)?.nombre || '')).filter(Boolean).join(' · ')}</small><button class="lk" style="margin-top:auto;justify-self:start" data-a="editadoc" data-id="${d.id}">Nombre y temas</button></div></div>`).join('')}</div>`; };
  $('#bq').oninput = (e) => { VIS.q = e.target.value; pinta(); }; $('#bt').onchange = (e) => { VIS.tema = e.target.value; pinta(); }; pinta();
}
async function cargar(fs) {
  if (!fs?.length) return; let n = 0, ult;
  for (const f of fs) { const a = aviso(`Leyendo «${f.name}»…`); const viva = setInterval(() => { if (!a.isConnected) $('#aviso').append(a); }, 500);
    try { if (S.docs.some((d) => d.tam === f.size && `${d.nombre}.${d.ext}`.toLowerCase() === f.name.toLowerCase())) { aviso(`«${f.name}» ya está en la biblioteca.`); continue; } ult = await agregar(f, (p, t) => { a.textContent = `Leyendo «${f.name}»: página ${p} de ${t}`; }); S.docs.push(ult); n++; } catch (e) { falla(e); } finally { clearInterval(viva); a.remove(); } }
  if (!n) return; navigator.storage?.persist?.(); aviso(n === 1 ? 'Libro agregado' : `${n} libros agregados`); if (n === 1) location.hash = `leer/${ult.id}`; else if (location.hash === '#biblioteca') biblioteca(); else location.hash = 'biblioteca';
}
$('#archivo').onchange = (e) => { const f = [...e.target.files]; e.target.value = ''; ELEGIR(f); }; let ELEGIR = cargar;
function elegir(acepta, varios, fn) { const a = $('#archivo'); a.accept = acepta; a.multiple = varios; ELEGIR = fn; a.click(); }
addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); document.body.classList.add('suelta'); } });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('suelta'); });
addEventListener('drop', (e) => { document.body.classList.remove('suelta'); if (e.dataTransfer?.files.length) { e.preventDefault(); cargar([...e.dataTransfer.files]); } });
async function editaDoc(id) {
  const d = nom('docs', id); const r = await ventana(`<h2>Nombre y temas</h2><label>Nombre<input name="n" required value="${esc(d.nombre)}"></label><div class="g" style="gap:8px;max-height:260px;overflow:auto">${S.temas.length ? CONC.map((c, k) => S.temas.some((t) => t.conc === k) ? `<b>${c}</b>${S.temas.filter((t) => t.conc === k).map((t) => `<label class="r"><input type="checkbox" value="${t.id}" class="ct" ${d.temas.includes(t.id) ? 'checked' : ''}>${esc(t.nombre)}</label>`).join('')}` : '').join('') : '<span class="s">Cuando cargue el temario, podrá vincular este libro con sus temas.</span>'}</div>`, { extra: `<button class="btn x" type="button" id="bd" style="margin-right:auto">Eliminar libro</button>`, listo: (f) => { $('#bd', f).onclick = () => { dlg.close('borra'); }; } });
  if (dlg.returnValue === 'borra') {
    const ms = S.marcas.filter((m) => m.doc === id); const q = await ventana(`<h2>¿Eliminar «${esc(d.nombre)}»?</h2><p>Se eliminan el archivo y ${sg(ms.length, 'marca', 'marcas')}. Los resúmenes y las tarjetas quedan. No se puede deshacer.</p>`, { ok: 'Eliminar' });
    if (q) { await borrar('texto', ...(await D.textosDe(id)).map((t) => t.id)); await borrar('archivos', id); await borrar('marcas', ...ms.map((m) => m.id)); await borrar('docs', id); S.docs = S.docs.filter((x) => x.id !== id); S.marcas = S.marcas.filter((m) => m.doc !== id); if (location.hash !== '#biblioteca') location.hash = 'biblioteca'; else biblioteca(); } return;
  }
  if (r) { d.nombre = r.n.trim() || d.nombre; d.temas = $$('.ct:checked', dlg).map((x) => x.value); await pon('docs', d); location.hash.startsWith('#leer') ? $('.top h2').textContent = d.nombre : biblioteca(); }
}

/* ---------- lector ---------- */
const LEC = { d: null }; let zoom = 1;
async function leer(id, pag) {
  if (LEC.d?.id === id) { if (pag) irPag(pag); return; }
  const d = nom('docs', id); if (!d) { location.hash = 'biblioteca'; return; }
  Object.assign(LEC, { d, tab: LEC.tab || 'resumen', arma: 0, rec: false, sel: null, act: null, enc: [], vis: new Map(), res: null, pag: pag || d.ultima || 1, ses: nuevoId(), filtro: 0 });
  const ses = LEC.ses;
  main.innerHTML = cab(esc(d.nombre), `<button class="ic" data-a="editadoc" data-id="${id}" title="Nombre y temas" aria-label="Nombre y temas">${i('tema')}</button><button class="btn" data-a="buscadoc">${i('bus')}Buscar</button><button class="btn p" data-a="claude">${i('cla')}Preparar para Claude</button>`) + `<div class="her">${COL.map((c, n) => c ? `<button class="chip" data-a="arma" data-c="${n}" title="Marcar con «${c}» (tecla ${n})"><i class="dot d${n}"></i>${c}<span class="k">${n}</span></button>` : '').join('')}<button class="chip" data-a="recuadro" title="Marcar una zona de la página">${i('rec')}Recuadro</button><span class="sep f"><button class="chip" data-a="ocrtodo" id="bocr" hidden></button><button class="ic" data-a="zm" aria-label="Alejar">−</button><button class="ic" data-a="zp" aria-label="Acercar">+</button><label class="f nw s">Página <input class="n" id="np" inputmode="numeric" value="${LEC.pag}"> de ${d.paginas}</label></span></div><div class="cu"><div id="vis" tabindex="0" aria-label="Documento"><p class="carga">Abriendo…</p></div><div id="div" role="separator"></div><div id="pan"></div></div>`;
  if (S.aj.ancho) $('#pan').style.flex = `0 0 ${S.aj.ancho}%`;
  panel(); let o; try { o = await Doc.abrir(d); } catch (e) { falla(e); location.hash = 'biblioteca'; return; }
  if (LEC.ses !== ses) return o.cerrar(); LEC.o = o; hojas(); botonOcr();
  $('#np').onchange = (e) => irPag(Math.min(d.paginas, Math.max(1, parseInt(e.target.value, 10) || 1)));
  $('#div').onpointerdown = (e) => { e.target.setPointerCapture(e.pointerId); const c = $('.cu').getBoundingClientRect(); e.target.onpointermove = (m) => { const a = Math.min(68, Math.max(24, (c.right - m.clientX) / c.width * 100)); $('#pan').style.flex = `0 0 ${a}%`; S.aj.ancho = a; }; e.target.onpointerup = () => { e.target.onpointermove = null; ajuste('ancho', S.aj.ancho); medir(); }; };
  d.visto = Date.now(); pon('docs', d);
}
async function cerrarLector() { LEC.cerrando = true; await guardaRes(); clearTimeout(LEC.tp); LEC.ob?.disconnect(); LEC.o?.cerrar(); const d = LEC.d; if (d && nom('docs', d.id)) { d.ultima = LEC.pag; await pon('docs', d); } $('#flot')?.remove(); Object.assign(LEC, { d: null, o: null, ses: 0, sel: null }); setTimeout(() => { LEC.cerrando = false; }, 500); }
const anchoHoja = () => Math.round(Math.min(980, $('#vis').clientWidth - 40) * zoom);
function hojas() {
  const v = $('#vis'), w = anchoHoja(), o = LEC.o; let h = ''; for (let p = 1; p <= LEC.d.paginas; p++) h += `<div class="hoja" data-p="${p}" style="width:${w}px;height:${Math.round(w * o.razon(p))}px"><div class="capa"></div><span class="nump">${p}</span></div>`;
  v.innerHTML = h; LEC.vis.clear(); LEC.ob?.disconnect();
  LEC.ob = new IntersectionObserver((es) => es.forEach((e) => { const p = +e.target.dataset.p; if (e.isIntersecting) pintaHoja(e.target, p); else if (LEC.vis.has(p)) { LEC.vis.delete(p); $('canvas', e.target)?.remove(); $('.ocr', e.target)?.remove(); } }), { root: v, rootMargin: '700px' });
  $$('.hoja', v).forEach((x) => { LEC.ob.observe(x); capa(+x.dataset.p); }); irPag(LEC.pag);
  v.onscroll = () => { const y = v.getBoundingClientRect().top + v.clientHeight * .35; const x = $$('.hoja', v).find((q) => q.getBoundingClientRect().bottom > y); if (!x) return; LEC.pag = +x.dataset.p; if (document.activeElement !== $('#np')) $('#np').value = LEC.pag; clearTimeout(LEC.tp); LEC.tp = setTimeout(() => { if (LEC.d) { LEC.d.ultima = LEC.pag; guardar('docs', LEC.d); } }, 800); };
}
function medir() { const w = anchoHoja(), p = LEC.pag; $$('.hoja').forEach((x) => { x.style.width = w + 'px'; x.style.height = Math.round(w * LEC.o.razon(+x.dataset.p)) + 'px'; }); irPag(p); [...LEC.vis.keys()].forEach((q) => { LEC.vis.delete(q); pintaHoja($(`.hoja[data-p="${q}"]`), q); }); }
let tm; addEventListener('resize', () => { clearTimeout(tm); tm = setTimeout(() => LEC.o && medir(), 250); });
const hojaDe = (p) => $(`.hoja[data-p="${p}"]`);
function irPag(p, y = 0) { const x = hojaDe(p); if (!x) return; LEC.pag = p; $('#vis').scrollTop = x.offsetTop - 14 + Math.max(0, y * x.offsetHeight - 120); $('#np').value = p; }
async function pintaHoja(x, p) {
  if (LEC.vis.has(p)) return; const t = {}; LEC.vis.set(p, t); const o = LEC.o, ses = LEC.ses;
  try { const c = await o.dibujo(p, Math.min(2400, Math.round(x.offsetWidth * Math.min(2, devicePixelRatio || 1)))); if (LEC.vis.get(p) !== t || LEC.ses !== ses) return; $('canvas', x)?.remove(); x.prepend(c); } catch (e) { if (LEC.ses === ses && !o.cerrado) throw e; return; }
  if (o.sinTexto(p) && !$('.ocr', x)) { x.insertAdjacentHTML('beforeend', `<div class="ocr">Página escaneada <button class="btn p" data-a="ocr" data-p="${p}">Leer el texto</button></div>`); if (LEC.leyendo) $('.ocr', x).textContent = 'En la lista para leer…'; }
}
/* marcas dibujadas */
const caja = ([x, y, w, h], c, st = '') => `<i class="${c}" style="left:${x * 100}%;top:${y * 100}%;width:${w * 100}%;height:${h * 100}%;${st}"></i>`;
function capa(p) {
  const x = hojaDe(p); if (!x) return; let h = '';
  for (const m of S.marcas) if (m.doc === LEC.d.id && m.p === p) h += m.r.map((r) => caja(r, `${m.rec ? 'rc' : ''} ${m.id === LEC.act ? 'act' : ''}`, m.rec ? `border-color:var(--d${m.color})` : `background:var(--m${m.color})`)).join('');
  for (const e of LEC.enc) if (e.p === p) h += renglones(LEC.o.pal(p).slice(e.a, e.b + 1)).map((r) => caja(r, 'enc')).join('');
  const s = LEC.sel; if (s?.p === p) h += (s.zona ? [s.zona] : renglones(LEC.o.pal(p).slice(s.a, s.b + 1))).map((r) => caja(r, 'sel', s.zona ? 'opacity:.6' : '')).join('');
  $('.capa', x).innerHTML = h;
}
function cerca(pal, x, y, r) { let m = -1, d = 1e9; pal.forEach((w, k) => { const dx = Math.max(w.x - x, 0, x - w.x - w.w), dy = Math.max(w.y - y, 0, y - w.y - w.h) * r; const q = dx * dx + dy * dy * 9; if (q < d) { d = q; m = k; } }); return { k: m, d: Math.sqrt(d) }; }
main.addEventListener('pointerdown', (e) => {
  const x = e.target.closest('.hoja'); if (!x || e.button || e.target.closest('button') || !LEC.o) return;
  const p = +x.dataset.p, pal = LEC.o.pal(p), en = (m) => { const b = x.getBoundingClientRect(); return [Math.min(1, Math.max(0, (m.clientX - b.left) / b.width)), Math.min(1, Math.max(0, (m.clientY - b.top) / b.height))]; }, a = en(e), ini = pal.length ? cerca(pal, ...a, LEC.o.razon(p)) : null;
  e.preventDefault(); $('#vis').focus({ preventScroll: true }); soltar(); let mov = false;
  const mueve = (m) => { const b = en(m); if (!mov && Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 4) return; mov = true;
    if (LEC.rec) LEC.sel = { p, zona: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])] };
    else if (ini) { const f = cerca(pal, ...b, LEC.o.razon(p)); LEC.sel = { p, a: Math.min(ini.k, f.k), b: Math.max(ini.k, f.k) }; } capa(p); };
  const fin = (m) => { removeEventListener('pointermove', mueve); removeEventListener('pointerup', fin); removeEventListener('pointercancel', fin); if (!LEC.d) return;
    if (!mov) { const q = S.marcas.find((k) => k.doc === LEC.d.id && k.p === p && k.r.some((r) => a[0] >= r[0] && a[0] <= r[0] + r[2] && a[1] >= r[1] && a[1] <= r[1] + r[3])); if (q) { LEC.tab = 'marcas'; LEC.filtro = 0; activa(q.id); } return; }
    if (!LEC.sel) { if (!LEC.rec && !pal.length) aviso('Esta página está escaneada. Primero presione «Leer el texto», o use «Recuadro».'); return; }
    if (LEC.sel.zona && (LEC.sel.zona[2] < .01 || LEC.sel.zona[3] < .006)) return soltar(); if (LEC.arma) marcar(LEC.arma); else flota(m); };
  addEventListener('pointermove', mueve); addEventListener('pointerup', fin); addEventListener('pointercancel', fin);
});
main.addEventListener('dblclick', (e) => { const x = e.target.closest('.hoja'); if (!x || !LEC.o || LEC.rec) return; const b = x.getBoundingClientRect(), p = +x.dataset.p, pal = LEC.o.pal(p); if (!pal.length) return; const c = cerca(pal, (e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height, 1); if (c.d > .02) return; LEC.sel = { p, a: c.k, b: c.k }; capa(p); LEC.arma ? marcar(LEC.arma) : flota(e); });
function soltar() { const s = LEC.sel; LEC.sel = null; $('#flot')?.remove(); if (s) capa(s.p); }
const textoSel = () => { const s = LEC.sel; return !s ? '' : s.zona ? texto(LEC.o.pal(s.p).filter((w) => w.x + w.w / 2 > s.zona[0] && w.x + w.w / 2 < s.zona[0] + s.zona[2] && w.y + w.h / 2 > s.zona[1] && w.y + w.h / 2 < s.zona[1] + s.zona[3])) : texto(LEC.o.pal(s.p).slice(s.a, s.b + 1)); };
function flota(m) {
  $('#flot')?.remove(); const f = document.createElement('div'); f.id = 'flot'; f.innerHTML = COL.map((c, n) => c ? `<button data-c="${n}" title="${c} (${n})" aria-label="${c}"><i class="dot d${n}"></i></button>` : '').join('') + `<button data-x="copia">Copiar</button><button data-x="res">Al resumen</button>`; document.body.append(f);
  f.style.left = Math.max(8, Math.min(innerWidth - f.offsetWidth - 8, m.clientX - f.offsetWidth / 2)) + 'px'; f.style.top = Math.min(innerHeight - 60, m.clientY + 14) + 'px';
  f.onclick = async (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.c) return marcar(+b.dataset.c); const t = textoSel(), p = LEC.sel.p; if (b.dataset.x === 'copia') { await navigator.clipboard.writeText(t); aviso('Copiado'); } else await alResumen(t, LEC.d.id, p); soltar(); };
}
async function marcar(c) {
  const s = LEC.sel; if (!s) return; const ws = s.zona ? [] : LEC.o.pal(s.p).slice(s.a, s.b + 1), ts = LEC.d.temas;
  const m = { id: nuevoId(), doc: LEC.d.id, p: s.p, color: c, rec: s.zona ? 1 : 0, r: s.zona ? [s.zona] : renglones(ws), t: textoSel(), nota: '', tema: ts.length === 1 ? ts[0] : ts.includes(LEC.tema) ? LEC.tema : '', creado: Date.now() };
  soltar(); await pon('marcas', m); if (LEC.tab === 'marcas') activa(m.id, true); else { capa(m.p); panelTabs(); }
}
function activa(id, quieto) { const a = nom('marcas', LEC.act), m = nom('marcas', id); LEC.act = id; if (a) capa(a.p); if (m) { capa(m.p); if (!quieto && ![...LEC.vis.keys()].includes(m.p)) irPag(m.p, m.r[0][1]); } panel(); $('.mk.on')?.scrollIntoView({ block: 'nearest' }); }
/* OCR */
async function ocr(p) { const o = LEC.o, x = hojaDe(p), a = x && $('.ocr', x); if (a) a.textContent = 'Leyendo el texto…'; try { const n = await o.ocr(p); if (LEC.o === o) { if (a) a.remove(); capa(p); if (!n) aviso(`No se encontró texto en la página ${p}.`); botonOcr(); } } catch (e) { a?.remove(); throw e; } }
const faltan = () => { const r = []; for (let p = 1; p <= LEC.d.paginas; p++) if (LEC.o.sinTexto(p)) r.push(p); return r; };
function botonOcr() { const b = $('#bocr'); if (!b || !LEC.o) return; const n = faltan().length; b.hidden = !n && !LEC.leyendo; b.textContent = LEC.leyendo ? `Leyendo: faltan ${n} · Detener` : n === 1 ? 'Leer la página escaneada' : `Leer las ${n} escaneadas`; }
async function ocrTodo() {
  if (LEC.leyendo) { LEC.leyendo = null; return botonOcr(); } const o = LEC.o, k = LEC.leyendo = {}, l = faltan(); l.sort((a, b) => (a < LEC.pag) - (b < LEC.pag) || a - b); botonOcr();
  try { for (const p of l) { if (LEC.o !== o || LEC.leyendo !== k) break; if (o.sinTexto(p)) await ocr(p); } } finally { if (LEC.leyendo === k) { LEC.leyendo = null; if (LEC.o === o) { botonOcr(); aviso('Lectura terminada. Coteje siempre con la página: el OCR puede confundir letras.'); } } }
}

/* ---------- panel derecho ---------- */
const marcasDoc = () => S.marcas.filter((m) => m.doc === LEC.d.id).sort((a, b) => a.p - b.p || a.r[0][1] - b.r[0][1]);
function panelTabs() { const n = marcasDoc().length, t = S.tarjetas.filter((x) => x.doc === LEC.d.id).length; $('#pan .tabs').innerHTML = [['resumen', 'Mi resumen'], ['marcas', `Marcas ${n || ''}`], ['tarjetas', `Tarjetas ${t || ''}`]].map(([k, x]) => `<button data-a="tab" data-t="${k}" class="${LEC.tab === k ? 'on' : ''}">${x}</button>`).join(''); }
function panel() {
  const z = $('#pan'); if (!z) return; const y = $('.cuerpo', z)?.scrollTop || 0; z.innerHTML = '<div class="tabs"></div><div class="cont" style="display:contents"></div>'; panelTabs(); const c = $('.cont', z);
  if (LEC.tab === 'resumen') { const l = S.resumenes.filter((r) => r.doc === LEC.d.id).sort((a, b) => b.mod - a.mod); const r = l.find((x) => x.id === LEC.res) || l[0]; LEC.res = r?.id; return editor(c, r, l); }
  if (LEC.tab === 'tarjetas') { const l = S.tarjetas.filter((t) => t.doc === LEC.d.id); c.innerHTML = `<div class="cuerpo">${l.map(filaTar).join('') || '<p class="s" style="padding:20px">Cree tarjetas desde una marca o con «Nueva tarjeta».</p>'}</div><div class="pie"><button class="btn" data-a="tarjeta">${i('mas')}Nueva tarjeta</button></div>`; return; }
  const l = marcasDoc().filter((m) => !LEC.filtro || m.color === LEC.filtro);
  c.innerHTML = `<div class="edh">${COL.map((x, n) => x ? `<button data-a="filtro" data-c="${n}" title="Ver solo ${x}" aria-label="Ver solo ${x}" style="${LEC.filtro === n ? 'background:var(--acs)' : ''}"><i class="dot d${n}" style="display:inline-block"></i> <small>${marcasDoc().filter((m) => m.color === n).length}</small></button>` : '').join('')}</div><div class="cuerpo">${l.map((m) => filaMarca(m, m.id === LEC.act)).join('') || '<p class="s" style="padding:20px">Arrastre sobre el texto y elija un color, o use las teclas 1 a 5.</p>'}</div>`; $('.cuerpo', c).scrollTop = y;
}
const cita = (doc, p) => `${esc(nom('docs', doc)?.nombre || 'Documento eliminado')}, p. ${p}`;
const filaMarca = (m, on, conDoc) => `<div class="mk ${on ? 'on' : ''}" data-a="marca" data-id="${m.id}"><span class="f"><i class="dot d${m.color}"></i><b>${COL[m.color]}</b><small class="sep cor">${conDoc ? cita(m.doc, m.p) : `p. ${m.p}`}</small></span><p>${esc(m.t) || '<span class="s">Recuadro sin texto</span>'}</p>${on ? `<textarea class="nt" data-id="${m.id}" rows="2" placeholder="Comentario" aria-label="Comentario" style="margin:8px 0">${esc(m.nota)}</textarea><div class="f fw"><select class="mc" data-id="${m.id}" aria-label="Tipo" style="width:150px">${COL.map((c, n) => c ? `<option value="${n}" ${n === m.color ? 'selected' : ''}>${c}</option>` : '').join('')}</select><select class="mt" data-id="${m.id}" aria-label="Tema" style="width:170px">${opTemas(m.tema)}</select></div><div class="f fw" style="margin-top:8px"><button class="btn" data-a="mres" data-id="${m.id}">Al resumen</button><button class="btn" data-a="mtar" data-id="${m.id}">Crear tarjeta</button><button class="btn x" data-a="mborra" data-id="${m.id}">Eliminar</button></div>` : m.nota ? `<p class="nota">${esc(m.nota)}</p>` : ''}</div>`;
main.addEventListener('change', async (e) => { const t = e.target, m = nom('marcas', t.dataset?.id); if (!m || !t.matches('.mc,.mt')) return; if (t.matches('.mc')) m.color = +t.value; else { m.tema = t.value; LEC.tema = t.value; } await pon('marcas', m); if (LEC.d) { capa(m.p); panel(); } });
main.addEventListener('input', (e) => { const t = e.target; if (!t.matches('.nt')) return; const m = nom('marcas', t.dataset.id); m.nota = t.value; clearTimeout(t.r); t.r = setTimeout(() => pon('marcas', m), 400); });

/* ---------- resúmenes ---------- */
const RES = { t: 0, r: null };
async function guardaRes() { clearTimeout(RES.t); const r = RES.r; if (!r?.sucio) return; delete r.sucio; await pon('resumenes', r); const g = $('#gu'); if (g) g.textContent = `Guardado ${new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}`; }
const ensucia = () => { RES.r.sucio = 1; const g = $('#gu'); if (g) g.textContent = 'Guardando…'; clearTimeout(RES.t); RES.t = setTimeout(guardaRes, 500); };
addEventListener('pagehide', guardaRes); document.addEventListener('visibilitychange', () => document.hidden && guardaRes());
function editor(z, r, lista) {
  guardaRes(); RES.r = r;
  if (!r) { z.innerHTML = `<div class="cuerpo"><div style="padding:24px 28px" class="g"><h2>Todavía no hay un resumen de este libro</h2><p class="s">Puede escribirlo desde cero o empezar con todo lo que marcó, ordenado por página.</p><div class="f fw"><button class="btn p" data-a="nuevores">Escribir uno</button><button class="btn" data-a="demarcas">Armarlo con mis marcas</button></div></div></div>`; return; }
  z.innerHTML = `${lista?.length ? `<div class="edh" style="gap:8px"><select id="cr" aria-label="Resumen" style="flex:1">${lista.map((x) => `<option value="${x.id}" ${x.id === r.id ? 'selected' : ''}>${esc(x.titulo || 'Sin título')}</option>`).join('')}</select><button data-a="nuevores" title="Nuevo resumen" aria-label="Nuevo resumen">+</button></div>` : ''}<div class="edh" id="bh"><button data-f="h2">Título</button><button data-f="h3">Subtítulo</button><button data-f="p">Texto</button><button data-f="bold" aria-label="Negrita"><b>N</b></button><button data-f="italic" aria-label="Cursiva"><i>C</i></button><button data-f="underline" aria-label="Subrayado"><u>S</u></button><button data-f="insertUnorderedList">• Lista</button><button data-f="insertOrderedList">1. Lista</button><button data-f="undo" aria-label="Deshacer">↶</button><button data-f="redo" aria-label="Rehacer">↷</button></div><div class="cuerpo"><input class="tit" id="rt" aria-label="Título del resumen" placeholder="Título" value="${esc(r.titulo)}"><div class="ed" id="ed" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Resumen" data-v="Escriba aquí su resumen…">${D.limpiar(r.html)}</div></div><div class="pie"><button class="btn" data-a="insertar">Insertar marca</button><button class="btn" data-a="word">Exportar a Word</button><select id="rtm" aria-label="Tema del resumen" style="width:170px">${opTemas(r.tema)}</select><button class="btn x" data-a="borrares">Eliminar</button><small class="sep" id="gu">Guardado</small></div>`;
  const ed = $('#ed', z); document.execCommand('defaultParagraphSeparator', false, 'p');
  ed.oninput = () => { r.html = D.limpiar(ed.innerHTML); ensucia(); }; $('#rt', z).oninput = (e) => { r.titulo = e.target.value; ensucia(); }; $('#rtm', z).onchange = (e) => { r.tema = e.target.value; ensucia(); };
  ed.onpaste = (e) => { e.preventDefault(); const h = e.clipboardData.getData('text/html'), t = e.clipboardData.getData('text/plain'); document.execCommand('insertHTML', false, h ? D.limpiar(h) : D.deTexto(t)); };
  ed.onblur = () => { const s = getSelection(); if (s.rangeCount && ed.contains(s.anchorNode)) RES.rg = s.getRangeAt(0).cloneRange(); };
  ed.onclick = (e) => { const c = e.target.closest('.ci'); if (c) irCita(c.dataset.doc, +c.dataset.p); };
  $('#bh', z).onpointerdown = (e) => { const b = e.target.closest('button'); if (!b) return; e.preventDefault(); ed.focus(); const f = b.dataset.f; if (/^(h2|h3|p)$/.test(f)) document.execCommand('formatBlock', false, f); else document.execCommand(f); };
  $('#bh', z).onclick = (e) => { if (e.detail === 0) e.target.closest('button')?.onpointerdown?.(e); };
  const cr = $('#cr', z); if (cr) cr.onchange = async () => { await guardaRes(); LEC.res = cr.value; panel(); };
}
function irCita(doc, p) { if (!nom('docs', doc)) return aviso('Ese libro ya no está en la biblioteca.'); if (LEC.d?.id === doc) irPag(p); else location.hash = `leer/${doc}/${p}`; }
const htmlCita = (doc, p) => `<span class="ci" contenteditable="false" data-doc="${doc}" data-p="${p}">${cita(doc, p)}</span>`;
async function nuevoRes(html = '', titulo, tema) { await guardaRes(); const d = LEC.d, r = { id: nuevoId(), titulo: titulo ?? (d ? d.nombre : ''), html, doc: d?.id || '', tema: tema ?? (d?.temas.length === 1 ? d.temas[0] : ''), creado: Date.now() }; await pon('resumenes', r); return r; }
async function alResumen(t, doc, p) {
  const h = `<p>${esc(t)} ${htmlCita(doc, p)}</p>`; if (LEC.d && LEC.tab !== 'resumen') { LEC.tab = 'resumen'; panel(); }
  if (!RES.r) { const r = await nuevoRes(h); LEC.res = r.id; panel(); } else {
    const ed = $('#ed'); ed.focus(); const dentro = RES.rg && ed.contains(RES.rg.startContainer) && RES.rg.startContainer !== ed;
    if (dentro) { const s = getSelection(); s.removeAllRanges(); s.addRange(RES.rg); document.execCommand('insertHTML', false, ` ${esc(t)} ${htmlCita(doc, p)}&nbsp;`); }
    else { ed.insertAdjacentHTML('beforeend', h); ed.lastElementChild.scrollIntoView({ block: 'nearest' }); }
    RES.r.html = D.limpiar(ed.innerHTML); ensucia();
  }
  aviso('Agregado al resumen');
}
const deMarcas = (ms) => ms.map((m) => `<p><b>${COL[m.color]}:</b> ${esc(m.t || 'Recuadro')} ${htmlCita(m.doc, m.p)}${m.nota ? `<br><i>${esc(m.nota)}</i>` : ''}</p>`).join('');
async function insertar() {
  const r = RES.r, ms = LEC.d ? marcasDoc() : S.marcas.filter((m) => !r.tema || m.tema === r.tema); if (!ms.length) return aviso('Todavía no hay marcas para insertar.');
  const q = await ventana(`<h2>Insertar marca</h2><div style="max-height:52vh;overflow:auto" class="g">${ms.map((m) => `<label class="r" style="align-items:flex-start"><input type="radio" name="m" value="${m.id}" required><span><i class="dot d${m.color}" style="display:inline-block"></i> ${esc(m.t || 'Recuadro')}<br><small>${cita(m.doc, m.p)}</small></span></label>`).join('')}</div>`, { ok: 'Insertar' });
  if (q?.m) { const m = nom('marcas', q.m); alResumen(m.t || 'Recuadro', m.doc, m.p); }
}
function resumenes() {
  RES.r = null; const l = [...S.resumenes].sort((a, b) => b.mod - a.mod);
  main.innerHTML = cab('Resúmenes', `<button class="btn p" data-a="nuevosuelto">${i('mas')}Nuevo resumen</button>`) + `<div class="pg"><div class="an">${l.length ? `<div class="blk" style="padding:4px 20px">${l.map((r) => `<div class="row"><span><a href="#resumen/${r.id}"><b>${esc(r.titulo || 'Sin título')}</b></a><br><small>${[nom('temas', r.tema)?.nombre, nom('docs', r.doc)?.nombre].filter(Boolean).map(esc).join(' · ')}</small></span><small class="sep nw">${new Date(r.mod).toLocaleDateString('es-AR')}</small></div>`).join('')}</div>` : '<div class="vacio"><h2>Todavía no hay resúmenes</h2><p class="s">Se escriben al lado del libro, o aquí si juntan varios.</p></div>'}</div></div>`;
}
function verResumen(id) { const r = nom('resumenes', id); if (!r) { location.hash = 'resumenes'; return; } main.innerHTML = cab(`Resumen`, `<a class="btn" style="text-decoration:none" href="#resumenes">Todos</a><button class="btn p" data-a="clauderes">${i('cla')}Preparar para Claude</button>`) + `<div style="flex:1;min-height:0;display:flex;flex-direction:column;background:var(--papel);width:min(920px,100%);margin:0 auto" id="solo"></div>`; editor($('#solo'), r); }

/* ---------- temario ---------- */
function temario() {
  const c = S.aj.concurso ?? 1, l = S.temas.filter((t) => t.conc === c).sort((a, b) => a.orden - b.orden), pr = l.length ? Math.round(l.reduce((s, t) => s + t.av, 0) / l.length) : 0;
  main.innerHTML = cab('Temario', `<button class="btn" data-a="pegatemas">Pegar una lista</button><button class="btn p" data-a="nuevotema">${i('mas')}Nuevo tema</button>`) + `<div class="tabs" style="background:var(--papel)">${CONC.map((x, n) => `<button data-a="conc" data-n="${n}" class="${n === c ? 'on' : ''}">${x}</button>`).join('')}</div><div class="pg"><div class="an">${l.length ? `<div class="f" style="margin-bottom:16px"><b>${pr}%</b><div class="bar" style="flex:1;max-width:420px"><i style="width:${pr}%"></i></div></div><div class="blk" style="padding:4px 20px">${l.map((t, k) => `<div class="row"><span style="flex:1"><a href="#tema/${t.id}"><b>${esc(t.nombre)}</b></a><br><small>${sg(S.marcas.filter((m) => m.tema === t.id).length, 'marca', 'marcas')} · ${sg(S.resumenes.filter((m) => m.tema === t.id).length, 'resumen', 'resúmenes')} · ${sg(S.tarjetas.filter((m) => m.tema === t.id).length, 'tarjeta', 'tarjetas')}</small></span><select class="av" data-id="${t.id}" aria-label="Avance de ${esc(t.nombre)}" style="width:170px">${AV.map(([n, x]) => `<option value="${n}" ${n === t.av ? 'selected' : ''}>${x}</option>`).join('')}</select><button class="ic" data-a="sube" data-id="${t.id}" ${k ? '' : 'disabled'} aria-label="Subir">↑</button><button class="ic" data-a="editatema" data-id="${t.id}">Editar</button></div>`).join('')}</div>` : `<div class="vacio"><h2>Temario de ${CONC[c]}</h2><p class="s">Pegue el temario del llamado, un tema por renglón, o agréguelos de a uno.</p><button class="btn p" data-a="pegatemas">Pegar una lista</button></div>`}</div></div>`;
  $$('.av').forEach((s) => { s.onchange = async () => { const t = nom('temas', s.dataset.id); t.av = +s.value; await pon('temas', t); temario(); }; });
}
const agregaTema = (n) => pon('temas', { id: nuevoId(), conc: S.aj.concurso ?? 1, nombre: n, av: 0, orden: Date.now() + Math.random() });
function tema(id) {
  const t = nom('temas', id); if (!t) { location.hash = 'temario'; return; } const ms = S.marcas.filter((m) => m.tema === id && (!LEC.ft || m.color === LEC.ft)), rs = S.resumenes.filter((r) => r.tema === id), ts = S.tarjetas.filter((x) => x.tema === id), ds = S.docs.filter((d) => d.temas.includes(id)), to = S.marcas.filter((m) => m.tema === id);
  main.innerHTML = cab(esc(t.nombre), `<button class="btn" data-a="temaword" data-id="${id}">Exportar a Word</button><button class="btn p" data-a="claudetema" data-id="${id}">${i('cla')}Preparar para Claude</button>`) + `<div class="her">${COL.map((c, n) => c ? `<button class="chip ${LEC.ft === n ? 'on' : ''}" data-a="ft" data-c="${n}"><i class="dot d${n}"></i>${c} <small>${to.filter((m) => m.color === n).length}</small></button>` : '').join('')}</div><div class="pg"><div class="an g ini"><div class="blk" style="padding:0;overflow:hidden">${ms.map((m) => filaMarca(m, false, true)).join('') || '<p class="s" style="padding:20px">Las marcas que asigne a este tema aparecen aquí, vengan del libro que vengan.</p>'}</div><div class="g"><div class="blk"><h3>Resúmenes</h3>${rs.map((r) => `<div class="row"><a href="#resumen/${r.id}">${esc(r.titulo || 'Sin título')}</a></div>`).join('')}<button class="btn" style="margin-top:10px" data-a="restema" data-id="${id}">Nuevo con estas marcas</button></div><div class="blk"><h3>Libros</h3>${ds.map((d) => `<div class="row"><a href="#leer/${d.id}">${esc(d.nombre)}</a></div>`).join('') || '<p class="s" style="margin-top:8px">Vincule libros desde la biblioteca, en «Nombre y temas».</p>'}</div><div class="blk"><h3>Tarjetas</h3><p style="margin:8px 0 10px">${sg(ts.length, 'tarjeta', 'tarjetas')}</p><button class="btn" data-a="tartema" data-id="${id}">${i('mas')}Nueva tarjeta</button></div></div></div></div>`;
}

/* ---------- tarjetas y repaso ---------- */
const filaTar = (t) => `<div class="mk" data-a="editatar" data-id="${t.id}"><b>${esc(t.preg)}</b><p>${esc(t.resp)}</p><small>${t.vence <= hoy() ? 'Para hoy' : `Próximo repaso: ${D.fecha(t.vence)}`}</small></div>`;
async function tarjeta(t, ini = {}) {
  const x = t || ini; const r = await ventana(`<h2>${t ? 'Tarjeta' : 'Nueva tarjeta'}</h2><label>Pregunta<textarea name="p" rows="2" required>${esc(x.preg)}</textarea></label><label>Respuesta<textarea name="r" rows="4" required>${esc(x.resp)}</textarea></label><label>Tema<select name="t">${opTemas(x.tema)}</select></label>`, { extra: t ? '<button class="btn x" value="borra" formnovalidate style="margin-right:auto">Eliminar</button>' : '', listo: (f) => f.p.focus() });
  if (t && dlg.returnValue === 'borra') return saca('tarjetas', t, 'Tarjeta eliminada', refresca);
  if (!r) return; await pon('tarjetas', { doc: '', pag: 0, vence: hoy(), int: 0, fac: 2.5, ...x, id: t?.id || nuevoId(), preg: r.p.trim(), resp: r.r.trim(), tema: r.t }); refresca(); if (!t) aviso('Tarjeta creada');
}
function refresca() { const v = location.hash.slice(1).split('/')[0]; if (v === 'leer') { panel(); nav('biblioteca'); } else ir(); }
const REP = { cola: null, ver: false };
const prox = (t, n) => { const f = t.fac || 2.5; return n === 1 ? 0 : !t.int ? [0, 0, 1, 3, 7][n] : Math.min(365, Math.max(t.int + n - 1, Math.round(t.int * [0, 0, 1.2, f, f * 1.35][n]))); };
function repaso() { REP.cola = vencen().sort((a, b) => a.vence < b.vence ? -1 : 1).map((t) => t.id); REP.total = REP.cola.length; REP.ver = false; pintaRep(); }
function pintaRep() {
  while (REP.cola.length && !nom('tarjetas', REP.cola[0])) REP.cola.shift();
  const t = nom('tarjetas', REP.cola[0]), n = S.tarjetas.length;
  main.innerHTML = cab('Repaso', `<button class="btn" data-a="todastar">Ver todas (${n})</button><button class="btn" data-a="tarjeta">${i('mas')}Nueva tarjeta</button>`) + (t ? `<div class="bar" style="border-radius:0;flex:none"><i style="width:${Math.round((1 - REP.cola.length / REP.total) * 100)}%"></i></div><div class="pg" style="display:grid;justify-items:center;align-content:center;gap:22px"><div class="blk tar"><span class="s">${esc(nom('temas', t.tema)?.nombre || 'Sin tema')} · ${sg(REP.cola.length, 'pendiente', 'pendientes')}</span><h1 style="margin-top:12px">${esc(t.preg)}</h1>${REP.ver ? `<div class="res">${esc(t.resp)}</div>${nom('docs', t.doc) ? `<p style="margin-top:16px"><a class="ci" href="#leer/${t.doc}/${t.pag}">${cita(t.doc, t.pag)}</a></p>` : ''}` : ''}</div><div class="f fw">${REP.ver ? [['No la sabía', 3], ['Me costó', 2], ['La sabía', 4], ['Muy fácil', 1]].map(([x, c], k) => { const d = prox(t, k + 1); return `<button class="btn" data-a="nota" data-n="${k + 1}" style="padding:10px 18px"><i class="dot d${c}"></i><span>${x}<br><small>${d ? sg(d, 'día', 'días') : 'hoy'}</small></span><span class="k">${k + 1}</span></button>`; }).join('') : `<button class="btn p" data-a="muestra" style="padding:12px 26px">Ver la respuesta <span class="k">Espacio</span></button>`}</div></div>` : `<div class="pg"><div class="vacio an"><h2>${n ? 'Listo por hoy' : 'Todavía no hay tarjetas'}</h2><p class="s">${n ? `Próximo repaso: ${D.fecha(S.tarjetas.map((x) => x.vence).sort()[0])}` : 'Cree una desde cualquier marca de un libro.'}</p></div></div>`);
}
async function califica(n) { const t = nom('tarjetas', REP.cola[0]); if (!t || !REP.ver) return; const d = prox(t, n); REP.ver = false; REP.cola.shift(); if (n === 1) { t.int = 0; t.fac = Math.max(1.3, (t.fac || 2.5) - .2); t.vence = hoy(); REP.cola.push(t.id); } else { t.fac = Math.max(1.3, (t.fac || 2.5) + [0, 0, -.15, 0, .15][n]); t.int = d; t.vence = hoy(d); } t.reps = (t.reps || 0) + 1; await pon('tarjetas', t); nav('repaso'); pintaRep(); }

/* ---------- preparar para Claude ---------- */
const PED = [['resumen', 'Borrador de resumen', 'Hacé un borrador de resumen para estudiar, con títulos y subtítulos.'], ['preguntas', 'Preguntas de examen', 'Armá 10 preguntas de examen de oposición, de menor a mayor dificultad, cada una con su respuesta breve.'], ['tarjetas', 'Tarjetas de repaso', 'Armá tarjetas de repaso. Escribí cada una exactamente así, sin numerar ni agregar otra cosa:\nP: pregunta\nR: respuesta'], ['corregir', 'Corregir mi resumen', 'Revisá mi resumen: marcá errores, omisiones importantes respecto de las marcas y partes confusas. No lo reescribas entero.']];
async function claude({ titulo, ms, res, temaId }) {
  const l = ms.filter((m) => m.t || m.nota); if (!l.length && !res) return aviso('Primero marque algo del texto o escriba un resumen.');
  const arma = (k) => `${PED.find((x) => x[0] === k)[2]}\n\nEs para un concurso de ${CONC[S.aj.concurso ?? 1]} del Ministerio Público de la Acusación de Santa Fe, Argentina.\nTema: ${titulo}.\n\nReglas:\n- Usá solo el material de abajo. Si algo no surge de él, decilo en lugar de completarlo.\n- Citá documento y página en cada afirmación.\n${l.length ? `\nMARCAS (${l.length})\n${l.map((m) => `[${COL[m.color]}] ${m.t || '(recuadro)'} (${nom('docs', m.doc)?.nombre || 'Documento'}, p. ${m.p})${m.nota ? `\n   Mi comentario: ${m.nota}` : ''}`).join('\n')}\n` : ''}${res && k0() === 'corregir' ? `\nMI RESUMEN\n${D.plano(res.html)}\n` : ''}`;
  const k0 = () => $('[name=k]:checked', dlg)?.value || 'resumen';
  await ventana(`<h2>Preparar para Claude</h2><p class="s">Se copia el pedido con ${sg(l.length, 'marca', 'marcas')} y sus páginas. Usted lo pega en su chat de Claude y trae la respuesta. No tiene costo adicional.</p><div class="g" style="grid-template-columns:1fr 1fr;gap:8px">${PED.map(([k, t], n) => `<label class="r"><input type="radio" name="k" value="${k}" ${n ? '' : 'checked'} ${k === 'corregir' && !res ? 'disabled' : ''}>${t}</label>`).join('')}</div><label>Pedido (se puede modificar)<textarea id="ped" rows="11"></textarea></label><div class="f fw"><button type="button" class="btn p" id="cp">Copiar el pedido</button><a class="btn" style="text-decoration:none" href="https://claude.ai/new" target="_blank" rel="noopener noreferrer">Abrir Claude</a><button type="button" class="btn" id="pg">Pegar la respuesta</button></div>`, { ok: '', grande: true, listo: (f) => {
    const p = $('#ped', f), pone = () => { p.value = arma(k0()); }; pone(); $$('[name=k]', f).forEach((r) => { r.onchange = pone; });
    $('#cp', f).onclick = async () => { try { await navigator.clipboard.writeText(p.value); } catch { p.select(); document.execCommand('copy'); } $('#cp', f).textContent = 'Copiado'; }; $('#pg', f).onclick = () => { const k = k0(); setTimeout(() => pegar(k, titulo, temaId).catch(falla)); dlg.close(); };
  } });
}
async function pegar(k, titulo, temaId) {
  const r = await ventana(`<h2>Pegar la respuesta de Claude</h2><textarea name="t" rows="13" required placeholder="Pegue aquí la respuesta (Ctrl + V)" aria-label="Respuesta"></textarea><p class="s">${k === 'tarjetas' ? 'Se crean las tarjetas con el formato P: y R:.' : 'Se guarda como un resumen nuevo. No modifica los que ya escribió.'} Coteje el contenido con los libros antes de estudiarlo.</p>`, { ok: 'Guardar', grande: true, listo: (f) => f.t.focus() }); if (!r?.t.trim()) return;
  if (k === 'tarjetas') { const l = [...r.t.replace(/\*\*/g, '').matchAll(/^\s*(?:[-*]\s*)?P(?:regunta)?\s*:\s*([\s\S]+?)\n\s*(?:[-*]\s*)?R(?:espuesta)?\s*:\s*([\s\S]+?)(?=\n\s*(?:[-*]\s*)?P(?:regunta)?\s*:|$(?![\s\S]))/gim)]; if (!l.length) return aviso('No se encontraron tarjetas con el formato «P:» y «R:».', { mal: true });
    for (const m of l) await pon('tarjetas', { id: nuevoId(), preg: m[1].trim(), resp: m[2].trim(), tema: temaId || '', doc: '', pag: 0, vence: hoy(), int: 0, fac: 2.5 }); refresca(); return aviso(`${sg(l.length, 'tarjeta creada', 'tarjetas creadas')}`); }
  const x = await nuevoRes(D.deTexto(r.t), `${titulo} (${PED.find((q) => q[0] === k)[1].toLowerCase()}, Claude)`, temaId || ''); if (LEC.d) { LEC.res = x.id; LEC.tab = 'resumen'; panel(); } else location.hash = `resumen/${x.id}`;
}

/* ---------- búsqueda ---------- */
async function buscador(soloDoc) {
  let v = 0; await ventana(`<label><b>Buscar ${soloDoc ? 'en este libro' : 'en todo'}</b><input id="q" type="search" autocomplete="off" placeholder="No importan las tildes ni las mayúsculas"></label><div id="qr" style="min-height:180px;max-height:58vh;overflow:auto"><p class="s">Escriba al menos 3 letras. Las páginas escaneadas se incluyen después de leerlas con el OCR.</p></div>`, { ok: '', grande: true, listo: (f) => {
    const q = $('#q', f); q.focus(); f.onsubmit = (e) => { if (e.submitter?.value !== '') e.preventDefault(); }; let t; q.oninput = () => { clearTimeout(t); t = setTimeout(async () => {
      const x = q.value.trim(), k = ++v, z = $('#qr', f); if (x.length < 3) return; const ps = norma(x).split(/\s+/), tiene = (s) => { const n = norma(s); return ps.every((w) => n.includes(w)); }; let h = '', tot = 0;
      if (!soloDoc) { const o = [...S.temas.filter((r) => tiene(r.nombre)).map((r) => [`#tema/${r.id}`, 'Tema', r.nombre]), ...S.resumenes.filter((r) => tiene(r.titulo + ' ' + D.plano(r.html))).map((r) => [`#resumen/${r.id}`, 'Resumen', r.titulo || 'Sin título']), ...S.marcas.filter((m) => m.nota && tiene(m.nota)).map((m) => [`#leer/${m.doc}/${m.p}`, 'Comentario', m.nota]), ...S.tarjetas.filter((c) => tiene(c.preg + ' ' + c.resp)).map((c) => ['', 'Tarjeta', c.preg])]; h = o.slice(0, 40).map(([u, a, b]) => `<div class="row"><small style="width:86px">${a}</small>${u ? `<a href="${u}" class="ira">${esc(b)}</a>` : esc(b)}</div>`).join(''); tot += o.length; }
      for (const d of soloDoc ? [LEC.d] : S.docs) { const ts = (soloDoc ? [...LEC.o.txt.values()] : await D.textosDe(d.id)).sort((a, b) => a.p - b.p); if (k !== v) return; let n = 0, l = '';
        for (const g of ts) for (const e of buscarEn(g.pal, x)) { n++; if (n <= (soloDoc ? 200 : 12)) l += `<div class="row"><small style="width:60px;flex:none">p. ${g.p}</small><a class="ira" href="#leer/${d.id}/${g.p}" data-p="${g.p}" data-q="${e.a}-${e.b}">${esc(texto(g.pal.slice(Math.max(0, e.a - 9), e.a)))} <mark>${esc(texto(g.pal.slice(e.a, e.b + 1)))}</mark> ${esc(texto(g.pal.slice(e.b + 1, e.b + 11)))}</a></div>`; }
        if (n) { tot += n; h += `<p style="margin:14px 0 2px"><b>${esc(d.nombre)}</b> <small>${sg(n, 'coincidencia', 'coincidencias')}</small></p>${l}`; } }
      if (k === v) z.innerHTML = h || '<p class="s">No se encontró nada.</p>';
    }, 220); };
    $('#qr', f).onclick = (e) => { const a = e.target.closest('.ira'); if (!a) return; e.preventDefault(); const u = a.getAttribute('href'); dlg.close(); const [m, b] = (a.dataset.q || '').split('-').map(Number), p = +a.dataset.p; if (LEC.d && u.startsWith(`#leer/${LEC.d.id}/`)) { const s = p ? { p, a: m, b } : null; const viejo = LEC.enc; LEC.enc = s ? [s] : []; viejo.forEach((o) => capa(o.p)); const pg = p || +u.split('/')[2]; if (s) capa(p); irPag(pg, s ? LEC.o.pal(p)[m].y : 0); } else location.hash = u.slice(1); };
  } });
}

/* ---------- copia de seguridad ---------- */
async function copias() {
  const e = await navigator.storage?.estimate?.().catch(() => null), mb = (n) => n > 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.round(n / 1e6)} MB`;
  await ventana(`<h2>Copia de seguridad</h2><p>Sus libros, marcas y resúmenes están guardados <b>solo en este navegador</b>. Si borra los datos de Chrome, se pierden. Haga una copia cada tanto y guárdela en otro lugar.</p><p class="s">${S.aj.copia ? `Última copia: ${new Date(S.aj.copia).toLocaleString('es-AR', { dateStyle: 'long', timeStyle: 'short' })}` : 'Todavía no hizo ninguna copia.'}${e ? ` · Ocupado: ${mb(e.usage)}` : ''}</p><div class="f fw"><button type="button" class="btn p" id="ch">Descargar una copia</button><button type="button" class="btn" id="cr2">Recuperar una copia</button></div><p class="s">También sirve para pasar todo a otra computadora. Al recuperar, se suma a lo que ya hay; si algo está en los dos lados, queda lo modificado más tarde.</p>`, { ok: '', listo: (f) => {
    $('#ch', f).onclick = async (ev) => { const b = ev.target; b.disabled = true; try { await guardaRes(); const z = await D.copia((n, t) => { b.textContent = `Guardando ${n} de ${t}…`; }); D.bajar(z, `Argos Estudio - copia ${hoy()}.zip`, 'application/zip'); await ajuste('copia', Date.now()); b.textContent = 'Copia descargada'; } catch (x) { falla(x); b.disabled = false; b.textContent = 'Descargar una copia'; } };
    $('#cr2', f).onclick = () => elegir('.zip', false, async ([x]) => { if (!x) return; dlg.close(); try { const a = aviso('Recuperando…'); const n = await D.restaurar(x); a.remove(); await cargaTodo(); if (LEC.d) await cerrarLector(); await ir(); aviso(n ? `Copia recuperada: ${sg(n, 'elemento', 'elementos')}` : 'La copia no tenía nada más nuevo que lo que ya está aquí.'); } catch (y) { falla(y); } });
  } });
}

/* ---------- botones ---------- */
const AC = {
  examen, titulo, fcon: (b) => { CON.f = b.dataset.v; return concursos(); }, usaexamen: async (b) => { await ajuste('examen', b.dataset.f); aviso('Fecha de examen guardada'); return concursos(); }, cargar: () => elegir(ACEPTA, true, cargar), copia: copias, dudas: () => { const m = S.marcas.filter((x) => x.color === 5); if (!m.length) return aviso('No hay dudas marcadas.'); ventana(`<h2>Dudas marcadas</h2><div style="max-height:60vh;overflow:auto">${m.map((x) => `<div class="row"><a href="#leer/${x.doc}/${x.p}">${esc(x.t || x.nota || 'Recuadro')}<br><small>${cita(x.doc, x.p)}</small></a></div>`).join('')}</div>`, { ok: '', listo: (f) => { f.onclick = (e) => { if (e.target.closest('a')) dlg.close(); }; } }); },
  abre: (b) => { location.hash = `leer/${b.dataset.id}`; }, editadoc: (b) => editaDoc(b.dataset.id), buscadoc: () => LEC.o && buscador(true),
  arma: (b) => { const c = +b.dataset.c; if (LEC.sel) return marcar(c); LEC.arma = LEC.arma === c ? 0 : c; $$('.her [data-a=arma]').forEach((x) => { x.classList.toggle('on', +x.dataset.c === LEC.arma); x.setAttribute('aria-pressed', +x.dataset.c === LEC.arma); }); },
  recuadro: (b) => { LEC.rec = !LEC.rec; b.classList.toggle('on', LEC.rec); $$('.hoja').forEach((h) => h.classList.toggle('rec', LEC.rec)); }, zm: () => { zoom = Math.max(.5, zoom - .15); LEC.o && medir(); }, zp: () => { zoom = Math.min(2.6, zoom + .15); LEC.o && medir(); },
  ocr: (b) => ocr(+b.dataset.p), ocrtodo: ocrTodo, tab: async (b) => { await guardaRes(); RES.rg = null; LEC.tab = b.dataset.t; panel(); }, filtro: (b) => { LEC.filtro = LEC.filtro === +b.dataset.c ? 0 : +b.dataset.c; panel(); },
  marca: (b) => { if (LEC.d) { const m = nom('marcas', b.dataset.id); if (LEC.act === m.id) return irPag(m.p, m.r[0][1]); activa(m.id, true); irPag(m.p, m.r[0][1]); } else { const m = nom('marcas', b.dataset.id); location.hash = `leer/${m.doc}/${m.p}`; } },
  mres: (b) => { const m = nom('marcas', b.dataset.id); return alResumen(m.t || m.nota || 'Recuadro', m.doc, m.p); }, mtar: (b) => { const m = nom('marcas', b.dataset.id); return tarjeta(null, { preg: m.nota.includes('?') ? m.nota : '', resp: m.t, tema: m.tema, doc: m.doc, pag: m.p }); }, mborra: (b) => { const m = nom('marcas', b.dataset.id); return saca('marcas', m, 'Marca eliminada', () => { if (LEC.d) { capa(m.p); panel(); } }); },
  tarjeta: () => tarjeta(null, LEC.d ? { doc: LEC.d.id, pag: LEC.pag, tema: LEC.d.temas.length === 1 ? LEC.d.temas[0] : '' } : {}), editatar: (b) => tarjeta(nom('tarjetas', b.dataset.id)), tartema: (b) => tarjeta(null, { tema: b.dataset.id }),
  nuevores: async () => { const r = await nuevoRes(); LEC.res = r.id; panel(); $('#ed')?.focus(); }, demarcas: async () => { const m = marcasDoc(); if (!m.length) return aviso('Todavía no hay marcas en este libro.'); const r = await nuevoRes(deMarcas(m)); LEC.res = r.id; panel(); }, nuevosuelto: async () => { const r = await nuevoRes('', ''); location.hash = `resumen/${r.id}`; }, restema: async (b) => { const t = nom('temas', b.dataset.id); const r = await nuevoRes(deMarcas(S.marcas.filter((m) => m.tema === t.id)), t.nombre, t.id); location.hash = `resumen/${r.id}`; },
  insertar, word: () => { const r = RES.r; D.bajar(D.aWord(r.titulo || 'Resumen', r.html), `${r.titulo || 'Resumen'}.docx`, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'); }, borrares: async () => { const r = RES.r; clearTimeout(RES.t); delete r.sucio; RES.r = null; await saca('resumenes', r, 'Resumen eliminado', () => { LEC.res = null; if (LEC.d) panel(); else if (location.hash.startsWith('#resumen/')) location.hash = 'resumenes'; else ir(); }); },
  temaword: (b) => { const t = nom('temas', b.dataset.id); D.bajar(D.aWord(t.nombre, S.resumenes.filter((r) => r.tema === t.id).map((r) => `<h2>${esc(r.titulo)}</h2>${r.html}`).join('') + '<h2>Marcas</h2>' + deMarcas(S.marcas.filter((m) => m.tema === t.id))), `${t.nombre}.docx`, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'); },
  ft: (b) => { LEC.ft = LEC.ft === +b.dataset.c ? 0 : +b.dataset.c; tema(location.hash.split('/')[1]); }, conc: async (b) => { await ajuste('concurso', +b.dataset.n); temario(); },
  nuevotema: async () => { const r = await ventana(`<h2>Nuevo tema</h2><label>Nombre<input name="n" required></label>`, { listo: (f) => f.n.focus() }); if (r?.n.trim()) { await agregaTema(r.n.trim()); temario(); } },
  pegatemas: async () => { const r = await ventana(`<h2>Pegar una lista de temas</h2><label>Un tema por renglón<textarea name="t" rows="11" required></textarea></label>`, { ok: 'Agregar' }); if (!r) return; const l = r.t.split(/\n/).map((x) => x.replace(/^\s*(?:[-•*]|\d+[.)-])\s*/, '').trim()).filter(Boolean); for (const x of l) await agregaTema(x); temario(); },
  editatema: async (b) => { const t = nom('temas', b.dataset.id); const r = await ventana(`<h2>Editar tema</h2><label>Nombre<input name="n" required value="${esc(t.nombre)}"></label>`, { extra: '<button class="btn x" value="borra" formnovalidate style="margin-right:auto">Eliminar</button>' }); if (dlg.returnValue === 'borra') return saca('temas', t, 'Tema eliminado. Sus marcas y resúmenes quedan.', () => location.hash === '#temario' && temario()); if (r?.n.trim()) { t.nombre = r.n.trim(); await pon('temas', t); temario(); } },
  sube: async (b) => { const l = S.temas.filter((t) => t.conc === (S.aj.concurso ?? 1)).sort((x, y) => x.orden - y.orden), k = l.findIndex((t) => t.id === b.dataset.id); if (k < 1) return; [l[k].orden, l[k - 1].orden] = [l[k - 1].orden, l[k].orden]; await pon('temas', l[k]); await pon('temas', l[k - 1]); temario(); },
  muestra: () => { REP.ver = true; pintaRep(); }, nota: (b) => califica(+b.dataset.n), todastar: () => { ventana(`<h2>Todas las tarjetas</h2><div id="tt" style="max-height:62vh;overflow:auto;margin:0 -20px">${S.tarjetas.map(filaTar).join('') || '<p class="s" style="padding:0 20px">Todavía no hay.</p>'}</div>`, { ok: '', grande: true, listo: (f) => { $('#tt', f).onclick = (e) => { const b = e.target.closest('.mk'); if (b) { dlg.close(); setTimeout(() => tarjeta(nom('tarjetas', b.dataset.id)).catch(falla)); } }; } }); },
  claude: async () => { await guardaRes(); return claude({ titulo: LEC.d.nombre, ms: marcasDoc(), res: nom('resumenes', LEC.res), temaId: LEC.d.temas.length === 1 ? LEC.d.temas[0] : '' }); }, clauderes: async () => { await guardaRes(); const r = RES.r; return claude({ titulo: r.titulo || 'Resumen', ms: S.marcas.filter((m) => r.tema ? m.tema === r.tema : r.doc && m.doc === r.doc), res: r, temaId: r.tema }); }, claudetema: (b) => { const t = nom('temas', b.dataset.id); return claude({ titulo: t.nombre, ms: S.marcas.filter((m) => m.tema === t.id), res: S.resumenes.find((r) => r.tema === t.id), temaId: t.id }); },
};
main.addEventListener('click', (e) => { if (e.target.closest('textarea,select,input')) return; const b = e.target.closest('[data-a]'); if (b && AC[b.dataset.a]) Promise.resolve(AC[b.dataset.a](b)).catch(falla); });
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (!dlg.open) buscador(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f' && LEC.o && !dlg.open) { e.preventDefault(); buscador(true); return; }
  if (dlg.open) return; if ((e.ctrlKey || e.metaKey) && e.key === 'c' && LEC.sel) { navigator.clipboard.writeText(textoSel()).then(() => aviso('Copiado')); return; }
  if (e.target.closest?.('input,textarea,select,[contenteditable=true]') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (LEC.o) { if (/^[1-5]$/.test(e.key)) { if (LEC.sel) marcar(+e.key); else AC.arma($(`.her [data-c="${e.key}"]`)); } else if (e.key === 'Escape') { soltar(); LEC.enc = []; $$('.hoja').forEach((h) => LEC.vis.has(+h.dataset.p) && capa(+h.dataset.p)); if (LEC.arma) AC.arma({ dataset: { c: LEC.arma } }); } else if (e.key === 'Delete' && LEC.act && nom('marcas', LEC.act)) AC.mborra({ dataset: { id: LEC.act } }); }
  else if (location.hash === '#repaso' && REP.cola?.length) { if (e.key === ' ' && !REP.ver) { e.preventDefault(); AC.muestra(); } else if (REP.ver && /^[1-4]$/.test(e.key)) califica(+e.key).catch(falla); }
});
async function cargaTodo() { for (const a of ['docs', 'marcas', 'resumenes', 'temas', 'tarjetas']) S[a] = await D.todos(a); S.aj = Object.fromEntries((await D.todos('ajustes')).map((x) => [x.id, x.v])); }
try { await D.abrir(); await cargaTodo(); await ir(); } catch (e) { main.innerHTML = '<p class="carga">No se pudo abrir el almacenamiento del navegador. Pruebe en Chrome, sin modo incógnito.</p>'; console.error(e); }
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
