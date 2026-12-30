"""Revisa las páginas de concursos (MPA, jueces, fiscales, defensores y MPD), lee los llamados (con OCR) y guarda concursos.json.
Lo ejecuta GitHub una vez por día (.github/workflows/concursos.yml). No usa datos de los usuarios."""
import html, json, re, subprocess, sys, tempfile, urllib.parse, urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
MPA = 'https://mpa.santafe.gov.ar'
MAG = 'https://www.santafe.gov.ar/index.php/web/content/view/full/164068/(subtema)'
SFE = 'https://www.santafe.gov.ar'
JUE = SFE + '/index.php/web/content/view/full/118282/(subtema)'
MPD = 'https://www.mpdsantafe.gob.ar'
AHORA = datetime.now(timezone(timedelta(hours=-3)))
MESES = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split()

def bajar(url):
    r = urllib.request.Request(url, headers={'User-Agent': 'ArgosEstudio/1.1 (+https://estudioargos.github.io)'})
    with urllib.request.urlopen(r, timeout=60) as x:
        return x.read(40_000_000)

def pagina(url, seña):
    """HTML de la página; si el contenido se arma con JavaScript, la abre con Chrome."""
    t = bajar(url).decode('utf-8', 'replace')
    if seña not in t:
        t = subprocess.run(['google-chrome', '--headless', '--disable-gpu', '--virtual-time-budget=20000', '--dump-dom', url], capture_output=True, timeout=120).stdout.decode('utf-8', 'replace')
    if seña not in t:
        raise RuntimeError(f'La página cambió o no respondió: {url}')
    return t

def renglones(h):
    """Texto en renglones; los enlaces quedan como «[[dirección|texto]]»."""
    h = re.sub(r'(?is)<(script|style|noscript|head)\b.*?</\1>', ' ', h)
    h = re.sub(r'(?is)<a\b[^>]*?href\s*=\s*["\']([^"\']*)["\'][^>]*>(.*?)</a>', lambda m: '\n[[' + m[1].strip() + '|' + re.sub(r'\s+', ' ', re.sub(r'(?s)<[^>]+>', ' ', m[2])).strip() + ']]\n', h)
    h = re.sub(r'(?i)<br\s*/?>|</?(div|p|li|h\d|span|section|article|td|tr|ul|button)\b[^>]*>', '\n', h)
    return [x for x in (re.sub(r'\s+', ' ', l).strip() for l in html.unescape(re.sub(r'(?s)<[^>]+>', ' ', h)).split('\n')) if x]

def lista_mpa(h):
    ls, out = renglones(h), []
    ini = [i for i, l in enumerate(ls) if re.search(r'Expediente:', l)]
    for k, i in enumerate(ini):
        fin = ini[k + 1] - 1 if k + 1 < len(ini) else min(len(ls), i + 25)
        n = re.search(r'(\d+\s*/\s*\d{4})', ' '.join(ls[i:i + 2]))
        if not n:
            continue
        c = {'exp': n[1].replace(' ', ''), 'estado': next((l for l in reversed(ls[max(0, i - 4):i]) if re.fullmatch(r'[A-Za-zÁÉÍÓÚáéíóúñ ]{4,40}', l)), ''), 'titulo': '', 'enlaces': []}
        for l in ls[i:fin]:
            m = re.match(r'\[\[(.*)\|(.*)\]\]$', l)
            if m:
                t = m[2].strip()
                if re.search(r'archivos|assets/files', m[1]):
                    c['enlaces'].append([t, m[1] if m[1].startswith('http') else MPA + m[1]])
                continue
            f = re.search(r'(\d\d/\d\d/\d{4})\s*al\s*(\d\d/\d\d/\d{4})', l)
            if f:
                c['desde'], c['hasta'] = ('-'.join(reversed(x.split('/'))) for x in f.groups())
            elif re.search(r'(?i)concurso|cargo', l) and len(l) > len(c['titulo']) and 'Expediente' not in l:
                c['titulo'] = l[0].upper() + l[1:]
        c['tipo'] = 'Interno' if re.search(r'(?i)concurso\s+(cerrado\s+|)interno', c['titulo']) else 'Abierto'
        out.append(c)
    return out

def leer_pdf(datos):
    """Texto del PDF; si es un escaneo, OCR en castellano."""
    with tempfile.TemporaryDirectory() as d:
        f = Path(d) / 'x.pdf'; f.write_bytes(datos)
        t = subprocess.run(['pdftotext', '-layout', str(f), '-'], capture_output=True, timeout=120).stdout.decode('utf-8', 'replace')
        if len(re.sub(r'\W', '', t)) > 1500:
            return t
        subprocess.run(['pdftoppm', '-r', '300', '-gray', '-l', '8', '-png', str(f), str(Path(d) / 'p')], check=True, timeout=400)
        return '\n'.join(ocr(p) for p in sorted(Path(d).glob('p*.png')))

def ocr(p):
    return subprocess.run(['tesseract', str(p), 'stdout', '-l', 'spa', '--psm', '6'], capture_output=True, timeout=300).stdout.decode('utf-8', 'replace')

RUIDO = re.compile(r'(?i)^\W*(mpa|ministerio|p[úu]blico de la|>?\s*acusaci[óo]n|\d{1,2}|fiscal[íi]a general\s+1.{0,4}de mayo.*|santa fe\s+\+?54.*|.*fiscaliageneral@mpa\S*|mpa\.santafe\.gov\.ar\W*\d*)\W*$')

def articulos(t):
    t = re.sub(r'(?i)(antig)\w{1,3}(edad)', r'\1ü\2', t)   # el OCR suele leer «antigiiedad»
    ls = [l.strip() for l in t.split('\n') if l.strip() and not RUIDO.match(l.strip())]
    t = '\n'.join(ls); m = re.search(r'RESUELVE', t); t = t[m.end():] if m else t
    fin = re.search(r'(?m)^\W*ANEXO\s+I\b.{0,12}$', t); t = t[:fin.start()] if fin else t
    return [re.sub(r'^\W+', '', x).strip() for x in re.split(r'(?m)^\W{0,3}ART[ÍI]CULO\s*\d+.{0,4}?:', t)[1:]]

def items(a):
    """Los renglones que empiezan con guion o número son un ítem; el resto se une al anterior."""
    out = []
    for l in a.split('\n'):
        m = re.match(r'^\s*(?:[-–—•*~]|\d{1,2}\s*[\).\-])\s*(.+)', l)
        if m or not out:
            out.append(m[1] if m else l)
        elif re.match(r'(?i)^(sin constituir|no se admitir|se valorar|en el interior)', l):
            out.append(l)
        else:
            out[-1] = (out[-1][:-1] if re.search(r'[a-záéíóú]-$', out[-1]) else out[-1] + ' ') + l
    return [re.sub(r'\s+', ' ', x).strip() for x in out if len(x.strip()) > 3]

def anios(reqs):
    """Antigüedad del título que pide el llamado, en años (None si no la dice)."""
    for r in reqs:
        if re.search(r'(?i)t[íi]tulo', r):
            m = re.search(r'(?i)antig[üu]edad.{0,60}?(\d{1,2})\s*\)?\s*años', r) or re.search(r'(?i)(\d{1,2})\s*\)?\s*años.{0,30}antig[üu]edad', r)
            if m:
                return int(m[1])
    return None

def analizar(t):
    d = {}
    for a in articulos(t):
        u = re.sub(r'\s+', ' ', a)
        if 'requisitos' not in d and re.search(r'(?i)requisitos', u[:260]):
            x = items(a); d['requisitos'] = x[1:] if len(x) > 1 and x[0].endswith(':') else x
            v = anios(d['requisitos']);
            if v is not None: d['anios'] = v
        elif 'evaluacion' not in d and re.search(r'(?i)proceso de selecci[óo]n|oposici[óo]n consistir', u[:400]) and not re.search(r'DNI', u):
            d['evaluacion'] = u
        elif 'inscripcion' not in d and re.search(r'(?i)(sede|lugar) de inscripci[óo]n', u[:200]):
            b = re.split(r'(?i)deber[áa]n?\s+(?:incluirse|incluir|acompañar(?:se)?|presentar(?:se)?)\s*:', a, maxsplit=1); d['inscripcion'] = re.sub(r'\s+', ' ', re.sub(r'En el interior del sobre\s*$', '', b[0].strip())).strip(); d['documentacion'] = items(b[1]) if len(b) > 1 else []
        elif 'examen' not in d and re.search(r'(?i)fecha.{0,40}(prueba|oposici[óo]n|entrevista)', u):
            d['examenTexto'] = u; m = re.search(r'(?i)(\d{1,2})\s+de\s+(' + '|'.join(MESES) + r')\s+(?:de|del)\s+(?:a[ñn]o\s+)?(\d{4})', u)
            d['examen'] = f'{m[3]}-{MESES.index(m[2].lower()) + 1:02d}-{int(m[1]):02d}' if m else ''
    return d

def lista_mag(h):
    out = []
    for l in renglones(h):
        m = re.match(r'\[\[(.*)\|(.*)\]\]$', l)
        if m and re.search(r'/content/view/full/\d+', m[1]) and re.search(r'(?i)(fiscal|defensor)(es|ía)?\b.*(circunscripci|general|provincial|adjunt|regional)', m[2]):
            u = m[1] if m[1].startswith('http') else 'https://www.santafe.gov.ar' + m[1]
            if not any(x['url'] == u for x in out): out.append({'titulo': m[2].strip(), 'url': u})
    return out

FECHA = r'(\d{1,2})\s*[º°]?\s+de\s+(' + '|'.join(MESES) + r'|setiembre)\s+(?:del?\s+(?:a[ñn]o\s+)?)?(\d{4})'

def iso(d, m, a):
    try: return date(int(a), MESES.index(m.lower().replace('setiembre', 'septiembre')) + 1, int(d)).isoformat()
    except ValueError: return ''

def plazos(t):
    """Períodos de inscripción que dice el texto, como pares de fechas."""
    t = re.sub(r'\s+', ' ', re.sub(r'(\d{1,2})/(\d{1,2})/(\d{4})', lambda m: f"{m[1]} de {MESES[int(m[2]) - 1]} de {m[3]}" if 1 <= int(m[2]) <= 12 else m[0], t)); out = []
    for m in re.finditer(r'(?i)(inscripci[óo]n|inscribirse)', t):
        z = t[max(0, m.start() - 60):m.end() + 420]
        # «entre el 14 y el 23 de diciembre de 2026», «del 30 de noviembre al 4 de diciembre de 2026»
        c = re.search(r'(?i)(?:entre|desde|del?)\s+(?:el\s+)?(?:d[íi]a\s+)?(?:\w+\s+)?(\d{1,2})(?:\s+de\s+(\w+))?\s+(?:y|al?|hasta)\s+(?:el\s+)?(?:d[íi]a\s+)?(?:\w+\s+)?' + FECHA, z)
        if c and (not c[2] or c[2].lower() in MESES): x = (iso(c[1], c[2] or c[4], c[5]), iso(c[3], c[4], c[5]))
        else:
            l = list(re.finditer('(?i)' + FECHA, z)); x = ('', '')
            for a, b in zip(l, l[1:]):
                if re.search(r'(?i)\b(hasta|al?)\b', z[a.end():b.start()]) and b.start() - a.end() < 90: x = (iso(*a.groups()), iso(*b.groups())); break
        if x[0] and x[1] and x[0] <= x[1] and (date.fromisoformat(x[1]) - date.fromisoformat(x[0])).days <= 120 and x not in out: out.append(x)
    return out

def entero(u, base=SFE): return html.unescape(u) if u.startswith('http') else base + html.unescape(u)

def lista_jueces(h):
    """Los llamados para jueces penales de la Circunscripción 2 (Rosario). Los generales para varias circunscripciones también figuran ahí."""
    out, dentro = [], False
    for l in renglones(h):
        m = re.match(r'\[\[(.*)\|(.*)\]\]$', l); n = re.search(r'(?i)circunscripci[óo]n\s*n[^\d]{0,4}(\d)\s*(?::|con sede)', m[2] if m else l)
        if n: dentro = n[1] == '2'; continue
        if m and dentro and re.search(r'/content/view/full/\d+', m[1]) and re.match(r'(?i)\W*(juez|jueces|juezas?|vocal)', m[2]) and re.search(r'(?i)\bpena(l|les)\b', m[2]):
            u = entero(m[1]); i = re.search(r'full/(\d+)', u)[1]
            if i not in {x['id'] for x in out}: out.append({'id': i, 'titulo': m[2].strip(), 'url': u})
    return out

def documentos(h):
    """Enlaces a los archivos de un concurso: los viejos bajan directo y los nuevos pasan por una página intermedia."""
    out = []
    for m in renglones(h):
        if m.startswith('[[') and re.search(r'/content/download/|/Archivos/', m):
            u, t = m[2:-2].rsplit('|', 1); u = entero(u.strip())
            if u not in [x[1] for x in out]: out.append([t.strip() or 'Documento', u])
    return out[:30]

LEIDOS = {}
def texto_de(u):
    """Texto de un documento de la Provincia, aunque el enlace lleve a la página que lo contiene."""
    if u not in LEIDOS:
        d = bajar(urllib.parse.quote(u, safe=':/?&=%#+,()'))
        if not d.startswith(b'%PDF'):
            x = next((e[1] for e in documentos(d.decode('utf-8', 'replace')) if '/content/download/' in e[1]), '')
            if not x: raise RuntimeError('no se encontró el archivo')
            d = bajar(urllib.parse.quote(x.replace('#', '%23'), safe=':/?&=%+,()'))
            if not d.startswith(b'%PDF'): raise RuntimeError('el archivo no es un PDF')
        LEIDOS[u] = leer_pdf(d)
    return LEIDOS[u]

def lista_mpd(h):
    out = []
    for c in re.split(r'(?i)<div[^>]*class="[^"]*sub-card-noticia', h)[1:]:
        t = re.search(r'(?is)<h2[^>]*>.*?<a[^>]*href="([^"]+)"[^>]*>(.*?)</a>', c); f = re.search(r'(\d\d)/(\d\d)/(\d{4})', re.sub(r'<[^>]+>', ' ', c.split('</h2>')[0]))
        if not t: continue
        x = re.search(r'(?is)class="news-entry[^"]*"[^>]*>(.*?)</div>', c)
        out.append({'id': t[1].rstrip('/').rsplit('/', 1)[-1][:120], 'titulo': limpio(t[2]), 'url': entero(t[1], MPD), 'fecha': f'{f[3]}-{f[2]}-{f[1]}' if f else '', 'texto': limpio(x[1])[:900] if x else ''})
    return out

def limpio(h): return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', h))).strip()

def detalle_mpd(c, h):
    b = re.search(r'(?is)class="news-entry[^"]*"[^>]*>(.*)', h); b = re.split(r'(?i)<footer|class="[^"]*section-title', b[1])[0] if b else ''
    t = limpio(re.sub(r'(?i)</(p|li|div|h\d)>|<br\s*/?>', '. ', b)); t = re.sub(r'([.:;,])\s*\.(?=\s|$)', r'\1', t)[:12000]
    c['docs'] = [[limpio(m[2]) if not limpio(m[2]).startswith('http') and limpio(m[2]) else 'Documento', entero(m[1], MPD)] for m in re.finditer(r'(?is)<a[^>]*href="([^"]+\.(?:pdf|docx?|odt|xlsx?)[^"]*)"[^>]*>(.*?)</a>', b)][:20]
    p = next((x.strip() for x in re.split(r'(?<=[a-záéíóú0-9)])\.\s+(?=[A-ZÁÉÍÓÚ])', t) if re.search(r'(?i)(poseer|t[íi]tulo)', x) and re.search(r'(?i)t[íi]tulo', x)), '')
    c['pide'] = p[-400:]; x = plazos(c['texto'] + '. ' + t)
    if len(x) == 1: c['desde'], c['hasta'] = x[0]

def revisa_jueces(ant, hoy, r, avisos):
    l = lista_jueces(pagina(JUE, 'IRCUNSCRIPCI')); vs = {c['id']: c for c in ant.get('jueces', [])}; base = 'jueces' not in ant
    if not l: raise RuntimeError('no se pudo interpretar la lista')
    mal = 0
    for c in l:
        v = vs.get(c['id'], {}); c['visto'] = v.get('visto', hoy)
        if base or v.get('base'): c['base'] = 1
        try: c['docs'] = documentos(bajar(c['url'].replace('(subtema)', '')).decode('utf-8', 'replace'))
        except Exception: c['docs'] = v.get('docs', []); mal += 1
        for k in ('desde', 'hasta', 'leido'):
            if v.get(k): c[k] = v[k]
        # el plazo está en el PDF del llamado; se busca una vez y de nuevo si cambian los documentos
        cl = '|'.join(sorted(u for _, u in c['docs']))
        if c['docs'] and v.get('leido') != cl:
            es = lambda d: re.sub(r'[-_]', ' ', d[0] + ' ' + urllib.parse.unquote(d[1]).rsplit('/', 1)[-1])
            orden = sorted((d for d in c['docs'] if re.search(r'(?i)llamado|inscripci|prorrog|pr[óo]rrog', es(d))), key=lambda d: (0 if re.search(r'(?i)pr[óo]rrog', es(d)) else 1 if re.match(r'(?i)\W*llamado', es(d)) else 2)); ok = True
            for d in orden[:4]:
                try: x = plazos(texto_de(d[1]))
                except Exception as e: ok = False; print('jueces', c['id'], d[1][-60:], str(e)[:80]); continue
                if len(x) == 1: c['desde'], c['hasta'] = x[0]; break
            if ok or c.get('hasta'): c['leido'] = cl
        t = 'Jueces penales, Circunscripción 2: '
        if not base and not v: avisos.append(f"{t}concurso nuevo, {c['titulo']}." + (f" Inscripción del {c['desde']} al {c['hasta']}." if c.get('hasta') else '') + f" {c['url']}")
        elif v.get('docs'):
            for n, u in c['docs']:
                if u not in [x[1] for x in v['docs']]: avisos.append(f"{t}{c['titulo']}, se publicó «{n}». {u}")
            if v.get('hasta') and v['hasta'] != c.get('hasta'): avisos.append(f"{t}{c['titulo']}, cambió el plazo: hasta el {c['hasta']}.")
    if mal == len(l): raise RuntimeError('no se pudo abrir ningún concurso')
    r['jueces'] = l

def revisa_mpd(ant, hoy, r, avisos):
    l = lista_mpd(pagina(f'{MPD}/prensa-comunication/noticias?categoriaSlug=concursos', 'sub-card-noticia')); vs = {c['id']: c for c in ant.get('mpd', [])}; base = 'mpd' not in ant
    if not l: raise RuntimeError('no se pudo interpretar la lista')
    for c in l:
        v = vs.get(c['id'], {}); c['visto'] = v.get('visto', hoy)
        if base or v.get('base'): c['base'] = 1
        x = plazos(c['texto'])
        if len(x) == 1: c['desde'], c['hasta'] = x[0]
        try: detalle_mpd(c, bajar(c['url']).decode('utf-8', 'replace'))
        except Exception:
            for k in ('docs', 'pide', 'desde', 'hasta'):
                if v.get(k): c.setdefault(k, v[k])
        c.setdefault('docs', [])
        if not base and not v: avisos.append(f"Concursos del MPD, novedad: {c['titulo']}." + (f" Inscripción hasta el {c['hasta']}." if c.get('hasta') else '') + f" {c['url']}")
        elif v.get('hasta') and v['hasta'] != c.get('hasta') and c.get('hasta'): avisos.append(f"MPD, {c['titulo']}: cambió el plazo, ahora hasta el {c['hasta']}.")
    # la página muestra solo las últimas noticias: las que ya no figuran quedan guardadas un año
    r['mpd'] = (l + [c for i, c in vs.items() if i not in {x['id'] for x in l} and c.get('fecha', '') >= (AHORA.date() - timedelta(days=365)).isoformat()])[:60]

def main(sal):
    f = Path(sal); ant = json.loads(f.read_text('utf-8')) if f.exists() else {}
    hoy = AHORA.date().isoformat(); r = {'revisado': AHORA.isoformat(timespec='minutes'), 'errores': [], 'mpa': ant.get('mpa', []), 'magistratura': ant.get('magistratura', [])}; avisos = []
    try:
        viejos = {c['exp']: c for c in ant.get('mpa', [])}; nuevos = []
        for p in range(3):
            l = lista_mpa(pagina(f'{MPA}/concursos' + (f'?page={p}' if p else ''), 'Expediente:')); nuevos += [c for c in l if c['exp'] not in {x['exp'] for x in nuevos}]
        if not nuevos: raise RuntimeError('No se pudo interpretar la lista de concursos del MPA')
        for c in nuevos:
            v = viejos.get(c['exp'], {}); c['visto'] = v.get('visto', hoy); ll = next((u for t, u in c['enlaces'] if re.search(r'(?i)llamado', t)), '')
            for t, u in c['enlaces']:
                if v and [t, u] not in v.get('enlaces', []): avisos.append(f"Exp. {c['exp']}: se publicó «{t}». {u}")
            if v.get('leido') == ll and ll: c['llamado'], c['leido'] = v['llamado'], ll
            elif ll and re.search(r'(?i)abierta|marcha', c['estado']):
                try: c['llamado'] = analizar(leer_pdf(bajar(ll))); c['leido'] = ll
                except Exception as e: r['errores'].append(f"Exp. {c['exp']}: no se pudo leer el llamado ({str(e)[:80]})")
            if ant.get('mpa') and not v: avisos.append(f"Concurso nuevo del MPA, exp. {c['exp']}: {c['titulo']}" + (f" Inscripción hasta el {c['hasta']}." if c.get('hasta') else ''))
            elif v and v.get('hasta') != c.get('hasta') and c.get('hasta'): avisos.append(f"Exp. {c['exp']}: cambió el plazo, ahora hasta el {c['hasta']}.")
            if c.get('hasta') and 0 <= (date.fromisoformat(c['hasta']) - AHORA.date()).days <= 2 and v.get('avisado') != c['hasta']: avisos.append(f"Exp. {c['exp']}: la inscripción cierra el {c['hasta']}. {c['titulo']}"); c['avisado'] = c['hasta']
            elif v.get('avisado'): c['avisado'] = v['avisado']
        r['mpa'] = nuevos
    except Exception as e: r['errores'].append('MPA: ' + str(e)[:160])
    try:
        l = lista_mag(pagina(MAG, 'ircunscripci')); vs = {c['url']: c for c in ant.get('magistratura', [])}
        if not l: raise RuntimeError('No se pudo interpretar la lista de Fiscales y Defensores')
        for c in l:
            v = vs.get(c['url']); c['visto'] = v['visto'] if v else hoy
            try:
                c['docs'] = documentos(bajar(c['url'].replace('(subtema)', '')).decode('utf-8', 'replace'))
            except Exception: c['docs'] = v.get('docs', []) if v else []
            if vs and not v: avisos.append(f"Fiscales y Defensores, concurso nuevo: {c['titulo']}. {c['url']}")
            elif v and v.get('docs'):
                for t, u in c['docs']:
                    if u not in [x[1] for x in v['docs']]: avisos.append(f"{c['titulo']}: se publicó «{t}». {u}")
        r['magistratura'] = l
    except Exception as e: r['errores'].append('Consejo de la Magistratura: ' + str(e)[:160])
    for n, k, fn in (('Jueces', 'jueces', revisa_jueces), ('MPD', 'mpd', revisa_mpd)):
        try: fn(ant, hoy, r, avisos)
        except Exception as e:
            r['errores'].append(f'{n}: {str(e)[:160]}')
            if k in ant: r[k] = ant[k]
    f.write_text(json.dumps(r, ensure_ascii=False, indent=1), 'utf-8')
    Path('avisos.txt').write_text('\n'.join('- ' + a for a in avisos), 'utf-8'); print(len(r['mpa']), len(r['magistratura']), len(r.get('jueces', [])), len(r.get('mpd', [])), r['errores'], avisos)
    if len(r['errores']) and not r['mpa'] and not r['magistratura']: sys.exit(1)

if __name__ == '__main__': main(sys.argv[1])
