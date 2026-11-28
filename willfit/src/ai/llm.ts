/**
 * Минимальный интерфейс вызова LLM. ИИ-модуль ничего не знает о провайдере:
 * сервер передаёт сюда функцию (в Lé.codes — обёртку над встроенным ai.send).
 * Файл не зависит от браузерных типов: работает и в рантайме приложения Lé.codes, и в Bun, и в Node.
 */

/** Сигнал отмены: совместим с AbortSignal, но не требует его в рантайме. */
export interface CancelSignal {
  readonly aborted: boolean;
  addEventListener(type: 'abort', listener: () => void): void;
}

export interface LlmRequest {
  system: string;
  user: string;
  signal: CancelSignal;
}

export type LlmCall = (req: LlmRequest) => Promise<string>;

type Controller = { signal: CancelSignal; abort: () => void };

/** Настоящий AbortController, если он есть (Bun, Node), иначе простая замена. */
function makeController(): Controller {
  const Native = (globalThis as { AbortController?: new () => Controller }).AbortController;
  if (Native) return new Native();
  const listeners: Array<() => void> = [];
  const signal = {
    aborted: false,
    addEventListener: (_: 'abort', cb: () => void) => void listeners.push(cb),
  };
  return {
    signal,
    abort: () => {
      signal.aborted = true;
      listeners.forEach((cb) => cb());
    },
  };
}

/** Вызов с таймаутом: по истечении отменяем запрос и бросаем ошибку. */
export async function callWithTimeout(llm: LlmCall, system: string, user: string, timeoutMs: number): Promise<string> {
  const ctrl = makeController();
  let timer: number | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      ctrl.abort();
      reject(new Error(`LLM: таймаут ${timeoutMs} мс`));
    }, timeoutMs) as unknown as number;
  });
  try {
    return await Promise.race([llm({ system, user, signal: ctrl.signal }), timeout]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
