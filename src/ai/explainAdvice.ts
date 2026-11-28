import type { Advice, CalcResult, Product } from '../core/types';
import { callWithTimeout, type LlmCall } from './llm';
import { ADVICE_SYSTEM, adviceUserMessage } from './prompts';
import { collectNumbers, ungroundedNumbers } from './validate';

export interface ExplainOptions {
  llm?: LlmCall;
  timeoutMs?: number;
}

export interface ExplainOutcome {
  text: string;
  source: 'llm' | 'template';
  note?: string;
}

const MAX_LEN = 260;

/** Данные, которые видит модель. Из них же берём список разрешённых чисел. */
/** Только то, что нужно для совета. Полный CalcResult тоже подходит. */
export type BeforeSummary = {
  inBox: { count: number };
  boxesTotal: number;
  unitLiters: number;
  costTotal: number;
  currency?: string; // символ валюты тарифа: ₽, ₸, $
};

/** Ужимает CalcResult до BeforeSummary — чтобы не гнать координаты 3D на сервер. */
export function summarizeBefore(r: CalcResult, currency?: string): BeforeSummary {
  return {
    currency,
    inBox: { count: r.inBox.count },
    boxesTotal: r.boxesTotal,
    unitLiters: r.unitLiters,
    costTotal: r.costTotal,
  };
}

export function advicePayload(product: Product, base: BeforeSummary, boxName: string, a: Advice) {
  const d = product.dims;
  return {
    product: { name: product.name, dims: d, quantity: product.quantity },
    before: {
      box: boxName,
      perBox: base.inBox.count,
      boxesTotal: base.boxesTotal,
      unitLiters: base.unitLiters,
      costTotal: base.costTotal,
    },
    change: {
      newDims: a.newDims,
      shrinkCm: { l: d.l - a.newDims.l, w: d.w - a.newDims.w, h: d.h - a.newDims.h },
      box: a.boxName,
    },
    after: {
      perBox: a.perBox,
      boxesTotal: a.boxesTotal,
      unitLiters: a.unitLiters,
      costTotal: a.costTotal,
    },
    saving: { total: a.savingTotal, perUnit: a.savingPerUnit },
    currency: base.currency ?? '₽',
  };
}

/**
 * Формулировка совета от ИИ. Если модель недоступна, ответила слишком длинно
 * или назвала число, которого нет в расчёте, — возвращаем шаблонный текст из ядра.
 */
export async function explainAdvice(
  product: Product,
  base: BeforeSummary,
  boxName: string,
  advice: Advice,
  opts: ExplainOptions = {},
): Promise<ExplainOutcome> {
  const fallback = (note?: string): ExplainOutcome => ({ text: advice.text, source: 'template', note });
  if (!opts.llm) return fallback();

  const payload = advicePayload(product, base, boxName, advice);
  let raw: string;
  try {
    raw = await callWithTimeout(opts.llm, ADVICE_SYSTEM, adviceUserMessage(payload), opts.timeoutMs ?? 8000);
  } catch (e) {
    return fallback(`llm_error: ${(e as Error).message}`);
  }

  const text = raw.trim().replace(/^["«']+|["»']+$/g, '').replace(/\s+/g, ' ').trim();
  if (!text) return fallback('empty');
  if (text.length > MAX_LEN) return fallback('too_long');

  const bad = ungroundedNumbers(text, collectNumbers(payload));
  if (bad.length) return fallback(`ungrounded_numbers: ${bad.join(', ')}`);
  return { text, source: 'llm' };
}
