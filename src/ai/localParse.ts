import type { Dims, ProductDraft } from '../core/types';
import { LIMITS } from './validate';

// Разбор без ИИ: только то, что явно написано числами. Ничего не оценивает.
// Используется как fallback и как источник «точных» чисел поверх ответа модели.

const NUM = '(\\d+(?:[.,]\\d+)?)';
const UNIT = '(?:\\s*(мм|см|м|mm|cm|m|inch(?:es)?|in|дюйм[а-яё]*|")(?![а-яёa-z]))?';
const SEP = '(?:\\s*[xх×*]\\s*|\\s+на\\s+)';
const DIMS_RE = new RegExp(`${NUM}${UNIT}${SEP}${NUM}${UNIT}${SEP}${NUM}${UNIT}`, 'i');

const NAMED_DIM = (word: string) => new RegExp(`${word}[а-яё]*\\s*[:=—-]?\\s*${NUM}${UNIT}`, 'i');

const WEIGHT_RE = new RegExp(
  `${NUM}\\s*(кг|килограмм[а-яё]*|кило|гр|грамм[а-яё]*|г|kg|gr|g|oz|унц[а-яё]*|lbs?|фунт[а-яё]*)(?![а-яёa-z])`,
  'i',
);
const QTY_UNIT_RE = /(\d{1,3}(?:[  ]\d{3})+|\d+)\s*(?:шт|штук[а-яё]*|ед|единиц[а-яё]*|pcs)(?![а-яё])\.?(?:\s+([а-яёa-z-]+))?/i;
const QTY_WORD_RE = /(\d{1,3}(?:[  ]\d{3})+|\d+)\s+([а-яёa-z-]+)/i;
const NOT_A_NAME = /^(см|мм|м|кг|г|гр|cm|mm|m|in|inch|inches|kg|g|oz|lbs?|pcs|л|литр[а-яё]*|грамм[а-яё]*|килограмм[а-яё]*|на|x|х|раз|коробк[а-яё]*|короб[а-яё]*|паллет[а-яё]*)$/i;

const FRAGILE_RE = /хрупк|стекл|фарфор|керамик|зеркал|кружк|fragile|glass|ceramic|mug/i;
const UPRIGHT_RE = /не\s+(класть|кантовать|переворачивать)|только\s+(стоя|вертикально)|жидкост|бутыл|верх\s+не/i;

const toNum = (s: string) => Number(s.replace(/[  ]/g, '').replace(',', '.'));

function toCm(value: number, unit: string | undefined): number {
  const u = unit?.toLowerCase();
  if (u === 'мм' || u === 'mm') return value / 10;
  if (u === 'м' || u === 'm') return value * 100;
  if (u && (u === 'in' || u === '"' || u.startsWith('inch') || u.startsWith('дюйм'))) return Math.round(value * 2.54 * 100) / 100;
  return value;
}

function toKg(value: number, unit: string): number {
  const u = unit.toLowerCase();
  if (u.startsWith('к') || u === 'kg') return value;
  if (u === 'oz' || u.startsWith('унц')) return value * 0.0283495;
  if (u.startsWith('lb') || u.startsWith('фунт')) return value * 0.453592;
  return value / 1000;
}

function cut(text: string, m: RegExpMatchArray | null): string {
  if (!m || m.index === undefined) return text;
  return text.slice(0, m.index) + ' '.repeat(m[0].length) + text.slice(m.index + m[0].length);
}

const okDim = (n: number) => n >= LIMITS.dim.min && n <= LIMITS.dim.max;

function parseDims(text: string): { dims: Dims | null; rest: string } {
  const m = text.match(DIMS_RE);
  if (m) {
    const unit = m[6] ?? m[4] ?? m[2]; // единица обычно в конце, но бывает после каждого числа
    let vals = [toCm(toNum(m[1]), m[2] ?? unit), toCm(toNum(m[3]), m[4] ?? unit), toCm(toNum(m[5]), m[6] ?? unit)];
    // Без единиц и все числа большие — скорее всего миллиметры.
    if (!unit && vals.every((v) => v > LIMITS.dim.max)) vals = vals.map((v) => v / 10);
    if (vals.every(okDim)) {
      return { dims: { l: vals[0], w: vals[1], h: vals[2] }, rest: cut(text, m) };
    }
  }
  const l = text.match(NAMED_DIM('длин'));
  const w = text.match(NAMED_DIM('ширин'));
  const h = text.match(NAMED_DIM('высот'));
  if (l && w && h) {
    const vals = [toCm(toNum(l[1]), l[2]), toCm(toNum(w[1]), w[2]), toCm(toNum(h[1]), h[2])];
    if (vals.every(okDim)) {
      return { dims: { l: vals[0], w: vals[1], h: vals[2] }, rest: cut(cut(cut(text, l), w), h) };
    }
  }
  return { dims: null, rest: text };
}

function parseWeight(text: string): { weight: number | null; rest: string } {
  const m = text.match(WEIGHT_RE);
  if (!m) return { weight: null, rest: text };
  const kg = toKg(toNum(m[1]), m[2]);
  if (kg < LIMITS.weight.min || kg > LIMITS.weight.max) return { weight: null, rest: cut(text, m) };
  return { weight: Math.round(kg * 1000) / 1000, rest: cut(text, m) };
}

function parseQuantity(text: string): { quantity: number | null; nameWord: string | null } {
  const withUnit = text.match(QTY_UNIT_RE);
  if (withUnit) {
    const q = toNum(withUnit[1]);
    const word = withUnit[2] && !NOT_A_NAME.test(withUnit[2]) ? withUnit[2] : null;
    if (Number.isInteger(q) && q >= LIMITS.quantity.min && q <= LIMITS.quantity.max) {
      return { quantity: q, nameWord: word };
    }
  }
  const re = new RegExp(QTY_WORD_RE.source, 'gi');
  // exec-цикл вместо matchAll: локальный разбор должен работать и в рантайме приложения.
  for (let m = re.exec(text); m !== null; m = re.exec(text)) {
    if (NOT_A_NAME.test(m[2])) continue;
    const q = toNum(m[1]);
    if (Number.isInteger(q) && q >= LIMITS.quantity.min && q <= LIMITS.quantity.max) {
      return { quantity: q, nameWord: m[2] };
    }
  }
  return { quantity: null, nameWord: null };
}

function guessName(original: string, nameWord: string | null): string {
  const lead = original
    .split(/[,;:(\n]/)[0]
    .replace(/\d.*$/, '')
    .replace(/[^а-яёa-z\s-]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const name = lead.length >= 3 ? lead : nameWord ?? 'Товар';
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function localParse(text: string): ProductDraft {
  const src = text.replace(/\s+/g, ' ').trim();
  const d = parseDims(src);
  const w = parseWeight(d.rest);
  const q = parseQuantity(w.rest);
  const fragile = FRAGILE_RE.test(src);
  return {
    name: guessName(src, q.nameWord),
    dims: d.dims,
    weight: w.weight,
    quantity: q.quantity,
    fragile,
    canLieOnSide: !fragile && !UPRIGHT_RE.test(src),
    estimated: [],
  };
}

/** Есть ли в тексте хоть что-то, похожее на товар: число или слово длиннее 2 букв. */
export function looksLikeProduct(text: string): boolean {
  return /\d/.test(text) && /[а-яёa-z]{3,}/i.test(text);
}
