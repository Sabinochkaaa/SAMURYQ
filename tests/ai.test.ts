import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseProduct,
  explainAdvice,
  localParse,
  checkDraft,
  draftToProduct,
  type LlmCall,
} from '../src/ai/index';
import { extractFirstJsonObject } from '../src/ai/json';
import { ungroundedNumbers } from '../src/ai/validate';
import { calculate, BOX_PRESETS, DEFAULT_PALLET, DEFAULT_TARIFF, type Product } from '../src/core/index';

const reply = (...answers: string[]): LlmCall & { calls: number } => {
  const fn = Object.assign(
    async () => {
      const a = answers[Math.min(fn.calls, answers.length - 1)];
      fn.calls++;
      return a;
    },
    { calls: 0 },
  );
  return fn;
};

// ---------- локальный разбор ----------

test('localParse: размеры, вес в граммах, количество', () => {
  const d = localParse('500 кружек, упаковка 10×10×12 см, 400 г');
  assert.deepEqual(d.dims, { l: 10, w: 10, h: 12 });
  assert.equal(d.weight, 0.4);
  assert.equal(d.quantity, 500);
  assert.equal(d.fragile, false); // слово «кружка» само по себе не говорит о хрупкости
});

test('localParse: кириллическая х, «шт», «гр», миллиметры', () => {
  const a = localParse('футболки 1000 шт в пакетах 30х25х2, вес 200 гр');
  assert.deepEqual(a.dims, { l: 30, w: 25, h: 2 });
  assert.equal(a.weight, 0.2);
  assert.equal(a.quantity, 1000);

  const b = localParse('коробка 120х80х45 мм, повербанк, 0,3 кг');
  assert.deepEqual(b.dims, { l: 12, w: 8, h: 4.5 });
  assert.equal(b.weight, 0.3);
  assert.equal(b.quantity, null);
});

test('localParse: «на», разделитель тысяч, хрупкость', () => {
  const d = localParse('Ваза стеклянная 15 на 15 на 30, 1,2 кг, 1 200 шт');
  assert.deepEqual(d.dims, { l: 15, w: 15, h: 30 });
  assert.equal(d.weight, 1.2);
  assert.equal(d.quantity, 1200);
  assert.equal(d.fragile, true);
  assert.equal(d.canLieOnSide, false);
  assert.equal(d.name, 'Ваза стеклянная');
});

test('localParse: длина/ширина/высота словами', () => {
  const d = localParse('длина 40 см, ширина 30 см, высота 5 см; 2 кг; 50 шт');
  assert.deepEqual(d.dims, { l: 40, w: 30, h: 5 });
  assert.equal(d.weight, 2);
  assert.equal(d.quantity, 50);
});

// ---------- разбор JSON и валидатор ----------

test('extractFirstJsonObject: markdown-обёртка и текст вокруг', () => {
  assert.deepEqual(extractFirstJsonObject('Вот: ```json\n{"a": "}", "b": 1}\n``` готово'), { a: '}', b: 1 });
  assert.equal(extractFirstJsonObject('без json'), undefined);
});

test('checkDraft: границы и not_a_product', () => {
  assert.deepEqual(checkDraft({ error: 'not_a_product' }), { ok: false, notAProduct: true });
  assert.deepEqual(checkDraft({ isProduct: false, name: '', dims: null }), { ok: false, notAProduct: true });
  assert.equal(checkDraft({ name: 'x', dims: { l: 1000, w: 1, h: 1 } }).ok, false);
  const ok = checkDraft({ name: 'x', dims: null, weight: null, quantity: 5, fragile: true, canLieOnSide: true, estimated: ['dims'] });
  assert.ok(ok.ok);
  if (ok.ok) {
    assert.equal(ok.draft.canLieOnSide, false); // хрупкое не кладём боком
    assert.deepEqual(ok.draft.estimated, []); // оценка без значения выбрасывается
    assert.equal(draftToProduct(ok.draft), null);
  }
});

// ---------- parseProduct ----------

test('parseProduct: демо-фраза из кеша, модель не вызывается', async () => {
  const llm = reply('{}');
  const r = await parseProduct('500 кружек, упаковка 10x10x12 см, 400 г.', { llm });
  assert.equal(r.ok && r.source, 'cache');
  assert.equal(llm.calls, 0);
});

test('parseProduct: ответ модели + явные числа из текста важнее', async () => {
  const llm = reply(
    'Конечно! {"name": "Свеча", "dims": {"l": 80, "w": 80, "h": 100}, "weight": 0.35, "quantity": 200, "fragile": false, "canLieOnSide": true, "estimated": []}',
  );
  const r = await parseProduct('200 свечей в банке 8х8х10 см', { llm, useCache: false });
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.source, 'llm');
    assert.deepEqual(r.draft.dims, { l: 8, w: 8, h: 10 }); // модель ошиблась в единицах — поправили
    assert.equal(r.draft.weight, 0.35);
    assert.deepEqual(r.missing, []);
  }
});

test('parseProduct: невалидный ответ → 1 повтор → локальный разбор', async () => {
  const llm = reply('не json', '{"dims": {"l": -1, "w": 1, "h": 1}}');
  const r = await parseProduct('300 шт 20х10х5, 150 г', { llm, useCache: false });
  assert.equal(llm.calls, 2);
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.source, 'local');
    assert.equal(r.draft.quantity, 300);
    assert.equal(r.notes.length, 2);
  }
});

test('parseProduct: таймаут → без повтора, локальный разбор', async () => {
  let calls = 0;
  const slow: LlmCall = ({ signal }) =>
    new Promise((_, reject) => {
      calls++;
      signal.addEventListener('abort', () => reject(new Error('aborted')));
    });
  const r = await parseProduct('300 шт 20х10х5, 150 г', { llm: slow, timeoutMs: 30, useCache: false });
  assert.equal(calls, 1);
  assert.ok(r.ok && r.source === 'local');
});

test('parseProduct: не товар', async () => {
  const r1 = await parseProduct('привет, как дела?', { llm: reply('{"error": "not_a_product"}'), useCache: false });
  assert.deepEqual([r1.ok, !r1.ok && r1.error], [false, 'not_a_product']);
  const r2 = await parseProduct('привет', { useCache: false });
  assert.equal(r2.ok, false);
  const r3 = await parseProduct('   ');
  assert.equal(!r3.ok && r3.error, 'empty');
});

test('parseProduct: оценка модели помечается и недостающее видно', async () => {
  const llm = reply(
    '{"name": "Подушка", "dims": {"l": 50, "w": 70, "h": 15}, "weight": 0.8, "quantity": null, "fragile": false, "canLieOnSide": true, "estimated": ["dims", "weight"]}',
  );
  const r = await parseProduct('подушки в вакуумной упаковке', { llm, useCache: false });
  assert.ok(r.ok);
  if (r.ok) {
    assert.deepEqual(r.draft.estimated, ['dims', 'weight']);
    assert.deepEqual(r.missing, ['quantity']);
  }
});

// ---------- explainAdvice ----------

const mug: Product = {
  name: 'Кружка',
  dims: { l: 10, w: 10, h: 12 },
  weight: 0.4,
  quantity: 500,
  fragile: true,
  canLieOnSide: false,
  estimated: [],
};
const base = calculate({
  product: mug,
  box: BOX_PRESETS[0],
  boxPresets: BOX_PRESETS,
  pallet: DEFAULT_PALLET,
  tariff: DEFAULT_TARIFF,
  shrinkAllowance: 2,
});

test('explainAdvice: без модели — шаблон из ядра', async () => {
  const r = await explainAdvice(mug, base, BOX_PRESETS[0].name, base.advice[0]);
  assert.equal(r.source, 'template');
  assert.equal(r.text, base.advice[0].text);
});

test('explainAdvice: текст модели с верными числами принимаем', async () => {
  const a = base.advice[0];
  const text = `Уменьши упаковку до ${a.newDims.l}×${a.newDims.w}×${a.newDims.h} см — сэкономишь ${a.savingTotal} ₽ на поставке.`;
  const r = await explainAdvice(mug, base, BOX_PRESETS[0].name, a, { llm: reply(`«${text}»`) });
  assert.equal(r.source, 'llm');
  assert.equal(r.text, text);
});

test('explainAdvice: выдуманное число → шаблон', async () => {
  const r = await explainAdvice(mug, base, BOX_PRESETS[0].name, base.advice[0], {
    llm: reply('Уменьши высоту и сэкономишь 99999 ₽, это 37% дешевле.'),
  });
  assert.equal(r.source, 'template');
  assert.match(r.note ?? '', /ungrounded/);
});

test('ungroundedNumbers: округления и пробел-разделитель тысяч', () => {
  assert.deepEqual(ungroundedNumbers('экономия 7 450 ₽, 14,9 ₽ за штуку, 1 л', [7450, 14.9, 1.0]), []);
  assert.deepEqual(ungroundedNumbers('0,99 л', [0.993]), []);
  assert.deepEqual(ungroundedNumbers('экономия 500 ₽', [450]), [500]);
});
