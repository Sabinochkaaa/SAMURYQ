// vlezet.server.ts — серверные функции Lé.codes (бэкенд проекта, выполняется на Bun).
// ИИ — встроенный `ai` проекта: ключа в коде нет, модель выбирается в Data → AI
// (на плане Free — Haiku), запросы оплачиваются ИИ-кредитами владельца проекта.
//
// Приложение вызывает так:
//   import { parse, adviceText } from './vlezet.server'
//   const outcome = await parse('500 кружек, упаковка 10×10×12 см, 400 г')
//
// Этот файл не проверяется нашим tsc (глобалы ai и ApiError есть только в Lé.codes).

import {
  parseProduct,
  explainAdvice,
  type BeforeSummary,
  type ExplainOutcome,
  type LlmCall,
  type ParseOutcome,
} from './src/ai/index'
import type { Advice, Product } from './src/core/types'

// Тип ответа модели. Описан здесь литерально: компилятор Lé.codes вписывает его схему в ai.send<T>.
// Должен совпадать с RawProduct из src/ai/prompts.ts.
type RawProduct = {
  isProduct: boolean
  name: string
  dims: { l: number; w: number; h: number } | null
  weight: number | null
  quantity: number | null
  fragile: boolean
  canLieOnSide: boolean
  estimated: ('dims' | 'weight')[]
}

// ai.send<T> возвращает уже проверенный по типу объект; диапазоны значений проверяет наш checkDraft.
const parseLlm: LlmCall = async ({ system, user }) => {
  const { data } = await ai.send<RawProduct>({ system, text: user, maxTokens: 400 })
  return JSON.stringify(data)
}

const textLlm: LlmCall = async ({ system, user }) => {
  const reply = await ai.send({ system, text: user, maxTokens: 200 })
  return reply.text
}

/** Фраза селлера → черновик товара. Ошибки ИИ (кредиты, лимиты, таймаут) уводят в локальный разбор. */
export async function parse(text: string): Promise<ParseOutcome> {
  if (typeof text !== 'string' || text.length > 300) {
    throw new ApiError(400, 'Опишите товар короче 300 символов')
  }
  return parseProduct(text, { llm: parseLlm, timeoutMs: 8000, retries: 1 })
}

/** Текст совета от ИИ. Если модель выдумала число или недоступна — шаблонный текст из ядра. */
export async function adviceText(
  product: Product,
  before: BeforeSummary,
  boxName: string,
  advice: Advice,
): Promise<ExplainOutcome> {
  return explainAdvice(product, before, boxName, advice, { llm: textLlm, timeoutMs: 8000 })
}
