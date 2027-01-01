# Alcemy — сессии 05–16, комплект для Gemini

**Нарезка по 30 минут без перекодирования:** сначала все MP3 основной записи, затем дополнительные записи в подтверждённом порядке. Кодековый padding исходных 350-секундных MP3 означает, что итоговые длины могут отклоняться от строго номинального времени. Таймкоды внутри Gemini не считать точными без сверки.

**С10 не включена:** исходной записи нет; сессии С05–С09 и С11–С16 есть. Для С05 и С06–С07 учтены также записи `U04–U10`, первоначально находившиеся в `unassigned`.

В каждый ZIP входят самостоятельные MP3 вида `S05_01.mp3`, `S05_02.mp3` и т. д. Подавай в Gemini по одному файлу, одним и тем же промптом: полная дословная расшифровка только этой части и отдельный скачиваемый `.md` с тем же именем.

## Приём текстов Gemini

**С05: 7/7 оригинальных Gemini MD получены 10.12.2026** и сохранены без правок в [реестре С05](<../Сессия 05 — исходные расшифровки/README.md>) с индивидуальными SHA256 и проверкой сохранения. Второй по времени текст пользователь прислал с названием `S05_00.mp3`, но по содержанию он соответствует **S05_02**; номер файла не определяет хронологию, проверять стыки с GigaAM/Whisper. Проверены начала и концы всех семи с обеими ASR; полноценная колляция и независимое прослушивание не проводились. **С06: 9/9 оригинальных Gemini MD получены 10.12.2026**, без изменений сохранены как [S06_01.md–S06_09.md](<../Сессия 06 — исходные расшифровки/README.md>). Оригинальные файлы назывались `Расшифровка аудиозаписи.md`, `(1)` … `(8)`; хронология подтверждена отдельной адресной сверкой начала/конца с обеими ASR, GitHub-реестр хранит SHA256, blob и коммиты. Переходы U05→U06 внутри S06_03, U06→U07 внутри S06_05; полная пословная сверка и прослушивание ещё не проведены. Для других сессий из набора **С07–09 и С11–16** Gemini MD пока не поступали в проект. При дальнейших загрузках сохранять отдельно в профильной папке соответствующей сессии и обновлять [CURRENT](../../docs/continuity/CURRENT.md).

## Перечень сессий

| Сессия | Записей | Исходных MP3 | Для Gemini MP3 | Длительность объединённого аудио, ч | ZIP |
| --- | ---: | ---: | ---: | ---: | --- |
| С05 | 2 | 33 | 7 | 3.149 | `S05_Gemini_01-05.zip`; `S05_Gemini_06-07.zip` |
| С06 | 3 | 44 | 9 | 4.116 | `S06_Gemini_01-05.zip`; `S06_Gemini_06-09.zip` |
| С07 | 3 | 35 | 7 | 3.274 | `S07_Gemini_01-05.zip`; `S07_Gemini_06-07.zip` |
| С08 | 2 | 29 | 6 | 2.769 | `S08_Gemini_01-05.zip`; `S08_Gemini_06-06.zip` |
| С09 | 3 | 59 | 12 | 5.579 | `S09_Gemini_01-05.zip`; `S09_Gemini_06-10.zip`; `S09_Gemini_11-12.zip` |
| С11 | 2 | 42 | 8 | 3.990 | `S11_Gemini_01-05.zip`; `S11_Gemini_06-08.zip` |
| С12 | 2 | 36 | 7 | 3.408 | `S12_Gemini_01-05.zip`; `S12_Gemini_06-07.zip` |
| С13 | 2 | 43 | 9 | 4.049 | `S13_Gemini_01-05.zip`; `S13_Gemini_06-09.zip` |
| С14 | 2 | 41 | 8 | 3.911 | `S14_Gemini_01-05.zip`; `S14_Gemini_06-08.zip` |
| С15 | 2 | 32 | 7 | 3.053 | `S15_Gemini_01-05.zip`; `S15_Gemini_06-07.zip` |
| С16 | 3 | 50 | 10 | 4.755 | `S16_Gemini_01-05.zip`; `S16_Gemini_06-10.zip` |

Итого: **11 сессий, 26 исходных записей, 444 исходных MP3, 90 файлов для Gemini, 23 ZIP-архива**.

## Состав и проверки

- 100% указанного набора исходных MP3 доступны локально и по количеству/байтовым размерам совпали с файлами в папках Drive.
- Все выходные MP3 проверены через ffprobe после сборки, SHA256 сверены с реестром, ZIP прошли проверку CRC и перечней содержимого.
- `SHA256SUMS.txt` содержит хеши каждого MP3 и ZIP; отдельный `SNN_manifest.json` содержит длительности, размеры, SHA256, порядок записей.
- Исходные Drive-записи не изменены; без ручного прослушивания и независимой проверки каждого перехода нельзя гарантировать идеальную дословность или отсутствие кодековой погрешности.

## Исходные папки

[Нарезки исходных записей](https://drive.google.com/drive/folders/1foZBt1fvJr0og0Lj0lHDLF9Qybeg3HER) · [Привязка U04–U10 к С05–С07](https://github.com/harana3737-dot/Alcemy/blob/3863703dd6b7d057cf8d2aac0b445ce5df1dc67b/data/asr_s01_s16_session_mapping.json).

Данный пакет изготовлен для ручной отправки MP3 в Gemini. Тексты расшифровок появятся только после возврата от пользователя; сами ZIP не являются расшифровками.## Точные исходные папки (для восстановления пакетов после смены чата)

Папки ниже содержат `part_00.mp3` … `part_NN.mp3`; соблюдать порядок R1→R2→R3 либо U04→U05 и т. д. Физические обозначения U не переименовывать в проекте: подтверждённая карта их привязок сохранена отдельно.

| Сессия | Запись | Число исходных MP3 | Папка MP3 на Google Drive |
| --- | --- | ---: | --- |
| С05 | R1 | 14 | [cpu_media_64MiB](https://drive.google.com/drive/folders/1wS4TNTOTBKnv6eTd1P77YPuluz4nZzI1) |
| С05 | U04 | 19 | [cpu_media_64MiB](https://drive.google.com/drive/folders/1fr5ZxiJc2pPj6FsLjWsCiHr1Oz5UPc58) |
| С06 | U05 | 11 | [cpu_media_64MiB](https://drive.google.com/drive/folders/1Hl2_7UbKfGgzJEB55-HWL1CHhwflAY9s) |
| С06 | U06 | 11 | [cpu_media_64MiB](https://drive.google.com/drive/folders/12Vxvdag2wG3yop2vyijy1bsYV7Rd0mxP) |
| С06 | U07 | 22 | [cpu_media_64MiB](https://drive.google.com/drive/folders/1z0QdxFFHA_sKAzC6sj9GysS149J3eiaP) |
| С07 | U08 | 10 | [cpu_media_64MiB](https://drive.google.com/drive/folders/1pwHhOaCVnSveOZS5DspZEWrjg4qNtdf1) |
| С07 | U09 | 18 | [cpu_media_64MiB](https://drive.google.com/drive/folders/1cf7y3xQJe7KW75YnjORLwz9eIExx3-QD) |
| С07 | U10 | 7 | [cpu_media_64MiB](https://drive.google.com/drive/folders/1FXbrm0XfP6-tAGVS778OqH3e1f13joqf) |
| С08 | R1 | 6 | [cpu_media_64MiB](https://drive.google.com/drive/folders/1CUb8YqBX-xg2it6fdYiQkyAO8sfROjhk) |
| С08 | R2 | 23 | [cpu_media_64MiB](https://drive.google.com/drive/folders/1oV15BFpPovN9WM9PhFBYzXhZKzrnBxz7) |
| С09 | R1 | 18 | [cpu_media_64MiB](https://drive.google.com/drive/folders/1qnQQLW6lXOvocp2BFCgV_4DADi_JawO7) |
| С09 | R2 | 18 | [cpu_media_64MiB](https://drive.google.com/drive/folders/1NC7FzHCEBeJzLApqBA13G0oCu78ttLiI) |
| С09 | R3 | 23 | [cpu_media_64MiB](https://drive.google.com/drive/folders/1FlM3S4e3Hky2LxsRmV_gumfVlfFI1fmC) |
| С11 | R1 | 22 | [cpu_media_64MiB](https://drive.google.com/drive/folders/12nDOr3rMqjiK9cKWWyE7OtaUnU33F_FZ) |
| С11 | R2 | 20 | [cpu_media_64MiB](https://drive.google.com/drive/folders/1GylM14NJ8zcDjj8zJUpGDaveRpUCQyiy) |
| С12 | R1 | 18 | [cpu_media_64MiB](https://drive.google.com/drive/folders/1eRtkaU_RZZk7kQa9RwFcrksgaVAuPyMm) |
| С12 | R2 | 18 | [cpu_media_64MiB](https://drive.google.com/drive/folders/192bZuexqogqxgQZPUWXuWXWkQoaT_VQS) |
| С13 | R1 | 21 | [cpu_media_64MiB](https://drive.google.com/drive/folders/1Vg07xE4lKkBCxEtRogAQ9l8dF5SruQXy) |
| С13 | R2 | 22 | [cpu_media_64MiB](https://drive.google.com/drive/folders/1x3F4akduDYvrG_rAQa0BsjM7B3zZRPOg) |
| С14 | R1 | 22 | [cpu_media_64MiB](https://drive.google.com/drive/folders/1j4No0KnLuNO3TANZMDHlf2QFzGd7uCBu) |
| С14 | R2 | 19 | [cpu_media_64MiB](https://drive.google.com/drive/folders/14zt-TfACyYqqeHWeOwmo-ka2DQvHnuPn) |
| С15 | R1 | 15 | [cpu_media_64MiB](https://drive.google.com/drive/folders/1xT_Xch-tQynfTmXXUFsXCjK_nMiwpdTR) |
| С15 | R2 | 17 | [cpu_media_64MiB](https://drive.google.com/drive/folders/1-K6kxMALT8rYkhs4D-kYZODli6NnKpKx) |
| С16 | R1 | 20 | [cpu_media_64MiB](https://drive.google.com/drive/folders/1X19DKdlhjQRMsxZ1CVpF6b8MQPQbQxXp) |
| С16 | R2 | 12 | [cpu_media_64MiB](https://drive.google.com/drive/folders/1TRLT3fCt3yW5o1vqKaqAmexAP-ZDotF1) |
| С16 | R3 | 18 | [cpu_media_64MiB](https://drive.google.com/drive/folders/1wWn65CD78RSVpbgG4ADUiDhLj9pweBkX) |

**Проверка нумерации ZIP (10.12.2026):** при заключительном аудите исходные ZIP, сформированные сегментатором ffmpeg, содержали номера MP3 с `00`, несмотря на подписи архивов `01–05`. Ошибка устранена во **всех 23 ZIP**: каждое MP3 перенумеровано с `01`, ZIP пересобраны, повторно проверены SHA256, список содержимого и CRC. Для однозначной передачи игроку изготовлены дополнительные копии с суффиксом **`_FINAL.zip`** (23 архива); итоговые ссылки на эти копии находятся в ответе текущего чата и сопровождающем `FINAL_corrected_downloads.md`. Вновь создаваемые файлы должны следовать только исправленной нумерации, без `SNN_00.mp3`. Общий ZIP контрольных сумм и манифестов соответствует исправленной нумерации.

## Статус сохранения

Готовые 23 ZIP и отдельные MP3 **созданы и проверены в текущей беседе**, но **не загружены в GitHub и Drive** из-за их суммарного размера ≈1.21 ГБ. Этот постоянный реестр хранит состав и прямые источники для повторяемой сборки. Скачиваемый комплект контрольных сумм и JSON-манифестов выпущен как `S05-S16_MANIFESTS.zip` в текущем чате. Не утверждать наличие постоянных ссылок на ZIP после окончания чата без отдельной загрузки. Тексты от Gemini по С05–09 и С11–16 на момент этой фиксации ещё не получены.

## Точная методика сборки

Для каждой указанной папки загрузить все MP3 в последовательности `part_00, part_01, …`, затем конкатенировать по порядку записей **в пределах одной сессии**, используя `ffmpeg -f concat -safe 0 -i <список.txt> -c copy <сессия_full.mp3>`. Из объединённого MP3 выполнить `ffmpeg -i <сессия_full.mp3> -map 0:a:0 -c copy -f segment -segment_time 1800 -reset_timestamps 1 SNN_%02d.mp3`; **обязательно переименовать сегменты** с нулевой индексации FFmpeg на человеческую нумерацию `SNN_01.mp3` ... `SNN_NN.mp3` перед упаковкой. Упаковывать по пять MP3 без дополнительной перекодировки в ZIP вида `SNN_Gemini_01-05.zip`. Сверять источники и выходы по ffprobe и SHA256; проверять CRC ZIP. Если повторять из исходных файлов, учитывать кодековые накладки в десятки миллисекунд на 350-секундный фрагмент.
