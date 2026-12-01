# Расчётные источники и исторические срезы

Завершённые отчёты об аудитах убраны из рабочего дерева. [Одна актуальная сводка](../../docs/development/История%20проверок%20—%20оглавление.md) содержит исправления, оставшиеся задачи и порядок дальнейшей работы; подробности прошлых проверок доступны в истории Git.

Здесь остаются источники, которые читают сборщики, книга или реестр вопросов, а также исторические планы и срезы кампании. Это не склад повторяющихся технических отчётов. Исходные расчёты, вопросы и состояние прошлых сессий не удаляются вместе с аудитами.

## Снятая модель волны после Вордта

По решению игрока 01.12.2026 модель от 08.10.2026 выведена из рабочего дерева: исходные условия давно устарели. Все восемь файлов доступны в неизменяемой ревизии [9bf5577](https://github.com/harana3737-dot/Alcemy/tree/9bf5577a8cb68467a465848acfa4bcf62749eab4). Для исторического воспроизведения использовать отдельный checkout этой ревизии; не переносить её параметры в текущие расчёты.

- [Архив/Проверки/Волна после Вордта — расчёт.md](https://github.com/harana3737-dot/Alcemy/blob/9bf5577a8cb68467a465848acfa4bcf62749eab4/%D0%90%D1%80%D1%85%D0%B8%D0%B2/%D0%9F%D1%80%D0%BE%D0%B2%D0%B5%D1%80%D0%BA%D0%B8/%D0%92%D0%BE%D0%BB%D0%BD%D0%B0%20%D0%BF%D0%BE%D1%81%D0%BB%D0%B5%20%D0%92%D0%BE%D1%80%D0%B4%D1%82%D0%B0%20%E2%80%94%20%D1%80%D0%B0%D1%81%D1%87%D1%91%D1%82.md), blob `db6c12a56ddffa06f6bd100777b4a1949ccefc85`.
- [Архив/Проверки/Волна после Вордта — расчёт.html](https://github.com/harana3737-dot/Alcemy/blob/9bf5577a8cb68467a465848acfa4bcf62749eab4/%D0%90%D1%80%D1%85%D0%B8%D0%B2/%D0%9F%D1%80%D0%BE%D0%B2%D0%B5%D1%80%D0%BA%D0%B8/%D0%92%D0%BE%D0%BB%D0%BD%D0%B0%20%D0%BF%D0%BE%D1%81%D0%BB%D0%B5%20%D0%92%D0%BE%D1%80%D0%B4%D1%82%D0%B0%20%E2%80%94%20%D1%80%D0%B0%D1%81%D1%87%D1%91%D1%82.html), blob `7159834ea1841c7202e10670713a2970198a5777`.
- [scripts/wave_engine.py](https://github.com/harana3737-dot/Alcemy/blob/9bf5577a8cb68467a465848acfa4bcf62749eab4/scripts/wave_engine.py), blob `4b7b9f1d77cd9170965ebd94080df0c7da0b76b9`.
- [scripts/wave_review.py](https://github.com/harana3737-dot/Alcemy/blob/9bf5577a8cb68467a465848acfa4bcf62749eab4/scripts/wave_review.py), blob `26b756875b27de1ab3885ea6637bc5b7417a013c`.
- [scripts/test_wave.py](https://github.com/harana3737-dot/Alcemy/blob/9bf5577a8cb68467a465848acfa4bcf62749eab4/scripts/test_wave.py), blob `abf212dc74bd49f6939208ad1f8ff3bc9c1e12a1`.
- [scripts/wave/README.md](https://github.com/harana3737-dot/Alcemy/blob/9bf5577a8cb68467a465848acfa4bcf62749eab4/scripts/wave/README.md), blob `a12a390bdeedb06f98b821b2630cc2895d020876`.
- [scripts/wave/results.json](https://github.com/harana3737-dot/Alcemy/blob/9bf5577a8cb68467a465848acfa4bcf62749eab4/scripts/wave/results.json), blob `401a57eaf0328e88d6d311eac75a00a23de1eeb5`.
- [scripts/wave/vordt-baseline.json](https://github.com/harana3737-dot/Alcemy/blob/9bf5577a8cb68467a465848acfa4bcf62749eab4/scripts/wave/vordt-baseline.json), blob `617df217558f4d0472e34fe68e51b6d7da9ad61c`.

Фактические боевые журналы и общий движок Вордта с его регрессиями сохранены.

## Снятый расчёт простоя 01.11.2026

По согласованию с игроком план «чернила, затем 2.2 или метка» выведен из рабочего выпуска: чернила освоены, исходный снимок не актуален. Фактические записи сессии и сохранения не затронуты. Воспроизведение — в отдельном checkout [6fe2138](https://github.com/harana3737-dot/Alcemy/tree/6fe2138a6f23fd5938b5fa6ee7a8f13c9a85a58c).

- [scripts/downtime_day.py](https://github.com/harana3737-dot/Alcemy/blob/6fe2138a6f23fd5938b5fa6ee7a8f13c9a85a58c/scripts/downtime_day.py), blob `5697eeddb55f54356106168a09c86c5a3a375836`.
- [Архив/Проверки/Простой — чернила и остаток дня.html](https://github.com/harana3737-dot/Alcemy/blob/6fe2138a6f23fd5938b5fa6ee7a8f13c9a85a58c/%D0%90%D1%80%D1%85%D0%B8%D0%B2/%D0%9F%D1%80%D0%BE%D0%B2%D0%B5%D1%80%D0%BA%D0%B8/%D0%9F%D1%80%D0%BE%D1%81%D1%82%D0%BE%D0%B9%20%E2%80%94%20%D1%87%D0%B5%D1%80%D0%BD%D0%B8%D0%BB%D0%B0%20%D0%B8%20%D0%BE%D1%81%D1%82%D0%B0%D1%82%D0%BE%D0%BA%20%D0%B4%D0%BD%D1%8F.html), blob `22a4774a4a43114c4b537c50d002b6fd6fdaae5a`.
- [Архив/Проверки/Простой — чернила и остаток дня.md](https://github.com/harana3737-dot/Alcemy/blob/6fe2138a6f23fd5938b5fa6ee7a8f13c9a85a58c/%D0%90%D1%80%D1%85%D0%B8%D0%B2/%D0%9F%D1%80%D0%BE%D0%B2%D0%B5%D1%80%D0%BA%D0%B8/%D0%9F%D1%80%D0%BE%D1%81%D1%82%D0%BE%D0%B9%20%E2%80%94%20%D1%87%D0%B5%D1%80%D0%BD%D0%B8%D0%BB%D0%B0%20%D0%B8%20%D0%BE%D1%81%D1%82%D0%B0%D1%82%D0%BE%D0%BA%20%D0%B4%D0%BD%D1%8F.md), blob `4bf297da80d2a8be0e7ed15a88bf5425abd265b5`.

## Снятые проверки сочетаний и исключений (06–12.10.2026)

По согласованию с игроком полные старые отчёты исключены из рабочего дерева и встроенной книги. [Остаток открытых пунктов](../../docs/development/История%20проверок%20—%20оглавление.md#остаток-двух-исторических-проверок-01122026) сохранён в действующей выжимке, без изменения правил.

- [Архив/Проверки/Исключения — что можно сократить.html](https://github.com/harana3737-dot/Alcemy/blob/5c6afee83d6e8cb11207aa5b3fb0e9c758f54068/%D0%90%D1%80%D1%85%D0%B8%D0%B2/%D0%9F%D1%80%D0%BE%D0%B2%D0%B5%D1%80%D0%BA%D0%B8/%D0%98%D1%81%D0%BA%D0%BB%D1%8E%D1%87%D0%B5%D0%BD%D0%B8%D1%8F%20%E2%80%94%20%D1%87%D1%82%D0%BE%20%D0%BC%D0%BE%D0%B6%D0%BD%D0%BE%20%D1%81%D0%BE%D0%BA%D1%80%D0%B0%D1%82%D0%B8%D1%82%D1%8C.html), blob `9ef8dc3fadc71523451e28018b47a9bb9e2f7f3d`.
- [Архив/Проверки/Исключения — что можно сократить.md](https://github.com/harana3737-dot/Alcemy/blob/5c6afee83d6e8cb11207aa5b3fb0e9c758f54068/%D0%90%D1%80%D1%85%D0%B8%D0%B2/%D0%9F%D1%80%D0%BE%D0%B2%D0%B5%D1%80%D0%BA%D0%B8/%D0%98%D1%81%D0%BA%D0%BB%D1%8E%D1%87%D0%B5%D0%BD%D0%B8%D1%8F%20%E2%80%94%20%D1%87%D1%82%D0%BE%20%D0%BC%D0%BE%D0%B6%D0%BD%D0%BE%20%D1%81%D0%BE%D0%BA%D1%80%D0%B0%D1%82%D0%B8%D1%82%D1%8C.md), blob `41600fd60d9982b59b830b7d46766f0a2005094a`.
- [Архив/Проверки/Сочетания — проверка баланса.html](https://github.com/harana3737-dot/Alcemy/blob/5c6afee83d6e8cb11207aa5b3fb0e9c758f54068/%D0%90%D1%80%D1%85%D0%B8%D0%B2/%D0%9F%D1%80%D0%BE%D0%B2%D0%B5%D1%80%D0%BA%D0%B8/%D0%A1%D0%BE%D1%87%D0%B5%D1%82%D0%B0%D0%BD%D0%B8%D1%8F%20%E2%80%94%20%D0%BF%D1%80%D0%BE%D0%B2%D0%B5%D1%80%D0%BA%D0%B0%20%D0%B1%D0%B0%D0%BB%D0%B0%D0%BD%D1%81%D0%B0.html), blob `781e1e9b20515e49350be74b5bb346ae69b0d179`.
- [Архив/Проверки/Сочетания — проверка баланса.md](https://github.com/harana3737-dot/Alcemy/blob/5c6afee83d6e8cb11207aa5b3fb0e9c758f54068/%D0%90%D1%80%D1%85%D0%B8%D0%B2/%D0%9F%D1%80%D0%BE%D0%B2%D0%B5%D1%80%D0%BA%D0%B8/%D0%A1%D0%BE%D1%87%D0%B5%D1%82%D0%B0%D0%BD%D0%B8%D1%8F%20%E2%80%94%20%D0%BF%D1%80%D0%BE%D0%B2%D0%B5%D1%80%D0%BA%D0%B0%20%D0%B1%D0%B0%D0%BB%D0%B0%D0%BD%D1%81%D0%B0.md), blob `e0580c01c1cd543057f1804709c1938ea75800a6`.

## Снятый недельный отчёт

По решению игрока отдельные сценарии недельной варки выведены из активного выпуска. Вместо них — [книга экономики](../../Для%20игрока%20—%20книга%20экономики.md) и [текущий план исследований](../../Кампании/Талис/Планы/Талис%20—%20план%20исследований.md). Общая модель `scripts/sim_plan.py` сохранена. Для воспроизведения старых сценариев использовать отдельный checkout [9d4987b](https://github.com/harana3737-dot/Alcemy/tree/9d4987ba3cf464d93af7cca07de7b5f249013c7e); игровые состояния и допущения не считать текущими.

- [Недельная варка — расчётные сценарии.md](https://github.com/harana3737-dot/Alcemy/blob/9d4987ba3cf464d93af7cca07de7b5f249013c7e/%D0%9D%D0%B5%D0%B4%D0%B5%D0%BB%D1%8C%D0%BD%D0%B0%D1%8F%20%D0%B2%D0%B0%D1%80%D0%BA%D0%B0%20%E2%80%94%20%D1%80%D0%B0%D1%81%D1%87%D1%91%D1%82%D0%BD%D1%8B%D0%B5%20%D1%81%D1%86%D0%B5%D0%BD%D0%B0%D1%80%D0%B8%D0%B8.md), blob `573fd0b00acbd9b2c8cff2914e9e14d06d0eb336`.
- [Недельная варка — расчётные сценарии.html](https://github.com/harana3737-dot/Alcemy/blob/9d4987ba3cf464d93af7cca07de7b5f249013c7e/%D0%94%D0%BE%D0%BF%D0%BE%D0%BB%D0%BD%D0%B8%D1%82%D0%B5%D0%BB%D1%8C%D0%BD%D1%8B%D0%B5%20%D0%BC%D0%B0%D1%82%D0%B5%D1%80%D0%B8%D0%B0%D0%BB%D1%8B/%D0%9D%D0%B5%D0%B4%D0%B5%D0%BB%D1%8C%D0%BD%D0%B0%D1%8F%20%D0%B2%D0%B0%D1%80%D0%BA%D0%B0%20%E2%80%94%20%D1%80%D0%B0%D1%81%D1%87%D1%91%D1%82%D0%BD%D1%8B%D0%B5%20%D1%81%D1%86%D0%B5%D0%BD%D0%B0%D1%80%D0%B8%D0%B8.html), blob `e26ad5d9d5eedff3c826107974a37d836c2fd9ef`.
- [Генератор](https://github.com/harana3737-dot/Alcemy/blob/9d4987ba3cf464d93af7cca07de7b5f249013c7e/scripts/weekly_economy_report.py), blob `3e2a70ff6ac9c14098c1aa615aeb0ce53bb81d61`.
- [Тест отдельного отчёта](https://github.com/harana3737-dot/Alcemy/blob/9d4987ba3cf464d93af7cca07de7b5f249013c7e/scripts/test_weekly_named_stock.py), blob `f1f42f647b270e22fc28351b87879d745a3a3e46`.
