export { parseProduct, mergeExplicit, type ParseOutcome, type ParseOptions, type ParseSource } from './parseProduct';
export {
  explainAdvice,
  advicePayload,
  summarizeBefore,
  type BeforeSummary,
  type ExplainOutcome,
  type ExplainOptions,
} from './explainAdvice';
export { localParse, looksLikeProduct } from './localParse';
export { checkDraft, draftToProduct, missingFields, LIMITS, type MissingField } from './validate';
export { callWithTimeout, type LlmCall, type LlmRequest, type CancelSignal } from './llm';
// createOpenAICompatibleLlm — в ./openaiClient (только Node, для eval)
export { DEMO_PHRASES, lookupDemo } from './demoCache';
export { PARSE_SYSTEM, ADVICE_SYSTEM, type RawProduct } from './prompts';
