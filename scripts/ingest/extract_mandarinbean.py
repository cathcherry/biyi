"""Extract MandarinBean HSK word-list PDFs (text layer via `pdftotext -layout`) into JSON.

Usage:
  pdftotext -layout HSK-1-Vocabulary.pdf mb-old-L1.txt   (etc.)
  python3 -I scripts/ingest/extract_mandarinbean.py data-src/curricula

Reads mb-new-L{1..7}.txt (New HSK, L7 = levels 7-9) and mb-old-L{1..6}.txt (HSK 2.0),
writes mb-new.json / mb-old.json with: level, no, word, pinyin, pos (new lists only).
English translations from the PDFs are NOT kept (they are MandarinBean's own text).
Continuation lines (wrapped cells) are merged into the previous row by column position.
"""
import json, re, sys, unicodedata
from pathlib import Path

HAN = re.compile(r'[㐀-鿿]')

def norm(s):
    return unicodedata.normalize('NFC', s.replace('　', ' ')).strip()

def parse_new(path, level):
    lines = Path(path).read_text(encoding='utf-8').splitlines()
    rows, cols = [], None
    for ln in lines:
        if 'NO.' in ln and 'WORD' in ln and 'PINYIN' in ln:
            cols = {k: ln.index(k) for k in ('NO.', 'WORD', 'PINYIN', 'PART OF SPEECH')}
            continue
        if cols is None or not ln.strip():
            continue
        m = re.match(r'\s*(\d+)\s+(\S+)', ln)
        if m and HAN.search(m.group(2)):
            # split by column starts (tolerant: tokens separated by 2+ spaces)
            parts = re.split(r'\s{2,}', ln.strip())
            no, word = int(parts[0].split()[0]), parts[0].split(None, 1)[1] if len(parts[0].split()) > 1 else parts[1]
            rest = parts[1:] if len(parts[0].split()) == 1 else parts[1:]
            if len(parts[0].split()) == 1:
                word, rest = parts[1], parts[2:]
            pinyin = rest[0] if rest else ''
            pos = rest[1] if len(rest) > 1 and not re.search(r'[a-z]{3,}', rest[1]) or (len(rest) > 1 and re.match(r'^(verb|noun|adj|adverb|number|auxiliary|pronoun|measure|preposition|conjunction|interjection|particle|numeral|onomatopoeia|prefix|suffix)', rest[1])) else ''
            rows.append({'level': level, 'no': no, 'word': norm(word), 'pinyin': norm(pinyin), 'pos': norm(pos)})
        elif rows and cols:
            # continuation of the POS column (e.g. "（adverb）" or "介")
            seg = ln[cols['PART OF SPEECH'] - 2: cols['PART OF SPEECH'] + 18].strip() if len(ln) > cols['PART OF SPEECH'] else ''
            if seg and not re.search(r'[a-z]{4,}\s+[a-z]', seg) and (HAN.search(seg) or seg.startswith('（')):
                rows[-1]['pos'] = (rows[-1]['pos'] + seg).strip()
    return rows

def parse_old(path, level):
    rows = []
    for ln in Path(path).read_text(encoding='utf-8').splitlines():
        m = re.match(r'\s*(\d+)\s+(.+?)\s{2,}(.+?)\s{2,}', ln + '  ')
        if m and HAN.search(m.group(2)):
            rows.append({'level': level, 'no': int(m.group(1)), 'word': norm(m.group(2)), 'pinyin': norm(m.group(3))})
    return rows

def check(rows, name):
    by = {}
    for r in rows:
        by.setdefault(r['level'], []).append(r['no'])
    for lv, nums in sorted(by.items()):
        missing = sorted(set(range(1, max(nums) + 1)) - set(nums))
        dup = len(nums) - len(set(nums))
        print(f'{name} L{lv}: {len(nums)} rows, max no {max(nums)}, missing {missing[:10]}, duplicates {dup}')

if __name__ == '__main__':
    d = Path(sys.argv[1])
    new = [r for lv in range(1, 8) for r in parse_new(d / f'mb-new-L{lv}.txt', lv)]
    old = [r for lv in range(1, 7) if (d / f'mb-old-L{lv}.txt').exists() for r in parse_old(d / f'mb-old-L{lv}.txt', lv)]
    check(new, 'new'); check(old, 'old')
    (d / 'mb-new.json').write_text(json.dumps(new, ensure_ascii=False, indent=0), encoding='utf-8')
    (d / 'mb-old.json').write_text(json.dumps(old, ensure_ascii=False, indent=0), encoding='utf-8')
