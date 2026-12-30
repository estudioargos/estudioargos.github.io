// Actualiza las normas en línea, revisa las reformas publicadas y trae las instrucciones y resoluciones de fondo del MPA.
// Lo ejecuta GitHub una vez por día después de concursos.py. Uso: node robot/normas.mjs <carpeta>. No usa datos de los usuarios.
import { mkdir, readFile, writeFile, appendFile, mkdtemp, rm, readdir } from 'node:fs/promises';
import { execFile } from 'node:child_process'; import { promisify } from 'node:util'; import { join } from 'node:path'; import { tmpdir } from 'node:os'; import { fileURLToPath } from 'node:url'; import net from 'node:net';
import { renglones, partir, unir, modifica, cambios, tarjetasMPA, deFondo } from './partir.mjs'; import { leerRes } from '../resol.mjs'; import { fichaCSJN } from '../juris.mjs';
const corre = promisify(execFile), SAL = process.argv[2] || 'sal', T0 = Date.now(), TOPE = +(process.env.MINUTOS || 30) * 6e4, queda = () => T0 + TOPE - Date.now(), espera = (ms) => new Promise((r) => setTimeout(r, ms));
const HOY = new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10), mas = (d, n) => new Date(Date.parse(d + 'T12:00Z') + n * 864e5).toISOString().slice(0, 10);
const JUS = 'https://www.justiciasantafe.gov.ar', ARG = 'https://www.argentina.gob.ar', BO = 'https://www.santafe.gob.ar/boletinoficial/', MPA = 'https://mpa.santafe.gov.ar';
const prov = (n) => `${ARG}/normativa/provincial/ley-${n}-123456789-0abc-defg-${[...String(n).padStart(7, '0')].reverse().join('').replace(/^(...)/, '$1-')}svorpyel/actualizacion`;
/** min: menos artículos que eso significa que la lectura salió mal. */
export const NORMAS = [
  { id: 'cp', nombre: 'Código Penal', ley: 11179, jur: 'n', min: 330, url: `${ARG}/normativa/nacional/ley-11179-16546/actualizacion`, mod: `${ARG}/normativa/nacional/ley-11179-16546/normas-modifican`, alias: 'c[oó]digo penal(?! de la provincia)' },
  { id: 'est', nombre: 'Ley de estupefacientes', ley: 23737, jur: 'n', min: 50, url: `${ARG}/normativa/nacional/ley-23737-138/actualizacion`, mod: `${ARG}/normativa/nacional/ley-23737-138/normas-modifican` },
  { id: 'cpp', nombre: 'Código Procesal Penal de Santa Fe', ley: 12734, jur: 'p', min: 400, pj: true, url: prov(12734), alias: 'c[oó]digo procesal penal(?! (?:juvenil|federal|de la naci))' },
  { id: 'mpa', nombre: 'Ley orgánica del MPA', ley: 13013, jur: 'p', min: 60, pj: true, url: prov(13013) },
  { id: 'cppj', nombre: 'Código Procesal Penal Juvenil', ley: 14228, jur: 'p', min: 50, url: prov(14228), alias: 'c[oó]digo procesal penal juvenil' },
  { id: 'jur', nombre: 'Juicio por Jurados', ley: 14253, jur: 'p', min: 40, url: prov(14253) },
];
// desde GitHub los servidores de acá tardan en contestar: con el plazo de fábrica (un cuarto de segundo) la conexión se cortaba
net.setDefaultAutoSelectFamilyAttemptTimeout?.(10000);
const UA = 'ArgosEstudio/2.0 (+https://estudioargos.github.io)', causa = (e) => e.name === 'TimeoutError' ? 'no respondió' : e.cause?.code || e.cause?.message || e.message;
/** Segundo camino, con otro programa de descarga. */
const porCurl = async (u) => { const { stdout } = await corre('curl', ['-sSfL', '--proto', '=https', '--connect-timeout', '40', '--max-time', '120', '--retry', '1', '-A', UA, u], { maxBuffer: 1e8, encoding: 'buffer', timeout: 280000 }); if (!stdout.length) throw new Error('respuesta vacía'); return stdout; };
const letras = (b, tipo) => new TextDecoder(/8859|1252/.test(tipo) || /charset=["']?(iso-8859|windows-1252)/i.test(b.subarray(0, 3000).toString('latin1')) ? 'windows-1252' : 'utf-8').decode(b);
async function pide(u, bin) {
  for (let n = 0; ; n++) try { const r = await fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(60000) }); if (!r.ok) throw Object.assign(new Error(`${r.status} en ${new URL(u).host}`), { codigo: r.status }); const b = Buffer.from(await r.arrayBuffer()); return bin ? b : letras(b, r.headers.get('content-type') || ''); } catch (e) { if ([404, 410].includes(e.codigo)) throw e; if (n > 0) { const h = new URL(u).host; if (e.codigo) throw e; try { const b = await porCurl(u); return bin ? b : letras(b, ''); } catch (x) { throw new Error(`${h}: ${causa(e)}; ${String(x.stderr || x.message).trim().split('\n').pop().slice(0, 140)}`); } } await espera(3000 * (n + 1)); }
}
const lee = async (f, d) => { try { return JSON.parse(await readFile(join(SAL, f), 'utf8')); } catch { return d; } }, pone = (f, x) => writeFile(join(SAL, f), JSON.stringify(x));
async function textoPdf(b, tope = 14) {
  const d = await mkdtemp(join(tmpdir(), 'n-')); try { const f = join(d, 'x.pdf'); await writeFile(f, b); const { stdout: t } = await corre('pdftotext', ['-layout', f, '-'], { maxBuffer: 5e7, timeout: 120000 }); if (t.replace(/\W/g, '').length > 400) return { ls: t.split(/\n|(?=\f)/), ocr: false };
    await corre('pdftoppm', ['-r', '250', '-gray', '-l', String(tope), '-png', f, join(d, 'p')], { timeout: 300000 }); const ls = []; for (const g of (await readdir(d)).filter((x) => x.endsWith('.png')).sort()) ls.push(...(await corre('tesseract', [join(d, g), 'stdout', '-l', 'spa', '--psm', '6'], { maxBuffer: 2e7, timeout: 200000 })).stdout.split('\n')); return { ls, ocr: true };
  } finally { await rm(d, { recursive: true, force: true }); }
}
const avisos = [], errores = [], PV = 2; // PV: versión del separador; al cambiarla no se confunden sus mejoras con reformas
/** Un PDF oficial dejado a mano en la carpeta robot (por ejemplo «Texto-Actualizado-Ley-N-12734.pdf»), por si el sitio no responde. */
async function aMano(n) { const d = fileURLToPath(new URL('.', import.meta.url)), f = (await readdir(d)).filter((x) => /\.pdf$/i.test(x) && x.includes(String(n.ley))).sort().pop(); return f ? (await textoPdf(await readFile(join(d, f)))).ls : null; }
async function norma(n, v) {
  let ls, fuente = n.url, pdf = false, version = '';
  if (n.pj) try { const l = JSON.parse(await pide(`${JUS}/wp-json/wp/v2/media?search=${n.ley}&per_page=20&orderby=date&_fields=date,source_url`)).filter((x) => new RegExp(`Texto.{0,6}Actualizado.*${n.ley}.*\\.pdf$`, 'i').test(decodeURI(x.source_url))).sort((a, b) => a.date < b.date ? 1 : -1)[0]; if (!l) throw new Error('no está el texto actualizado'); if (v?.fuente === l.source_url && v?.version === l.date.slice(0, 10)) return { ...v, igual: true }; ls = (await textoPdf(await pide(encodeURI(decodeURI(l.source_url)), true))).ls; pdf = true; fuente = l.source_url; version = l.date.slice(0, 10); } catch (e) { errores.push(`${n.nombre}: Poder Judicial, ${e.message}`); ls = await aMano(n).catch(() => null); if (ls) { pdf = true; fuente = JUS; const h = partir(ls, { pdf }).hasta; if (v?.pdf && (v.hasta || 0) >= h) return { ...v, igual: true }; } else if (v?.pdf) return { ...v, igual: true }; }
  ls ||= renglones(await pide(n.url)); const r = partir(ls, { pdf });
  if (r.arts.length < n.min || (v && !!v.pdf === pdf && r.arts.length < v.arts.length * .97)) throw new Error(`se leyeron ${r.arts.length} artículos: se conserva la versión anterior`);
  if (r.sueltas.length) errores.push(`${n.nombre}: ${r.sueltas.length} renglones sin ubicar, por ejemplo «${r.sueltas[0]}»`);
  if (!r.hasta && n.jur === 'n') r.hasta = Math.max(0, ...r.arts.flatMap((a) => [...a.no, ...a.x]).flatMap((x) => [...x.matchAll(/Ley N°?\s*(2\d\.\d{3})/g)].map((m) => +m[1].replace('.', ''))));
  // si cambió la fuente, las diferencias son entre dos ediciones, no reformas
  const c = cambios(v && !!v.pdf === pdf && v.pv === PV ? v.arts : null, r.arts, HOY); if (c.length) avisos.push(`${n.nombre}: ${c.length === 1 ? "cambió 1 artículo" : `cambiaron ${c.length} artículos`} en el texto oficial${r.hasta ? `, actualizado hasta la ley ${r.hasta}` : ''}.`);
  return { id: n.id, nombre: n.nombre, ley: n.ley, pv: PV, hasta: r.hasta, fuente, version, pdf: pdf ? 1 : 0, arts: r.arts, cambio: c.length ? HOY : v?.cambio || '' };
}
const dentro = (n, ley) => (n?.hasta || 0) >= ley || !!n?.arts.some((a) => [...a.no, ...a.x].some((x) => x.replace(/\./g, '').includes(String(ley))));
async function nacional(ix, n) {
  const h = await pide(n.mod), filas = [...h.matchAll(/<tr\b[\s\S]*?<\/tr>/gi)].map((m) => m[0]); let vio = 0;
  for (const f of filas) { const l = renglones(f), m = l.join(' ').match(/^(Ley|Decreto)\s+(\d+)\s*\/\s*(\d{4})/i), d = l.join(' ').match(/(\d\d)-(\d\d)-(\d{4})/), u = f.match(/href="([^"]+)"/)?.[1]; if (!d) continue; vio++; const fecha = `${d[3]}-${d[2]}-${d[1]}`, ley = +m?.[2]; if (!m || fecha < ix.desde || ix.reformas.some((r) => r.norma === n.id && r.ley === ley)) continue;
    const url = u?.startsWith('http') ? u : ARG + u; let q = null; try { q = modifica(renglones(await pide(`${url}/texto`)), n.ley, n.alias); } catch (e) { errores.push(`Ley ${ley}: ${e.message}`); } const r = { norma: n.id, ley, tipo: m[1].toLowerCase(), fecha, url, arts: q?.arts || [], mod: q ? (q.mod ? 1 : 0) : 1 }; ix.reformas.push(r); avisos.push(`${m[1]} ${ley} (${fecha}): ${r.mod ? 'modifica' : 'menciona'} el ${n.nombre}. ${url}`); }
  if (!vio) throw new Error('no se pudo interpretar la lista'); ix.nac = HOY;
}
let sitioBO = 0; const BOS = [BO, BO.replace('.gob.', '.gov.')];
/** El sitio de la Provincia responde por dos direcciones: si una falla, sigue con la otra. */
async function boletin(r) { try { return await pide(BOS[sitioBO] + r); } catch (e) { sitioBO = 1 - sitioBO; try { return await pide(BOS[sitioBO] + r); } catch (x) { throw new Error(`${e.message} | ${x.message}`); } } }
async function provincial(ix) {
  let d = ix.prov ? mas(ix.prov, 1) : ix.desde, n = 0; const ult = mas(HOY, 0);
  // un día sin edición también se revisa; el de hoy se vuelve a mirar mañana por si se publica más tarde
  for (; d <= ult && n < 60 && queda() > 12 * 6e4; d = mas(d, 1), n++) { if ([0, 6].includes(new Date(d + 'T12:00Z').getUTCDay())) { if (d < HOY) ix.prov = d; continue; }
    const h = await boletin(`resumendia.php?pdia=fecha&dia=${d}`); if (!/bolet[ií]n/i.test(h)) throw new Error(`el Boletín del ${d} no se pudo leer`);
    for (const s of new Set([...h.matchAll(/ver\.php\?seccion=([^"'&\s>]*ley(\d{4,6})[^"'&\s>]*\.html)/gi)].map((m) => `${m[2]}|${m[1]}`))) { const [num, sec] = s.split('|'), url = `${BO}ver.php?seccion=${sec}`, ls = renglones(await boletin(`ver.php?seccion=${sec}`)); for (const o of NORMAS.filter((x) => x.jur === 'p' && x.ley !== +num)) { const q = modifica(ls, o.ley, o.alias); if (!q || ix.reformas.some((r) => r.norma === o.id && r.ley === +num)) continue; ix.reformas.push({ norma: o.id, ley: +num, tipo: 'ley', fecha: d, url, arts: q.arts, mod: q.mod ? 1 : 0 }); if (q.mod) avisos.push(`Ley ${num} (Boletín del ${d}): modifica ${o.nombre}. ${url}`); } await espera(400); }
    if (d < HOY) ix.prov = d; await espera(500); }
}
async function mpa(m) {
  const lista = async (t, p) => { const h = await pide(`${MPA}/institucional/normativas/8?tipo=${t}${p ? `&page=${p}` : ''}`); await espera(350); return tarjetasMPA(h); }, K = new Set(m.l.map((x) => x.k)), base = m.base, suma = (x) => { const k = `${x.t}-${x.n}-${x.a}`; if (K.has(k) || !deFondo(x)) return 0; K.add(k); m.l.push({ k, t: x.t, n: x.n, a: x.a, d: x.d, u: x.u, ...(base ? { f: HOY } : {}) }); if (base) avisos.push(`MPA: ${x.t === 'i' ? 'instrucción' : 'resolución'} ${x.n}/${x.a}, ${x.d} ${x.u}`); return 1; };
  let vacio = 0; for (let p = 0; p < 40; p++) { const l = await lista('INSTRUCCION_FG', p); if (!l.length) { if (!p) throw new Error('no se pudo interpretar la página de Normativa'); break; } const n = l.reduce((s, x) => s + suma(x), 0); vacio = n ? 0 : vacio + 1; if (base && vacio > 1) break; if (l.length < 4) break; }
  const tope = m.tope || 0, val = (x) => x.a * 1e4 + x.n; let max = tope; for (let p = 0; p < 60; p++) { const l = await lista('RESOLUCION_FG', p); if (!l.length) break; l.forEach(suma); max = Math.max(max, ...l.map(val)); if (!tope || l.every((x) => val(x) <= tope)) break; } m.tope = max;
  // las viejas se recorren de a poco: unas 750 por día hasta terminar
  for (let k = 0; !m.fin && k < 150 && queda() > 10 * 6e4; k++) { const l = await lista('RESOLUCION_FG', m.atras || 0); if (!l.length) { m.fin = 1; break; } const b = m.base; m.base = 0; for (const x of l) { const q = `${x.t}-${x.n}-${x.a}`; if (!K.has(q) && deFondo(x)) { K.add(q); m.l.push({ k: q, t: x.t, n: x.n, a: x.a, d: x.d, u: x.u }); } } m.base = b; m.atras = (m.atras || 0) + 1; }
  m.base = 1; m.l.sort((a, b) => b.a - a.a || b.n - a.n);
  const falta = m.l.filter((x) => !x.tx && x.u && (x.e || 0) < 3).sort((a, b) => (a.t > b.t) - (a.t < b.t) || b.a - a.a || b.n - a.n); let n = 0;
  for (const x of falta) { if (n >= 40 || queda() < 3 * 6e4) break; n++; try { const { ls, ocr } = await textoPdf(await pide(x.u, true)), ps = unir(ls); if (ps.join('').length < 200) throw new Error('sin texto'); const r = leerRes(`${x.t === 'i' ? 'Instrucción' : 'Resolución'} FG ${x.n}/${x.a}`, ps.join('\n'), ocr); await pone(`mpa/${x.k}.json`, { k: x.k, d: x.d, u: x.u, ocr: ocr ? 1 : 0, fe: r.fe || '', x: ps }); Object.assign(x, { tx: 1, fe: r.fe || '', fm: r.fm || '', cf: r.cf || '' }); delete x.e; } catch (e) { x.e = (x.e || 0) + 1; } }
}
/** Fallos penales que destaca la Corte Suprema en sus novedades. Se guarda la ficha y el enlace, no el resumen. La primera vez recorre todo el listado; después, hasta encontrar lo ya visto. */
async function csjn() {
  const v = { l: [], ...(await lee('fallos.json', {})) }, base = !v.desde; delete v.error; delete v.muestra; delete v.leidos; try {
    const ya = new Map(v.l.map((x) => [x.k, x])); let n = 0, fin = ''; for (let i = 0; i < 1000; i += 10) {
      const t = await pide(`https://sjconsulta.csjn.gov.ar/sjconsulta/novedades/paginarNovedades.html?indice=${i}`); let r; try { r = JSON.parse(t).Records; } catch { r = null; } if (!Array.isArray(r)) { v.muestra = t.slice(0, 1500); throw new Error('cambió el listado de novedades'); }
      if (!r.length) break; n += r.length; fin = String(r.at(-1).fecha || '').split('/').reverse().join('-');
      for (const f of r.map(fichaCSJN).filter(Boolean)) { if (!ya.has(f.k) && !base) avisos.push(`Fallo penal de la Corte Suprema, ${f.f.split('-').reverse().join('/')}: ${f.t}. ${f.c}. ${f.u}`); ya.set(f.k, f); }
      // vuelve a mirar los últimos dos meses, por si la Corte cargó algo después
      if (!base && fin && fin < new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10)) break; await new Promise((q) => setTimeout(q, 400));
    }
    if (!n) throw new Error('el listado de novedades vino vacío'); v.l = [...ya.values()].sort((a, b) => b.f.localeCompare(a.f) || +b.k - +a.k).slice(0, 2000); v.desde ||= fin; v.rev = HOY; console.log('CSJN: leídas', n, 'penales', v.l.length);
  } catch (e) { v.error = e.message; errores.push(`Novedades de la Corte Suprema: ${e.message}`); } await pone('fallos.json', v);
}
async function main() {
  await mkdir(join(SAL, 'normas'), { recursive: true }); await mkdir(join(SAL, 'mpa'), { recursive: true });
  const ix = { desde: mas(HOY, -60), reformas: [], normas: [], ...(await lee('normas.json', {})) }, N = {};
  for (const n of NORMAS) { const v = await lee(`normas/${n.id}.json`, null); try { const r = await norma(n, v); N[n.id] = r; if (!r.igual) await pone(`normas/${n.id}.json`, r); delete r.igual; r.rev = HOY; } catch (e) { errores.push(`${n.nombre}: ${e.message}`); if (v) N[n.id] = { ...v, rev: ix.normas.find((x) => x.id === n.id)?.rev }; } }
  for (const n of NORMAS.filter((x) => x.mod)) try { await nacional(ix, n); } catch (e) { errores.push(`Reformas de ${n.nombre}: ${e.message}`); } try { await provincial(ix); } catch (e) { errores.push(`Boletín Oficial de Santa Fe: ${e.message}`); }
  for (const r of ix.reformas) r.inc = dentro(N[r.norma], r.ley) ? 1 : 0; ix.reformas.sort((a, b) => a.fecha < b.fecha ? 1 : -1);
  ix.normas = NORMAS.filter((n) => N[n.id]).map((n) => ({ id: n.id, nombre: n.nombre, ley: n.ley, jur: n.jur, hasta: N[n.id].hasta || 0, fuente: N[n.id].fuente, version: N[n.id].version || '', pdf: N[n.id].pdf ? 1 : 0, arts: N[n.id].arts.length, cambio: N[n.id].cambio || '', rev: N[n.id].rev || '' }));
  const m = { l: [], ...(await lee('mpa.json', {})) }; for (const x of m.l.filter((y) => !deFondo(y))) await rm(join(SAL, `mpa/${x.k}.json`), { force: true }); m.l = m.l.filter(deFondo); try { await mpa(m); m.rev = HOY; } catch (e) { errores.push(`Normativa del MPA: ${e.message}`); } await pone('mpa.json', m);
  delete ix.prueba; await csjn();
  await pone('normas.json', { ...ix, revisado: new Date().toISOString(), errores }); if (avisos.length) await appendFile('avisos.txt', `\n${avisos.slice(0, 40).map((a) => '- ' + a).join('\n')}\n`);
  console.log(ix.normas.map((n) => `${n.id}:${n.arts}`).join(' '), '| reformas', ix.reformas.length, '| MPA', m.l.length, 'con texto', m.l.filter((x) => x.tx).length, '| errores', errores);
}
if (process.argv[1]?.endsWith('normas.mjs')) await main();
