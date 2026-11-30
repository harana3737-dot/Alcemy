"""Собрать автономную страницу или вкладку из общего модуля ремесла."""
import argparse
import json
from pathlib import Path

if __package__:
    from .html_payload import compressed_text
    from .party_profile import inscription_values, load_profile
else:
    from html_payload import compressed_text
    from party_profile import inscription_values, load_profile

ROOT = Path(__file__).resolve().parents[2]
CRAFTS = {'Шпаргалка кузнеца.html': 'smith', 'Шпаргалка свитков.html': 'scroll'}
HOST_STYLE = (':host{display:block;--display:"Prata",Georgia,serif;'
              '--body:"Golos Text",system-ui,sans-serif;--mono:"JetBrains Mono",ui-monospace,monospace;'
              'background:transparent;font-size:15px}.wrap{padding:18px 0 0;max-width:none}')


def components(root, filename):
    folder = Path(root) / 'scripts/cards/crafts'
    key = CRAFTS[filename]
    css, body, code = [(folder / f'{key}.{ext}').read_text() for ext in ('css','html','js')]
    profile = load_profile(root)
    if key == 'smith':
        forge = profile['faenon']['forge']
        mods = forge['attributes']
        values = {**mods, **{k: forge[k] for k in ('proficiency', 'mastery', 'workplace')}}
        body = body.replace(f'value="{forge["workplace"]}">', f'value="{forge["workplace"]}" selected>', 1)
        code = ('const forgeModifiers='+json.dumps(mods)+';\n'
                +(folder/'forge_domain.js').read_text()+code)
    else:
        values = inscription_values(profile)
    for name, value in values.items():
        body = body.replace('{'+name+'}', str(value)).replace('{'+name+'_signed}', f'{value:+d}')
    return css, body, code


def embed_craft(root, fname, host):
    # Встроенная форма не пишет во время восстановления; автономная форма
    # использует собственный адаптер и не зависит от функций помощника.
    css, body, code = components(root, fname)
    doc = compressed_text('<style>'+css+HOST_STYLE+'</style>'+body)
    code = code.replace('</','<\\/')
    return (f"(()=>{{const h=document.getElementById('{host}');if(!h||!h.attachShadow)return;const r=h.attachShadow({{mode:'open'}});r.innerHTML=unpackHtmlPayload({doc});"
            "const th=()=>{const t=document.documentElement.getAttribute('data-theme');t?h.setAttribute('data-theme',t):h.removeAttribute('data-theme')};th();"
            "new MutationObserver(th).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});"
            f"try{{{code}\ninitCraft(r,()=>!(typeof restoreRaw==='function'&&restoreRaw())&&!(typeof cloudResearchUnfinished==='function'&&cloudResearchUnfinished()));}}catch(e){{console.error(e)}}}})();")


def standalone(root, filename):
    css, body, code = components(root, filename)
    template = (root/'scripts/cards/crafts/page_tpl.html').read_text()
    return (template.replace('__TITLE__', Path(filename).stem).replace('__STYLE__',css)
            .replace('__BODY__',body).replace('__CODE__',code))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check',action='store_true')
    args = parser.parse_args()
    for filename in CRAFTS:
        path = ROOT/filename
        html = standalone(ROOT,filename)
        if args.check:
            if path.read_text() != html:
                raise SystemExit('Устарела страница: '+filename)
        else:
            path.write_text(html)
