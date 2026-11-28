# «Влезет?» — 3D-калькулятор упаковки для селлеров

Селлер пишет «500 кружек, упаковка 10×10×12 см, 400 г», а приложение показывает в 3D, сколько штук влезет в короб и сколько коробов на паллету, считает логистику по литрам и советует, как поменять упаковку, чтобы платить меньше.

Платформа — Lé.codes. Хакатон, 48 часов, команда 3 человека.

## Ветки

| Ветка | Зона |
| --- | --- |
| `core-ai` | ядро расчёта, ИИ-модуль, 3D, склейка |
| `ui` | экраны (UI/UX) |
| `backend` | серверные функции `*.server.ts`, база данных, история расчётов |

`src/core/types.ts` — общий контракт. Меняем только отдельным PR по согласованию.

## Что уже есть (ветка `core-ai`)

```
src/core/
  types.ts       общие типы: Product, Container, CalcInput, CalcResult, Placement…
  sceneCoords.ts перевод позиций в 3D-сцену Lé.codes (метры, Y вверх, центр объекта)
  calculate.ts   calculate(input) → CalcResult: укладка, паллета, литраж, деньги, советы
  pack.ts        укладка одинаковых коробок сеткой + позиции x, y, z для 3D
  tariff.ts      литраж и логистика (упрощённая модель, одна функция)
  presets.ts     короба, паллета, тариф по умолчанию — ПРИМЕРНЫЕ значения
src/ai/
  parseProduct.ts   фраза → ProductDraft: кеш демо → LLM → локальный разбор
  explainAdvice.ts  текст совета от LLM с проверкой, что все числа из расчёта
  localParse.ts     разбор регулярками без сети (fallback)
  prompts.ts        промпты
  llm.ts            LlmCall + клиент для OpenAI-совместимого API (для eval)
vlezet.server.ts    серверные функции Lé.codes: parse() и adviceText() через встроенный ai
mocks/sample.json   готовый вход и результат — для UI и 3D до склейки
eval/               30 фраз для оценки разбора
tests/              35 тестов, ядро сверено с ручным расчётом
```

## Как это ложится на Lé.codes

Сверено с [документацией API](https://le.codes/ru/docs/api) 28.11.2026. Сборкой `lecodes compile` пока не проверено.

| Что | Где работает | Почему так |
| --- | --- | --- |
| `src/core/*` — расчёт, координаты для 3D | в приложении | чистый TypeScript, без глобалов SDK; работает и без сети |
| `src/ai/localParse.ts` | в приложении | запасной разбор, когда нет сети (`online` = false) |
| `vlezet.server.ts` → `src/ai/*` | на бэкенде проекта (Bun) | встроенный `ai.send<T>`: ключа в коде нет, модель — Data → AI, на Free это Haiku |
| `createOpenAICompatibleLlm` | только для `npm run eval` | внешний API, если нужен другой провайдер |

Правила платформы, которые мы учли:

- импорты — только относительные пути без расширения (`'./pack'`), npm-пакетов в приложении нет;
- нет top-level await в коде приложения;
- в 3D Y смотрит вверх, единица ≈ метр — переводит `placementToScene` / `containerToScene`;
- `Mesh.box({ size, position })` ставит по центру — функции возвращают именно центр и размер;
- много одинаковых коробок — `InstancedMesh` + `setAt(i, { position })`; в Web Lite и headless-тестах он не рисуется;
- лимит серверного вызова 30 с, ожидание модели в него не входит; у нас свой таймаут 8 с.

## Как подключать

**UI и 3D:**

```ts
import { calculate, BOX_PRESETS, DEFAULT_PALLET, DEFAULT_TARIFF } from './src/core/index';

const result = calculate({ product, box: BOX_PRESETS[0], boxPresets: BOX_PRESETS,
  pallet: DEFAULT_PALLET, tariff: DEFAULT_TARIFF, shrinkAllowance: 1 });

result.inBox.placements    // товар в коробе: { x, y, z, size, order, layer }, см от угла короба
result.onPallet.placements // короба на первой паллете
result.advice              // до 3 советов с экономией в ₽
```

Оси: `x` — длина, `y` — ширина, `z` — вверх. Позиция — ближний левый нижний угол объекта. Анимация идёт по `order`; если штук больше 200, анимируем целыми слоями по `layer`.

**3D:**

```ts
import { placementToScene, containerToScene } from './src/core/index'

const crate = containerToScene(input.box.inner)               // { position, size } в метрах
const items = result.inBox.placements.map(p => placementToScene(p, input.box.inner))
// Mesh.box({ size: items[i].size, position: items[i].position, material: … })
// на паллете: placementToScene(p, { l: 120, w: 80, h: 165 }, pallet.base.h)
```

**Серверные функции** уже написаны в [vlezet.server.ts](vlezet.server.ts):

```ts
import { parse, adviceText } from './vlezet.server'
import { localParse } from './src/ai/localParse'
import { summarizeBefore } from './src/ai/explainAdvice'

const outcome = online.value ? await parse(text) : { ok: true, draft: localParse(text), source: 'local' }
const advice = await adviceText(product, summarizeBefore(result), box.name, result.advice[0])
```

`outcome.draft.estimated` — поля, которые модель оценила сама (в UI — жёлтая метка). `outcome.missing` — чего не хватает для расчёта (поле подсветить, расчёт не запускать).

## Команды

Нужен Node.js ≥ 23.6 (запускает TypeScript без сборки).

```bash
npm install
```

```bash
npm test
```

```bash
npm run typecheck
```

```bash
npm run eval
```

```bash
npm run mock
```

`npm run eval` без ключа в `.env` проверяет только локальный разбор: сейчас 25 из 30. Пять оставшихся фраз без размеров («300 флаконов шампуня 250 мл») разбирает только модель. Цель с моделью — не меньше 27 из 30.

## Что не проверено

- Сборка в Lé.codes. Проверить локально, без логина:

  ```bash
  npx lecodes-cli compile --no-minify -o app.js
  ```

  Ждём: компиляция без ошибок. Если ругается на импорт или тип в `vlezet.server.ts` — смотреть сюда в первую очередь.
- Импорт файлов из `src/` в серверном файле (`./src/ai/index`) — в документации явно не описан.
- Размеры коробов, паллеты и ставки за литр в `presets.ts` не сверены с текущими правилами WB и Ozon.
- Качество разбора моделью: нужен прогон `npm run eval` с ключом.
