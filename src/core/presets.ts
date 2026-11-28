import type { Container, Pallet, Tariff } from './types.ts';

// ВНИМАНИЕ: значения по умолчанию примерные, не сверены с текущими правилами WB/Ozon.
// В UI все они должны быть полями с правкой и подписью «пример».

export const BOX_PRESETS: Container[] = [
  {
    id: 'box_60x40x40',
    name: 'Короб 60×40×40',
    outer: { l: 60, w: 40, h: 40 },
    inner: { l: 59, w: 39, h: 38 },
    maxWeight: 25,
  },
  {
    id: 'box_40x30x30',
    name: 'Короб 40×30×30',
    outer: { l: 40, w: 30, h: 30 },
    inner: { l: 39, w: 29, h: 28 },
    maxWeight: 20,
  },
  {
    id: 'box_30x20x20',
    name: 'Короб 30×20×20',
    outer: { l: 30, w: 20, h: 20 },
    inner: { l: 29, w: 19, h: 18 },
    maxWeight: 15,
  },
];

export const DEFAULT_PALLET: Pallet = {
  base: { l: 120, w: 80, h: 15 },
  maxHeight: 180,
  maxWeight: 500,
};

export const DEFAULT_TARIFF: Tariff = {
  firstLiter: 46,
  extraLiter: 14,
  perBox: 0,
};

export const DEFAULT_SHRINK_ALLOWANCE = 1;
