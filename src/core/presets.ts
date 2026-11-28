import type { Container, Pallet, Tariff, Truck } from './types';

// ВНИМАНИЕ: значения по умолчанию примерные, не сверены с текущими правилами WB/Ozon/Kaspi.
// В UI все они должны быть полями с правкой и подписью «примерные значения».

export const BOX_PRESETS: Container[] = [
  {
    id: 'box_30x20x20',
    name: 'Малый 30×20×20',
    outer: { l: 30, w: 20, h: 20 },
    inner: { l: 29, w: 19, h: 18 },
    maxWeight: 25,
  },
  {
    id: 'box_40x30x30',
    name: 'Средний 40×30×30',
    outer: { l: 40, w: 30, h: 30 },
    inner: { l: 39, w: 29, h: 28 },
    maxWeight: 25,
  },
  {
    id: 'box_60x40x40',
    name: 'Большой 60×40×40',
    outer: { l: 60, w: 40, h: 40 },
    inner: { l: 59, w: 39, h: 38 },
    maxWeight: 25,
  },
];

/** Короб по умолчанию — большой, как у маркетплейсов. */
export const DEFAULT_BOX: Container = BOX_PRESETS[2];

/** Свой короб: стенки ~0,5 см, крышка/дно ~1 см. */
export function customBox(outer: { l: number; w: number; h: number }, maxWeight = 25): Container {
  return {
    id: 'custom',
    name: `Свой ${outer.l}×${outer.w}×${outer.h}`,
    outer: { ...outer },
    inner: { l: Math.max(0.5, outer.l - 1), w: Math.max(0.5, outer.w - 1), h: Math.max(0.5, outer.h - 2) },
    maxWeight,
  };
}

export const PALLET_PRESETS: Pallet[] = [
  { id: 'euro', name: 'Евро 120×80', base: { l: 120, w: 80, h: 15 }, maxHeight: 180, maxWeight: 500, ownWeight: 25 },
  // US 48×40 in = 121,9×101,6 см, высота 5,7 in ≈ 14,5 см
  { id: 'us', name: 'US 48×40 in', base: { l: 121.9, w: 101.6, h: 14.5 }, maxHeight: 180, maxWeight: 500, ownWeight: 22 },
];

export const DEFAULT_PALLET: Pallet = PALLET_PRESETS[0];

export const TRUCK_PRESETS: Truck[] = [
  { id: 'van', name: 'Малый фургон', inner: { l: 300, w: 200, h: 180 }, maxWeight: 1500 },
  { id: 'truck5', name: '5 т', inner: { l: 620, w: 245, h: 240 }, maxWeight: 5000 },
  { id: 'semi', name: 'Фура', inner: { l: 1360, w: 245, h: 270 }, maxWeight: 20000 },
];

export const DEFAULT_TRUCK: Truck = TRUCK_PRESETS[1];

export type RegionId = 'ru' | 'kz' | 'world';

export interface Region {
  id: RegionId;
  name: string;
  tariff: Tariff;
}

export const REGIONS: Region[] = [
  { id: 'ru', name: 'Россия', tariff: { mode: 'liters', currency: 'RUB', firstLiter: 46, extraLiter: 14, perBox: 0 } },
  { id: 'kz', name: 'Казахстан', tariff: { mode: 'liters', currency: 'KZT', firstLiter: 250, extraLiter: 75, perBox: 0 } },
  {
    id: 'world',
    name: 'Мир',
    tariff: { mode: 'volumetric', currency: 'USD', firstLiter: 0, extraLiter: 0, perBox: 0, perKg: 4, volumetricDivisor: 5000 },
  },
];

export const DEFAULT_TARIFF: Tariff = REGIONS[0].tariff;

export const DEFAULT_SHRINK_ALLOWANCE = 1;
