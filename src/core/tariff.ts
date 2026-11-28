import type { Dims, Tariff } from './types.ts';
import { round, volume } from './pack.ts';

/** Литраж единицы товара по внешним размерам упаковки в см. */
export function liters(d: Dims): number {
  return round(volume(d) / 1000, 3);
}

/**
 * Логистика за одну единицу. Упрощённая модель: первый литр + каждый следующий,
 * литраж округляется вверх до целого.
 * Правила маркетплейсов меняются — при необходимости меняем только эту функцию.
 */
export function logisticsPerUnit(unitLiters: number, t: Tariff): number {
  const billable = Math.max(1, Math.ceil(unitLiters - 1e-9));
  return round(t.firstLiter + t.extraLiter * (billable - 1), 2);
}
