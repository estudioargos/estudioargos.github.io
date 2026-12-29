// Google Drive: cada persona guarda en el suyo. Permiso «drive.file»: solo los archivos que crea el programa o que la persona elige.
import * as D from './datos.js';
import { CLIENTE } from './config.js';
import { REGISTRO, PLANILLA, ADMIN } from './accesos.js';
export const hay = !!CLIENTE;
const ALC = 'https://www.googleapis.com/auth/drive.file', API = 'https://www.googleapis.com/drive/v3/', SUB = 'https://www.googleapis.com/upload/drive/v3/files', CARP = 'application/vnd.google-apps.folder', APP = CLIENTE.split('-')[0];
export const N = { estado: '', cuenta: null, cambio: null, mezclado: null, loc: {} };
const pone = (e, d = '') => { if (N.estado === e && N.detalle === d) return; N.estado = e; N.detalle = d; N.cambio?.(); };
const ls = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { return null; } };
// el permiso dura una hora y vale para todas las pestañas de este navegador
let tok = null; const leeTok = () => { try { const t = JSON.parse(localStorage.getItem('ae-t')); if (t?.exp > Date.now()) tok = t; } catch { /* sin sesión guardada */ } }; leeTok(); try { sessionStorage.removeItem('ae-t'); } catch { /* nada */ }
N.cuenta = ls('ae-cuenta');
const vale = () => { if (!(tok && tok.exp > Date.now() + 60000) && N.cuenta) leeTok(); return tok && tok.exp > Date.now() + 60000; };
addEventListener('storage', (e) => { if (e.key !== 'ae-t' || !e.newValue || !N.cuenta) return; leeTok(); if (N.estado === 'reconectar' && vale()) { pone('guardando'); pronto(500); } });
export class SinSesion extends Error { constructor() { super('Para seguir, vuelva a conectar con Google.'); } }

/* ---------- entrar ---------- */
const guiones = {};
const guion = (u) => guiones[u] ||= new Promise((ok, mal) => { const s = document.createElement('script'); s.src = u; s.onload = ok; s.onerror = () => { delete guiones[u]; s.remove(); mal(new Error('No se pudo conectar con Google. Revise internet o si un bloqueador lo impide.')); }; document.head.append(s); });
export const preparar = () => hay && guion('https://accounts.google.com/gsi/client').catch(() => {});
export async function token(forzar) {
  if (vale() && !forzar) return tok.t; await guion('https://accounts.google.com/gsi/client');
  return new Promise((ok, mal) => {
    google.accounts.oauth2.initTokenClient({ client_id: CLIENTE, scope: ALC, login_hint: N.cuenta?.correo || '', prompt: '',
      callback: (r) => {
        if (r.error) return mal(new Error(r.error === 'access_denied' ? 'No se pudo entrar: falta el permiso, o su cuenta todavía no está autorizada. Pídale a un administrador que la agregue.' : 'Google no permitió entrar: ' + r.error));
        if (!google.accounts.oauth2.hasGrantedAllScopes(r, ALC)) return mal(new Error('Para usar Argos Estudio hay que tildar el permiso de Drive.'));
        tok = { t: r.access_token, exp: Date.now() + r.expires_in * 1000 }; try { localStorage.setItem('ae-t', JSON.stringify(tok)); } catch { /* seguirá en memoria */ } ok(tok.t); },
      error_callback: (e) => mal(new Error(e?.type === 'popup_failed_to_open' ? 'El navegador bloqueó la ventana de Google. Permita las ventanas emergentes para esta página.' : 'Se cerró la ventana de Google antes de terminar.')) }).requestAccessToken();
  });
}
async function pedir(u, o = {}) {
  if (!vale()) { pone('reconectar'); throw new SinSesion(); }
  let r; try { r = await fetch(u.startsWith('https') ? u : API + u, { ...o, headers: { Authorization: 'Bearer ' + tok.t, ...o.headers } }); } catch { pone('sin internet'); throw Object.assign(new Error('No hay conexión con Drive.'), { red: 1 }); }
  if (r.status === 401) { tok = null; try { localStorage.removeItem('ae-t'); } catch { /* nada */ } pone('reconectar'); throw new SinSesion(); }
  if (!r.ok) { const j = await r.json().catch(() => null), m = j?.error?.errors?.[0]?.reason || ''; throw Object.assign(new Error(/storageQuota/.test(m) ? 'Su Google Drive está lleno.' : r.status === 404 ? 'No se encontró el archivo en Drive, o no tiene acceso.' : `Drive respondió con un error (${r.status}${m ? ', ' + m : ''}).`), { codigo: r.status }); }
  return r;
}
const js = async (u, o) => (await pedir(u, o)).json(), cuerpo = (x) => ({ headers: { 'Content-Type': 'application/json; charset=UTF-8' }, body: JSON.stringify(x) });
export const ficha = (id, f = 'id,name,mimeType,size,version,trashed,parents') => js(`files/${id}?fields=${f}`);
export const bajar = async (id) => (await pedir(`files/${id}?alt=media`)).blob();
export const comoWord = async (id) => (await pedir(`files/${id}/export?mimeType=${encodeURIComponent('application/vnd.openxmlformats-officedocument.wordprocessingml.document')}`)).blob();
const parche = (id, x, q = '') => js(`files/${id}?fields=id,version${q}`, { method: 'PATCH', ...cuerpo(x) });
export const aPapelera = (id) => parche(id, { trashed: true });
/** Crea un archivo (meta) o reemplaza el contenido de uno que ya está (id). */
async function subir(blob, meta, id) {
  const r = await pedir(`${SUB}${id ? '/' + id : ''}?uploadType=resumable&fields=id,version`, { method: id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': blob.type || 'application/octet-stream' }, body: JSON.stringify(meta || {}) });
  return js(r.headers.get('Location'), { method: 'PUT', body: blob });
}
const json = (x) => new Blob([JSON.stringify(x)], { type: 'application/json' });
const crearCarpeta = (name, parents, p) => js('files?fields=id', { method: 'POST', ...cuerpo({ name, mimeType: CARP, ...(parents ? { parents } : {}), appProperties: { argos: p } }) });
const buscar = async (p) => (await js(`files?spaces=drive&orderBy=createdTime&fields=files(id,parents,version)&q=${encodeURIComponent(`appProperties has { key='argos' and value='${p}' } and trashed=false and 'me' in owners`)}`)).files;

/* ---------- ventana de Drive ---------- */
export async function elegir({ carpeta, ids, varios, titulo, dentro, tipos }) {
  await token(); await guion('https://apis.google.com/js/api.js'); await new Promise((ok, mal) => gapi.load('picker', { callback: ok, onerror: () => mal(new Error('No se pudo abrir la ventana de Drive.')) }));
  return new Promise((ok) => {
    const P = google.picker, v = new P.DocsView(carpeta ? P.ViewId.FOLDERS : P.ViewId.DOCS); v.setIncludeFolders(!ids); if (carpeta) v.setSelectFolderEnabled(true).setMimeTypes(CARP); if (ids) v.setFileIds(ids); if (dentro) v.setParent(dentro); if (tipos) v.setMimeTypes(tipos);
    const b = new P.PickerBuilder().setAppId(APP).setOAuthToken(tok.t).setLocale('es').setOrigin(location.origin).setTitle(titulo).addView(v).setCallback((r) => { const a = r[P.Response.ACTION]; if (a === P.Action.PICKED) ok(r[P.Response.DOCUMENTS].map((x) => x[P.Document.ID])); else if (a === P.Action.CANCEL) ok([]); });
    if (varios) b.enableFeature(P.Feature.MULTISELECT_ENABLED); b.build().setVisible(true);
  });
}
/** Acceso a un archivo por su ID: si el programa todavía no lo tiene, la persona lo confirma en la ventana de Drive. */
export async function acceso(id, titulo) { await token(); try { return await ficha(id); } catch (e) { if (![403, 404].includes(e.codigo)) throw e; } const [x] = await elegir({ ids: id, titulo }); return x ? ficha(x) : null; }
export const esCarpeta = (t) => (t.match(/\/folders\/([\w-]{15,})/) || [])[1];
export const idDe = (t) => (t.match(/(?:recibir|grupo)\/([\w-]{15,})/) || t.match(/\/(?:d|folders)\/([\w-]{15,})/) || t.match(/[?&]id=([\w-]{15,})/) || t.trim().match(/^([\w-]{20,})$/) || [])[1];

/* ---------- conectar ---------- */
const guardaLoc = () => D.escribir('local', { id: 'drive', ...N.loc });
export async function iniciar() { if (!hay) return; N.loc = (await D.leer('local', 'drive')) || {}; (await D.todos('local')).forEach((x) => { if (x.id.startsWith('txt|')) pend.add(x.id.slice(4)); }); if (N.cuenta) { pone(vale() ? 'guardado' : 'reconectar'); registrar(); if (vale()) pronto(100); } }
/** Entra con Google. pideCarpeta() se llama la primera vez: devuelve el id elegido, o '' para crear una. */
export async function conectar(pideCarpeta) {
  await token(!vale()); const u = (await js('about?fields=user(displayName,emailAddress)')).user;
  if (N.cuenta && N.cuenta.correo !== u.emailAddress) { tok = null; try { localStorage.removeItem('ae-t'); } catch { /* nada */ } throw new Error(`En esta computadora está abierta la sesión de ${N.cuenta.correo}. Ciérrela antes de entrar con otra cuenta.`); }
  if (!N.loc.datos) {
    const [f] = await buscar('datos');
    if (f) { N.loc.datos = f.id; N.loc.sub = f.parents?.[0]; N.loc.carpeta = (await ficha(N.loc.sub, 'parents').catch(() => null))?.parents?.[0]; }
    else { const e = await pideCarpeta(); if (e === null) return false; const c = e || (await crearCarpeta('Argos Estudio', null, 'carpeta')).id; N.loc.carpeta = c; await armar(); }
    await guardaLoc();
  }
  N.cuenta = { correo: u.emailAddress, nombre: u.displayName }; ls('ae-cuenta', N.cuenta); registrar(); pone('guardando'); await sincronizar(true); return true;
}
async function armar() { N.loc.sub = (await crearCarpeta('Datos de Argos Estudio (no modificar)', [N.loc.carpeta], 'sub')).id; N.loc.datos = (await subir(json({ programa: 'Argos Estudio', version: 2, datos: {} }), { name: 'datos.json', parents: [N.loc.sub], appProperties: { argos: 'datos' } })).id; }
export async function mudar(c) {
  await token(); const v = N.loc.carpeta; if (c === v) return; const mover = [N.loc.sub, ...(await D.todos('docs')).filter((d) => d.propio && d.drive).map((d) => d.drive)];
  for (const id of mover) { const p = (await ficha(id, 'parents')).parents || []; if (!p.includes(c)) await parche(id, {}, `&addParents=${c}&removeParents=${p.join(',')}`); }
  N.loc.carpeta = c; await guardaLoc();
}
export async function nombreCarpeta() { try { return (await ficha(N.loc.carpeta, 'name')).name; } catch { return ''; } }
export async function salir() { await D.vaciar(); ls('ae-cuenta', null); ls('ae-reg', null); try { localStorage.removeItem('ae-t'); } catch { /* nada */ } tok = null; N.cuenta = null; N.loc = {}; rem = null; pend.clear(); }

/* ---------- registro de ingresos (solo correo, nombre y hora) ---------- */
export const registra = !!REGISTRO;
/** Anota el ingreso una vez por día. Solo se da por hecho si la planilla contesta «ok»; si no, se prueba de nuevo la próxima vez. */
export async function registrar() {
  if (!REGISTRO || !N.cuenta) return; const d = `${N.cuenta.correo} ${D.hoy()}`; if (ls('ae-reg2') === d) return (N.reg = 'ok');
  try { const r = await fetch(REGISTRO, { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ correo: N.cuenta.correo, nombre: N.cuenta.nombre }) }), t = (await r.text()).trim(); if (t !== 'ok') throw new Error(t.slice(0, 80)); ls('ae-reg2', d); N.reg = 'ok'; } catch (e) { N.reg = 'mal'; console.warn('No se pudo registrar el ingreso', e); } return N.reg;
}
export async function planilla() { if (!PLANILLA || !N.cuenta) return ''; const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(N.cuenta.correo.toLowerCase())))].map((b) => b.toString(16).padStart(2, '0')).join(''); return ADMIN.includes(h) ? PLANILLA : ''; }

/* ---------- sincronizar ---------- */
let rem = null, reloj, andando = null, otra = false; const pend = new Set();
D.gancho.cambio = (a, xs) => { if (!hay) return; if (a === 'texto') { const s = new Set(xs.map((x) => x.doc)); s.forEach((d) => pend.add(d)); D.escribir('local', ...[...s].map((d) => ({ id: 'txt|' + d }))); } if (N.cuenta) { if (vale()) pone('guardando'); pronto(4000); } };
const pronto = (ms) => { clearTimeout(reloj); reloj = setTimeout(() => sincronizar().catch(() => {}), ms); };
export const pendiente = () => N.estado !== 'guardado';
export function sincronizar(avisa) {
  if (andando) { otra = true; return andando; } clearTimeout(reloj);
  andando = (async () => { try { do { otra = false; await una(); } while (otra); pone('guardado'); } catch (e) { if (!(e instanceof SinSesion) && !e.red) pone('error', e.message); if (avisa) throw e; } finally { andando = null; } })(); return andando;
}
const FUERA = ['ancho', 'copia'], claves = (d) => { const m = new Map(); for (const a of [...D.SINC, 'borrados']) for (const x of d[a] || []) m.set(`${a}/${x.id}`, x.mod || 0); return m; };
const todo = async () => { const d = {}; for (const a of [...D.SINC, 'borrados']) d[a] = await D.todos(a); d.ajustes = d.ajustes.filter((x) => !FUERA.includes(x.id)); return d; };
async function una() {
  let v; try { v = await ficha(N.loc.datos, 'version,trashed'); if (v.trashed) throw Object.assign(new Error(), { codigo: 404 }); }
  catch (e) { if (e.codigo !== 404) throw e; const [f] = await buscar('datos'); if (f) { N.loc.datos = f.id; N.loc.sub = f.parents?.[0]; } else { const c = await ficha(N.loc.carpeta, 'trashed').catch(() => null); if (!c || c.trashed) N.loc.carpeta = (await crearCarpeta('Argos Estudio', null, 'carpeta')).id; await armar(); } await guardaLoc(); rem = null; v = await ficha(N.loc.datos, 'version'); }
  if (!rem || rem.v !== v.version) { const j = JSON.parse(await (await bajar(N.loc.datos)).text()); if (j.programa !== 'Argos Estudio' || j.version > 2) throw new Error('Los datos de Drive son de una versión más nueva. Recargue la página.'); rem = { v: v.version, m: claves(j.datos) }; if (await mezclar(j.datos)) await N.mezclado?.(); }
  await archivos();
  const d = await todo(), m = claves(d); let dif = false; for (const [k, x] of m) if ((rem.m.get(k) ?? -1) < x) { dif = true; break; }
  if (dif) {
    if ((await ficha(N.loc.datos, 'version')).version !== rem.v) { otra = true; return; }
    const r = await subir(json({ programa: 'Argos Estudio', version: 2, datos: d }), {}, N.loc.datos); rem = { v: r.version, m };
  }
  await aliviar(null, N.abierto).catch(() => {});
  await D.escribir('local', { id: 'base', m: Object.fromEntries(d.resumenes.map((x) => [x.id, x.mod])) });
}
async function mezclar(j) {
  let c = false; const base = (await D.leer('local', 'base'))?.m || {}, bor = new Map((await D.todos('borrados')).map((x) => [x.id, x.mod])), nb = [];
  for (const y of j.borrados || []) { const x = D.sanear('borrados', y); if (x && (bor.get(x.id) ?? -1) < x.mod) { bor.set(x.id, x.mod); nb.push(x); } } if (nb.length) await D.escribir('borrados', ...nb);
  for (const a of D.SINC) {
    const ya = new Map((await D.todos(a)).map((x) => [x.id, x])), va = [];
    for (const y of j[a] || []) { const x = D.sanear(a, y); if (!x || (bor.get(`${a}|${x.id}`) ?? -1) >= x.mod) continue; const l = ya.get(x.id);
      if (a === 'resumenes' && l && x.mod !== l.mod && base[x.id] && l.mod > base[x.id] && x.mod > base[x.id] && l.html !== x.html) { const p = x.mod > l.mod ? l : x; va.push({ ...p, id: D.nuevoId(), titulo: `${p.titulo} (otra versión)`, mod: Date.now() }); }
      if (!l || x.mod > l.mod) va.push(x); }
    if (va.length) { await D.escribir(a, ...va); c = true; }
    const fuera = [...ya.values()].filter((x) => (bor.get(`${a}|${x.id}`) ?? -1) >= (x.mod || 0)).map((x) => x.id);
    if (fuera.length) { await D.sacar(a, ...fuera); if (a === 'docs') for (const d of fuera) { await D.sacar('archivos', d); await D.sacar('texto', ...(await D.textosDe(d)).map((t) => t.id)); } c = true; }
  } return c;
}
/** Sube los libros nuevos y el texto leído. */
async function archivos() {
  for (const d of await D.todos('docs')) {
    let x = null;
    if (!d.drive) { const a = await D.leer('archivos', d.id); if (!a) continue; pone('guardando', `Subiendo «${d.nombre}»`); x = { drive: (await subir(a.blob, { name: `${d.nombre}.${d.ext}`, parents: [N.loc.carpeta], appProperties: { argos: 'libro' } })).id, propio: 1 }; }
    if (pend.has(d.id)) { pend.delete(d.id); try { const t = await D.textosDe(d.id); if (t.length) { const r = await subir(json(t), d.txt ? {} : { name: `texto ${d.id}.json`, parents: [N.loc.sub], appProperties: { argos: 'texto' } }, d.txt); x = { ...x, txt: r.id, txtv: Date.now() }; } } catch (e) { pend.add(d.id); throw e; } }
    if (x) { const n = { ...((await D.leer('docs', d.id)) || d), ...x, mod: Date.now() }; await D.escribir('docs', n); if (x.txtv) { await D.escribir('local', { id: 'v|' + d.id, v: x.txtv }); if (!pend.has(d.id)) await D.sacar('local', 'txt|' + d.id); } await N.mezclado?.(true); }
  }
}
/* espacio: en esta computadora quedan los libros usados últimamente; el resto se vuelve a traer de Drive al abrirlo */
export const TOPE = 300e6;
export const tope = async () => (await D.leer('local', 'tope'))?.v ?? TOPE;
export async function aliviar(max, menos) {
  if (!hay || !N.cuenta || !vale()) return 0; max ??= await tope(); if (max < 0) return 0;
  const aca = new Set(await D.claves('archivos')), l = (await D.todos('docs')).filter((d) => aca.has(d.id)).sort((a, b) => (a.visto || a.creado || 0) - (b.visto || b.creado || 0)); let t = l.reduce((n, d) => n + d.tam, 0), sacado = 0;
  for (const d of l) { if (t <= max) break; if (!d.drive || d.id === menos || pend.has(d.id)) continue; let f; try { f = await ficha(d.drive, 'trashed'); } catch { continue; } if (f.trashed) continue; await D.sacar('archivos', d.id); t -= d.tam; sacado += d.tam; }
  return sacado;
}
/** Trae el libro y su texto si todavía no están en esta computadora. */
export async function asegurar(d, soloTexto) {
  if (!hay || !N.cuenta) return; if (!soloTexto && d.drive && !(await D.bytesDe(d.id))) { const b = await bajar(d.drive); await D.escribir('archivos', { id: d.id, blob: new Blob([b], { type: d.mime }) }); aliviar(null, d.id).catch(() => {}); }
  if (d.txt && !pend.has(d.id)) { const v = (await D.leer('local', 'v|' + d.id))?.v; if (v !== d.txtv) try { const t = JSON.parse(await (await bajar(d.txt)).text()).map((x) => D.sanear('texto', x)).filter((x) => x?.doc === d.id); if (t.length) await D.escribir('texto', ...t); await D.escribir('local', { id: 'v|' + d.id, v: d.txtv }); } catch (e) { if (!(await D.textosDe(d.id)).length) throw e; } }
}
export async function traerTextos(ds) { for (const d of ds) if (!(await D.textosDe(d.id)).length) await asegurar(d, true).catch(() => {}); }

/* ---------- compartir ---------- */
export async function compartir(blob, titulo, correos, mensaje, callado) {
  await token(); const f = await subir(blob, { name: `${titulo}.argos.zip`, parents: [N.loc.sub], appProperties: { argos: 'paquete' } }), mal = [], link = `${location.origin}${location.pathname}#recibir/${f.id}`;
  for (const c of correos) try { await js(`files/${f.id}/permissions?sendNotificationEmail=${callado ? 'false' : `true&emailMessage=${encodeURIComponent(`${mensaje}\n\nPara agregarlo a Argos Estudio, abra: ${link}`)}`}`, { method: 'POST', ...cuerpo({ role: 'reader', type: 'user', emailAddress: c }) }); } catch (e) { mal.push(c); if (e instanceof SinSesion) break; }
  if (mal.length === correos.length) { await aPapelera(f.id).catch(() => {}); throw new Error('Google no permitió compartir con ' + mal.join(', ') + '. Revise el correo.'); }
  return { id: f.id, link, mal };
}
if (hay) { setInterval(() => { if (N.cuenta && vale() && !document.hidden) sincronizar().catch(() => {}); }, 60000); addEventListener('online', () => pronto(500)); document.addEventListener('visibilitychange', () => { if (N.cuenta && vale()) pronto(document.hidden ? 0 : 500); }); addEventListener('beforeunload', (e) => { if (N.cuenta && N.estado === 'guardando') e.preventDefault(); }); }

/* ---------- grupos de estudio: un archivo en el Drive de quien lo crea, con permiso para los demás ---------- */
export const conectado = () => hay && !!N.cuenta && !!vale();
export const enlaceGrupo = (f) => `${location.origin}${location.pathname}#grupo/${f}`;
export async function grupoNuevo(n, estado) { await token(); return (await subir(json(estado), { name: `Grupo - ${n}.json`, parents: [N.loc.sub], writersCanShare: false, appProperties: { argos: 'grupo' } })).id; }
export async function invitar(f, correos, texto, rol = 'writer', avisa = true) { await token(); const mal = []; for (const c of correos) try { await js(`files/${f}/permissions?sendNotificationEmail=${avisa}${avisa ? `&emailMessage=${encodeURIComponent(texto)}` : ''}`, { method: 'POST', ...cuerpo({ role: rol, type: 'user', emailAddress: c }) }); } catch (e) { mal.push(c); if (e instanceof SinSesion || e.red) throw e; } return mal; }
export async function quitarPermiso(f, correo) { await token(); const p = (await js(`files/${f}/permissions?fields=permissions(id,emailAddress)`)).permissions.find((x) => x.emailAddress?.toLowerCase() === correo); if (p) await pedir(`files/${f}/permissions/${p.id}`, { method: 'DELETE' }); }
export const grupoVersion = (f) => ficha(f, 'version,trashed');
export const grupoBajar = async (f) => JSON.parse(await (await bajar(f)).text());
export const grupoSubir = (f, x) => subir(json(x), {}, f);
