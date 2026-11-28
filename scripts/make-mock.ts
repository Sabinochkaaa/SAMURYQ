// Генерирует mocks/sample.json — готовый CalcInput + CalcResult для UI и 3D,
// чтобы они работали до склейки с ядром.  node scripts/make-mock.ts

import { writeFileSync } from 'node:fs';
import { calculate, BOX_PRESETS, DEFAULT_PALLET, DEFAULT_TARIFF, type CalcInput } from '../src/core/index.ts';
import { lookupDemo, draftToProduct, DEMO_PHRASES } from '../src/ai/index.ts';

const phrase = DEMO_PHRASES[0];
const product = draftToProduct(lookupDemo(phrase)!)!;

const input: CalcInput = {
  product,
  box: BOX_PRESETS[0],
  boxPresets: BOX_PRESETS,
  pallet: DEFAULT_PALLET,
  tariff: { ...DEFAULT_TARIFF, perBox: 150 },
  shrinkAllowance: 2,
};

const result = calculate(input);
const out = { phrase, input, result };
writeFileSync(new URL('../mocks/sample.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
console.log(
  `mocks/sample.json: ${result.inBox.count} шт/короб, ${result.boxesTotal} коробов, ` +
    `${result.palletsTotal} паллет, советов: ${result.advice.length}`,
);
