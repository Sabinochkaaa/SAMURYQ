import type { ProductDraft } from '../core/types.ts';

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

const ENTRIES: Array<[string, ProductDraft]> = [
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

export const DEMO_PHRASES: string[] = ENTRIES.map(([k]) => k);

export function lookupDemo(text: string): ProductDraft | null {
  const hit = CACHE.get(normalizePhrase(text));
  return hit ? structuredCloneDraft(hit) : null;
}

function structuredCloneDraft(d: ProductDraft): ProductDraft {
  return { ...d, dims: d.dims ? { ...d.dims } : null, estimated: [...d.estimated] };
}
