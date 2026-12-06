export type AiResponseSource = "ai" | "fallback" | "error";

export type AiErrorType =
  | "missing_api_key"
  | "invalid_api_key"
  | "auth_failed"
  | "quota_exhausted"
  | "rate_limited"
  | "timeout"
  | "upstream_error"
  | "invalid_response"
  | "invalid_request"
  | "safety_rule";

export interface AiResponseMeta {
  source: AiResponseSource;
  fallback: boolean;
  errorType?: AiErrorType;
}

export interface MoodNoteResponse extends AiResponseMeta {
  note: string;
}

export interface DailySummaryResponse extends AiResponseMeta {
  summary: string;
}

export interface RootInsightExit {
  title: string;
  text: string;
  target: string;
}

export interface RootInsightResponse {
  crisis?: boolean;
  heard: string;
  maybe: string;
  exits: RootInsightExit[];
  closing: string;
}

export interface RootInsightApiResponse extends RootInsightResponse, AiResponseMeta {}

export type ReleaseStepStreamEvent =
  | { type: "delta"; text: string }
  | { type: "crisis" }
  | {
      type: "done";
      crisis: boolean;
      source: AiResponseSource;
      fallback: boolean;
      errorType?: AiErrorType;
    };

export type CompanionStreamEvent =
  | { type: "delta"; text: string }
  | {
      type: "done";
      crisis: boolean;
      source: AiResponseSource;
      fallback: boolean;
      errorType?: AiErrorType;
    }
  | {
      type: "error";
      message: string;
      source: "error" | "fallback";
      fallback: true;
      errorType?: AiErrorType;
    };

export interface EatingMapInsightResponse extends AiResponseMeta {
  insufficientData?: boolean;
  factsSummary: string[];
  observation: string;
  gentlePossibilities: string[];
  copingHighlight: string;
  nextGentleIdea: string;
}

export interface GrowthReflectionResponse extends AiResponseMeta {
  period: "weekly" | "monthly";
  insufficientData?: boolean;
  emotionalHighlights: string;
  selfAwareness: string;
  positiveMoments: string;
  challenges: string;
  nextStep: string;
  progressSummary?: string;
}
