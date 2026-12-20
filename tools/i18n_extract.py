"""Refresh i18n/en.json from the English text in site/index.html, and check the translations.

The English page is the source: edit index.qmd, run ./build.sh, then from the project root
    python3 tools/i18n_extract.py
It rewrites the "html" and "attr" sections of i18n/en.json (a reference copy for translators;
the page itself keeps English in the HTML) and keeps its "meta" and "js" sections.
It then lists keys that es.json or pt.json are missing or no longer need, and
{placeholders} they use that the page does not provide.
"""
import json
import re
from pathlib import Path

s = Path("site/index.html").read_text()

html = {}
for m in re.finditer(r'<(\w+)\b[^>]*\bdata-i18n="([^"]+)"[^>]*>', s):
    tag, key = m.group(1), m.group(2)
    depth, i = 1, m.end()   # find the matching close tag, allowing nested tags of the same name
    pat = re.compile(rf"<{tag}\b[^>]*>|</{tag}>")
    while depth:
        t = pat.search(s, i)
        depth += -1 if t.group(0).startswith("</") else 1
        i = t.end()
    html[key] = s[m.end(): i - len(f"</{tag}>")].strip()

attr = {}
for m in re.finditer(r'<\w+\b[^>]*\bdata-i18n-attr="([\w-]+):([\w.]+)"[^>]*>', s):
    a, key = m.group(1), m.group(2)
    v = re.search(rf'\b{a}="([^"]*)"', m.group(0))
    attr[key] = v.group(1)

en_path = Path("i18n/en.json")
en = json.loads(en_path.read_text())
en["html"], en["attr"] = html, attr
en_path.write_text(json.dumps(en, ensure_ascii=False, indent=1) + "\n")
print(f"en.json: {len(html)} html keys, {len(attr)} attr keys")

vals = json.loads(re.search(r'<script type="application/json" id="i18n">(.*?)</script>', s, re.S).group(1))["vals"]


def keys(o, pre=""):
    if isinstance(o, dict):   # stateNames lists only the names that change in each language
        return {k2 for k, v in o.items() for k2 in (keys(v, f"{pre}{k}.") if k != "stateNames" else {pre + k})}
    return {pre.rstrip(".")}


for lang in ("es", "pt"):
    d = json.loads(Path(f"i18n/{lang}.json").read_text())
    for sec in ("meta", "js", "html", "attr"):
        miss = sorted(keys(en.get(sec, {})) - keys(d.get(sec, {})))
        extra = sorted(keys(d.get(sec, {})) - keys(en.get(sec, {})))
        if miss or extra:
            print(f"{lang}.{sec}: missing {miss} extra {extra}")
    used = set(re.findall(r"\{(\w+)\}", json.dumps(d.get("html", {}), ensure_ascii=False)))
    if used - set(vals):
        print(f"{lang}.html: unknown placeholders {sorted(used - set(vals))}")
print("checked es.json and pt.json")
