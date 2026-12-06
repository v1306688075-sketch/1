import { GoogleGenAI } from "@google/genai";
import type { AiErrorType } from "@/shared/response-types";

export const GEMINI_MODEL = "gemini-3.5-flash";
export const COMPANION_GEMINI_MODEL = "gemini-4-hydrogen";
export const DEFAULT_GEMINI_TIMEOUT_MS = 12_000;

interface CfRequest extends Request {
  runtime?: {
    name?: string;
    cloudflare?: {
      env?: Record<string, unknown>;
      context?: unknown;
    };
  };
}

export class GeminiTimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`Gemini request timed out after ${timeoutMs}ms`);
    this.name = "TimeoutError";
  }
}

export function isValidGeminiApiKey(k: unknown): k is string {
  if (typeof k !== "string") return false;
  const trimmed = k.trim();
  if (!trimmed) return false;
  const upper = trimmed.toUpperCase();
  if (
    upper === "MY_GEMINI_API_KEY" ||
    upper.startsWith("YOUR_") ||
    upper.includes("PLACEHOLDER") ||
    upper.includes("REPLACE_ME") ||
    upper.includes("CHANGEME")
  ) {
    return false;
  }
  return true;
}

function listRuntimeEnvCandidates(name: string, request?: Request): string[] {
  const candidates: string[] = [];

  // 1. Request-scoped Cloudflare Worker runtime binding
  const cfReq = request as CfRequest | undefined;
  const cfVal = cfReq?.runtime?.cloudflare?.env?.[name];
  if (typeof cfVal === "string" && cfVal.trim() !== "") {
    candidates.push(cfVal.trim());
  }

  // 2. Nitro Cloudflare module globalThis.__env__ (populated per-request by Nitro)
  const globalEnv = (globalThis as { __env__?: Record<string, unknown> }).__env__;
  const globalVal = globalEnv?.[name];
  if (typeof globalVal === "string" && globalVal.trim() !== "") {
    candidates.push(globalVal.trim());
  }

  // 3. Node.js / Vite dev / Cloudflare nodejs_compat process.env
  if (typeof process !== "undefined" && process.env) {
    const procVal = process.env[name];
    if (typeof procVal === "string" && procVal.trim() !== "") {
      candidates.push(procVal.trim());
    }
  }

  // 4. import.meta.env fallback
  const metaEnv = (import.meta as { env?: Record<string, unknown> }).env;
  const metaVal = metaEnv?.[name];
  if (typeof metaVal === "string" && metaVal.trim() !== "") {
    candidates.push(metaVal.trim());
  }

  return candidates;
}

export function resolveRuntimeEnvVar(name: string, request?: Request): string | undefined {
  return listRuntimeEnvCandidates(name, request)[0];
}

export function diagnoseGeminiApiKey(request?: Request): {
  status: "valid" | "missing" | "placeholder";
  apiKey?: string;
} {
  const candidates = listRuntimeEnvCandidates("GEMINI_API_KEY", request);
  if (candidates.length === 0) {
    return { status: "missing" };
  }
  const valid = candidates.find((candidate) => isValidGeminiApiKey(candidate));
  if (valid) {
    return { status: "valid", apiKey: valid };
  }
  return { status: "placeholder" };
}

export function getGeminiApiKey(request?: Request): string | undefined {
  return diagnoseGeminiApiKey(request).apiKey;
}

export function getGeminiTimeoutMs(request?: Request): number {
  const raw = resolveRuntimeEnvVar("GEMINI_TIMEOUT_MS", request);
  if (raw) {
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return DEFAULT_GEMINI_TIMEOUT_MS;
}

export function scrubSecrets(input: string): string {
  return input
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, "[REDACTED_KEY]")
    .replace(/AQ\.[0-9A-Za-z._-]{10,}/g, "[REDACTED_KEY]")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]")
    .replace(/([?&]key=)[^&\s]+/gi, "$1[REDACTED]");
}

export interface ClassifiedAiError {
  errorType: AiErrorType;
  status?: number;
  name: string;
  summary: string;
}

function extractStatus(err: unknown): number | undefined {
  if (err && typeof err === "object") {
    const rec = err as Record<string, unknown>;
    if (typeof rec["status"] === "number") return rec["status"];
    if (typeof rec["statusCode"] === "number") return rec["statusCode"];
    if (typeof rec["code"] === "number") return rec["code"];
    const cause = rec["cause"];
    if (cause && typeof cause === "object") {
      const causeRec = cause as Record<string, unknown>;
      if (typeof causeRec["status"] === "number") return causeRec["status"];
    }
  }
  const msg = err instanceof Error ? err.message : String(err ?? "");
  const statusMatch = msg.match(/\b(400|401|402|403|404|408|429|500|502|503|504)\b/);
  if (statusMatch?.[1]) {
    return Number(statusMatch[1]);
  }
  return undefined;
}

export function classifyGeminiError(err: unknown): ClassifiedAiError {
  const name = err instanceof Error ? err.name : "UnknownError";
  const rawMessage = err instanceof Error ? err.message : String(err ?? "Unknown error");
  const lower = rawMessage.toLowerCase();
  const status = extractStatus(err);

  let errorType: AiErrorType = "upstream_error";

  if (
    err instanceof GeminiTimeoutError ||
    name === "AbortError" ||
    name === "TimeoutError" ||
    lower.includes("timed out") ||
    lower.includes("timeout") ||
    lower.includes("aborted")
  ) {
    errorType = "timeout";
  } else if (
    lower.includes("api_key_invalid") ||
    lower.includes("api key not valid") ||
    lower.includes("invalid api key") ||
    lower.includes("invalid_api_key") ||
    (status === 400 && lower.includes("api key"))
  ) {
    errorType = "invalid_api_key";
  } else if (
    status === 401 ||
    status === 403 ||
    lower.includes("permission_denied") ||
    lower.includes("unauthenticated") ||
    lower.includes("unauthorized") ||
    lower.includes("forbidden")
  ) {
    errorType = "auth_failed";
  } else if (
    status === 402 ||
    lower.includes("resource_exhausted") ||
    lower.includes("credits are depleted") ||
    lower.includes("prepayment") ||
    lower.includes("insufficient") ||
    lower.includes("quota")
  ) {
    errorType = "quota_exhausted";
  } else if (
    status === 429 ||
    lower.includes("rate limit") ||
    lower.includes("too many requests")
  ) {
    errorType = "rate_limited";
  }

  const scrubbed = scrubSecrets(rawMessage).slice(0, 240);

  return {
    errorType,
    ...(status !== undefined ? { status } : {}),
    name,
    summary: scrubbed,
  };
}

export function logMissingApiKey(
  route: string,
  reason: "missing" | "placeholder" = "missing",
): void {
  const detail =
    reason === "placeholder"
      ? "placeholder GEMINI_API_KEY configured (e.g. MY_GEMINI_API_KEY); returning fallback response"
      : "missing GEMINI_API_KEY; returning fallback response";
  console.warn(`[mellow-ai:${route}] ${detail}`);
}

export function logAiError(route: string, info: ClassifiedAiError): void {
  console.error(`[mellow-ai:${route}] Gemini request failed`, {
    errorType: info.errorType,
    ...(info.status !== undefined ? { status: info.status } : {}),
    name: info.name,
    summary: info.summary,
  });
}

export function createGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

export async function runWithTimeout<T>(
  timeoutMs: number,
  task: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      const timeoutErr = new GeminiTimeoutError(timeoutMs);
      controller.abort(timeoutErr);
      reject(timeoutErr);
    }, timeoutMs);
  });

  try {
    return await Promise.race([task(controller.signal), timeoutPromise]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}
