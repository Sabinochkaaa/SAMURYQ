import type { Dims, EstimatedField, Product, ProductDraft } from '../core/types';

export const LIMITS = {
  dim: { min: 0.5, max: 200 }, // см
  weight: { min: 0.001, max: 100 }, // кг
  quantity: { min: 1, max: 100_000 },
} as const;

export type MissingField = 'dims' | 'weight' | 'quantity';

export type DraftCheck =
  | { ok: true; draft: ProductDraft }
  | { ok: false; notAProduct: true }
  | { ok: false; notAProduct: false; reason: string };

const inRange = (n: unknown, r: { min: number; max: number }): n is number =>
  typeof n === 'number' && Number.isFinite(n) && n >= r.min && n <= r.max;

/**
 * Проверяет сырой JSON от модели. Недостающее (null) — допустимо,
 * а вот значение вне разумных границ или не того типа — ошибка, повод для повтора/fallback.
 */
export function checkDraft(raw: unknown): DraftCheck {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, notAProduct: false, reason: 'не объект' };
  }
  const o = raw as Record<string, unknown>;
  // Два формата: {"error": "not_a_product"} (OpenAI-совместимый путь) и isProduct: false (ai.send<T> в Lé.codes).
  if (o.error === 'not_a_product' || o.isProduct === false) return { ok: false, notAProduct: true };

  let dims: Dims | null = null;
  if (o.dims !== null && o.dims !== undefined) {
    const d = o.dims as Record<string, unknown>;
    if (!inRange(d.l, LIMITS.dim) || !inRange(d.w, LIMITS.dim) || !inRange(d.h, LIMITS.dim)) {
      return { ok: false, notAProduct: false, reason: 'dims вне границ' };
    }
    dims = { l: d.l, w: d.w, h: d.h };
  }

  let weight: number | null = null;
  if (o.weight !== null && o.weight !== undefined) {
    if (!inRange(o.weight, LIMITS.weight)) return { ok: false, notAProduct: false, reason: 'weight вне границ' };
    weight = o.weight;
  }

  let quantity: number | null = null;
  if (o.quantity !== null && o.quantity !== undefined) {
    if (!inRange(o.quantity, LIMITS.quantity) || !Number.isInteger(o.quantity)) {
      return { ok: false, notAProduct: false, reason: 'quantity вне границ' };
    }
    quantity = o.quantity;
  }

  const estimated = Array.isArray(o.estimated)
    ? (o.estimated.filter((e) => e === 'dims' || e === 'weight') as EstimatedField[])
    : [];
  const fragile = o.fragile === true;

  return {
    ok: true,
    draft: {
      name: typeof o.name === 'string' && o.name.trim() ? o.name.trim().slice(0, 80) : 'Товар',
      dims,
      weight,
      quantity,
      fragile,
      canLieOnSide: fragile ? false : o.canLieOnSide !== false,
      estimated: [...new Set(estimated)].filter((e) => (e === 'dims' ? dims : weight) !== null),
    },
  };
}

export function missingFields(d: ProductDraft): MissingField[] {
  const out: MissingField[] = [];
  if (!d.dims) out.push('dims');
  if (d.weight === null) out.push('weight');
  if (d.quantity === null) out.push('quantity');
  return out;
}

/** Черновик → товар для calculate(). null, если чего-то не хватает. */
export function draftToProduct(d: ProductDraft): Product | null {
  if (!d.dims || d.weight === null || d.quantity === null) return null;
  return {
    name: d.name,
    dims: d.dims,
    weight: d.weight,
    quantity: d.quantity,
    fragile: d.fragile,
    canLieOnSide: d.canLieOnSide,
    estimated: d.estimated,
  };
}

// ---------- проверка, что ИИ не выдумал чисел ----------

const NUMBER_RE = /\d{1,3}(?:[   ]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?/g;

export function extractNumbers(text: string): number[] {
  return (text.match(NUMBER_RE) ?? []).map((s) => Number(s.replace(/[   ]/g, '').replace(',', '.')));
}

/** Собирает все числа из значения: числа, числа внутри строк, рекурсивно. */
export function collectNumbers(value: unknown, out: number[] = []): number[] {
  if (typeof value === 'number' && Number.isFinite(value)) out.push(value);
  else if (typeof value === 'string') out.push(...extractNumbers(value));
  else if (Array.isArray(value)) value.forEach((v) => collectNumbers(v, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => collectNumbers(v, out));
  return out;
}

const r = (x: number, d: number) => Math.round(x * 10 ** d) / 10 ** d;

/** Каждое число в тексте должно совпадать с одним из разрешённых (допускаем округление). */
export function ungroundedNumbers(text: string, allowed: number[]): number[] {
  return extractNumbers(text).filter(
    (x) => !allowed.some((a) => Math.abs(x - a) < 1e-6 || r(a, 0) === x || r(a, 1) === x || r(a, 2) === x),
  );
}
