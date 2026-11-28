import type { ProductDraft } from '../core/types';

// Заранее разобранные демо-фразы: на сцене ответ мгновенный и не зависит от сети.
// Значения размеров и веса для шампуня — оценка (estimated), как её дала бы модель.

export function normalizePhrase(text: string): string {
  return text
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[×x*]/g, 'х')
    .replace(/[.,;!?]+\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Первые три — чипы-примеры на экране ввода (в этом порядке).
const CHIPS: Array<[string, ProductDraft]> = [
  [
    '500 кружек, 10×10×12 см, 400 г',
    {
      name: 'Кружка керамическая',
      dims: { l: 10, w: 10, h: 12 },
      weight: 0.4,
      quantity: 500,
      fragile: true,
      canLieOnSide: false,
      estimated: [],
    },
  ],
  [
    '200 футболок в пакетах 30×25×3 см',
    {
      name: 'Футболка в пакете',
      dims: { l: 30, w: 25, h: 3 },
      weight: 0.2,
      quantity: 200,
      fragile: false,
      canLieOnSide: true,
      estimated: ['weight'],
    },
  ],
  [
    '1000 mugs 4×4×5 in, 14 oz',
    {
      name: 'Mug',
      dims: { l: 10.16, w: 10.16, h: 12.7 },
      weight: 0.397,
      quantity: 1000,
      fragile: true,
      canLieOnSide: false,
      estimated: [],
    },
  ],
];

const ENTRIES: Array<[string, ProductDraft]> = [
  ...CHIPS,
  [
    '500 кружек, упаковка 10×10×12 см, 400 г',
    {
      name: 'Кружка керамическая',
      dims: { l: 10, w: 10, h: 12 },
      weight: 0.4,
      quantity: 500,
      fragile: true,
      canLieOnSide: false,
      estimated: [],
    },
  ],
  [
    'футболки 1000 шт в пакетах 30х25х2, вес 200 гр',
    {
      name: 'Футболка',
      dims: { l: 30, w: 25, h: 2 },
      weight: 0.2,
      quantity: 1000,
      fragile: false,
      canLieOnSide: true,
      estimated: [],
    },
  ],
  [
    '300 флаконов шампуня 250 мл',
    {
      name: 'Шампунь 250 мл',
      dims: { l: 6, w: 4, h: 18 },
      weight: 0.29,
      quantity: 300,
      fragile: false,
      canLieOnSide: false,
      estimated: ['dims', 'weight'],
    },
  ],
];

const CACHE = new Map(ENTRIES.map(([k, v]) => [normalizePhrase(k), v]));

export const DEMO_PHRASES: string[] = CHIPS.map(([k]) => k);

export function lookupDemo(text: string): ProductDraft | null {
  const hit = CACHE.get(normalizePhrase(text));
  return hit ? structuredCloneDraft(hit) : null;
}

function structuredCloneDraft(d: ProductDraft): ProductDraft {
  return { ...d, dims: d.dims ? { ...d.dims } : null, estimated: [...d.estimated] };
}
