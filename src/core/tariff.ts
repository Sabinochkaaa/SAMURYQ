import type { Currency, Dims, Tariff } from './types';
import { round, volume } from './pack';

/** Литраж единицы товара по внешним размерам упаковки в см. */
export function liters(d: Dims): number {
  return round(volume(d) / 1000, 3);
}

/**
 * Логистика за одну единицу по литрам. Упрощённая модель: первый литр + каждый следующий,
 * литраж округляется вверх до целого.
 * Правила маркетплейсов меняются — при необходимости меняем только эти функции.
 */
export function logisticsPerUnit(unitLiters: number, t: Tariff): number {
  const billable = Math.max(1, Math.ceil(unitLiters - 1e-9));
  return round(t.firstLiter + t.extraLiter * (billable - 1), 2);
}

/** Оплачиваемый вес: больший из фактического и объёмного, вверх до 0,5 кг. */
export function billableKg(d: Dims, weight: number, divisor = 5000): number {
  const kg = Math.max(weight, volume(d) / divisor);
  return Math.max(0.5, Math.ceil(kg * 2 - 1e-9) / 2);
}

/** Логистика за единицу в режиме тарифа: по литрам или по объёмному весу. */
export function unitLogistics(d: Dims, weight: number, t: Tariff): number {
  if (t.mode === 'volumetric') {
    return round((t.perKg ?? 0) * billableKg(d, weight, t.volumetricDivisor ?? 5000), 2);
  }
  return logisticsPerUnit(liters(d), t);
}

const SYMBOLS: Record<Currency, string> = { RUB: '₽', KZT: '₸', USD: '$' };

export function currencySymbol(c: Currency | undefined): string {
  return SYMBOLS[c ?? 'RUB'];
}
