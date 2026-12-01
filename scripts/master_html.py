"""HTML-версия «Для мастера — вопросы и изменения.md»: оглавление, светлая и тёмная тема.
Запуск: python3 scripts/master_html.py [имя файла без .md]"""

import html
from markdown_links import replace_links
import os
from pathlib import Path
import re
from urllib.parse import quote, unquote, urlsplit, urlunsplit


def document_link(target, root, source):
    """Prefer a declared or existing HTML companion; keep external links and fragments."""
    parts = urlsplit(target)
    if parts.scheme or parts.netloc or not parts.path:
        return target
    linked = source.parent / unquote(parts.path)
    if linked.suffix != '.md':
        return target
    from document_paths import html_path, registered_html_path
    companion = registered_html_path(root, linked)
    if companion is None:
        # Preserve links to existing, non-generated HTML originals as before.
        companion = html_path(root, linked)
        if not companion.is_file():
            return target
    # The page-level rebase below moves all links from SRC.parent to OUT.parent.
    relative = Path(os.path.relpath(companion, source.parent)).as_posix()
    return urlunsplit(('', '', quote(relative, safe='/'), parts.query, parts.fragment))


def render_inline(text, resolve_link=lambda target: target):
    text = html.escape(text).replace("\\*", "&#42;")  # \* — буквальная звёздочка
    text = re.sub(r"!\[([^\]]*)\]\(([^)]+)\)", r'<img src="\2" alt="\1" loading="lazy">', text)
    def link(match):
        target = resolve_link(html.unescape(match.group(2)).strip().strip('<>'))
        return f'<a href="{html.escape(target, quote=True)}">{match.group(1)}</a>'
    text = replace_links(text, link)
    text = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", text)
    text = re.sub(r"<b>⚠ (.+?)</b>", r'<span class="badge">⚠ \1</span>', text)
    return re.sub(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])", r"<i>\1</i>", text)


def build():
    import pathlib

    ROOT = pathlib.Path(__file__).resolve().parent.parent
    import sys
    NAME = sys.argv[1] if len(sys.argv) > 1 else "Для мастера — вопросы и изменения"
    from document_paths import markdown_path, html_path
    SRC = markdown_path(ROOT, NAME)
    OUT = html_path(ROOT, SRC)
    OUT.parent.mkdir(parents=True, exist_ok=True)


    def inline(t):
        return render_inline(t, lambda target: document_link(target, ROOT, SRC))


    lines = [line for line in SRC.read_text(encoding="utf-8").splitlines()
             if not line.lstrip().startswith("<!--")]
    toc, n = [], 0


    def render(lines):
        """Блоки md → HTML: заголовки, абзацы, списки, таблицы, цитаты (>), разделители (---)."""
        nonlocal n
        body, para, i = [], [], 0

        def flush():
            if para:
                txt = ""
                for k, ln in enumerate(para):
                    txt += inline(ln.strip()) + ("<br>" if ln.endswith("  ") and k < len(para) - 1 else " ")
                body.append("<p>" + txt.strip() + "</p>")
                para.clear()

        while i < len(lines):
            ln = lines[i]
            m = re.match(r"(#{1,4}) (.+)", ln)
            if m:
                flush()
                lv, txt = len(m.group(1)), m.group(2)
                if lv == 1:
                    body.append(f"<h1>{inline(txt)}</h1>")
                else:
                    n += 1
                    hid = f"h{n}"
                    toc.append((lv, txt, hid))
                    body.append(f'<h{lv} id="{hid}">{inline(txt)}</h{lv}>')
                i += 1
                continue
            if ln.startswith(">"):
                flush()
                inner = []
                while i < len(lines) and lines[i].startswith(">"):
                    inner.append(re.sub(r"^> ?", "", lines[i]))
                    i += 1
                body.append("<blockquote>" + "".join(render(inner)) + "</blockquote>")
                continue
            if ln.strip() == "---":
                flush()
                body.append("<hr>")
                i += 1
                continue
            if ln.startswith("|"):
                flush()
                rows = []
                while i < len(lines) and lines[i].startswith("|"):
                    if not lines[i].startswith("| ---"):
                        rows.append([c.strip() for c in lines[i].strip().strip("|").split("|")])
                    i += 1
                head, rest = rows[0], rows[1:]
                tb = "<div class=\"wrap\"><table><thead><tr>" + "".join(f'<th scope="col">{inline(c)}</th>' for c in head) + "</tr></thead><tbody>"
                # строка с ★ в первой ячейке — рекомендуемый вариант, подсвечивается фоном
                tb += "".join(("<tr class=\"hl\">" if r[0].startswith("★") else "<tr>") + "".join(f"<td>{inline(c)}</td>" for c in r) + "</tr>" for r in rest) + "</tbody></table></div>"
                body.append(tb)
                continue
            for pat, tag in ((r"\s*- ", "ul"), (r"\d+\. ", "ol")):
                if re.match(pat, ln) and (tag == "ul" or i + 1 < len(lines) and re.match(pat, lines[i + 1])):
                    flush()
                    items = []
                    while i < len(lines) and re.match(pat, lines[i]):
                        items.append(re.sub("^" + pat, "", lines[i]))
                        i += 1
                    body.append(f"<{tag}>" + "".join(f"<li>{inline(x)}</li>" for x in items) + f"</{tag}>")
                    break
            else:
                if not ln.strip():
                    flush()
                else:
                    para.append(ln)
                i += 1
        flush()
        return body


    body = render(lines)

    TITLE = html.escape(re.sub(r"^# ", "", lines[0]).replace("Алхимия Талиса: ", "").replace(" — для мастера", ""))
    TITLE = TITLE[:1].upper() + TITLE[1:]
    toc_html = "".join(f'<li class="t{lv}"><a href="#{hid}">{inline(t)}</a></li>' for lv, t, hid in toc if lv <= 4)
    # оглавление — только если есть хотя бы два раздела (короткие карточки без него)
    nav = f'<nav><b>Содержание</b><ul>{toc_html}</ul></nav>' if sum(1 for lv, _, _ in toc if lv >= 2) >= 2 else ""
    # закреплённая полоска разделов: в бою прыгнуть к нужному за одно касание
    bar_items = [(t, hid) for lv, t, hid in toc if lv == 2]
    if nav and len(bar_items) >= 3:
        nav = '<div class="bar">' + "".join(f'<a href="#{hid}">{inline(re.split(r"[:(]", t)[0].strip())}</a>' for t, hid in bar_items) + "</div>" + nav
    if NAME == 'Для игрока — книга экономики' and nav:
        nav = re.sub(r'<nav>(.*?)</nav>', r'<details class="book-contents"><summary>Содержание книги</summary><nav>\1</nav></details>', nav, flags=re.S)
    reading_css = ""
    if NAME == 'Для игрока — книга экономики':
        reading_css = """
body{font-size:18px;line-height:1.75}main{max-width:1040px;padding:24px 24px 72px}
main>p,main>ul,main>ol,main>blockquote{max-width:72ch}main>p{margin:1em 0}
h2{margin-top:2.6em;line-height:1.35}h3{line-height:1.4}
nav{margin:24px 0;padding:18px 22px;background:var(--card);border:1px solid var(--line);border-radius:12px}
.book-contents{margin:18px 0}.book-contents>summary{cursor:pointer;padding:12px 16px;border:1px solid var(--line);border-radius:10px;background:var(--card);font-weight:650}nav ul{columns:2;column-gap:30px}nav li{break-inside:avoid;padding:4px 0}
.wrap{border:1px solid var(--line);border-radius:10px;margin:22px 0}table{font-size:16px;line-height:1.55}
th,td{padding:12px 14px;min-width:100px}th{background:var(--accbg);color:var(--fg)}tbody tr:nth-child(even){background:var(--card)}
@media(max-width:650px){main{padding:16px 16px 48px}nav ul{columns:1}body{font-size:17px}th,td{padding:10px;min-width:110px}}
@media print{body{font-size:11pt}main{max-width:none}.wrap{overflow:visible}th,td{min-width:0;padding:6px}h2,h3{break-after:avoid}}
"""
    page = f"""<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{TITLE}</title>
<style>
:root{{--bg:#faf8f4;--fg:#1f1d1a;--mut:#6b655c;--card:#ffffff;--line:#e2ddd3;--acc:#8a5a14;--accbg:#f5ead7;--warn:#a1260d;--warnbg:#fbe3dc}}
@media (prefers-color-scheme:dark){{:root:not([data-theme="light"]){{--bg:#17161a;--fg:#ebe7df;--mut:#a59f94;--card:#211f24;--line:#36333a;--acc:#e3b26b;--accbg:#2f2a22;--warn:#ff9a80;--warnbg:#3a201b;color-scheme:dark}}}}
:root[data-theme="dark"]{{--bg:#17161a;--fg:#ebe7df;--mut:#a59f94;--card:#211f24;--line:#36333a;--acc:#e3b26b;--accbg:#2f2a22;--warn:#ff9a80;--warnbg:#3a201b;color-scheme:dark}}
*{{box-sizing:border-box}}body{{margin:0;background:var(--bg);color:var(--fg);font:16px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)}}
main{{max-width:820px;margin:0 auto;padding:16px 16px 60px;overflow-wrap:anywhere}}
h1{{font-size:1.55rem;line-height:1.25;text-wrap:balance}}h2{{font-size:1.3rem;margin:2em 0 .6em;padding-top:.6em;border-top:2px solid var(--line)}}
h3{{font-size:1.1rem;color:var(--acc);margin:1.6em 0 .4em}}h4{{font-size:1.02rem;margin:1.6em 0 .4em;padding:8px 12px;background:var(--accbg);border-radius:8px}}
p{{margin:.55em 0}}ul{{margin:.4em 0;padding-left:1.3em}}li{{margin:.2em 0;line-height:1.4}}h2,h3,h4{{scroll-margin-top:56px}}
a{{color:var(--acc)}}i{{color:var(--mut)}}blockquote{{margin:.8em 0;padding:.4em 14px;border-left:3px solid var(--acc);background:var(--card);border-radius:0 8px 8px 0}}blockquote p{{margin:.45em 0}}img{{max-width:100%;height:auto;border-radius:8px;display:block}}hr{{border:0;border-top:1px solid var(--line);margin:1.2em 0}}
nav{{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:10px 16px;margin:12px 0}}
nav ul{{list-style:none;padding:0;margin:0}}nav .t2{{font-weight:700;margin-top:6px}}nav .t3{{padding-left:12px;color:var(--mut);font-size:.92rem;margin-top:4px}}nav .t4{{padding-left:24px;font-size:.92rem}}
.wrap{{overflow-x:auto;margin:8px 0}}table{{border-collapse:collapse;width:100%;font-size:.92rem;font-variant-numeric:tabular-nums;overflow-wrap:normal}}
tr.hl td{{background:var(--accbg)}}.badge{{display:inline-block;padding:0 7px;border-radius:6px;background:var(--warnbg);color:var(--warn);font-weight:600}}
.bar{{position:sticky;top:0;z-index:5;display:flex;gap:6px;overflow-x:auto;padding:8px 0;background:var(--bg);border-bottom:1px solid var(--line);scrollbar-width:none}}
.bar a{{flex:none;padding:3px 10px;border:1px solid var(--line);border-radius:999px;background:var(--card);text-decoration:none;font-size:.88rem;white-space:nowrap}}
th,td{{border-bottom:1px solid var(--line);padding:5px 8px;text-align:left;vertical-align:top}}th{{color:var(--mut);font-weight:600}}
@media print{{:root:not(#print){{--bg:#fff;--fg:#111;--mut:#555;--card:#fff;--line:#bbb;--accbg:#eee;color-scheme:light}}nav,.bar{{display:none}}h4{{break-after:avoid}}}}
{reading_css}</style></head><body><main>
{body[0]}
{nav}
{"".join(body[1:])}
</main></body></html>"""
    from generated_files import generated_html
    # Изображения и локальные HTML-ссылки остаются относительными к Markdown.
    from urllib.parse import unquote, quote, urlsplit
    import os
    def rebase(match):
        value = html.unescape(match[2])
        if value.startswith(('#', 'http:', 'https:', 'mailto:', 'data:', '//')):
            return match[0]
        parts = urlsplit(value)
        target = SRC.parent / unquote(parts.path)
        path = os.path.relpath(target, OUT.parent)
        value = quote(path, safe='/—()') + ('?' + parts.query if parts.query else '') + ('#' + parts.fragment if parts.fragment else '')
        return match[1] + html.escape(value, quote=True) + match[3]
    page = re.sub(r'((?:href|src)=["\'])([^"\']+)(["\'])', rebase, page)
    page = generated_html(page, "scripts/master_html.py", SRC.relative_to(ROOT).as_posix())
    OUT.write_text(page, encoding="utf-8")
    print("ok", len(toc), "заголовков")


if __name__ == '__main__':
    build()
