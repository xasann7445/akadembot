"""expected.json (editordagi maket) bilan .pptx dagi shakllarni solishtiradi: joy, rang, aylantirish, matn boʻlaklari."""
import json
import sys
from pptx import Presentation
from pptx.util import Emu

pptx_path, expected_path, slide_no = sys.argv[1], sys.argv[2], int(sys.argv[3])
exp = json.load(open(expected_path, encoding="utf-8"))
slide = Presentation(pptx_path).slides[slide_no]
shapes = [s for s in slide.shapes]
problems = []
if len(shapes) != len(exp):
    problems.append(f"shakllar soni {len(shapes)} != {len(exp)}")
checked = rot_ok = runs_ok = 0
for s, e in zip(shapes, exp):
    inch = lambda v: Emu(v).inches
    # pptxgenjs chiziqlarda (h=0) ham quti beradi
    for name, got, want in (("x", inch(s.left), e["x"]), ("y", inch(s.top), e["y"]), ("w", inch(s.width), e["w"]), ("h", inch(s.height), e["h"])):
        if abs(got - want) > 0.02:
            problems.append(f"{e['id']} {name}: pptx {got:.3f} != editor {want:.3f}")
    checked += 1
    if abs((s.rotation or 0) - (e["rot"] or 0)) > 0.6 and e["rot"]:
        problems.append(f"{e['id']} rot: pptx {s.rotation} != editor {e['rot']}")
    elif e["rot"]:
        rot_ok += 1
    if e["kind"] == "text" and e["runs"]:
        got = [(r.text, r.font.bold, r.font.color.rgb if r.font.color and r.font.color.type else None) for p in s.text_frame.paragraphs for r in p.runs]
        want_bold = any(r.get("b") for r in e["runs"])
        want_colors = {r["c"] for r in e["runs"] if r.get("c")}
        if want_bold and not any(g[1] for g in got):
            problems.append(f"{e['id']} qalin run yoʻq")
        if want_colors and not want_colors <= {str(g[2]) for g in got}:
            problems.append(f"{e['id']} run ranglari {want_colors} pptx da {[g[2] for g in got]}")
        runs_ok += 1
    elif e["kind"] == "text" and e["color"] and s.has_text_frame and s.text_frame.paragraphs and s.text_frame.paragraphs[0].runs:
        c = s.text_frame.paragraphs[0].runs[0].font.color
        if c and c.type and str(c.rgb) != e["color"].upper():
            problems.append(f"{e['id']} matn rangi pptx {c.rgb} != {e['color']}")
print(f"tekshirildi {checked}, aylantirilgan mos {rot_ok}, rich matn mos {runs_ok}")
print("\n".join(problems) if problems else "PPTX OK")
