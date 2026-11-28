import type { ProductDraft } from '../core/types.ts';
import { callWithTimeout, type LlmCall } from './llm.ts';
import { extractFirstJsonObject } from './json.ts';
import { checkDraft, missingFields, type MissingField } from './validate.ts';
import { localParse, looksLikeProduct } from './localParse.ts';
import { lookupDemo } from './demoCache.ts';
import { PARSE_SYSTEM, parseUserMessage } from './prompts.ts';

export type ParseSource = 'cache' | 'llm' | 'local';

export type ParseOutcome =
  | { ok: true; draft: ProductDraft; missing: MissingField[]; source: ParseSource; notes: string[] }
  | { ok: false; error: 'empty' | 'not_a_product'; source: ParseSource; notes: string[] };

export interface ParseOptions {
  llm?: LlmCall; // нет — сразу локальный разбор
  timeoutMs?: number; // по ТЗ 8 с
  retries?: number; // повторов при невалидном ответе; по ТЗ 1
  useCache?: boolean; // кеш демо-фраз, по умолчанию true
}

const MAX_INPUT = 300;
const DIMS_TRIPLE_RE = /\d+(?:[.,]\d+)?\s*(?:мм|см|м)?(?:\s*[xх×*]\s*|\s+на\s+)\d+(?:[.,]\d+)?\s*(?:мм|см|м)?(?:\s*[xх×*]\s*|\s+на\s+)\d+/gi;

/**
 * Фраза селлера → черновик товара.
 * Порядок: кеш демо → LLM (таймаут, 1 повтор при невалидном JSON) → локальный разбор.
 * Числа, явно написанные в тексте, всегда берём из локального разбора, а не из ответа модели.
 */
export async function parseProduct(text: string, opts: ParseOptions = {}): Promise<ParseOutcome> {
  const notes: string[] = [];
  const input = text.slice(0, MAX_INPUT).trim();
  if (!input) return { ok: false, error: 'empty', source: 'local', notes };

  if (opts.useCache !== false) {
    const cached = lookupDemo(input);
    if (cached) return ok(cached, 'cache', notes);
  }

  const local = localParse(input);
  const localHasData = local.dims !== null || local.quantity !== null || local.weight !== null;

  if (opts.llm) {
    const attempts = 1 + (opts.retries ?? 1);
    for (let i = 0; i < attempts; i++) {
      let raw: string;
      try {
        raw = await callWithTimeout(opts.llm, PARSE_SYSTEM, parseUserMessage(input), opts.timeoutMs ?? 8000);
      } catch (e) {
        notes.push(`llm_error: ${(e as Error).message}`);
        break; // таймаут или сеть — не ждём ещё раз, сразу локальный разбор
      }
      const checked = checkDraft(extractFirstJsonObject(raw));
      if (checked.ok) return ok(mergeExplicit(checked.draft, local, input), 'llm', notes);
      if (checked.notAProduct) {
        if (!localHasData) return { ok: false, error: 'not_a_product', source: 'llm', notes };
        notes.push('llm_said_not_a_product_but_numbers_found');
        break;
      }
      notes.push(`llm_invalid: ${checked.reason}`);
    }
  }

  if (!localHasData && !looksLikeProduct(input)) {
    return { ok: false, error: 'not_a_product', source: 'local', notes };
  }
  return ok(local, 'local', notes);
}

function ok(draft: ProductDraft, source: ParseSource, notes: string[]): ParseOutcome {
  return { ok: true, draft, missing: missingFields(draft), source, notes };
}

/** Явные числа из текста важнее ответа модели: модель может ошибиться в единицах. */
export function mergeExplicit(llm: ProductDraft, local: ProductDraft, text: string): ProductDraft {
  const out: ProductDraft = { ...llm, estimated: [...llm.estimated] };
  const oneTriple = (text.match(DIMS_TRIPLE_RE) ?? []).length === 1;
  if (local.dims && oneTriple) {
    out.dims = { ...local.dims };
    out.estimated = out.estimated.filter((e) => e !== 'dims');
  }
  if (local.weight !== null) {
    out.weight = local.weight;
    out.estimated = out.estimated.filter((e) => e !== 'weight');
  }
  if (local.quantity !== null && out.quantity === null) out.quantity = local.quantity;
  out.fragile = llm.fragile || local.fragile;
  out.canLieOnSide = !out.fragile && llm.canLieOnSide && local.canLieOnSide;
  return out;
}
