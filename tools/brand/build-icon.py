# Baut das App-Symbol: weisses «M» aus dem Logo auf rotem, abgerundetem Quadrat.
import json, sys, pathlib
sub = json.loads(pathlib.Path(sys.argv[1]).read_text())[0]          # Teilpfad 0 = das «M»
def tx(x, y): return (x * 0.1, 1152 - y * 0.1)
def f(v): return ('%.1f' % v).rstrip('0').rstrip('.')
sx, sy = tx(*sub['start'])
d = f'M{f(sx)} {f(sy)}'
xs, ys = [sx], [sy]
for kind, v in sub['segs']:
    pts = [tx(v[k], v[k + 1]) for k in range(0, len(v), 2)]
    xs += [p[0] for p in pts]; ys += [p[1] for p in pts]
    d += kind + ' '.join(f'{f(px)} {f(py)}' for px, py in pts)
d += 'Z'
x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
size = 512; share = float(sys.argv[3])
s = size * share / (x1 - x0)
dx = (size - (x1 - x0) * s) / 2 - x0 * s
dy = (size - (y1 - y0) * s) / 2 - y0 * s
radius = sys.argv[4]
svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}"><rect width="{size}" height="{size}" rx="{radius}" fill="#d5111d"/><path transform="translate({dx:.1f} {dy:.1f}) scale({s:.4f})" fill="#fff" d="{d}"/></svg>
'''
pathlib.Path(sys.argv[2]).write_text(svg)
print(len(svg), 'Bytes; M-Kasten', round(x0), round(x1), round(y0), round(y1))
