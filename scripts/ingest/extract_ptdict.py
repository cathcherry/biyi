"""Private, local extraction of the Whitlam & Davies Portuguese–Chinese / Chinese–Portuguese dictionary.

The book is copyrighted (Elsevier, all rights reserved). Output goes ONLY to restricted/ (git-ignored)
and is loaded by the app from the user's own disk — never published or bundled.

Usage:
  pip install pdfplumber
  python3 -I scripts/ingest/extract_ptdict.py <dictionary.pdf> restricted/

Pipeline (resumable):
  1. per page: characters with font + position -> two columns -> lines -> font runs
     checkpoint: restricted/work/ptdict/pages/NNN.json   (skipped if present; delete to redo a page)
  2. parse runs into entries (P→C: bold headword, italic labels, pinyin + 汉字 pairs;
     C→P: 汉字 headword + pinyin + Portuguese gloss)
  3. write restricted/ptdict-whitlam-davies.json and an extraction report
Individual entries can be corrected in restricted/ptdict-corrections.json ({"id": {...fields}}),
applied at step 3 without re-processing the PDF.
"""
import json, re, sys, unicodedata
from pathlib import Path

import pdfplumber

PAGE_OFFSET = 11            # printed page = pdf page - 11 (checked: printed 10 = pdf 21)
PT_ZH = range(12, 106)      # pdf pages of the Portuguese–Chinese part (printed 1–94)
ZH_PT = range(128, 237)     # pdf pages of the Chinese–Portuguese part (printed 117–)
HAN = re.compile(r'[㐀-鿿豈-﫿]')
BREVE = str.maketrans('ăĕĭŏŭĂĔĬŎŬ', 'ǎěǐǒǔǍĚǏǑǓ')  # the book uses breve for the 3rd tone


def fclass(fontname):
    f = fontname.split('+')[-1]
    if 'SimSun' in f:
        return 'H'
    if 'BoldItalic' in f:
        return 'BI'
    if 'Bold' in f:
        return 'B'
    if 'Italic' in f:
        return 'I'
    if 'Helvetica' in f:
        return 'X'  # running heads, letters
    return 'R'


def page_runs(page):
    """Return columns -> lines -> runs [(cls, text, x0)]"""
    mid = page.width / 2
    cols = {0: [], 1: []}
    for ch in page.chars:
        if ch['top'] < 60 or ch['top'] > page.height - 40:  # running head / footer
            continue
        cols[0 if ch['x0'] < mid else 1].append(ch)
    out = []
    for col in (0, 1):
        chars = sorted(cols[col], key=lambda c: (round(c['top'] / 2.5), c['x0']))
        lines, cur, top = [], [], None
        for c in chars:
            if top is None or abs(c['top'] - top) > 3:
                if cur:
                    lines.append(cur)
                cur, top = [c], c['top']
            else:
                cur.append(c)
        if cur:
            lines.append(cur)
        col_lines = []
        for ln in lines:
            ln.sort(key=lambda c: c['x0'])
            runs, prev = [], None
            for c in ln:
                cls = fclass(c['fontname'])
                gap = prev is not None and c['x0'] - prev['x1'] > 1.6
                if runs and runs[-1][0] == cls and not (gap and cls != 'H' and runs[-1][1].endswith(' ')):
                    runs[-1][1] += (' ' if gap else '') + c['text']
                else:
                    if runs and gap:
                        runs[-1][1] += ' '
                    runs.append([cls, c['text'], round(c['x0'], 1)])
                prev = c
            col_lines.append([[r[0], r[1].strip(), r[2]] for r in runs if r[1].strip()])
        out.append(col_lines)
    return out


def norm_py(s):
    return unicodedata.normalize('NFC', s.translate(BREVE)).strip(' .,;:')


FINALS = 'iang|iong|uang|ueng|ang|eng|ing|ong|uai|iao|ian|uan|van|ai|ei|ao|ou|an|en|in|un|vn|ia|ie|iu|ua|uo|ui|ve|er|a|o|e|i|u|v'
SYL = re.compile(r'(?:zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])?(?:' + FINALS + r')(?:r(?![aeiouv]))?')


def toneless(s):
    s = unicodedata.normalize('NFD', s.translate(BREVE).lower())
    s = s.replace('u\u0308', 'v').replace('ü', 'v')
    return re.sub(r'[\u0300-\u036f]', '', s)


def syllable_count(token):
    """Number of pinyin syllables if the token is fully pinyin, else None."""
    t = re.sub(r"[’'\-]", '', toneless(token))
    if not t or not re.fullmatch(r'[a-zv]+', t):
        return None
    n, i = 0, 0
    while i < len(t):
        m = SYL.match(t, i)
        if not m:
            return None
        j = m.end()
        if j < len(t) and t[j] in 'aeiouv' and t[j - 1] in 'ng' and j - i > 1:
            j -= 1  # xian|an ambiguity: give the consonant to the next syllable
        n, i = n + 1, j
    return n


POS = {'m', 'f', 'mf', 'm,f', 'adj', 'adv', 'vtr', 'vint', 'vpr', 'vtr/vint', 'pron', 'prep', 'conj', 'interj', 'num', 'pl', 'mpl', 'fpl', 'art', 'abrev', 'm/f', 'adj inv', 'inv'}


def parse_pt_zh(pages):
    """Portuguese headword (bold) + italic labels + pinyin/汉字 pairs."""
    entries, cur = [], None
    for pno, cols in pages:
        for col in cols:
            left = min((ln[0][2] for ln in col if ln), default=0)
            for ln in col:
                if not ln:
                    continue
                starts_entry = ln[0][0] == 'B' and ln[0][2] <= left + 2
                if starts_entry:
                    cur = {'head': ln[0][1], 'page': pno - PAGE_OFFSET, 'runs': []}
                    entries.append(cur)
                    ln = ln[1:]
                if cur is not None:
                    cur['runs'].extend(ln)
    out = []
    for e in entries:
        senses, label, pos, pending_py, phrase = [], [], '', '', None
        for cls, txt, _ in e['runs']:
            if cls == 'I':
                if not senses and not pos and not label:
                    pos = txt
                else:
                    label.append(txt)
            elif cls in ('B', 'BI'):
                phrase = txt
            elif cls == 'R':
                if txt.startswith('●'):
                    label, phrase = [], None
                    txt = txt.lstrip('● ').strip()
                    if not txt:
                        continue
                pending_py = (pending_py + ' ' + txt).strip()
            elif cls == 'H':
                zh = txt.replace(' ', '')
                han = len(HAN.findall(zh))
                prev = senses[-1] if senses else None
                # a Chinese expression wrapped onto the next line: its pinyin was given before the first part
                if prev and not pending_py.strip(' .,;') and (syllable_count(prev['py'].replace(' ', '')) or 0) > len(HAN.findall(prev['zh'])):
                    prev['zh'] += zh
                    continue
                senses.append({'zh': zh.rstrip(',;'), 'py': norm_py(pending_py), 'label': ' '.join(label).strip(' .') or None, 'phrase': phrase})
                pending_py, label, phrase = '', [], None
        # the italic run after the headword holds the part of speech followed by a context label
        if pos:
            toks = pos.split()
            k = 0
            while k < len(toks) and toks[k].strip(',') in POS:
                k += 1
            if k < len(toks):
                if senses and not senses[0]['label']:
                    senses[0]['label'] = ' '.join(toks[k:])
                pos = ' '.join(toks[:k])
        head = e['head'].strip()
        m = re.match(r'^(.*?)\s+(-[a-z]+)$', head)  # "bandido -a"
        out.append({'id': f"pz{e['page']}-{len(out)}", 'dir': 'pt-zh', 'pt': head, 'pos': pos, 'page': e['page'], 'senses': senses,
                    'status': 'auto' if senses else 'auto:no-translation'})
        if m:
            out[-1]['pt'] = m.group(1)
            out[-1]['fem'] = m.group(2)
    return out


def parse_zh_pt(pages):
    """Chinese headword (汉字) + pinyin + Portuguese gloss; boxed usage notes become 'note'."""
    entries, cur = [], None
    for pno, cols in pages:
        for col in cols:
            left = min((ln[0][2] for ln in col if ln), default=0)
            for ln in col:
                if not ln:
                    continue
                if ln[0][0] == 'H' and ln[0][2] <= left + 2:
                    cur = {'zh': ln[0][1].replace(' ', ''), 'page': pno - PAGE_OFFSET, 'runs': ln[1:]}
                    entries.append(cur)
                elif cur is not None:
                    cur['runs'].extend(ln)
    out = []
    for e in entries:
        text = ' '.join(t for c, t, _ in e['runs'] if c != 'X').replace('(cid:190)', '→').strip()
        # pinyin = the leading tokens whose syllables cover the headword's characters
        need = len(HAN.findall(e['zh'])) - e['zh'].count('儿') + (1 if e['zh'].endswith('儿') and len(e['zh']) == 1 else 0)
        toks, got, k = text.split(), 0, 0
        while k < len(toks) and got < need:
            n = syllable_count(toks[k].strip(',;'))
            if n is None:
                break
            got, k = got + n, k + 1
        if k < len(toks) and toks[k].lower().endswith('r') and syllable_count(toks[k]) == 1 and got >= need and '儿' in e['zh']:
            k += 1
        py, gloss = ' '.join(toks[:k]), ' '.join(toks[k:])
        # a syllable-only line with no gloss is a character header ("倒 dào")
        is_header = not gloss.strip()
        rec = {'id': f"zp{e['page']}-{len(out)}", 'dir': 'zh-pt', 'zh': e['zh'], 'py': norm_py(py), 'pt': gloss.strip(), 'page': e['page'],
               'status': 'auto:header' if is_header else 'auto'}
        if len(rec['pt']) > 220:
            rec['status'] = 'auto:long-note'
        out.append(rec)
    return [r for r in out if r['status'] != 'auto:header']


def main(pdf_path, outdir):
    outdir = Path(outdir)
    work = outdir / 'work' / 'ptdict' / 'pages'
    work.mkdir(parents=True, exist_ok=True)
    errors = []
    with pdfplumber.open(pdf_path) as pdf:
        meta = pdf.metadata
        for pno in list(PT_ZH) + list(ZH_PT):
            ck = work / f'{pno:03d}.json'
            if ck.exists():
                continue
            try:
                ck.write_text(json.dumps(page_runs(pdf.pages[pno - 1]), ensure_ascii=False), encoding='utf-8')
            except Exception as ex:  # keep going; report the page
                errors.append({'page': pno, 'error': str(ex)})
    load = lambda r: [(p, json.loads((work / f'{p:03d}.json').read_text(encoding='utf-8'))) for p in r if (work / f'{p:03d}.json').exists()]
    ptzh = parse_pt_zh(load(PT_ZH))
    zhpt = parse_zh_pt(load(ZH_PT))
    corrections = outdir / 'ptdict-corrections.json'
    fixes = json.loads(corrections.read_text(encoding='utf-8')) if corrections.exists() else {}
    for rec in ptzh + zhpt:
        if rec['id'] in fixes:
            rec.update(fixes[rec['id']])
            rec['status'] = 'corrected'
    package = {
        'package': 'zijian-restricted-dictionary', 'version': 1,
        'source': {
            'id': 'whitlam-davies-2012', 'title': meta.get('Title', ''), 'authors': 'John Whitlam; Vitoria Davies',
            'publisher': 'Elsevier Editora (Rio de Janeiro)', 'isbn': '978-85-352-4315-4', 'year': '2008 (©), e-book 2012',
            'rights': '© Elsevier — todos os direitos reservados. Uso privado local; não redistribuir.',
            'extraction': 'pdfplumber text layer (no OCR); parser v1; entries marked "auto" are unverified',
        },
        'entries': ptzh + zhpt,
    }
    (outdir / 'ptdict-whitlam-davies.json').write_text(json.dumps(package, ensure_ascii=False), encoding='utf-8')
    report = {
        'pages_processed': len(list(work.glob('*.json'))), 'page_errors': errors,
        'pt_zh_entries': len(ptzh), 'pt_zh_with_translation': sum(1 for e in ptzh if e['senses']),
        'pt_zh_translations': sum(len(e['senses']) for e in ptzh),
        'zh_pt_entries': len(zhpt), 'zh_pt_long_notes': sum(1 for e in zhpt if e['status'] == 'auto:long-note'),
        'zh_pt_without_pinyin': sum(1 for e in zhpt if not e['py']),
        'samples_pt_zh': ptzh[200:205], 'samples_zh_pt': zhpt[300:305],
    }
    (outdir / 'ptdict-report.json').write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding='utf-8')
    print(json.dumps({k: v for k, v in report.items() if not k.startswith('samples')}, ensure_ascii=False))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else 'restricted')
