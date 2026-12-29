"""Revisa las dos páginas de concursos, lee los llamados (con OCR) y guarda concursos.json.
Lo ejecuta GitHub una vez por día (.github/workflows/concursos.yml). No usa datos de los usuarios."""
import html, json, re, subprocess, sys, tempfile, unicodedata, urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
MPA = 'https://mpa.santafe.gov.ar'
MAG = 'https://www.santafe.gov.ar/index.php/web/content/view/full/164068/(subtema)'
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
                d = [(m.split('|', 1)[1][:-2].strip(), m[2:].split('|')[0]) for m in renglones(bajar(c['url'].replace('(subtema)', '')).decode('utf-8', 'replace')) if m.startswith('[[') and '/content/download/' in m]
                c['docs'] = [[t or 'Documento', u if u.startswith('http') else 'https://www.santafe.gov.ar' + u] for t, u in d][:30]
            except Exception: c['docs'] = v.get('docs', []) if v else []
            if vs and not v: avisos.append(f"Fiscales y Defensores, concurso nuevo: {c['titulo']}. {c['url']}")
            elif v and v.get('docs'):
                for t, u in c['docs']:
                    if u not in [x[1] for x in v['docs']]: avisos.append(f"{c['titulo']}: se publicó «{t}». {u}")
        r['magistratura'] = l
    except Exception as e: r['errores'].append('Consejo de la Magistratura: ' + str(e)[:160])
    f.write_text(json.dumps(r, ensure_ascii=False, indent=1), 'utf-8')
    Path('avisos.txt').write_text('\n'.join('- ' + a for a in avisos), 'utf-8'); print(len(r['mpa']), len(r['magistratura']), r['errores'], avisos)
    if len(r['errores']) and not r['mpa'] and not r['magistratura']: sys.exit(1)

if __name__ == '__main__': main(sys.argv[1])
