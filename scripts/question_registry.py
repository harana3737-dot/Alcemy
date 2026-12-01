"""Реестр — проверяемая проекция очереди и журнала; их статусы не меняются."""
import argparse
from collections import Counter
import csv
from io import StringIO
from pathlib import Path
import re

from document_paths import DECISION_JOURNAL, QUESTION_QUEUE

ROOT=Path(__file__).resolve().parent.parent
QUEUE=QUESTION_QUEUE
JOURNAL=DECISION_JOURNAL
LEGACY='Архив/Проверки/сводка_проекта_2026-10-01.md'
LEGACY_APPENDIX='Архив/Проверки/Вопросы v0.2 — Приложение Б.md'
LEGACY_SOURCES=((LEGACY_APPENDIX,1,8,'Приложение Б'),(LEGACY,9,39,'раздел 4'))
REGISTRY_DIR=Path('docs/development')
QUESTIONS_CSV=(REGISTRY_DIR/'questions.csv').as_posix()
STATUS_MD=(REGISTRY_DIR/'STATUS.md').as_posix()
OUTPUTS=(QUESTIONS_CSV,STATUS_MD)
FIELDS=('id','kind','status','section','date','title','source','source_status')


def legacy_rows(root,known):
    result=[]
    for filename,first,last,section in LEGACY_SOURCES:
        numbers=[]
        for line in (root/filename).read_text(encoding='utf-8').splitlines():
            if not re.match(r'^\| \d+ \|',line):continue
            cells=[v.strip() for v in line.strip('|').split('|')]
            if len(cells)!=5:raise ValueError(f'{filename}: неверная строка исторического вопроса')
            number,title,body,links,note=cells
            if not body or not title:raise ValueError('Пустой исторический вопрос')
            for qid,_ in references(links):
                if qid not in known:raise ValueError(f'Исторический вопрос {number}: несуществующий {qid}')
            numbers.append(int(number))
            result.append(dict(id=f'legacy-{int(number):02}',kind='historical_question',status='recovered',
                               section=section,date='',title=title,source=filename,
                               source_status='исторический вопрос; связь сейчас: '+links))
        if sorted(numbers)!=list(range(first,last+1)):
            raise ValueError(f'{filename}: должны быть ровно номера {first}–{last}')
    return result


def rows(root=ROOT):
    result=[];closed=False
    for line in (root/QUEUE).read_text(encoding='utf-8').splitlines():
        if line.startswith('## '):closed=line=='## Закрытые вопросы'
        if not re.match(r'^\| В-\d+ \|',line):continue
        cells=[v.strip() for v in line.strip('|').split('|')]
        qid,section,title=cells[:3];state=cells[-1]
        result.append(dict(id=qid,kind='question',status='closed' if closed else 'partial' if state.startswith('частично') else 'open',
                           section=section,date='',title=title,source=QUEUE,source_status=state))
    for line in (root/JOURNAL).read_text(encoding='utf-8').splitlines():
        if not re.match(r'^\| Ж-\d+ \|',line):continue
        cells=[v.strip() for v in line.strip('|').split('|')]
        qid,date,section,state,title=cells[:5]
        result.append(dict(id=qid,kind='decision',status='rejected' if state=='отклонено' else 'recorded',
                           section=section,date=date,title=title,source=JOURNAL,source_status=state))
    # recovered означает восстановление содержания, а не решение вопроса.
    result.extend(legacy_rows(root,{r['id'] for r in result}))
    ids=[r['id'] for r in result]
    if len(set(ids))!=len(ids):raise ValueError('Повторён ID в очереди или журнале')
    if len([r for r in result if r['kind']=='question'])<1:raise ValueError('Не найдены вопросы')
    if len([r for r in result if r['kind']=='decision'])<1:raise ValueError('Не найдены решения')
    return sorted(result,key=lambda r:(r['kind'],int(r['id'].split('-')[-1])))


def csv_text(records):
    s=StringIO();writer=csv.DictWriter(s,FIELDS,lineterminator='\n');writer.writeheader();writer.writerows(records);return s.getvalue()


def status_text(records):
    count=Counter(r['status'] for r in records if r['kind']=='question')
    decisions=sum(r['kind']=='decision' for r in records)
    return f'''# Состояние вопросов и решений

Codex, 10.10.2026. Служебный реестр; статусы взяты из очереди и журнала.

**Как читать.** Действующие вопросы — в «{QUEUE}», решения — в «{JOURNAL}». `questions.csv` позволяет искать их программно; изменение статуса делать в исходном документе.

В очереди: {count['open']} открытых, {count['partial']} частично решённых, {count['closed']} закрытых вопросов. Записей решений в журнале: {decisions}. «Решение игрока, ждёт мастера» остаётся открытым вопросом; временное применение v0.3 не закрывает всю очередь автоматически.

Старые вопросы 1–39 восстановлены по двум источникам, переданным игроком 10.10.2026. В `{LEGACY_APPENDIX}` сохранены дословные вопросы 1–8 Приложения Б v0.2 и их сопоставление с нынешними решениями. В `{LEGACY}` — сокращённая выжимка вопросов 9–39 раздела 4 сводки; это не полная дословная копия сводки. В реестре — 39 строк `legacy-01`…`legacy-39` со статусом `recovered`: содержание найдено, но вопрос этим не объявляется решённым. Эти номера не совпадают с действующими В-ID; вопросы не переоткрывались. Номера каждого источника и существование связанных В-/Ж-ID проверяются отдельно. Ссылка под номером 9 в Приложении Б не создаёт второй вопрос `legacy-09`.

Пустая дата означает, что источник не сообщает индивидуальную дату вопроса. Для Ж-ID перенесена дата записи; дата сборки очереди не подменяет дату решения.

```sh
python3 -B scripts/question_registry.py
python3 -B scripts/question_registry.py --write
```

При сверке правил проверяются существование В-/Ж-ID и диапазонов, а также ссылки на закрытый В-ID как на нерешённый вопрос. Ссылки на принятое решение, историю или закрытый вопрос с контекстом решения допустимы. Проверка не устанавливает, верно ли изложено само решение.
'''


def references(text):
    pattern=r'([ВЖ])-([0-9]+)(?:\s*[–—-]\s*(?:\1-)?([0-9]+))?'
    for match in re.finditer(pattern,text):
        prefix,first,last=match.groups();a=int(first);b=int(last) if last else a
        if b<a or b-a>200:raise ValueError(f'Неверный диапазон {match.group()}')
        for n in range(a,b+1):yield f'{prefix}-{n:02}',match.start()


def check_references(root,records):
    known={r['id']:r for r in records};errors=[]
    for filename in ('Правила/Телессия/Алхимия/Алхимия Талиса — полные правила v0.3.md','Правила/Телессия/Алхимия/Алхимия Талиса — ядро правил.md'):
        for number,line in enumerate((root/filename).read_text(encoding='utf-8').splitlines(),1):
            for qid,_ in references(line):
                if qid not in known:errors.append(f'{filename}:{number}: несуществующий {qid}')
                elif known[qid]['kind']=='question' and known[qid]['status']=='closed':
                    unresolved=re.search(r'жд[её]т|нереш[её]н|открыт\w* вопрос|решает мастер|решит мастер',line,re.I)
                    resolution=re.search(r'реш[её]но|закрыт|утвержден|истори|Ж-\d+',line,re.I)
                    if unresolved or not resolution:errors.append(f'{filename}:{number}: закрытый {qid} без контекста решения')
    return errors


def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--root',type=Path,default=ROOT);p.add_argument('--write',action='store_true');a=p.parse_args()
    records=rows(a.root);errors=check_references(a.root,records)
    for name,body in [(QUESTIONS_CSV,csv_text(records)),(STATUS_MD,status_text(records))]:
        path=a.root/name
        if a.write:
            path.parent.mkdir(parents=True,exist_ok=True)
            path.write_text(body,encoding='utf-8')
        elif not path.exists() or path.read_text(encoding='utf-8')!=body:errors.append(f'{name}: реестр устарел или отсутствует')
    if errors:raise SystemExit('\n'.join(errors))
    print(f'Реестр: {len(records)} строк; В-/Ж-ссылки правил проверены')


if __name__=='__main__':main()
