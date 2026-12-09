# Сессия 17 — полное двухмодельное распознавание (R1 и R2)

**Статус:** все 38 исходных MP3 скачаны и проверены по размеру; для каждого сохранены отдельные машинные тексты GigaAM-v4 и Whisper turbo, JSON с таймкодами и список участков для перепроверки.

**Это не выверенная стенограмма.** Имена, говорящие и сюжетные события не подтверждены по звуку. Совпадение моделей не доказывает правильности.
Выполнена только автоматическая проверка полноты файлов и согласованности форматов. Краткие цитаты в файлах проверки обрезаны для удобства, **полные ответы моделей сохранены отдельно**.

**Аудио:** остаётся на Google Drive. В репозиторий MP3 не загружены.

> **Сверка спорных мест R1:** для частей `part_00`–`part_13` подготовлены отдельные рабочие исправленные версии, открываемые по ссылке в третьем столбце. Они основаны на неизменённых машинных оригиналах и исправлениях по присланным сборникам `S17_R1_spornye_01`–`08`. Это **точечная сверка**, не стопроцентная слуховая проверка всей речи. Для `R1 part_14` и всех `R2` таких исправлений ещё нет.


## Полная рабочая стенограмма Gemini — 09.12.2026

- [Рабочая стенограмма С17](S17_Gemini_working.md) — 8 последовательных частей, 3:36:34, сопоставление с обеими моделями по всем 38 исходным MP3, восемь согласованных поправок. Не является полностью выверенной на слух стенограммой.
- [Неизменённый объединённый текст Gemini](S17_Gemini_assembled_raw.md) — сохранён до согласованной правки.
- [Протокол проверки и статус поправок](S17_review.md) — метод, источники, первоначальная очередь и решения 09.12.2026.

**Проверено частей:** 38 (R1: 15; R2: 23).

| Часть | Время от начала записи | Сверенная рабочая версия | GigaAM — оригинал | Whisper — оригинал | Расхождения |
|---|---|---|---|---|---|
| S17_R1_part_00 | 00:00:00 | [сверенная версия](<../../Сессия 17 — исправленные стенограммы R1/S17_R1_part_00 — исправленная рабочая версия.md>) | [MD](<gigaam/S17_R1_part_00 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R1_part_00.whisper-turbo.txt>) | [6 / 12](<review/S17_R1_part_00.review.md>) |
| S17_R1_part_01 | 00:05:50 | [сверенная версия](<../../Сессия 17 — исправленные стенограммы R1/S17_R1_part_01 — исправленная рабочая версия.md>) | [MD](<gigaam/S17_R1_part_01 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R1_part_01.whisper-turbo.txt>) | [4 / 12](<review/S17_R1_part_01.review.md>) |
| S17_R1_part_02 | 00:11:40 | [сверенная версия](<../../Сессия 17 — исправленные стенограммы R1/S17_R1_part_02 — исправленная рабочая версия.md>) | [MD](<gigaam/S17_R1_part_02 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R1_part_02.whisper-turbo.txt>) | [8 / 12](<review/S17_R1_part_02.review.md>) |
| S17_R1_part_03 | 00:17:30 | [сверенная версия](<../../Сессия 17 — исправленные стенограммы R1/S17_R1_part_03 — исправленная рабочая версия.md>) | [MD](<gigaam/S17_R1_part_03 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R1_part_03.whisper-turbo.txt>) | [6 / 12](<review/S17_R1_part_03.review.md>) |
| S17_R1_part_04 | 00:23:20 | [сверенная версия](<../../Сессия 17 — исправленные стенограммы R1/S17_R1_part_04 — исправленная рабочая версия.md>) | [MD](<gigaam/S17_R1_part_04 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R1_part_04.whisper-turbo.txt>) | [8 / 12](<review/S17_R1_part_04.review.md>) |
| S17_R1_part_05 | 00:29:10 | [сверенная версия](<../../Сессия 17 — исправленные стенограммы R1/S17_R1_part_05 — исправленная рабочая версия.md>) | [MD](<gigaam/S17_R1_part_05 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R1_part_05.whisper-turbo.txt>) | [7 / 12](<review/S17_R1_part_05.review.md>) |
| S17_R1_part_06 | 00:35:00 | [сверенная версия](<../../Сессия 17 — исправленные стенограммы R1/S17_R1_part_06 — исправленная рабочая версия.md>) | [MD](<gigaam/S17_R1_part_06 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R1_part_06.whisper-turbo.txt>) | [8 / 12](<review/S17_R1_part_06.review.md>) |
| S17_R1_part_07 | 00:40:50 | [сверенная версия](<../../Сессия 17 — исправленные стенограммы R1/S17_R1_part_07 — исправленная рабочая версия.md>) | [MD](<gigaam/S17_R1_part_07 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R1_part_07.whisper-turbo.txt>) | [1 / 12](<review/S17_R1_part_07.review.md>) |
| S17_R1_part_08 | 00:46:40 | [сверенная версия](<../../Сессия 17 — исправленные стенограммы R1/S17_R1_part_08 — исправленная рабочая версия.md>) | [MD](<gigaam/S17_R1_part_08 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R1_part_08.whisper-turbo.txt>) | [8 / 12](<review/S17_R1_part_08.review.md>) |
| S17_R1_part_09 | 00:52:30 | [сверенная версия](<../../Сессия 17 — исправленные стенограммы R1/S17_R1_part_09 — исправленная рабочая версия.md>) | [MD](<gigaam/S17_R1_part_09 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R1_part_09.whisper-turbo.txt>) | [5 / 12](<review/S17_R1_part_09.review.md>) |
| S17_R1_part_10 | 00:58:20 | [сверенная версия](<../../Сессия 17 — исправленные стенограммы R1/S17_R1_part_10 — исправленная рабочая версия.md>) | [MD](<gigaam/S17_R1_part_10 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R1_part_10.whisper-turbo.txt>) | [1 / 12](<review/S17_R1_part_10.review.md>) |
| S17_R1_part_11 | 01:04:10 | [сверенная версия](<../../Сессия 17 — исправленные стенограммы R1/S17_R1_part_11 — исправленная рабочая версия.md>) | [MD](<gigaam/S17_R1_part_11 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R1_part_11.whisper-turbo.txt>) | [7 / 12](<review/S17_R1_part_11.review.md>) |
| S17_R1_part_12 | 01:10:00 | [сверенная версия](<../../Сессия 17 — исправленные стенограммы R1/S17_R1_part_12 — исправленная рабочая версия.md>) | [MD](<gigaam/S17_R1_part_12 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R1_part_12.whisper-turbo.txt>) | [4 / 12](<review/S17_R1_part_12.review.md>) |
| S17_R1_part_13 | 01:15:50 | [сверенная версия](<../../Сессия 17 — исправленные стенограммы R1/S17_R1_part_13 — исправленная рабочая версия.md>) | [MD](<gigaam/S17_R1_part_13 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R1_part_13.whisper-turbo.txt>) | [6 / 12](<review/S17_R1_part_13.review.md>) |
| S17_R1_part_14 | 01:21:40 | — | [MD](<gigaam/S17_R1_part_14 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R1_part_14.whisper-turbo.txt>) | [0 / 7](<review/S17_R1_part_14.review.md>) |
| S17_R2_part_00 | 00:00:00 | — | [MD](<gigaam/S17_R2_part_00 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R2_part_00.whisper-turbo.txt>) | [6 / 12](<review/S17_R2_part_00.review.md>) |
| S17_R2_part_01 | 00:05:50 | — | [MD](<gigaam/S17_R2_part_01 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R2_part_01.whisper-turbo.txt>) | [5 / 12](<review/S17_R2_part_01.review.md>) |
| S17_R2_part_02 | 00:11:40 | — | [MD](<gigaam/S17_R2_part_02 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R2_part_02.whisper-turbo.txt>) | [9 / 12](<review/S17_R2_part_02.review.md>) |
| S17_R2_part_03 | 00:17:30 | — | [MD](<gigaam/S17_R2_part_03 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R2_part_03.whisper-turbo.txt>) | [3 / 12](<review/S17_R2_part_03.review.md>) |
| S17_R2_part_04 | 00:23:20 | — | [MD](<gigaam/S17_R2_part_04 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R2_part_04.whisper-turbo.txt>) | [7 / 12](<review/S17_R2_part_04.review.md>) |
| S17_R2_part_05 | 00:29:10 | — | [MD](<gigaam/S17_R2_part_05 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R2_part_05.whisper-turbo.txt>) | [6 / 12](<review/S17_R2_part_05.review.md>) |
| S17_R2_part_06 | 00:35:00 | — | [MD](<gigaam/S17_R2_part_06 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R2_part_06.whisper-turbo.txt>) | [8 / 12](<review/S17_R2_part_06.review.md>) |
| S17_R2_part_07 | 00:40:50 | — | [MD](<gigaam/S17_R2_part_07 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R2_part_07.whisper-turbo.txt>) | [6 / 12](<review/S17_R2_part_07.review.md>) |
| S17_R2_part_08 | 00:46:40 | — | [MD](<gigaam/S17_R2_part_08 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R2_part_08.whisper-turbo.txt>) | [6 / 12](<review/S17_R2_part_08.review.md>) |
| S17_R2_part_09 | 00:52:30 | — | [MD](<gigaam/S17_R2_part_09 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R2_part_09.whisper-turbo.txt>) | [6 / 12](<review/S17_R2_part_09.review.md>) |
| S17_R2_part_10 | 00:58:20 | — | [MD](<gigaam/S17_R2_part_10 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R2_part_10.whisper-turbo.txt>) | [9 / 12](<review/S17_R2_part_10.review.md>) |
| S17_R2_part_11 | 01:04:10 | — | [MD](<gigaam/S17_R2_part_11 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R2_part_11.whisper-turbo.txt>) | [10 / 12](<review/S17_R2_part_11.review.md>) |
| S17_R2_part_12 | 01:10:00 | — | [MD](<gigaam/S17_R2_part_12 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R2_part_12.whisper-turbo.txt>) | [5 / 12](<review/S17_R2_part_12.review.md>) |
| S17_R2_part_13 | 01:15:50 | — | [MD](<gigaam/S17_R2_part_13 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R2_part_13.whisper-turbo.txt>) | [5 / 12](<review/S17_R2_part_13.review.md>) |
| S17_R2_part_14 | 01:21:40 | — | [MD](<gigaam/S17_R2_part_14 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R2_part_14.whisper-turbo.txt>) | [5 / 12](<review/S17_R2_part_14.review.md>) |
| S17_R2_part_15 | 01:27:30 | — | [MD](<gigaam/S17_R2_part_15 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R2_part_15.whisper-turbo.txt>) | [6 / 12](<review/S17_R2_part_15.review.md>) |
| S17_R2_part_16 | 01:33:20 | — | [MD](<gigaam/S17_R2_part_16 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R2_part_16.whisper-turbo.txt>) | [7 / 12](<review/S17_R2_part_16.review.md>) |
| S17_R2_part_17 | 01:39:10 | — | [MD](<gigaam/S17_R2_part_17 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R2_part_17.whisper-turbo.txt>) | [6 / 12](<review/S17_R2_part_17.review.md>) |
| S17_R2_part_18 | 01:45:00 | — | [MD](<gigaam/S17_R2_part_18 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R2_part_18.whisper-turbo.txt>) | [9 / 12](<review/S17_R2_part_18.review.md>) |
| S17_R2_part_19 | 01:50:50 | — | [MD](<gigaam/S17_R2_part_19 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R2_part_19.whisper-turbo.txt>) | [9 / 12](<review/S17_R2_part_19.review.md>) |
| S17_R2_part_20 | 01:56:40 | — | [MD](<gigaam/S17_R2_part_20 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R2_part_20.whisper-turbo.txt>) | [6 / 12](<review/S17_R2_part_20.review.md>) |
| S17_R2_part_21 | 02:02:30 | — | [MD](<gigaam/S17_R2_part_21 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R2_part_21.whisper-turbo.txt>) | [7 / 12](<review/S17_R2_part_21.review.md>) |
| S17_R2_part_22 | 02:08:20 | — | [MD](<gigaam/S17_R2_part_22 — GigaAM-v4-longform.md>) | [TXT](<whisper/S17_R2_part_22.whisper-turbo.txt>) | [3 / 7](<review/S17_R2_part_22.review.md>) |

## Принципы проверки

- Окна по 30 секунд: тексты обеих моделей сравниваются по словам, отрицаниям, числам и именам. Привязка отдельных слов к секундам приблизительная.
- Высокий или средний приоритет — **место для прослушивания**, а не подтверждённая ошибка.
- Полные оригинальные e2e/raw JSON GigaAM и оригинальные TXT/JSON Whisper хранятся без сокращений или языковой редакции.
- Ни один текст не помечен как прошедший ручную проверку.
