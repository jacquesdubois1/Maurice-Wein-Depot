# Zerlegt den Logo-Pfad in Teilpfade und gibt deren Lage aus (Einheiten des fertigen SVG).
import re, sys, json, pathlib
src = pathlib.Path(sys.argv[1]).read_text()
d = re.search(r'<path d="([^"]+)"', src).group(1)
tokens = re.findall(r'[MmCcLlZz]|-?\d+(?:\.\d+)?', d)
subpaths = []; cur = (0.0, 0.0); start = (0.0, 0.0); i = 0; cmd = None; current = None
def num(k): return float(tokens[k])
while i < len(tokens):
    t = tokens[i]
    if t.isalpha():
        cmd = t; i += 1
        if cmd in 'Zz':
            cur = start
            continue
    if cmd in 'Mm':
        x, y = num(i), num(i + 1); i += 2
        cur = (x, y) if cmd == 'M' else (cur[0] + x, cur[1] + y)
        start = cur
        current = {'start': cur, 'segs': [], 'pts': [cur]}
        subpaths.append(current)
        cmd = 'L' if cmd == 'M' else 'l'   # weitere Zahlenpaare wären Linien
    elif cmd in 'Cc':
        v = [num(i + k) for k in range(6)]; i += 6
        if cmd == 'c': v = [v[0] + cur[0], v[1] + cur[1], v[2] + cur[0], v[3] + cur[1], v[4] + cur[0], v[5] + cur[1]]
        current['segs'].append(('C', v)); current['pts'] += [(v[0], v[1]), (v[2], v[3]), (v[4], v[5])]
        cur = (v[4], v[5])
    elif cmd in 'Ll':
        x, y = num(i), num(i + 1); i += 2
        p = (x, y) if cmd == 'L' else (cur[0] + x, cur[1] + y)
        current['segs'].append(('L', list(p))); current['pts'].append(p); cur = p
    else:
        raise SystemExit(f'unbekannt: {t}')
# in SVG-Einheiten: x*0.1, y -> 1152 - y*0.1
def tx(p): return (p[0] * 0.1, 1152 - p[1] * 0.1)
out = []
for n, sp in enumerate(subpaths):
    pts = [tx(p) for p in sp['pts']]
    xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
    out.append({'n': n, 'x0': round(min(xs)), 'x1': round(max(xs)), 'y0': round(min(ys)), 'y1': round(max(ys)), 'segs': len(sp['segs'])})
for o in sorted(out, key=lambda o: o['x0']): print(o)
pathlib.Path(sys.argv[2]).write_text(json.dumps([{'start': sp['start'], 'segs': sp['segs']} for sp in subpaths]))
