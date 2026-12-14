"""Apply option-text length edits (notes/voice/len_out_<role>.json: [{id, i, text}]) to the banks, after checks.
python -I scripts/apply_lengths.py <role> [--apply]"""
import json, glob, re, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]; role = sys.argv[1]
num = re.compile(r"\d+(?:,\d{3})*(?:\.\d+)?")
bad = re.compile(r"[\u2013\u2014]|\bscam|\bfraud|\bbleeding|, it['\u2019]s |\bquietly\b|\breal(ly)?\b|\bsimply\b", re.I)
reason = re.compile(r"\b(since|because|so that|on the theory|to avoid|in order to)\b", re.I)
files = {f: json.load(open(f, encoding="utf-8")) for f in sorted(glob.glob(str(ROOT / "data/bank_*.json"))) + sorted(glob.glob(str(ROOT / "data/y2032/bank_*.json")))}
by = {s["id"]: s for d in files.values() for s in d}
pre = {(x["id"], o["i"]): o["text"] for x in json.load(open(ROOT / f"notes/voice/len_in_{role}.json", encoding="utf-8")) for o in x["options"]}
W = lambda t: {w.lower() for w in re.findall(r"[A-Za-z]{5,}", t)} - {"would", "should", "their", "there", "about", "which", "while", "these", "those", "after", "before"}
edits = json.load(open(ROOT / f"notes/voice/len_out_{role}.json", encoding="utf-8")); errs = []; touched = set()
for e in edits:
    s = by.get(e["id"])
    if not s or not 0 <= e["i"] < len(s["options"]): errs.append(f"{e['id']}: bad id or i"); continue
    allnums = set(num.findall(s["situation"] + " " + " ".join(x["text"] + " " + x["why"] for x in s["options"])))
    if set(num.findall(e["text"])) - allnums: errs.append(f"{e['id']} i={e['i']}: new number")
    if reason.search(e["text"]): errs.append(f"{e['id']} i={e['i']}: reason in option")
    if bad.search(e["text"]): errs.append(f"{e['id']} i={e['i']}: style {bad.search(e['text']).group(0)!r}")
    lost = (W(pre.get((e["id"], e["i"]), "")) - W(e["text"])) & W(s["options"][e["i"]]["why"])
    if lost: errs.append(f"{e['id']} i={e['i']}: cut words the why still relies on {sorted(lost)}; keep that step and shorten elsewhere or lengthen a weaker option")
    s["options"][e["i"]]["text"] = e["text"]; touched.add(e["id"])
still = 0
for sid in touched:
    o = by[sid]["options"]; tb = [(x["margin"], x["trust"]) if x["trust"] >= 0 else (-9, -9) for x in o]; b = tb.index(max(tb)); l = [len(x["text"]) for x in o]
    still += l[b] == max(l)
print(f"{len(edits)} edits on {len(touched)} situations; best still longest in {still}; {len(errs)} problems"); [print(" ", x) for x in errs[:40]]
if "--apply" in sys.argv and not errs:
    for f, d in files.items(): json.dump(d, open(f, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("applied")
sys.exit(1 if errs else 0)
