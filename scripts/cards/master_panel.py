"""Пульт мастера — страница для мастера: вопросы на утверждение с ответами (общая база),
справка (ядро правил), каталог эликсиров, снимок алхимии Талиса, ремёсла Лаэля и Фаэнона.
Запуск: python3 scripts/cards/master_panel.py → «Пульт мастера.html».
Источники: «Для мастера — коротко на утверждение.md», «Алхимия Талиса — ядро правил.html»
(собрать master_html.py), общие строки карточек, лист персонажа (раздел «Алхимия»),
«Образец — кровь шахтёра.md». Только то, что можно мастеру."""


def build():
    import json, pathlib, re, subprocess, sys

    HERE = pathlib.Path(__file__).resolve().parent
    ROOT = HERE.parent.parent

    # Вопросы: разделы «## …» и строки таблиц «| № | Вопрос | Играем | Иначе |»
    groups, cur, extra = [], None, []
    src = (ROOT / "Для мастера — коротко на утверждение.md").read_text(encoding="utf-8").splitlines()
    sec = None
    for ln in src:
        if ln.startswith("## "):
            sec = ln[3:].strip()
            if sec != "Не обязательно":
                cur = dict(t=sec, q=[]); groups.append(cur)
            continue
        # | № | Вопрос | Суть | Играем | Иначе | — столбец «Суть» необязателен
        m = re.match(r"\|\s*(\d+)\s*\|(.+)\|\s*$", ln)
        cells = [c.strip() for c in m.group(2).split("|")] if m else []
        if len(cells) in (3, 4) and cur is not None and sec != "Не обязательно":
            q, *w, y, a = cells
            cur["q"].append(dict(n=int(m.group(1)), q=q, w=w[0] if w else "", y=y, a=a))
        elif sec == "Не обязательно" and ln.startswith("- "):
            extra.append(ln[2:].strip())
    for g in groups:
        g["q"].sort(key=lambda x: x["n"])
    nq = sum(len(g["q"]) for g in groups)

    # Справка: ядро правил из готового html (без оглавления)
    subprocess.run([sys.executable, str(ROOT / "scripts/master_html.py"), "Алхимия Талиса — ядро правил"], check=True, capture_output=True)
    from document_paths import CORE_RULES_HTML
    core = (ROOT / CORE_RULES_HTML).read_text(encoding="utf-8")
    core = core.split("<main>", 1)[1].split("</main>", 1)[0]
    core = re.sub(r"<nav>.*?</nav>", "", core, flags=re.S)
    core = re.sub(r"<h1[^>]*>.*?</h1>", "", core, count=1, flags=re.S)

    # Карточки эликсиров
    from cards_model import clean, prepare_cards, ordered_cards, CLS, CLS_ORDER as ORDER
    from gen import card_rows
    C = ordered_cards(prepare_cards())
    def conc(c):  # как в каталоге (gen.py, conc_short): эффект — алхимическая по a89, заряды и склянки — обычная по полю conc
        if c["cls"] == "eff":
            return "алхимическая концентрация" if c["a89"].startswith("да") else "нет"
        if c["cls"] in ("chg", "rea", "fl", "oils") and c["conc"] and not c["conc"].startswith("нет"):
            return "обычная концентрация того, кто применил"
        return "нет"
    def tox_n(c):  # токсичность выпитой дозы числом; склянки, масла, мази и яд через рану — 0
        m = re.match(r"\s*(\d+)", c["tox"])
        return 0 if c["cls"] == "psn" or not m else int(m.group(1))
    cards = [dict(n=c["name"], l=c["lvl"], k=c["cls"], f=c["fam"] or "", e=c["ess"], p=c["price"],
                  d=c["dur"], c=conc(c), g=c["tasks"], es=c["ess_types"], tx=tox_n(c), s=c.get("src_raw") or c["src"], x=c["eff"], o=c["note"] or "")
             for c in C]

    row_labels, row_indices = [], {}

    def compact_rows(rows):
        encoded = []
        for label, value in rows:
            if label not in row_indices:
                row_indices[label] = len(row_labels)
                row_labels.append(label)
            encoded.append([row_indices[label], clean(value)])
        return encoded

    def plain_fields(rows):
        return {key: re.sub(r"<[^>]+>", "", clean(value)).strip() for key, value in rows}

    def act_short(t):  # «выпить — бонусное действие; применить — действие (окно 1 час)» → «действие»: что тратится за столом
        if "применить — " in t:
            t = t.split("применить — ", 1)[1]
        elif "реакция" in t:
            return "реакция"
        t = re.split(r" \(|;|:|,| —", t)[0].strip()
        return t
    def brew_time(t):  # «объём работы 90 (≈5 …» → «долгая, объём 90»
        m = re.match(r"объём работы (\d+)", t)
        return f"долгая, объём {m.group(1)}" if m else t
    for c, cd in zip(C, cards):
        quick, brew = card_rows(c)
        if c["cls"] == "psn":
            brew = [(key, value + " — общий рецепт зарядов и склянок; отдельного рецепта яда нет (Ж-100)"
                     if key == "Формула" else value) for key, value in brew]
        cd["q"] = compact_rows(quick)
        cd["b"] = compact_rows(brew)
        q, b = plain_fields(quick), plain_fields(brew)
        cd["ac"] = act_short(q.get("Применение") or q.get("Нанесение") or "")
        dc = re.match(r"\s*(\d+)", q.get("СЛ / атака") or q.get("СЛ") or "")
        cd["dc"] = int(dc.group(1)) if dc else None
        cd["sv"] = (q.get("Спасбросок / атака") or q.get("Спасбросок") or "").split(" (")[0]
        cd["bdc"] = b.get("Сложность варки", "")
        cd["bt"] = brew_time(b.get("Время варки", ""))
        cd["cat"] = b.get("Катализатор", "")

    # Быстрые таблицы из «Правил за столом»: разделы целиком, свёрнутыми блоками
    TABLE_SECTIONS = [("Рыночные цены", "# Справочник цен"), ("Цены эссенций (9.4)", "### 9.4"), ("2. Результат проверки и осечки", "## 2."), ("7.2 Лечение зелий по раундам", "### 7.2"), ("7.3 Триггеры зелий", "### 7.3"),
                      ("7.5 Яды: урон и спасбросок", "### 7.5"), ("7.7 Бонусы зелий и ядов (5+ и 20)", "### 7.7"), ("7.8 Дефекты зелий и ядов", "### 7.8"),
                      ("8.7 Интоксикация", "### 8.7"), ("8.9 Алхимическая концентрация", "### 8.9"), ("8.12 Бонусы эликсиров (5+ и 20)", "### 8.12"),
                      ("8.13 Дефекты эликсиров", "### 8.13"), ("8.14 Взаимодействие с магией", "### 8.14")]
    table_lines = (ROOT / "Алхимия Талиса — правила за столом.md").read_text(encoding="utf-8").splitlines()
    def section(prefix):
        i = next(k for k, l in enumerate(table_lines) if l.startswith(prefix))
        lvl = len(prefix.split(" ")[0])
        j = next((k for k in range(i + 1, len(table_lines)) if re.match(r"#{1,%d} " % lvl, table_lines[k])), len(table_lines))
        return table_lines[i + 1:j]
    quick = []
    tmp = ROOT / "_пульт_раздел"
    for title, prefix in TABLE_SECTIONS:
        tmp.with_suffix(".md").write_text("# " + title + "\n\n" + "\n".join(section(prefix)), encoding="utf-8")
        subprocess.run([sys.executable, str(ROOT / "scripts/master_html.py"), tmp.name], check=True, capture_output=True)
        h = tmp.with_suffix(".html").read_text(encoding="utf-8").split("<main>", 1)[1].split("</main>", 1)[0]
        h = re.sub(r"<nav>.*?</nav>", "", h, flags=re.S)
        h = re.sub(r"<h1[^>]*>.*?</h1>", "", h, count=1, flags=re.S)
        tabs = re.findall(r'<div class="wrap">\s*<table>.*?</table>\s*</div>', h, re.S)
        rest = re.sub(r'<div class="wrap">\s*<table>.*?</table>\s*</div>', "", h, flags=re.S)
        if tabs and re.sub(r"<[^>]+>|\s", "", rest) and not prefix.startswith("# "):  # цены — с подзаголовками, порядок как есть
            h = "".join(tabs) + '<div class="qnote">' + rest + "</div>"
        k = len(quick)  # свои id у каждого блока: master_html нумерует заголовки заново в каждом файле
        h = re.sub(r'(id|href)="(#?)(h\d+)"', lambda m: f'{m.group(1)}="{m.group(2)}q{k}-{m.group(3)}"', h)
        quick.append(dict(t=title, h=h))
    for ext in (".md", ".html"):
        tmp.with_suffix(ext).unlink(missing_ok=True)

    # Талис: только строки алхимии, которые можно мастеру
    sheet = (ROOT / "Талис — лист персонажа.md").read_text(encoding="utf-8")
    alch = sheet.split("## Алхимия", 1)[1].split("\n## ", 1)[0]
    keep = ("Мастерство", "Рост", "Открытый рецепт", "Исследование")
    talis = [re.sub(r"\*\*", "", l[2:]).strip() for l in alch.splitlines() if l.startswith("- ") and l[2:].startswith(keep)]
    root_ln = next((l for l in alch.splitlines() if "Корневая метка" in l), "")
    root = re.sub(r"\*\*", "", root_ln[2:]).strip() if root_ln else ""
    def root_struct(t):
        """Строку листа про Корневую метку → этапы таблицей и остальное по пунктам; если формат не узнан — None."""
        st = re.findall(r"(I{1,3})\. ([^:]+): объём (\d+), СЛ (\d+), (\d+) зм([^;.]*)", t)
        if len(st) != 3:
            return None
        tail = t[t.index(st[2][0] + ". " + st[2][1]):]
        tail = tail.split(".", 1)[1] if "." in tail else ""
        sent = [x.strip() for x in re.split(r"(?<=[.])\s+", tail.strip()) if x.strip()]
        pick = lambda w: next((x.rstrip(".") for x in sent if x.startswith(w)), "")
        итог = pick("Итог")
        зачёт = ""
        if ";" in итог:
            итог, зачёт = [x.strip() for x in итог.split(";", 1)]
        return dict(stages=[dict(n=a, t=b, v=int(c), dc=int(d), gp=int(e), x=f.strip(" ,—").strip()) for a, b, c, d, e, f in st],
                    total=sum(int(x[4]) for x in st), approach=pick("Подход"), mats=pick("Материалы"), result=итог.replace("Итог — ", ""), credit=зачёт)
    root = root_struct(root) or root
    # Полная карточка образца с заголовками и таблицами, без личного листа.
    subprocess.run([sys.executable, str(ROOT / 'scripts/master_html.py'), 'Образец — кровь шахтёра'], check=True, capture_output=True)
    sample = (ROOT / 'Кампании/Талис/Материалы кампании/Образец — кровь шахтёра.html').read_text().split('<main>', 1)[1].split('</main>', 1)[0]
    sample = re.sub(r'<nav>.*?</nav>', '', sample, flags=re.S)
    sample = re.sub(r'<h1[^>]*>.*?</h1>', '', sample, count=1, flags=re.S)
    sample = re.sub(r'(id|href)="(#?)(h\d+)"', lambda m: f'{m.group(1)}="{m.group(2)}sample-{m.group(3)}"', sample)

    from craft_embed import embed_craft
    crafts = embed_craft(ROOT, "Шпаргалка свитков.html", "master-scroll") + "\n" + embed_craft(ROOT, "Шпаргалка кузнеца.html", "master-smith")

    import html
    prices = json.loads((ROOT / 'scripts/cards/price_adjustments.json').read_text())['changes']
    updates = '<p>Рабочие цены игрока от 12.11.2026 (Ж-150); отдельного ответа мастера пока нет. Уровни и эффекты сохранены.</p><ul>'
    updates += ''.join(f"<li>{html.escape(p['name'])}: {p['old']:g} → <b>{p['new']:g} зм</b></li>" for p in prices)
    updates += '</ul><p>Порог — более 20% прибыли сверх лучших доступных чернил II и выше. Заряды, склянки и масла кары сохраняют модель чернил.</p>'

    from generated_files import generated_html, pack_records
    from html_payload import compressed_json, payload_reader
    tpl = (HERE / "master_tpl.html").read_text(encoding="utf-8")
    dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    out = (tpl.replace("__HTML_PAYLOAD_READER__", payload_reader())
              .replace("__PRICE_UPDATES__", updates).replace("__GROUPS__", dump(groups)).replace("__EXTRA__", dump(extra)).replace("__NQ__", str(nq))
              .replace("__CARDS__", compressed_json(pack_records(cards))).replace("__CARD_ROW_LABELS__", dump(row_labels)).replace("__CLS__", dump(CLS)).replace("__ORDER__", dump(ORDER))
              .replace("__TALIS__", dump(talis)).replace("__ROOT__", dump(root)).replace("__QUICK__", compressed_json(quick)).replace("__SAMPLE__", dump(sample)).replace("__CORE__", core).replace("__CRAFTS__", crafts))
    out = generated_html(out, "scripts/cards/master_panel.py", "scripts/cards/master_tpl.html; scripts/cards/html_payload.py", version=True)
    (ROOT / "Пульт мастера.html").write_text(out, encoding="utf-8")
    print("Пульт мастера.html", nq, "вопросов,", len(cards), "карточек,", len(out.encode("utf-8")), "байт")


if __name__ == '__main__':
    build()
