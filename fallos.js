// Jurisprudencia: fallos penales de la Corte Suprema (los trae el robot) y de la Corte de Santa Fe (se cargan desde el archivo que exporta su base).
import * as D from './datos.js';
import { renglonesPdf } from './lector.js';
import { separa, nombreSF, RESULT, rechazo } from './juris.mjs';
const { esc, norma: llano, hoy } = D, RAW = 'https://raw.githubusercontent.com/estudioargos/estudioargos.github.io/datos/fallos.json', BASE = 'https://portal.justiciasantafe.gov.ar/bdj/index.php', FRASE = '"carpeta judicial"';
let C, L = null, tL = 0; export const montar = (c) => { C = c; };
const f2 = (x) => x ? x.split('-').reverse().join('/') : '', web = (u) => /^https:\/\//.test(u) ? esc(u) : '#';
export { RESULT, rechazo };
/* ---------- Corte Suprema ---------- */
export async function lista() {
  if (L && Date.now() - tL < 6e5) return L; const ok = (j) => Array.isArray(j?.l); try { const r = await fetch(RAW, { cache: 'no-cache', signal: AbortSignal.timeout(20000) }); if (r.ok) { const j = await r.json(); if (ok(j)) { L = j; tL = Date.now(); D.escribir('local', { id: 'linea:fallos', v: j }).catch(() => {}); return L; } } } catch { /* sin internet: lo guardado */ }
  const g = (await D.leer('local', 'linea:fallos').catch(() => null))?.v; return ok(g) ? (L = g) : L;
}
export const cuantos = () => L?.l.length || 0, esFav = (id) => (C.S.aj.favn || []).includes(id), es = (id) => /^csj:/.test(id || ''), favs = () => (C.S.aj.favn || []).filter(es).length;
const fila = (x) => { const id = `csj:${x.k}`, si = esFav(id); return `<div class="row" style="align-items:flex-start"><button class="ic est ${si ? 'on' : ''}" data-a="fav" data-id="${esc(id)}" aria-pressed="${si}" title="${si ? 'Quitar de favoritos' : 'Agregar a favoritos'}" aria-label="${si ? 'Quitar de favoritos' : 'Agregar a favoritos'}: ${esc(x.t)}">${C.i('fav')}</button><span style="flex:1;min-width:0"><b>${esc(x.t)}</b><br><small>${f2(x.f)} · ${esc(x.e)}</small><br>${esc(x.c)}</span><a class="btn" style="text-decoration:none" href="${web(x.u)}" target="_blank" rel="noopener noreferrer">Leer el fallo</a></div>`; };
export async function html({ q = '', tope = 30, soloFav, corto } = {}) {
  const j = await lista(), cab = '<h3 class="sub3">Corte Suprema de Justicia de la Nación</h3>'; if (!j) return soloFav ? '' : `${cab}<div class="blk s">Los fallos todavía no están listos: los trae el robot de GitHub, que corre una vez por día.</div>`;
  const ps = llano(q).split(/\s+/).filter(Boolean), l = j.l.filter((x) => (!soloFav || esFav(`csj:${x.k}`)) && ps.every((w) => llano(`${x.t} ${x.c} ${x.e} ${f2(x.f)}`).includes(w))); if (!l.length && soloFav) return '';
  return `${cab}${soloFav || corto ? '' : `<p class="s">Fallos penales y procesales penales que destaca la Secretaría de Jurisprudencia, desde el ${f2(j.desde)}. El resumen de la Corte está en <a href="https://sjconsulta.csjn.gov.ar/sjconsulta/novedades/consulta.html" target="_blank" rel="noopener noreferrer">sus novedades</a>. Los anteriores se buscan en <a href="https://sjconsulta.csjn.gov.ar/sjconsulta/fallosDestacados/consulta.html" target="_blank" rel="noopener noreferrer">Fallos destacados</a>, materia «Penal».</p>${j.error ? '<div class="blk f"><i class="dot d3"></i><span>En la última revisión no se pudo leer la página de la Corte: se muestra lo anterior.</span></div>' : ''}`}<div class="blk" style="padding:4px 18px;margin-top:8px">${l.slice(0, tope).map(fila).join('') || '<p class="s" style="padding:10px 0">No hay fallos con ese filtro.</p>'}</div>${l.length > tope ? corto ? `<p style="margin-top:10px"><a href="#biblioteca/csjn">Ver los ${l.length}</a></p>` : `<button class="btn" style="margin-top:10px" data-a="mascsj">Ver más</button>` : ''}`;
}
/* ---------- Corte de Santa Fe ---------- */
export const delSF = () => C.S.docs.filter((d) => d.fal?.t === 'csjsf');
const ultimo = () => delSF().map((d) => d.fal.fe || '').sort().pop() || '';
export function novedades(v) {
  const o = [], n = (L?.l || []).filter((x) => x.f >= hoy(-20) && !v.has(`csj|${x.k}`)); if (n.length) o.push({ k: n.map((x) => `csj|${x.k}`), h: 'biblioteca/csjn', t: n.length === 1 ? `Fallo penal nuevo de la Corte Suprema: ${n[0].t}` : `${n.length} fallos penales nuevos de la Corte Suprema: ${n[0].t}` });
  const u = C.S.aj.fsf; if (u && u < hoy(-21) && !v.has(`fsf|${u}`)) o.push({ k: [`fsf|${u}`], h: 'biblioteca/csjsf', t: `Hace más de tres semanas que no trae fallos de la Corte de Santa Fe (la última vez, el ${f2(u)})` }); return o;
}
export async function trae() {
  const u = ultimo(), d = (x) => { const y = new Date(x + 'T12:00'); y.setMonth(y.getMonth() - 3); return `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`; }, desde = f2(u || d(hoy())); let ls = null;
  await C.ventana(`<h2>Traer fallos de Santa Fe</h2><p class="s">${u ? `El último que tiene es del ${f2(u)}.` : 'Todavía no cargó ninguno: para empezar, se proponen los últimos tres meses.'} El sitio de la Corte no deja que el robot los traiga solo: son cuatro pasos.</p><ol class="pas"><li><a class="btn" style="text-decoration:none" href="${BASE}" target="_blank" rel="noopener noreferrer">Abrir la base de la Corte</a> y elegir <b>Fallos</b>.</li><li>En «Palabra libre» poner <b class="nw">${esc(FRASE)}</b>, con las comillas, para que salgan solo los penales <button type="button" class="lk" data-co="${esc(FRASE)}">Copiar</button>. En «Fecha desde», <b>${desde}</b> <button type="button" class="lk" data-co="${desde}">Copiar</button>.</li><li>Buscar y, al final de la lista, tocar <b>Seleccionar todos</b> y <b>Exportar a PDF</b>. Si hay varias páginas de resultados, se repite en cada una.</li><li><button type="button" class="btn p" id="fpdf">Elegir el PDF</button></li></ol><details><summary>También puede pegar el texto de un fallo</summary><textarea id="fpeg" rows="6" aria-label="Texto del fallo" placeholder="Abra el fallo en la base, seleccione todo, copie y pegue aquí"></textarea><button type="button" class="btn" id="fpeb">Usar este texto</button></details>`, { ok: '', listo: (f) => {
    f.addEventListener('click', async (e) => { const b = e.target.closest('[data-co]'); if (b) { await navigator.clipboard.writeText(b.dataset.co); b.textContent = 'Copiado'; } });
    C.$('#fpdf', f).onclick = () => C.elegir('.pdf', true, async (fs) => { if (!fs?.length) return; C.dlg.close(); await archivos(fs).catch(C.falla); }); C.$('#fpeb', f).onclick = () => { const t = C.$('#fpeg', f).value; if (t.trim().length < 300) return C.aviso('Pegue el texto completo del fallo.', { mal: true }); ls = t.split(/\r?\n/).map((x) => ({ t: x })); C.dlg.close(); }; } }); if (ls) await revisa(separa(ls));
}
/** ¿El archivo salió de la base de la Corte? */
export async function archivos(fs) {
  const l = [], mal = []; for (const f of fs) { const a = C.aviso(`Leyendo «${f.name}»…`); try { const x = separa(await renglonesPdf(new Uint8Array(await f.arrayBuffer()), (p, t) => { a.textContent = `Leyendo «${f.name}»: página ${p} de ${t}`; })); x.length ? l.push(...x) : mal.push(f.name); } catch (e) { console.warn(e); mal.push(f.name); } finally { a.remove(); } }
  if (mal.length) C.aviso(`No se encontraron fallos en ${mal.map((x) => `«${x}»`).join(', ')}. Tiene que ser el PDF que exporta la base de la Corte.`, { mal: true }); if (l.length) await revisa(l);
}
const ya = (f) => delSF().find((d) => f.n ? d.fal.n === f.n && d.fal.an === f.an : d.fal.fe === f.fe && llano(d.fal.c) === llano(f.car));
async function revisa(l) {
  const v = new Set(); l = l.filter((f) => { const k = f.n ? `${f.n}/${f.an}` : f.car + f.fe; return !v.has(k) && v.add(k); }); if (!l.length) return C.aviso('No se encontró ningún fallo en ese texto.', { mal: true });
  l.sort((a, b) => rechazo(a.r) - rechazo(b.r) || (b.fe || '').localeCompare(a.fe || '') || b.n - a.n); const pe = [], no = [], te = []; l.forEach((f, k) => (ya(f) ? te : f.pen ? pe : no).push([f, k]));
  const li = (x, si) => x.map(([f, k]) => `<label class="r fsf"><input type="checkbox" name="f${k}" ${si ? 'checked' : ''}><span><b>${esc(nombreSF(f))}</b><br><small>${[f2(f.fe), f.r ? RESULT[f.r] : 'Resultado sin leer', !f.fe && 'Fecha sin leer'].filter(Boolean).join(' · ')}</small></span></label>`).join('');
  if (!pe.length && !no.length) { await C.ajuste('fsf', hoy()); return C.aviso(`Ya tenía ${C.sg(te.length, 'ese fallo', 'esos fallos')}: no hay nuevos.`); }
  const r = await C.ventana(`<h2>${pe.length ? C.sg(pe.length, 'fallo penal nuevo', 'fallos penales nuevos') : 'No hay fallos penales nuevos'}</h2><p class="s">Destilde los que no quiera. El resultado lo lee el programa de la parte dispositiva: confírmelo al leer el fallo.${te.length ? ` ${te.length === 1 ? 'Otro ya estaba' : `Otros ${te.length} ya estaban`} en su biblioteca.` : ''}</p><div style="max-height:52vh;overflow:auto">${li(pe, 1)}${no.length ? `<details ${pe.length ? '' : 'open'}><summary>No parecen penales (${no.length})</summary>${li(no, 0)}</details>` : ''}</div>`, { ok: 'Agregar', grande: true }); if (!r) return;
  const el = l.filter((f, k) => r['f' + k]); let n = 0; const a = C.aviso('Agregando…'); try { for (const f of el) { a.textContent = `Agregando ${++n} de ${el.length}…`; await C.agregaTexto(nombreSF(f).replace(/\//g, '-'), f.txt, { nombre: nombreSF(f), tipo: 'Fallo', fal: { t: 'csjsf', n: f.n || undefined, an: f.an || undefined, fe: f.fe || undefined, c: f.car, r: f.r || undefined } }); } } finally { a.remove(); }
  await C.ajuste('fsf', hoy()); C.aviso(el.length ? C.sg(el.length, 'fallo agregado', 'fallos agregados') : 'No agregó ninguno'); if (location.hash === '#biblioteca/csjsf') C.ir(); else location.hash = 'biblioteca/csjsf'; C.nav();
}
export const prepara = () => lista();
