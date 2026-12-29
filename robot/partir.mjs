// Separa el texto de una ley en artículos, con su lugar en el índice y las notas de reforma. Funciones puras: no leen ni guardan nada.
export const SUF = ['', 'bis', 'ter', 'quater', 'quinquies', 'sexies', 'septies', 'octies', 'nonies', 'decies'];
const ENT = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", ordm: 'º', deg: '°', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', ndash: '–', mdash: '—', laquo: '«', raquo: '»', iquest: '¿', iexcl: '¡', aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', uuml: 'ü', Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ', Uuml: 'Ü', hellip: '…' };
export const entidades = (s) => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&(\w+);/g, (m, n) => ENT[n] ?? m);
export const renglones = (h) => entidades(h.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|noscript|head)\b[\s\S]*?<\/\1>/gi, ' ').replace(/\n/g, ' ').replace(/<br\s*\/?>|<\/?(div|p|li|h\d|section|article|td|tr|ul|ol|table|blockquote)\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, '')).split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
const NUM = '(?:[IVXLC]+|\\d{1,2}|(?:PRIMER|SEGUND|TERCER|CUART|QUINT|SEXT|S[EÉ]PTIM|OCTAV|NOVEN|D[EÉ]CIM|[UÚ]NIC)[OA]?|PRELIMINAR|FINAL)';
const RUB = new RegExp(`^(LIBRO|T[IÍ]TULO|CAP[IÍ]TULO|SECCI[OÓ]N)\\s+(${NUM}(?:\\s+(?:BIS|TER))?)(?=$|[\\s.:\\-–—])[\\s.:\\-–—]*(.*)$`, 'i'), NIV = { L: 0, T: 1, C: 2, S: 3 };
const ART = /^\s*(ART[IÍ]CULO|Art[ií]culo|ART\.|Art\.)\s*(\d{1,4})\s*[°ºª:]?\s*((?:[Bb][Ii][Ss]|[Tt][Ee][Rr]|[Qq][Uu][AaÁá][Tt][Ee][Rr]|[Qq]uinqui?es?|[Ss]exies|[Ss]epties|[Oo]cties|[Nn]onies|[Dd]ecies|QUINQUIES|SEXIES|SEPTIES|OCTIES|tercero|cuarto|quinto|sexto)(?![a-záéíóú])|\(\d\))?\s*[°º]?\s*[.\-–—:][\s.\-–—:]*(.*)$/;
const NOTA = /^\(\s*(?:art[ií]culo|nota|inciso|p[aá]rrafo|apartado|multa|texto|ver |.{0,90}(?:sustitu|incorpor|derog|modific|observ|renumer))/i;
const FIN = /^(antecedentes normativos|acerca de esta norma|firmantes?\b|dad[ao] en la sala|normas que modifica)/i, RUIDO = /^(texto de la ley n.{0,40}actualizado hasta.*|p[aá]gina \d+|\f|-->|"[^"]*"> -->|\d{1,3})$/i;
const cap = (s) => { const t = s.trim().replace(/[.\s]+$/, ''); return t === t.toUpperCase() ? t.toLowerCase().replace(/(^|\. |: )(\p{L})/gu, (m, a, b) => a + b.toUpperCase()) : t; };
/** Junta los renglones de un PDF en párrafos. */
export function unir(ls) {
  const l = ls.map((x) => x.replace(/\s+/g, ' ').trim()).filter((x) => x && !RUIDO.test(x)), an = l.map((x) => x.length).sort((a, b) => a - b), W = an[Math.floor(an.length * .85)] || 80, out = []; let ant = '';
  for (const x of l) { const corta = !out.length || /^(\d{1,2}\s?[°º.)]|[a-zñ]\s?\)|[ivx]{1,4}\)|[-–•*])\s*\S/.test(x) || ART.test(x) && /^\s*A/.test(x) || RUB.test(x) || NOTA.test(x) || /\)$/.test(ant) && /^\(/.test(out.at(-1)) || (/[.:;]["”]?$/.test(ant) && ant.length < W * .9) || (ant === ant.toUpperCase() && x !== x.toUpperCase()); if (corta) out.push(x); else out[out.length - 1] = /[a-záéíóúñ]-$/i.test(out.at(-1)) && /^[a-záéíóúñ]/.test(x) ? out.at(-1).slice(0, -1) + x : `${out.at(-1)} ${x}`; ant = x; } return out;
}
const ALIAS = { quinquie: 'quinquies', quinque: 'quinquies', quinques: 'quinquies', tercero: 'ter', cuarto: 'quater', quinto: 'quinquies', sexto: 'sexies' };
const sufijo = (s) => { const x = (s || '').toLowerCase().replace('á', 'a'); return ALIAS[x] || x; };
/** Número de orden: 214 bis = 21401; 268 (2) = 26812. */
export const clave = (n, s) => +n * 100 + (/^\(\d\)$/.test(s || '') ? 10 + +s[1] : Math.max(0, SUF.indexOf(sufijo(s))));
/** Devuelve { arts: [{ p, n, ru, ti, x, no }], hasta, sueltas: renglones que no se pudieron ubicar } */
export function partir(ls, { pdf } = {}) {
  let hasta = 0; for (const l of ls) { const m = l.match(/actualizado hasta la Ley N\W{0,3}\s*([\d.]+)/i); if (m) { hasta = +m[1].replace(/\D/g, ''); break; } }
  const L = (pdf ? unir(ls) : ls.filter((x) => !RUIDO.test(x))).flatMap((x) => RUB.test(x) ? x.split(new RegExp(`\\s(?=(?:T[IÍ]TULO|CAP[IÍ]TULO|SECCI[OÓ]N)\\s+${NUM}(?:\\s|$))`)) : [x]);
  const arts = [], sueltas = [], niv = ['', '', '', '']; let act = null, rub = -1, ult = 0;
  for (const l of L) {
    if (FIN.test(l) && arts.length) break; const a = l.match(ART);
    // «Reemplázase el artículo 204 del Código Penal por el siguiente: Artículo 204: …» es una cita de otra ley, no un artículo de esta
    const cita = a && act && /^(reempl[aá]|incorp[oó]r|sustit|modif[ií]|agr[eé]g)/i.test(act.x[0] || '') && ![0, 1, 2, 3].includes(+a[2] - Math.floor(ult / 100));
    if (a && !cita) { const p = clave(a[2], a[3]); if (p > ult && (ult ? p - ult <= 6000 : p <= 300)) { ult = p; act = { p, n: `${+a[2]}${a[3] ? ' ' + sufijo(a[3]) : ''}`, ru: niv.filter(Boolean).join(' › '), ti: '', x: a[4].trim() ? [a[4].trim()] : [], no: [] }; arts.push(act); rub = -1; continue; } sueltas.push(l.slice(0, 120)); } else if (!cita && /^\s*ART[IÍ]CULO\s+\d/.test(l)) sueltas.push(l.slice(0, 120));
    const r = /^[A-ZÁÉÍÓÚ]/.test(l) && l.length < 220 && l.match(RUB);
    if (r) { const k = NIV[r[1][0].toUpperCase()]; niv[k] = `${{ L: 'Libro', T: 'Título', C: 'Capítulo', S: 'Sección' }[r[1][0].toUpperCase()]} ${/^[ivxlc]+$/i.test(r[2]) ? r[2].toUpperCase() : r[2].toLowerCase()}`; for (let j = k + 1; j < 4; j++) niv[j] = ''; rub = k; if (r[3].trim() && !r[3].startsWith('(')) { niv[k] += `: ${cap(r[3])}`; rub = -2 - k; } act = null; continue; }
    if (!act) { if (rub >= 0 && !l.startsWith('(') && l.length < 160) { niv[rub] += `: ${cap(l)}`; rub = -2 - rub; } else if (arts.length && !l.startsWith('(')) sueltas.push(l.slice(0, 120)); continue; }
    // los derogados suelen quedar solo como una nota: se muestran como artículo derogado
    const dg = l.match(/^\(\s*art[ií]culo\s+(\d{1,4})\s*[°º]?\s*(bis|ter|quater|quinquies|sexies|septies)?\s+derogado/i), pd = dg && clave(dg[1], dg[2]);
    if (dg && pd > ult && pd - ult <= 6000) { ult = pd; act = { p: pd, n: `${+dg[1]}${dg[2] ? ' ' + sufijo(dg[2]) : ''}`, ru: act.ru, ti: '', x: [], no: [l.replace(/^\(\s*|\s*\)$/g, '')], de: 1 }; arts.push(act); continue; }
    if (NOTA.test(l)) { act.no.push(l.replace(/^\(\s*|\s*\)$/g, '')); continue; }
    act.x.push(l);
  }
  for (const a of arts) if (a.x.length === 1 && /^\(\s*art[ií]culo derogado/i.test(a.x[0])) { a.no.unshift(a.x.pop().replace(/^\(\s*|\s*\)$/g, '')); a.de = 1; }
  for (const a of arts) { const t = a.x[0] || '', m = t.match(/^([^–—]{3,140}?)\.\s?[-–—]+\s+(?=\S)/) || t.match(/^([A-ZÁÉÍÓÚÑ][^.;:]{2,100})\.\s+(?=[A-ZÁÉÍÓÚÑ¿“"])/); if (m && hasTit(arts)) { a.ti = m[1].trim(); a.x[0] = t.slice(m[0].length).trim(); } if (!a.x.length && !a.no.length) a.x.push('(Sin texto en la fuente)'); }
  return { arts, hasta, sueltas };
}
/** Las leyes provinciales titulan sus artículos; el Código Penal no. */
const hasTit = (arts) => arts._t ??= arts.filter((a) => /^[A-ZÁÉÍÓÚÑ][^.;:]{2,100}\.\s?[-–—]*\s*[A-ZÁÉÍÓÚÑ¿“"]/.test(a.x[0] || '')).length > arts.length * .6;
const miles = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, '.');
/** ¿Esta ley modifica o solo menciona a la otra? Devuelve los artículos tocados. */
export function modifica(ls, num, alias) {
  const v = new RegExp(`(?:ley|c[oó]digo)[^.;]{0,25}?${miles(num).replace('.', '\\.?')}(?!\\d)${alias ? `|${alias}` : ''}`, 'i'), t = ls.join('\n'); if (!v.test(t)) return null;
  const arts = new Set(); let cual = false, mod = false;
  const partes = t.split(/\n(?=\s*(?:ART[IÍ]CULO|Art[ií]culo|ART\.)\s*\d+|CAP[IÍ]TULO\s|T[IÍ]TULO\s)/);
  for (const q of partes) { const esRub = /^\s*(CAP|T[IÍ]T)/.test(q); if (esRub) { cual = v.test(q.slice(0, 250)); continue; }
    const c = q.slice(0, 420).split(/["“«]|siguiente[^:]{0,20}:|:\s*\n/)[0], verbo = /(modif[ií]c|sustit[uú]|reempl[aá]z|incorp[oó]r|agr[eé]g|der[oó]g|elim[ií]n|supr[ií]m)/i.test(c), otra = c.match(/ley\s*(?:n\W{0,3})?\s*([\d.]{4,7})/gi)?.some((x) => !v.test(x)); if (!verbo || !(v.test(c) || (cual && !otra))) continue; mod = true;
    const cuerpo = c.replace(/^\s*ART[IÍ]?C?U?L?O?\.?\s*\d+\s*[°º]?\s*[.\-–—:]*/i, ''), corte = cuerpo.search(v), z = corte > 0 ? cuerpo.slice(0, corte) : cuerpo; for (const m of z.matchAll(/art[ií]culos?\s+((?:\d{1,4}\s*[°º]?\s*(?:bis|ter|qu[aá]ter|quinquies|sexies|septies|octies)?\s*(?:,|y|e|a la|al)?\s*)+)/gi)) for (const k of m[1].matchAll(/(\d{1,4})\s*[°º]?\s*(bis|ter|qu[aá]ter|quinquies|sexies|septies|octies)?/gi)) arts.add(clave(k[1], k[2])); }
  return { mod, arts: [...arts].sort((a, b) => a - b) };
}
/** Compara con lo guardado: qué artículo cambió y cómo decía antes. */
export function cambios(viejos, nuevos, dia) {
  const V = new Map((viejos || []).map((a) => [a.p, a])), lim = (a) => [a.ti, ...a.x].join(' ').replace(/[\s.\-–—°º]+/g, ' ').trim(), out = [];
  for (const a of nuevos) { const v = V.get(a.p); if (!viejos?.length) continue; if (!v) { a.f = dia; a.nu = 1; out.push(a.p); } else if (lim(v) !== lim(a)) { a.f = dia; a.an = v.x; if (v.ti !== a.ti) a.at = v.ti; out.push(a.p); } else { if (v.f) a.f = v.f; if (v.nu) a.nu = 1; if (v.an) a.an = v.an; } }
  return out;
}
/* web del MPA */
export const tarjetasMPA = (h) => [...h.matchAll(/card-titulo-grey-300"[^>]*>([^<]*)(?:<!-- -->)?\s*N°\s*(?:<!-- -->)?([^<]*)(?:<!-- -->)?\s*\|\s*(?:<!-- -->)?(\d{4})<\/div>\s*<div class="card-titulo-grey-400"[^>]*>([\s\S]*?)<\/div>(?:<a class="card-button" href="([^"]*)")?/g)].map((m) => ({ t: /instru/i.test(m[1]) ? 'i' : /SG/.test(m[1]) ? 's' : 'r', n: parseInt(m[2], 10) || 0, a: +m[3], d: entidades(m[4].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim(), u: m[5] || '' })).filter((x) => x.n);
const NO = /presten? funciones|comisi[oó]n de servicio|recategoriz|licitadores|traspaso de|\bpase\b|designa|renuncia|contrat|licencia|pasant|licitaci|descuento|pliego|adquisici|adquirir|locaci|alquiler|\bpago|\babon|gasto|cesant|suspensi[oó]n preventiva|sumari|auspici|\bcursos?\b|diplomatura|jornada|congreso|seminario|actividad|\bcese\b|subrogan|reclamo|presupuest|incapacidad|haberes|orden de provisi|gesti[oó]n directa|garant[ií]a de|adscri|traslad|vi[aá]tic|de inter[eé]s|concurso|salarial|remunera|cuerpos? evaluador|integra a |receso|feria|asueto|caja chica|fondo|incorporaci[oó]n al|adjudic|donaci|convenio|horari|agente|permuta|promoci|ascenso|inmueble|antig[uü]edad|aumento|establecer? (?:al?|que) (?:dr|la dra|\w+ \w+ \w+ preste)|jef[ea] de/i, SI = /proceso de trabajo|lineamient|persecuci[oó]n|protocolo|instructiv|criterio|gu[ií]a|reglament|estructura|misiones|unidad(es)? fiscal|\bcrea|equipo|programa|pol[ií]tica criminal|\bplan\b|intervenci[oó]n|monitoreo|instrucci|manual|procedimiento|directiva|archivo|v[ií]ctima|abreviado|flagrancia|investigaci|evidencia|secuestr|g[eé]nero|microtr|competencia|asignaci[oó]n de (casos|legajos)|agencia|organismo/i;
export const deFondo = (x) => x.t === 'i' || (x.t === 'r' && SI.test(x.d) && !NO.test(x.d));
