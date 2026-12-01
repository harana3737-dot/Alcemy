"""Общий синтаксис Markdown-ссылок; политика адресов остаётся у рендерера."""
import posixpath
import re

# Сохраняем различие: книга принимает пустую цель, отдельные страницы — нет.
LINKS = {empty: re.compile(r'\[([^\]]+)\]\(((?:[^()]|\([^()]*\))' + quantifier + r')\)')
         for empty, quantifier in ((False, '+'), (True, '*'))}


def replace_links(text, render, *, empty_targets=False):
    return LINKS[empty_targets].sub(render, text)

def rebase_links(text, source_dir, target_dir='.'):
    """Сохранить синтаксис ссылок, изменив только относительный путь."""
    def render(match):
        raw = match[2]
        wrapped = raw.startswith('<') and raw.endswith('>')
        target = raw[1:-1] if wrapped else raw
        if not target or target.startswith(('#', '?', '/')) or re.match(r'^[A-Za-z][A-Za-z0-9+.-]*:', target):
            return match[0]
        path, sep, suffix = re.split(r'([?#])', target, maxsplit=1) if re.search(r'[?#]', target) else (target, '', '')
        rebased = posixpath.relpath(posixpath.join(str(source_dir), path), str(target_dir))
        result = rebased + sep + suffix
        if wrapped:
            result = '<' + result + '>'
        return '[' + match[1] + '](' + result + ')'
    return replace_links(text, render)
