import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculate,
  packIdentical,
  orientations,
  liters,
  logisticsPerUnit,
  fmt,
  type CalcInput,
  type Container,
  type Product,
} from '../src/core/index.ts';

// Ручной расчёт к каждому набору — в комментарии рядом.

const BOX: Container = {
  id: 'test_box',
  name: 'Тестовый короб',
  inner: { l: 60, w: 40, h: 40 },
  outer: { l: 60, w: 40, h: 40 },
  maxWeight: 25,
};

const product = (over: Partial<Product> = {}): Product => ({
  name: 'Тест',
  dims: { l: 10, w: 10, h: 10 },
  weight: 0.1,
  quantity: 100,
  fragile: false,
  canLieOnSide: true,
  estimated: [],
  ...over,
});

const input = (over: Partial<CalcInput> = {}): CalcInput => ({
  product: product(),
  box: BOX,
  boxPresets: [],
  pallet: { base: { l: 120, w: 80, h: 15 }, maxHeight: 175, maxWeight: 500 },
  tariff: { firstLiter: 50, extraLiter: 10, perBox: 0 },
  shrinkAllowance: 0,
  ...over,
});

const opts = { upright: false, unitWeight: 0, maxWeight: Infinity };

test('набор 1: куб 10 см в короб 60×40×40 — 6×4×4 = 96', () => {
  const r = packIdentical({ l: 10, w: 10, h: 10 }, BOX.inner, opts);
  assert.equal(r.count, 96);
  assert.deepEqual(r.grid, { nx: 6, ny: 4, nz: 4 });
  assert.equal(r.fillPercent, 100);
  assert.equal(r.placements.length, 96);
});

test('набор 2: лимит веса — 0,4 кг × 96 > 25 кг, влезает 62', () => {
  const r = packIdentical({ l: 10, w: 10, h: 10 }, BOX.inner, { upright: false, unitWeight: 0.4, maxWeight: 25 });
  assert.equal(r.count, 62); // floor(25 / 0.4) = 62
  assert.equal(r.limitedBy, 'weight');
  assert.equal(r.placements.length, 62);
});

test('набор 3: 10×10×30 — лёжа 2×4×4 = 32, стоя только 6×4×1 = 24', () => {
  const lying = packIdentical({ l: 10, w: 10, h: 30 }, BOX.inner, opts);
  const upright = packIdentical({ l: 10, w: 10, h: 30 }, BOX.inner, { ...opts, upright: true });
  assert.equal(lying.count, 32);
  assert.equal(upright.count, 24);
  assert.equal(upright.orientation?.h, 30);
});

test('набор 4: 20×15×10 — лучшая ориентация 15×20×10 даёт 4×2×4 = 32', () => {
  const r = packIdentical({ l: 20, w: 15, h: 10 }, BOX.inner, opts);
  assert.equal(r.count, 32);
});

test('набор 5: товар больше короба — 0 и предупреждение', () => {
  const r = calculate(input({ product: product({ dims: { l: 70, w: 50, h: 50 } }) }));
  assert.equal(r.inBox.count, 0);
  assert.equal(r.boxesTotal, 0);
  assert.equal(r.warnings[0]?.code, 'item_too_big_for_box');
});

test('набор 6: короба на паллете 120×80, высота 175 − 15 = 160 → 2×2×4 = 16', () => {
  const r = calculate(input());
  assert.equal(r.onPallet.count, 16);
  assert.equal(r.onPallet.orientation?.h, 40); // короб не кантуем
});

test('набор 7: поставка 500 шт по 62 в коробе → 9 коробов, в последнем 4, 1 паллета', () => {
  const r = calculate(input({ product: product({ weight: 0.4, quantity: 500 }) }));
  assert.equal(r.inBox.count, 62);
  assert.equal(r.boxesTotal, 9); // ceil(500 / 62)
  assert.equal(r.lastBoxCount, 4); // 500 − 8 × 62
  assert.equal(r.palletsTotal, 1);
  assert.equal(r.onPallet.placements.length, 9); // в 3D только реальные короба
});

test('набор 8: литраж и логистика — 1,2 л считается как 2 л', () => {
  assert.equal(liters({ l: 10, w: 10, h: 12 }), 1.2);
  assert.equal(logisticsPerUnit(1.2, { firstLiter: 50, extraLiter: 10, perBox: 0 }), 60);
  assert.equal(logisticsPerUnit(1, { firstLiter: 50, extraLiter: 10, perBox: 0 }), 50);
  assert.equal(logisticsPerUnit(0.3, { firstLiter: 50, extraLiter: 10, perBox: 0 }), 50);
});

test('набор 9: совет ужать 10×10×12 до 1 л экономит 10 ₽ со штуки', () => {
  const r = calculate(
    input({ product: product({ dims: { l: 10, w: 10, h: 12 }, quantity: 100 }), shrinkAllowance: 2 }),
  );
  assert.equal(r.logisticsPerUnit, 60);
  assert.ok(r.advice.length > 0);
  const best = r.advice[0];
  assert.ok(liters(best.newDims) <= 1);
  assert.equal(best.savingPerUnit, 10);
  assert.equal(best.savingTotal, 1000);
  assert.match(best.text, /Экономия 1000 ₽/);
});

test('набор 10: доставка коробов — совет поменять короб, если выходит дешевле', () => {
  const small: Container = { ...BOX, id: 'small', name: 'Маленький', inner: { l: 30, w: 20, h: 20 }, outer: { l: 30, w: 20, h: 20 } };
  // В маленький короб: 3×2×2 = 12 шт → 100 шт = 9 коробов × 100 ₽.
  // В большой: 96 шт → 2 короба × 100 ₽. Совет — большой короб.
  const r = calculate(input({ box: small, boxPresets: [BOX], tariff: { firstLiter: 50, extraLiter: 10, perBox: 100 } }));
  assert.equal(r.boxesTotal, 9);
  assert.equal(r.boxDeliveryTotal, 900);
  const best = r.advice[0];
  assert.equal(best.boxId, 'test_box');
  assert.equal(best.savingTotal, 700);
});

test('советов нет, если упаковка уже оптимальна', () => {
  const r = calculate(input({ shrinkAllowance: 1 }));
  assert.deepEqual(r.advice, []);
});

test('если товар не влез — советуем короб, куда он влезает', () => {
  const big: Container = { ...BOX, id: 'big', name: 'Большой', inner: { l: 80, w: 60, h: 60 }, outer: { l: 80, w: 60, h: 60 } };
  const r = calculate(input({ product: product({ dims: { l: 70, w: 50, h: 50 } }), boxPresets: [big] }));
  assert.equal(r.advice[0]?.boxId, 'big');
  assert.match(r.advice[0].text, /Возьми «Большой»/);
});

test('позиции: снизу вверх, без пересечений, внутри контейнера', () => {
  const r = packIdentical({ l: 20, w: 15, h: 10 }, BOX.inner, opts);
  const p = r.placements;
  for (let i = 1; i < p.length; i++) assert.ok(p[i].layer >= p[i - 1].layer);
  for (const a of p) {
    assert.ok(a.x + a.size.l <= BOX.inner.l + 1e-9);
    assert.ok(a.y + a.size.w <= BOX.inner.w + 1e-9);
    assert.ok(a.z + a.size.h <= BOX.inner.h + 1e-9);
  }
  const keys = new Set(p.map((a) => `${a.x}|${a.y}|${a.z}`));
  assert.equal(keys.size, p.length);
});

test('ориентации: куб даёт одну, стоя — не больше двух', () => {
  assert.equal(orientations({ l: 5, w: 5, h: 5 }, false).length, 1);
  assert.equal(orientations({ l: 1, w: 2, h: 3 }, false).length, 6);
  assert.equal(orientations({ l: 1, w: 2, h: 3 }, true).length, 2);
});

test('плохой вход — понятная ошибка', () => {
  assert.throws(() => calculate(input({ product: product({ quantity: 0 }) })), /quantity/);
  assert.throws(() => calculate(input({ product: product({ dims: { l: 0, w: 1, h: 1 } }) })), /dims/);
});

test('fmt: русский формат чисел', () => {
  assert.equal(fmt(7450), '7450');
  assert.equal(fmt(31800), '31 800');
  assert.equal(fmt(14.9), '14,9');
  assert.equal(fmt(0.993, 3), '0,993');
});
