import { setTimeout as sleep } from "node:timers/promises";

export type Provider = "jolpica" | "openf1";
type ErrorCode = "http" | "network" | "timeout" | "rate-limit" | "invalid-response" | "invalid-input" | "unavailable";

export class F1ProviderError extends Error {
  readonly provider: Provider;
  readonly endpoint: string;
  readonly code: ErrorCode;
  readonly status?: number;
  readonly retryAfterMs?: number;

  constructor(
    provider: Provider,
    endpoint: string,
    code: ErrorCode,
    message: string,
    status?: number,
    retryAfterMs?: number,
    options?: ErrorOptions,
  ) {
    super(`${provider} ${endpoint}: ${message}`, options);
    this.name = "F1ProviderError";
    this.provider = provider;
    this.endpoint = endpoint;
    this.code = code;
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

type Limit = { count: number; windowMs: number };

type Wait = (ms: number) => Promise<unknown>;

export function createRateLimiter(limits: readonly Limit[], now = Date.now, wait: Wait = sleep) {
  const requests: number[] = [];
  const longestWindow = Math.max(...limits.map(({ windowMs }) => windowMs));
  let blockedUntil = 0;

  return {
    defer(milliseconds: number) {
      blockedUntil = Math.max(blockedUntil, now() + milliseconds);
    },
    async acquire(maxWaitMs: number) {
      const deadline = now() + maxWaitMs;
      while (true) {
        const time = now();
        while (requests.length && requests[0] <= time - longestWindow) requests.shift();

        let available = Math.max(time, blockedUntil);
        for (const { count, windowMs } of limits) {
          const oldest = requests[requests.length - count];
          if (oldest !== undefined) available = Math.max(available, oldest + windowMs);
        }
        if (available > deadline || time > deadline) return false;
        if (available <= time) {
          requests.push(time);
          return true;
        }
        await wait(available - time);
      }
    },
  };
}

function retryDelay(header: string | null) {
  if (!header) return undefined;
  if (/^\d+$/.test(header)) return Number(header) * 1000;
  const date = Date.parse(header);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : undefined;
}

type TransportOptions = {
  fetch?: typeof fetch;
  wait?: Wait;
  limiter?: ReturnType<typeof createRateLimiter>;
  timeoutMs?: number;
  signal?: AbortSignal;
};

const limiters = {
  jolpica: createRateLimiter([{ count: 4, windowMs: 1000 }, { count: 500, windowMs: 3_600_000 }]),
  openf1: createRateLimiter([{ count: 3, windowMs: 1000 }, { count: 30, windowMs: 60_000 }]),
};

const retryableStatuses = new Set([408, 429, 500, 502, 503, 504]);
const maxRetries = 2;
const maxWaitMs = 10_000;

export function createTransport(provider: Provider, options: TransportOptions = {}) {
  const request = options.fetch ?? fetch;
  const wait = options.wait ?? sleep;
  const limiter = options.limiter ?? limiters[provider];

  return async function get<T>(url: URL, parse: (value: unknown) => T): Promise<T> {
    const endpoint = url.pathname;
    for (let attempt = 0; ; attempt++) {
      options.signal?.throwIfAborted();
      if (!(await limiter.acquire(maxWaitMs))) {
        throw new F1ProviderError(provider, endpoint, "rate-limit", "Local request budget is exhausted");
      }
      options.signal?.throwIfAborted();
      const timeout = AbortSignal.timeout(options.timeoutMs ?? 8000);
      const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
      let error: F1ProviderError;
      try {
        const response = await request(url, {
          cache: "no-store",
          redirect: "error",
          signal,
          headers: { Accept: "application/json", "User-Agent": "APEX/0.1.0" },
        });

        let payload: unknown;
        let hasData = response.ok;
        if (response.ok) {
          payload = await response.json();
        } else if (provider === "openf1" && response.status === 404) {
          const body: unknown = await response.json().catch((cause: unknown) => {
            if (!(cause instanceof SyntaxError)) throw cause;
            return null;
          });
          // OpenF1 can use this exact error to represent an empty result set.
          hasData = typeof body === "object" && body !== null &&
            "detail" in body && body.detail === "No results found.";
          payload = [];
        }
        if (hasData) {
          try {
            return parse(payload);
          } catch (cause) {
            throw new F1ProviderError(provider, endpoint, "invalid-response",
              cause instanceof Error ? cause.message : "Unexpected response shape", undefined, undefined, { cause });
          }
        }

        const delay = retryDelay(response.headers.get("Retry-After"));
        await response.body?.cancel().catch(() => undefined);
        error = new F1ProviderError(provider, endpoint, "http", `HTTP ${response.status}`, response.status, delay);
      } catch (cause) {
        if (cause instanceof F1ProviderError) throw cause;
        if (signal.aborted) {
          error = new F1ProviderError(provider, endpoint, "timeout", "Request timed out", undefined, undefined, { cause });
        } else if (cause instanceof SyntaxError) {
          throw new F1ProviderError(provider, endpoint, "invalid-response", "Expected JSON", undefined, undefined, { cause });
        } else {
          error = new F1ProviderError(provider, endpoint, "network", "Request failed", undefined, undefined, { cause });
        }
      }

      options.signal?.throwIfAborted();
      const delay = Math.max(error.retryAfterMs ?? 0, 250 * 2 ** attempt);
      if (error.status === 429 || (error.status === 503 && error.retryAfterMs !== undefined)) {
        limiter.defer(delay);
      }
      if (attempt >= maxRetries || delay > maxWaitMs ||
          (error.status !== undefined && !retryableStatuses.has(error.status))) throw error;
      await wait(delay);
    }
  };
}

export type ClientOptions = TransportOptions & { now?: () => number };
