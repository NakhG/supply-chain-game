"""Check a voice rewrite (notes/voice/<stem>.json) against its source bank file, and optionally merge it.
python -I scripts/check_voice.py notes/voice/<stem>.json [--merge]
Checks: same ids and option counts; no new numbers; no bracketed glossary definitions; no reasons in options;
style rules from notes/VOICE_BRIEF.md. --merge writes title/situation/text/why into the bank file, keeping scores."""
import json, re, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
src_for = lambda stem: ROOT / "data" / ("y2032/" + stem.split("__")[1] + ".json" if "__" in stem else stem + ".json")
num = re.compile(r"\d+(?:,\d{3})*(?:\.\d+)?")
bad = re.compile(r"[–—]|\bscam|\bfraud|\bbleeding|\bnot (just|only) .{1,40}\bbut\b|, it['’]s |\bquietly\b|\breal(ly)?\b|\bSafe, but\b|\bsimply\b|\bcrucial\b|\bnavigate|\blandscape\b|\bleverag", re.I)
moral = re.compile(r"\b(teach\w*|lessons?|in the long run|over time|believabl\w*|credib\w*|sets? a precedent|sends? a message|signals?|easier to (propose|win|sell|land|defend)|(makes?|making) (the|your) next|sticks because|which is the job|pays off later)\b", re.I)
reason = re.compile(r"\b(since|because|so that|on the theory|to avoid|in order to)\b", re.I)
gloss = [re.compile(g["re"], re.I) for g in json.load(open(ROOT / "data/glossary.json", encoding="utf-8"))]

def check(path):
    path = Path(path); src = src_for(path.stem)
    old = {s["id"]: s for s in json.load(open(src, encoding="utf-8"))}
    new = json.load(open(path, encoding="utf-8")); errs = []
    if {s["id"] for s in new} != set(old): errs.append(f"ids differ from {src.name}: missing {sorted(set(old) - {s['id'] for s in new})[:5]}")
    for s in new:
        o = old.get(s["id"]); e = lambda m: errs.append(f"{s['id']}: {m}")
        if not o: continue
        if len(s.get("options", [])) != len(o["options"]): e("option count changed"); continue
        if sorted(x.get("i", -1) for x in s["options"]) != list(range(len(o["options"]))): e("options need i = 0..n-1, one each"); continue
        sitnums = set(num.findall(o["title"] + " " + o["situation"]))
        for x in s["options"]:
            ox = o["options"][x["i"]]; extra_o = set(num.findall(x["text"] + " " + x["why"])) - set(num.findall(ox["text"] + " " + ox["why"])) - sitnums
            if extra_o: e(f"option i={x['i']} has numbers not in the old option {sorted(extra_o)}: check the i mapping")
        oldnums = set(num.findall(" ".join([o["title"], o["situation"]] + [x["text"] + " " + x["why"] for x in o["options"]])))
        newtext = " ".join([s["title"], s["situation"]] + [x["text"] + " " + x["why"] for x in s["options"]])
        extra = set(num.findall(newtext)) - oldnums
        if extra: e(f"new numbers {sorted(extra)}")
        dropped = set(num.findall(o["situation"])) - set(num.findall(newtext))
        if dropped: e(f"situation numbers dropped {sorted(dropped)}")
        for m in re.finditer(r"\(([^()]{8,})\)", newtext):
            before = newtext[max(0, m.start() - 40):m.start()]
            if any(g.search(before[-25:]) for g in gloss): e(f"bracketed glossary definition: ({m.group(1)[:40]})")
        for x in s["options"]:
            if reason.search(x["text"]): e(f"reason in option: {x['text'][:60]}")
            if len(re.findall(r"[.!?](\s|$)", x["why"].strip())) > 2: e(f"why over two sentences: {x['why'][:50]}")
        if bad.search(newtext): e(f"style: {bad.search(newtext).group(0)!r}")
        if not 1 <= len(s["title"].split()) <= 7 or ":" in s["title"]: e(f"title: {s['title']}")
        for x in s["options"]:
            if moral.search(x["why"]): e(f"why ends on a lesson, say only what happens: ...{moral.search(x['why']).group(0)}...")
    whys = [(x["why"], o["options"][x["i"]]["why"]) for s in new if (o := old.get(s["id"])) for x in s["options"] if 0 <= x.get("i", -1) < len(o["options"])]
    same = sum(a == b for a, b in whys)
    if whys and same / len(whys) > 0.25: errs.append(f"{same} of {len(whys)} whys are unchanged from the input: rewrite them in the new voice too")
    return src, old, new, errs

if __name__ == "__main__":
    src, old, new, errs = check(sys.argv[1])
    print(f"{len(new)} situations, {len(errs)} problems"); [print(" ", x) for x in errs[:80]]
    if "--merge" in sys.argv:
        if errs: sys.exit("not merged: fix problems first")
        bank = json.load(open(src, encoding="utf-8")); by = {s["id"]: s for s in new}
        for s in bank:
            n = by[s["id"]]; s["title"], s["situation"] = n["title"], n["situation"]
            for y in n["options"]: s["options"][y["i"]]["text"], s["options"][y["i"]]["why"] = y["text"], y["why"]
        json.dump(bank, open(src, "w", encoding="utf-8"), ensure_ascii=False, indent=1); print("merged into", src)
    sys.exit(1 if errs else 0)
