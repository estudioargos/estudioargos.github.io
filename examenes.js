// Lee mensajes con fechas de examen (WhatsApp, mails) y busca a qué materia corresponde cada renglón.
import { norma } from './datos.js';
const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'], SEM = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const p2 = (n) => String(n).padStart(2, '0');
const DS = '(?:(domingo|lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado)s?\\s*,?\\s*)?';
const F1 = new RegExp(`${DS}\\b(\\d{1,2})\\s*[./-]\\s*(\\d{1,2})(?:\\s*[./-]\\s*(\\d{4}|\\d{2}))?(?![\\d:])`, 'i'), F2 = new RegExp(`${DS}\\b(\\d{1,2})\\s+de\\s+(${MES.join('|')}|setiembre)(?:\\s+(?:de|del)\\s+(\\d{4}|\\d{2}))?`, 'i');
const HORA = /(?:a las\s+|desde las\s+)?\b(\d{1,2})(?:[:.](\d{2}))?\s*(?:hs?\b\.?|horas\b)|\ba las\s+(\d{1,2})(?:[:.](\d{2}))?/i;
const MODAL = /(?:examen(?:es)?\s+)?(multiple\s*choice|m[uú]ltiple\s*(?:choice|opci[oó]n)|escritos?|orales|oral|domiciliarios?|virtual(?:es)?|presencial(?:es)?|a libro abierto|a libro cerrado)/i;
const PREF = /^\s*(?:\[[^\]]{8,30}\]\s*[^:\n]{1,50}:\s|\d{1,2}\/\d{1,2}\/\d{2,4},?\s+\d{1,2}:\d{2}(?:\s*[ap]\.?\s*m\.?)?\s*-\s*[^:\n]{1,50}:\s)/i;
function fechaDe(l, hoy) {
  let m = l.match(F2), d, k, a; if (m) { d = +m[2]; k = MES.indexOf(norma(m[3]).replace('setiembre', 'septiembre')) + 1; a = m[4]; } else { m = l.match(F1); if (!m) return null; d = +m[2]; k = +m[3]; a = m[4]; }
  if (k < 1 || k > 12 || d < 1 || d > 31) return null; let y = a ? (a.length === 2 ? 2000 + +a : +a) : +hoy.slice(0, 4); let f = `${y}-${p2(k)}-${p2(d)}`; if (!a && f < hoy) f = `${++y}-${p2(k)}-${p2(d)}`;
  const x = new Date(f + 'T12:00'); if (isNaN(x) || x.getDate() !== d) return null; const dia = m[1] && norma(m[1]).replace(/s$/, (s) => /lunes|martes|miercoles|jueves|viernes/.test(norma(m[1])) ? s : '');
  return { f, i: m.index, n: m[0].length, mal: dia && SEM[x.getDay()] !== dia ? `${m[1].toLowerCase()} no coincide: ese día es ${['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][x.getDay()]}` : '' };
}
/** [{fecha, hora, texto, modal, entrega, aviso}] */
export function leerMensaje(t, hoy) {
  const out = []; let act = null; const mod = (s) => { const m = s.match(MODAL); return m ? norma(m[1]).replace(/m.ltiple.*|multiple.*/, 'multiple choice').replace(/s$/, '') : ''; };
  for (let l of t.replace(/\u200e|\u200f/g, '').split(/\r?\n/)) {
    l = l.replace(PREF, '').replace(/[*_~]/g, '').trim(); if (!l) continue; const f = fechaDe(l, hoy);
    if (f) { act = { fecha: f.f, hora: '', modal: '', aviso: f.mal }; l = `${l.slice(0, f.i)} ${l.slice(f.i + f.n)}`.trim(); }
    if (!act) continue; const h = l.match(HORA); if (h) { const H = +(h[1] ?? h[3]); if (H < 24) { act.hora = `${p2(H)}:${h[2] ?? h[4] ?? '00'}`; out.forEach((x) => { if (x.g === act) x.hora = act.hora; }); } l = l.replace(h[0], ' ').trim(); }
    for (let q of l.split(/(?:^|\s)[-–—•·]\s*(?=\S)|\s*;\s*/)) {
      q = q.trim(); if (!q) continue; const par = [...q.matchAll(/\(([^)]*)\)/g)].map((x) => x[1]).join(' '); let s = q.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').replace(/^[\s:.,-]+|[\s:.,-]+$/g, '').trim();
      const ex = s.match(/^ex[aá]men(?:es)?(?:\s+(?:final(?:es)?|de|en))*\s*(.*)$/i); if (ex && (!ex[1] || mod(ex[1]))) { act.modal = mod(ex[1]) || act.modal; s = ''; }
      if (!s) { const k = mod(par), u = out.at(-1); if (k) { if (/^\(/.test(q) && u?.g === act && k === 'multiple choice') u.modal = [u.modal.replace(/multiple choice/, ''), k].filter(Boolean).join(', '); else act.modal = k; } continue; }
      if (MODAL.test(s) && !s.replace(MODAL, '').replace(/\W/g, '')) { act.modal = mod(s); continue; }
      if (/^(turno|llamado|mesa)\b/i.test(s)) continue;
      out.push({ g: act, fecha: act.fecha, hora: act.hora, texto: s, modal: [act.modal, mod(par)].filter((x, i, a) => x && a.indexOf(x) === i).join(', '), entrega: /\b(entrega|presentaci[oó]n|trabajos?|monograf|tp)\b/i.test(norma(s)), aviso: act.aviso });
    }
  }
  return out.map(({ g, ...x }) => ({ ...x, modal: x.modal || g.modal }));
}
/* ---------- materia que corresponde ---------- */
const FUERA = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'y', 'e', 'en', 'a', 'al', 'para', 'por', 'con', 'materia', 'examen', 'final']), ROM = { i: '1', ii: '2', iii: '3', iv: '4' }, ABR = { t: 'teoria', d: 'derecho', der: 'derecho', dcho: 'derecho', dto: 'derecho', proc: 'procesal', const: 'constitucional', gral: 'general', esp: 'especial', sem: 'seminario', inv: 'investigacion', adm: 'administrativo', int: 'internacional', com: 'comercial' }, PESO = { derecho: .25, penal: .4, teoria: .6, seminario: .5, taller: .6, parte: .3 };
const fichas = (s) => norma(s).replace(/[^a-z0-9ñ ]/g, ' ').split(/\s+/).filter(Boolean).map((x) => ABR[x] || ROM[x] || x).filter((x) => !FUERA.has(x)), raiz = (x) => x.length > 5 ? x.replace(/(es|s|al|ales)$/, '').slice(0, 9) : x.replace(/s$/, ''), igual = (a, b) => a === b || (a.length > 3 && b.length > 3 && !/\d/.test(a + b) && (raiz(a) === raiz(b) || (raiz(a).length > 4 && raiz(b).startsWith(raiz(a))) || (raiz(b).length > 4 && raiz(a).startsWith(raiz(b)))));
/** {m, seguro} o null */
export function cual(texto, ms) {
  const a = fichas(texto), na = a.filter((x) => /^\d$/.test(x))[0], pa = a.filter((x) => !/^\d$/.test(x)); if (!pa.length) return null; const p = (x) => PESO[x] || 1, S = (l) => l.reduce((s, x) => s + p(x), 0);
  const r = ms.map((m, i) => { const b = fichas(m.nombre), nb = b.filter((x) => /^\d$/.test(x))[0], pb = b.filter((x) => !/^\d$/.test(x)), c = pa.filter((x) => pb.some((y) => igual(x, y))), v = pb.filter((x) => pa.some((y) => igual(x, y))); return { m, i, v: S(c) / S(pa) * .75 + S(v) / S(pb) * .25 - (na && nb && na !== nb ? .6 : na && !nb ? .15 : !na && nb ? .04 : 0) }; }).sort((x, y) => y.v - x.v || x.i - y.i);
  if (!(r[0]?.v >= .6)) return null; const base = (m) => fichas(m.nombre).filter((x) => !/^\d$/.test(x)).join(' '), g = r[0].m;
  // si el mensaje no aclara el número y el plan tiene I y II, se proponen todas
  const fam = !na && fichas(g.nombre).some((x) => /^\d$/.test(x)) ? ms.filter((m) => base(m) === base(g)) : [g];
  return { m: g, ms: fam.length > 1 ? fam : [g], seguro: r[0].v > .72 && !(r[1] && r[0].v - r[1].v < .08) };
}
