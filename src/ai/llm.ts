/**
 * Минимальный интерфейс вызова LLM. ИИ-модуль ничего не знает о провайдере:
 * бэк передаёт сюда функцию, которая ходит в модель с ключом на сервере.
 */
export interface LlmRequest {
  system: string;
  user: string;
  signal: AbortSignal;
}

export type LlmCall = (req: LlmRequest) => Promise<string>;

export interface OpenAICompatibleConfig {
  baseUrl: string; // например https://api.openai.com/v1 или любой совместимый прокси
  apiKey: string; // только на сервере, никогда в клиенте
  model: string; // имя модели берём из конфига/окружения, не хардкодим
  temperature?: number;
  maxTokens?: number;
}

/** LlmCall для любого OpenAI-совместимого API (chat/completions). Для бэка. */
export function createOpenAICompatibleLlm(cfg: OpenAICompatibleConfig): LlmCall {
  const url = cfg.baseUrl.replace(/\/+$/, '') + '/chat/completions';
  return async ({ system, user, signal }) => {
    const res = await fetch(url, {
      method: 'POST',
      signal,
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${cfg.apiKey}`,
      },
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
    if (!res.ok) {
      throw new Error(`LLM HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
    }
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = data.choices?.[0]?.message?.content;
    if (typeof content !== 'string') throw new Error('LLM: пустой ответ');
    return content;
  };
}

/** Заглушка там, где нет AbortController (рантайм приложения Lé.codes его не объявляет). */
function makeController(): { signal: AbortSignal; abort: () => void } {
  if (typeof AbortController !== 'undefined') return new AbortController();
  const listeners: Array<() => void> = [];
  const signal = {
    aborted: false,
    addEventListener: (_: string, cb: () => void) => listeners.push(cb),
    removeEventListener: () => {},
  } as unknown as AbortSignal;
  return {
    signal,
    abort: () => {
      (signal as { aborted: boolean }).aborted = true;
      listeners.forEach((cb) => cb());
    },
  };
}

/** Вызов с таймаутом: по истечении отменяем запрос и бросаем ошибку. */
export async function callWithTimeout(llm: LlmCall, system: string, user: string, timeoutMs: number): Promise<string> {
  const ctrl = makeController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      ctrl.abort();
      reject(new Error(`LLM: таймаут ${timeoutMs} мс`));
    }, timeoutMs);
  });
  try {
    return await Promise.race([llm({ system, user, signal: ctrl.signal }), timeout]);
  } finally {
    clearTimeout(timer);
  }
}
