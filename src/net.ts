/** 時間切れで打ち切ったときの例外（相手には届いたが応答が返らなかった可能性がある） */
export class FetchTimeoutError extends Error {
  constructor() {
    super('fetch timed out');
    this.name = 'FetchTimeoutError';
  }
}

/** タイムアウト付き fetch。時間切れは FetchTimeoutError、通信失敗はそのまま例外になる */
export async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (e) {
    if (controller.signal.aborted) throw new FetchTimeoutError();
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
