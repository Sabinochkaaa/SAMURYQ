// Оценка ИИ-разбора на 30 фразах.
//   node eval/run.ts            — с моделью, если в .env заданы LLM_BASE_URL, LLM_API_KEY, LLM_MODEL; иначе локально
//   node eval/run.ts --local    — только локальный разбор
// Цель по ТЗ: не меньше 27 из 30.

import { readFileSync, existsSync } from 'node:fs';
import { parseProduct, type LlmCall } from '../src/ai/index';
import { createOpenAICompatibleLlm } from '../src/ai/openaiClient';
import type { ProductDraft } from '../src/core/types';

interface Expect {
  dims?: [number, number, number] | null; // null — в тексте нет размеров, модель должна их оценить
  weight?: number;
  quantity?: number;
  fragile?: boolean;
  canLieOnSide?: boolean;
  notAProduct?: boolean;
}

const phrases = JSON.parse(readFileSync(new URL('./phrases.json', import.meta.url), 'utf8')) as Array<{
  text: string;
  expect: Expect;
}>;

if (existsSync('.env')) process.loadEnvFile('.env');
const forceLocal = process.argv.includes('--local');
const { LLM_BASE_URL, LLM_API_KEY, LLM_MODEL } = process.env;
const llm: LlmCall | undefined =
  !forceLocal && LLM_BASE_URL && LLM_API_KEY && LLM_MODEL
    ? createOpenAICompatibleLlm({ baseUrl: LLM_BASE_URL, apiKey: LLM_API_KEY, model: LLM_MODEL })
    : undefined;

console.log(`Режим: ${llm ? `LLM (${LLM_MODEL})` : 'локальный разбор'}; фраз: ${phrases.length}`);

const sorted = (a: number[]) => [...a].sort((x, y) => x - y);
const close = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;

function judge(e: Expect, d: ProductDraft): string[] {
  const errs: string[] = [];
  if (e.quantity !== undefined && d.quantity !== e.quantity) errs.push(`quantity ${d.quantity} ≠ ${e.quantity}`);
  if (e.dims === null) {
    if (!d.dims) errs.push('нет оценки размеров');
    else if (!d.estimated.includes('dims')) errs.push('размеры не помечены как оценка');
  } else if (e.dims) {
    const got = d.dims ? sorted([d.dims.l, d.dims.w, d.dims.h]) : [];
    const want = sorted(e.dims);
    if (got.length !== 3 || got.some((v, i) => !close(v, want[i], 0.01))) {
      errs.push(`dims ${JSON.stringify(d.dims)} ≠ ${e.dims.join('×')}`);
    }
  }
  if (e.weight !== undefined && (d.weight === null || !close(d.weight, e.weight, e.weight * 0.01))) {
    errs.push(`weight ${d.weight} ≠ ${e.weight}`);
  }
  if (e.fragile !== undefined && d.fragile !== e.fragile) errs.push(`fragile ${d.fragile}`);
  if (e.canLieOnSide !== undefined && d.canLieOnSide !== e.canLieOnSide) errs.push(`canLieOnSide ${d.canLieOnSide}`);
  return errs;
}

let passed = 0;
const sources: Record<string, number> = {};
const started = Date.now();

for (const [i, p] of phrases.entries()) {
  const r = await parseProduct(p.text, { llm, useCache: false });
  sources[r.source] = (sources[r.source] ?? 0) + 1;
  const errs = p.expect.notAProduct
    ? r.ok
      ? ['ожидали not_a_product']
      : []
    : r.ok
      ? judge(p.expect, r.draft)
      : [`ошибка разбора: ${r.error}`];
  if (errs.length === 0) passed++;
  else console.log(`✗ ${String(i + 1).padStart(2)}. ${p.text}\n     ${errs.join('; ')}${r.notes.length ? `\n     notes: ${r.notes.join(' | ')}` : ''}`);
}

console.log(`\nИтого: ${passed} из ${phrases.length} (цель ≥ 27)`);
console.log(`Источники: ${JSON.stringify(sources)}; время: ${((Date.now() - started) / 1000).toFixed(1)} с`);
process.exitCode = passed >= 27 ? 0 : 1;
