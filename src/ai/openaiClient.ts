// LlmCall для OpenAI-совместимого API — только для `npm run eval` под Node.
// В приложение не попадает: в Lé.codes модель вызывается через встроенный ai (vlezet.server.ts).

import type { LlmCall } from './llm';

export interface OpenAICompatibleConfig {
  baseUrl: string; // например https://api.openai.com/v1
  apiKey: string; // из .env, никогда в коде
  model: string; // из .env, не хардкодим
  temperature?: number;
  maxTokens?: number;
}

export function createOpenAICompatibleLlm(cfg: OpenAICompatibleConfig): LlmCall {
  const url = cfg.baseUrl.replace(/\/+$/, '') + '/chat/completions';
  return async ({ system, user, signal }) => {
    const res = await fetch(url, {
      method: 'POST',
      signal: signal as AbortSignal,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify({
        model: cfg.model,
        temperature: cfg.temperature ?? 0,
        max_tokens: cfg.maxTokens ?? 400,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
    });
    if (!res.ok) throw new Error(`LLM HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = data.choices?.[0]?.message?.content;
    if (typeof content !== 'string') throw new Error('LLM: пустой ответ');
    return content;
  };
}
