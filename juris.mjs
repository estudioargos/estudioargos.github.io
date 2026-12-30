// Fallos penales: separa los que se exportan de la base de la Corte de Santa Fe y lee las novedades de la Corte Suprema. Lo usan la aplicación y el robot.
const llano = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const iso = (s) => { const m = String(s || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m && +m[2] <= 12 && +m[1] <= 31 ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : ''; };
const MES = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');
const delLargo = (t) => { const m = llano(t).match(/(\d{1,2})\W{0,3}\s+(?:dias?\s+)?(?:del?\s+(?:mes\s+de\s+)?)?(enero|febrero|marzo|abril|mayo|junio|julio|agosto|sep?tiembre|octubre|noviembre|diciembre)\s+(?:del?\s+)?(?:ano\s+)?(\d{4})/); return m ? `${m[3]}-${String(MES.indexOf(m[2].replace('set', 'sept')) + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}` : ''; };

/* ---------- Corte Suprema de Justicia de Santa Fe ---------- */
const ROT = /^(car[aá]tula|fecha(?: del fallo)?|tribunal|juzgado|jueces|magistrados|fuente|n\W{0,2}\s*(?:de\s+)?(?:expediente|tomo(?:\s*\/\s*a[nñ]o)?|p[aá]gina de (?:inicio|fin)|saij|cuij)|p[aá]g\. de (?:inicio|fin)|a[nñ]o de causa|resoluci[oó]n n\W{0,2}|cita|enlace|jurisprudencia relacionada|texto del fallo|sumarios?(?: del fallo)?(?: \d+)?)\s*(?::|$)\s*(.*)$/i;
const SENT = /\b(?:AUTOS?|ACUERDOS?|RESOLUCI[OÓ]N)\s+Y\s+SENTENCIAS?\s+N(?:RO|[°º])?\.?\s*(\d{1,5})\s+A[NÑ]O\s+(\d{4})/i, BASURA = /^(p[aá]gina \d+\s*(?:\/|de)\s*\d+|cerrar|salir|seleccionar(?: todos)?|(?:ocultar|ver) sentencia.*|exportar a pdf|imprimir fallos?.*)$/i;
const mayus = (t) => { const l = t.replace(/[^\p{L}]/gu, ''); return l.length > 2 && l.replace(/[^\p{Lu}]/gu, '').length / l.length > .8; };
const cuerpo = (t) => /\(SECRETARI|^FDO|^TRIBUNAL DE ORIGEN|^CITAS|^TESAURO|DISIDENCIA/i.test(t);
/** Une los renglones cortados de un PDF en párrafos. corto: el renglón terminó antes del margen. */
function parrafos(ls) {
  const out = []; let abre = true;
  for (const l of ls) { const t = l.t.trim(); if (!t) { abre = true; continue; } if (abre || !out.length || /^(VIST[AO]S?|CONSIDERANDO|RESUELVE|Tesauro|FDO|Reg[ií]strese|\d{1,2}[.°)](?:\d|\s|-)|[-–•])/.test(t)) out.push(t); else out[out.length - 1] = /[a-záéíóúñ]-$/.test(out.at(-1)) && /^[a-záéíóúñ]/.test(t) ? out.at(-1).slice(0, -1) + t : `${out.at(-1)} ${t}`; abre = l.corto !== false; }
  return out;
}
const DELITO = /homicid|robo\b|hurto|abuso sexual|lesion|estaf|defraud|amenaza|encubrim|estupefac|asociacion ilicita|portacion|extors|femicid|violacion|cohecho|prision preventiva|libertad condicional|salidas transitorias|ejecucion de (?:la )?pena|habeas corpus|corrupcion de menores|delito/;
/** ¿Es penal o procesal penal? La carátula decide; si no alcanza, el texto. */
export function esPenal(car, txt = '') {
  const c = llano(car), t = llano(txt); if (/carpeta judicial|habeas corpus/.test(c)) return true; if (DELITO.test(c) && !/ c\/ /.test(c)) return true;
  return [/colegio de (?:camara|jueces)[^.]{0,60}penal/, /camara de apelacion(?:es)? en lo penal/, /codigo procesal penal/, /ley (?:n\W{0,2}\s*)?12\.?734/, /\bimputad[oa]s?\b/, /ministerio publico de la acusacion/, /pena de prision/, /carpeta judicial/].filter((r) => r.test(t)).length >= 3;
}
/** Qué se resolvió: lo que dice la parte dispositiva de la mayoría. */
export function resultado(txt) {
  const t = llano(txt).replace(/\s+/g, ' '), k = [...t.matchAll(/\bresuelven?\s*:?/g)].filter((m) => !/tribunal|camara|alzada|a quo|juez/.test(t.slice(Math.max(0, m.index - 60), m.index))).map((m) => m.index), fd = t.search(/fdo\.? digitalmente|\bfdo\.?:/), i = k.filter((x) => fd < 0 || x < fd).pop() ?? k.pop(); if (i === undefined) return '';
  let s = t.slice(i, i + 1400).split(/registrese|registrarlo|hagase saber|fdo\b/)[0]; if (/resuelven?\s*:?\s*asi (?:disponerlo|resolverlo|declararlo)/.test(s)) s = t.slice(Math.max(0, i - 700), i);
  if (/sustraccion de la materia|materia litigiosa|\babstract[ao]|inoficios/.test(s)) return 'm'; if (/anular el (?:decreto|proveido)/.test(s) || (/bajen los autos/.test(s) && !/sentencia impugnada|procedente/.test(s))) return 'd';
  if (/recurso extraordinario/.test(s) && !/recurso de inconstitucionalidad/.test(s)) return /\bconced/.test(s) && !/no conced/.test(s) ? 'c' : 'x';
  if (/(rechaz|desestim|no hacer lugar|inadmisible|mal deducid|denegar)[^.;]{0,80}queja|queja[^.;]{0,60}(inadmisible|rechaz)/.test(s) && !/admitir (?:parcialmente )?la queja/.test(s)) return 'q';
  if (/\bprocedente/.test(s.replace(/improcedente/g, '')) || /\b(anul|revoc|dejar sin efecto)/.test(s)) return 'p';
  if (/(admitir|hacer lugar)[^.;]{0,60}queja|conceder/.test(s)) return 'a'; if (/improcedente|rechaz|desestim|inadmisible/.test(s)) return 'i'; return '';
}
export const RESULT = { p: 'Recurso procedente', a: 'Queja admitida', c: 'Recurso extraordinario concedido', q: 'Queja rechazada', i: 'Recurso rechazado', x: 'Recurso extraordinario denegado', d: 'Vuelve al tribunal para nuevo trámite', m: 'Cuestión abstracta' }, rechazo = (r) => /^[qixm]$/.test(r || '');
const titulo = (s) => s.toLowerCase().replace(/(^|[\s(\-.])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\b(Y|De|Del|La|Las|Los|En|C\/|S\/|Otros|Otro|E)\b/g, (m) => m.toLowerCase()).replace(/^\p{L}/u, (m) => m.toUpperCase());
/** Partes y delito, para que el nombre diga de qué se trata. */
export function nombreSF(f) {
  const c = f.car.replace(/\s+/g, ' ').trim(), p = c.split(/\s*-\s*(?:RECURSO|QUEJA|JUICIO|DEMANDA|AMPARO)|\s+-[A-ZÁÉÍÓÚÑ]|\s+s\//i)[0].trim(), m = c.match(/CARPETA JUDICIAL.*?\ss\/\s*(.+?)\s*-?\s*(?:s\/\s*(?:QUEJA|RECURSO)|$|\(RECURSO|- APELACION)/i), d = m && !/^(queja|recurso)/i.test(m[1]) ? m[1].replace(/[-\s]+$/, '').toLowerCase() : '', corta = (s, n) => s.length > n ? s.slice(0, n).replace(/[\s,;]+\S*$/, '') + '…' : s;
  return `CSJSF ${f.n ? `${f.n}/${String(f.an).slice(2)}` : f.fe} · ${corta(titulo(p), 70)}${d ? ` (${corta(d, 70)})` : ''}`;
}
/** ls: renglones {t, corto, p}. Devuelve un elemento por fallo. */
export function separa(ls) {
  ls = ls.filter((l) => !BASURA.test(l.t.trim())); const rot = ls.map((l) => l.t.trim().match(ROT)), es = (k, r) => rot[k] && r.test(rot[k][1]);
  const citas = ls.map((_, k) => k).filter((k) => es(k, /^cita$/i)), ini = [];
  for (const c of citas) { let k = c; for (let j = c - 1; j >= Math.max(0, c - 14); j--) if (es(j, /^car/i)) { k = j; break; } if (k === c) { while (k > 0 && c - k < 14 && !rot[k - 1] && !cuerpo(ls[k - 1].t) && mayus(ls[k - 1].t) && ls[k - 1].p === ls[c].p) k--; } if (!ini.length || k > ini.at(-1)) ini.push(k); }
  if (!ini.length) ls.forEach((l, k) => SENT.test(l.t) && l.t.trim().length < 90 && ini.push(k));
  return ini.map((a, i) => {
    const b = ini[i + 1] ?? ls.length, val = (r) => { for (let k = a; k < b; k++) if (es(k, r)) { const v = rot[k][2].trim(); if (v) return v; const n = ls[k + 1]?.t.trim() || ''; return k + 1 < b && !rot[k + 1] ? n : ''; } return ''; };
    let tx = -1; for (let k = a; k < b; k++) if (es(k, /^texto/i)) { tx = k; break; } const sen = ls.slice(a, b).findIndex((l) => SENT.test(l.t)); if (tx < 0) tx = sen >= 0 ? a + sen - 1 : a;
    const cab = ls.slice(a, Math.max(a, tx)), par = parrafos([...(rot[tx]?.[2] ? [{ t: rot[tx][2] }] : []), ...ls.slice(tx + 1, b)]), todo = par.join('\n'), n = todo.match(SENT);
    let car = val(/^car/i); if (car) { let k = ls.findIndex((l, q) => q >= a && es(q, /^car/i)) + 1; while (k < b && !rot[k]) car += ' ' + ls[k++].t.trim(); } else { const q = []; for (let k = a; k < b && !rot[k]; k++) q.push(ls[k].t.trim()); car = q.join(' '); if (!mayus(car)) car = todo.replace(/\n/g, ' ').match(/en autos\W{1,3}([^"”»]{15,600}?)["”»(]/)?.[1] || ''; }
    const cita = (val(/^(cita|resoluci)/i).match(/(\d{1,5})\s*\/\s*(\d{2,4})/) || []), jk = ls.findIndex((_, q) => q >= a && q < tx && es(q, /^(jueces|magistrados)/i)), jue = []; if (jk >= 0) { if (rot[jk][2]) jue.push(rot[jk][2]); for (let k = jk + 1; k < tx && !rot[k] && jue.length < 12 && !/^tesauro/i.test(ls[k].t.trim()) && !mayus(ls[k].t); k++) jue.push(ls[k].t.trim()); }
    const f = { car: car.replace(/\s+/g, ' ').trim().slice(0, 900), n: n ? +n[1] : +cita[1] || 0, an: n ? +n[2] : cita[2] ? +(cita[2].length < 4 ? '20' + cita[2] : cita[2]) : 0, fe: iso(val(/^fecha/i)) || delLargo(par.slice(0, 5).join(' ')), u: /^https:\/\/\S+$/.test(val(/^enlace/i)) ? val(/^enlace/i) : '', jue: jue.map((x) => x.replace(/[\s-]+$/, '')).join(' - ').replace(/[\s-]+$/, '').slice(0, 400) };
    // en el archivo exportado los sumarios están antes del texto
    const sk = cab.findIndex((l) => /^tesauro/i.test(l.t.trim())), rk = cab.findIndex((l) => /^jurisprudencia relacionada/i.test(l.t.trim())), sum = sk < 0 ? [] : parrafos(cab.slice(sk, rk > sk ? rk : undefined));
    f.txt = [f.car, `Corte Suprema de Justicia de Santa Fe${f.fe ? `, ${f.fe.split('-').reverse().join('/')}` : ''}${f.n ? `. Resolución ${f.n}/${f.an}` : ''}`, f.jue && `Jueces: ${f.jue}`, f.u && `Publicado en: ${f.u}`, '', ...par, ...(sum.length ? ['', 'SUMARIOS', ...sum] : [])].filter((x) => x).join('\n\n').replace(/\n{3,}/g, '\n\n');
    f.r = resultado(todo); f.pen = esPenal(f.car, todo); return f;
  }).filter((f) => f.txt.length > 300 && (f.car || f.n));
}

/* ---------- Corte Suprema de Justicia de la Nación ---------- */
const EXP = /^([A-Z]{2,4})\s+(\d{1,6})\/(\d{4})((?:\/[A-Z0-9]+)*)$/, SJ = 'https://sjconsulta.csjn.gov.ar/sjconsulta/';
/** Causas de tribunales penales por su sigla y, si no, por la carátula y el resumen. */
export function penalCSJN(x) {
  const [, s, , , r] = x.e.match(EXP) || []; if (/^(CCC|CFP|CPE|CFC)$/.test(s) || /\/TO\d/.test(r || '')) return true; const c = llano(x.c), t = llano(`${x.t} ${x.tx || ''}`);
  if (/\bimputad|\bcausa n|extradicion|habeas corpus|recurso de casacion penal/.test(c) || (DELITO.test(c) && !/ c\/ /.test(c))) return true; if (/ c\/ /.test(c)) return false;
  return [/\bimputad/, /\bcondenad/, /accion penal/, /\bdelitos?\b/, /pena de|penas? de prision|prision perpetua/, /sobresei|procesamiento/, /casacion penal|camara federal de casacion/, /tribunal oral/, /codigo penal|procesal penal/, /ministerio publico fiscal|recurso fiscal|\bdefensa\b/].filter((q) => q.test(t)).length >= 3;
}
/** Tarjetas de la página de novedades. lineas: función que pasa HTML a renglones. */
export function novedadesCSJN(h, lineas) {
  h = h.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' '); const k = [...h.matchAll(/>\s*(\d\d\/\d\d\/\d{4})\s*(?:&nbsp;)?\s*</g)].map((m) => [m.index + 1, m[1]]), v = new Map();
  k.forEach(([i, f], n) => { const seg = h.slice(i, k[n + 1]?.[0]), ls = lineas(seg).filter((l) => !/^(ver )?(fallo|n[uú]cleo|mostrar (?:m[aá]s|menos)|\d\d\/\d\d\/\d{4})$/i.test(l)), e = ls.findIndex((l) => EXP.test(l)); if (e < 2) return;
    const id = seg.match(/idDocumento\W{1,8}(\d{4,9})/i)?.[1] || seg.match(/verDocumento\w*\W{1,4}(\d{4,9})/i)?.[1] || '', x = { k: ls[e].replace(/[^A-Z0-9]+/g, '-').slice(0, 60) + '-' + iso(f).replace(/-/g, ''), f: iso(f), t: ls[0].slice(0, 300), c: ls[e - 1].slice(0, 500), e: ls[e], u: id ? `${SJ}documentos/verDocumentoByIdLinksJSP.html?idDocumento=${id}` : `${SJ}novedades/consulta.html`, tx: ls.slice(1, e - 1).join(' ').slice(0, 9000) };
    const y = v.get(x.k); if (!y || (!/idDocumento/.test(y.u) && id)) v.set(x.k, x); });
  return [...v.values()];
}
