"""Private extraction of the Chinese–English half of The Oxford Chinese Dictionary (scanned, ABBYY OCR text layer).

Personal-use copy supplied by the user; output stays in restricted/ (git-ignored) and is imported into the
browser manually. The OCR is noisy (spaced Latin letters, wrong characters), so:
  * only 【headword】 entries whose headword exactly matches a form in the Zìjiān lexicon are kept
    (this validates the OCR of the headword); pinyin is taken from the lexicon, not from the OCR;
  * the sense text is kept as OCR text, lightly cleaned, and marked status "ocr-unverified".

Usage:
  python3 -I scripts/ingest/extract_oxford.py <oxford.pdf> public/data/words.json restricted/
Resumable: page chunks are cached in restricted/work/oxford/ (delete a chunk to redo it).
"""
import json, re, subprocess, sys
from pathlib import Path

FIRST, LAST, CHUNK = 1040, 2061, 40
POS = re.compile(r'〈\s*([名动形副介连助叹代数量拟声象前后缀成语书口方旧谦敬]+)\s*〉')
HANZI = r'[㐀-鿿]'


def text_of(pdf, a, b):
    return subprocess.run(['pdftotext', '-f', str(a), '-l', str(b), pdf, '-'], capture_output=True, text=True, check=True).stdout


def clean(t):
    t = t.replace('­', '')
    t = re.sub(r'(?<=' + HANZI + r')\s+(?=' + HANZI + r')', '', t)
    t = re.sub(r'(?<=' + HANZI + r')\s+(?=[，。：；、！？（）〜])', '', t)
    t = re.sub(r'(?<=[，。：；、！？（）〜])\s+(?=' + HANZI + r')', '', t)
    t = re.sub(r'\s*\n\s*', ' ', t)
    t = re.sub(r'\s{2,}', ' ', t)
    return t.strip()


def main(pdf, words_json, outdir):
    outdir = Path(outdir)
    work = outdir / 'work' / 'oxford'
    work.mkdir(parents=True, exist_ok=True)
    forms = {w['s'] for w in json.loads(Path(words_json).read_text(encoding='utf-8'))}
    py = {}
    for w in json.loads(Path(words_json).read_text(encoding='utf-8')):
        py.setdefault(w['s'], w['py'])
    for a in range(FIRST, LAST + 1, CHUNK):
        b = min(LAST, a + CHUNK - 1)
        ck = work / f'{a:04d}-{b:04d}.txt'
        if not ck.exists():
            ck.write_text(text_of(pdf, a, b), encoding='utf-8')
    entries, seen, total, unmatched = [], {}, 0, 0
    for ck in sorted(work.glob('*.txt')):
        a = int(ck.name[:4])
        pages = ck.read_text(encoding='utf-8').split('\f')
        for pi, page in enumerate(pages):
            for chunk in page.split('【')[1:]:
                if '】' not in chunk:
                    continue
                head, body = chunk.split('】', 1)
                head = re.sub(r'\s+', '', head)
                total += 1
                if head not in forms:
                    unmatched += 1
                    continue
                body = clean(body)
                # drop the OCR pinyin right after the headword (unreliable); keep from the first POS mark
                m = POS.search(body[:60])
                pos = m.group(1) if m else ''
                text = body[m.end():] if m else re.sub(r'^[^㐀-鿿\[(<〈]*', '', body)
                text = text[:900]
                rec = {'id': f'ox{a + pi}-{len(entries)}', 'dir': 'zh-en', 'zh': head, 'py': py.get(head, ''), 'pos': pos,
                       'en': text, 'page': a + pi, 'status': 'ocr-unverified'}
                if head in seen:  # the same headword can appear twice (homographs / page breaks)
                    seen[head]['en'] += ' ‖ ' + text
                    continue
                seen[head] = rec
                entries.append(rec)
    package = {
        'package': 'zijian-restricted-dictionary', 'version': 1,
        'source': {
            'id': 'oxford-chinese-dictionary', 'title': 'The Oxford Chinese Dictionary (Chinese–English part)',
            'authors': 'Oxford University Press / FLTRP', 'publisher': 'Oxford University Press',
            'rights': '© Oxford University Press. Personal copy; private local use only — do not redistribute.',
            'extraction': 'pdftotext over the scanned book’s OCR layer (ABBYY FineReader 12); headwords validated against the Zìjiān lexicon; sense text is raw OCR',
        },
        'entries': entries,
    }
    (outdir / 'oxford-zh-en.json').write_text(json.dumps(package, ensure_ascii=False), encoding='utf-8')
    report = {'bracketed_headwords_seen': total, 'kept_matching_lexicon': len(entries), 'dropped_unmatched_or_ocr_error': unmatched,
              'samples': entries[1000:1004]}
    (outdir / 'oxford-report.json').write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding='utf-8')
    print(json.dumps({k: v for k, v in report.items() if k != 'samples'}))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else 'restricted')
