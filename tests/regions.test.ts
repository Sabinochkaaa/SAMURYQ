import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  billableKg,
  calculate,
  unitLogistics,
  REGIONS,
  type CalcInput,
  type Container,
  type Truck,
} from '../src/core/index';
import { localParse } from '../src/ai/localParse';

const BOX: Container = {
  id: 'b',
  name: 'Короб',
  inner: { l: 60, w: 40, h: 40 },
  outer: { l: 60, w: 40, h: 40 },
  maxWeight: 25,
};

const VAN: Truck = { id: 'van', name: 'Фургон', inner: { l: 300, w: 200, h: 180 }, maxWeight: 1500 };

const input = (over: Partial<CalcInput> = {}): CalcInput => ({
  product: {
    name: 'Тест',
    dims: { l: 10, w: 10, h: 10 },
    weight: 0.1,
    quantity: 100,
    fragile: false,
    canLieOnSide: true,
    estimated: [],
  },
  box: BOX,
  boxPresets: [],
  pallet: { base: { l: 120, w: 80, h: 15 }, maxHeight: 175, maxWeight: 500 },
  truck: VAN,
  tariff: { firstLiter: 46, extraLiter: 14, perBox: 0 },
  shrinkAllowance: 0,
  ...over,
});

test('машина: 2 короба → 1 паллета высотой 55 см, 4 паллеты в фургон, 1 машина', () => {
  // 96 шт/короб → 2 короба; на паллете 2×2 короба в слое → 1 слой: 15 + 40 = 55 см.
  // Фургон 300×200: паллета 120×80 → 2×2 = 4 (поворот 80×120 даёт 3×1 = 3).
  const r = calculate(input());
  assert.equal(r.boxesTotal, 2);
  assert.equal(r.palletsTotal, 1);
  assert.equal(r.palletHeight, 55);
  assert.equal(r.inTruck.count, 4);
  assert.equal(r.trucksTotal, 1);
  assert.equal(r.inTruck.placements.length, 1); // рисуем только реальные паллеты
});

test('машина: паллета выше кузова → предупреждение, машин 0', () => {
  const r = calculate(input({ truck: { ...VAN, inner: { l: 300, w: 200, h: 50 } } }));
  assert.equal(r.trucksTotal, 0);
  assert.ok(r.warnings.some((w) => w.code === 'pallet_too_big_for_truck'));
});

test('без машины inTruck пустой', () => {
  const r = calculate(input({ truck: undefined }));
  assert.equal(r.trucksTotal, 0);
  assert.equal(r.inTruck.count, 0);
  assert.equal(r.palletHeight, 55);
});

test('объёмный вес: больший из фактического и объёмного, вверх до 0,5 кг', () => {
  assert.equal(billableKg({ l: 10, w: 10, h: 10 }, 0.1), 0.5); // 1000/5000 = 0,2 → 0,5
  assert.equal(billableKg({ l: 30, w: 20, h: 20 }, 1), 2.5); // 12000/5000 = 2,4 → 2,5
  assert.equal(billableKg({ l: 10, w: 10, h: 10 }, 3.2), 3.5); // фактический больше
  const world = REGIONS.find((x) => x.id === 'world')!.tariff;
  assert.equal(unitLogistics({ l: 30, w: 20, h: 20 }, 1, world), 10); // 2,5 кг × $4
});

test('регион «Мир»: логистика по объёмному весу, советы в долларах', () => {
  const world = REGIONS.find((x) => x.id === 'world')!.tariff;
  const r = calculate(
    input({
      product: { ...input().product, dims: { l: 30, w: 20, h: 17.2 }, weight: 1, quantity: 10 },
      tariff: world,
      shrinkAllowance: 1,
    }),
  );
  // 30×20×17,2 = 10320/5000 = 2,06 → 2,5 кг → $10; ужать высоту на 1 см → 1,94 → 2 кг
  assert.equal(r.logisticsPerUnit, 10);
  assert.ok(r.advice.length > 0);
  assert.match(r.advice[0].text, /\$/);
  assert.doesNotMatch(r.advice[0].text, /₽/);
});

test('Казахстан: валюта ₸ в тексте совета', () => {
  const kz = REGIONS.find((x) => x.id === 'kz')!.tariff;
  const r = calculate(
    input({ product: { ...input().product, dims: { l: 10, w: 10, h: 10.5 } }, tariff: kz, shrinkAllowance: 1 }),
  );
  assert.ok(r.advice.length > 0);
  assert.match(r.advice[0].text, /₸/);
});

test('локальный разбор: дюймы и унции', () => {
  const d = localParse('1000 mugs 4×4×5 in, 14 oz');
  assert.deepEqual(d.dims, { l: 10.16, w: 10.16, h: 12.7 });
  assert.equal(d.weight, 0.397);
  assert.equal(d.quantity, 1000);
  assert.equal(d.fragile, true);
});

test('локальный разбор: фунты и мм', () => {
  const d = localParse('50 ламп 250x250x400 мм, 2 lb');
  assert.deepEqual(d.dims, { l: 25, w: 25, h: 40 });
  assert.equal(d.weight, 0.907);
  assert.equal(d.quantity, 50);
});
