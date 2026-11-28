# «Влезет?» — 3D-калькулятор упаковки для селлеров

Селлер пишет «500 кружек, упаковка 10×10×12 см, 400 г», а приложение показывает в 3D, сколько штук влезет в короб и сколько коробов на паллету, считает логистику по литрам и советует, как поменять упаковку, чтобы платить меньше.

Платформа — Lé.codes. Хакатон, 48 часов, команда 3 человека.

## Ветки

| Ветка | Зона |
| --- | --- |
| `core-ai` | ядро расчёта, ИИ-модуль, 3D, склейка |
| `ui` | экраны (UI/UX) |
| `backend` | API, ключ LLM, история |

`src/core/types.ts` — общий контракт. Меняем только отдельным PR по согласованию.

## Что уже есть (ветка `core-ai`)

```
src/core/
  types.ts       общие типы: Product, Container, CalcInput, CalcResult, Placement…
  calculate.ts   calculate(input) → CalcResult: укладка, паллета, литраж, деньги, советы
  pack.ts        укладка одинаковых коробок сеткой + позиции x, y, z для 3D
  tariff.ts      литраж и логистика (упрощённая модель, одна функция)
  presets.ts     короба, паллета, тариф по умолчанию — ПРИМЕРНЫЕ значения
src/ai/
  parseProduct.ts   фраза → ProductDraft: кеш демо → LLM → локальный разбор
  explainAdvice.ts  текст совета от LLM с проверкой, что все числа из расчёта
  localParse.ts     разбор регулярками без сети (fallback)
  prompts.ts        промпты
  llm.ts            LlmCall + клиент для OpenAI-совместимого API (для бэка)
mocks/sample.json   готовый вход и результат — для UI и 3D до склейки
eval/               30 фраз для оценки разбора
tests/              32 теста, ядро сверено с ручным расчётом
```

## Как подключать

**UI и 3D:**

```ts
import { calculate, BOX_PRESETS, DEFAULT_PALLET, DEFAULT_TARIFF } from './src/core/index.ts';

const result = calculate({ product, box: BOX_PRESETS[0], boxPresets: BOX_PRESETS,
  pallet: DEFAULT_PALLET, tariff: DEFAULT_TARIFF, shrinkAllowance: 1 });

result.inBox.placements    // товар в коробе: { x, y, z, size, order, layer }, см от угла короба
result.onPallet.placements // короба на первой паллете
result.advice              // до 3 советов с экономией в ₽
```

Оси: `x` — длина, `y` — ширина, `z` — вверх. Позиция — ближний левый нижний угол объекта. Анимация идёт по `order`; если штук больше 200, анимируем целыми слоями по `layer`.

**Бэк** — эндпоинт `/api/parse`:

```ts
import { parseProduct, createOpenAICompatibleLlm } from './src/ai/index.ts';

const llm = createOpenAICompatibleLlm({
  baseUrl: process.env.LLM_BASE_URL!, apiKey: process.env.LLM_API_KEY!, model: process.env.LLM_MODEL!,
});
const outcome = await parseProduct(text, { llm }); // таймаут 8 с, 1 повтор, потом локальный разбор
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

- Работа кода внутри рантайма Lé.codes: импорты с расширением `.ts`, `fetch`, `AbortController`.
- Размеры коробов, паллеты и ставки за литр в `presets.ts` не сверены с текущими правилами WB и Ozon.
- Качество разбора моделью: нужен прогон `npm run eval` с ключом.
