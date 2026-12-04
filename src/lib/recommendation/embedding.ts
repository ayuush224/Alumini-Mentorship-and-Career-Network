/**
 * Real Semantic Embedding Client & Vector Math Utilities.
 *
 * Delegates all inference to the Python FastAPI + FastEmbed (BAAI/bge-small-en-v1.5,
 * 384-d float32 ONNX CPU) service and SQLite persistent embedding store.
 * Zero hash-based or random-projection pseudo-embeddings are present.
 */

import type { MentorCandidate } from "./types";

export const EMBEDDING_DIMENSION = 384;
export const BGE_MODEL_NAME = "BAAI/bge-small-en-v1.5";
export const BGE_QUERY_INSTRUCTION = "Represent this sentence for searching relevant passages: ";

const DEFAULT_ML_SERVICE_URL = "http://127.0.0.1:8000";
const ML_SEARCH_TIMEOUT_MS = Number(process.env.ALMA_ML_SEARCH_TIMEOUT_MS) || 2500;
const ML_SYNC_TIMEOUT_MS = Number(process.env.ALMA_ML_SYNC_TIMEOUT_MS) || 5000;
const ML_CIRCUIT_BREAKER_RESET_MS = Number(process.env.ALMA_ML_CIRCUIT_RESET_MS) || 20_000;
const MAX_SYNC_FINGERPRINTS = 2000;

interface GlobalMlState {
  syncedMentorFingerprints: Map<string, string>;
  circuitOpenUntil: number;
  lastErrorLogAt: number;
}

const globalForMl = globalThis as typeof globalThis & {
  __almaMlClientState?: GlobalMlState;
};

const mlClientState: GlobalMlState =
  globalForMl.__almaMlClientState ??
  (globalForMl.__almaMlClientState = {
    syncedMentorFingerprints: new Map<string, string>(),
    circuitOpenUntil: 0,
    lastErrorLogAt: 0,
  });

// Tracks last synced payload JSON per mentor external_id across HMR/route bundles
// to avoid sending redundant /api/mentors/sync calls on every search request.
const syncedMentorFingerprints = mlClientState.syncedMentorFingerprints;

export function isMlCircuitOpen(): boolean {
  if (mlClientState.circuitOpenUntil === 0) return false;
  if (Date.now() > mlClientState.circuitOpenUntil) {
    // Half-open: allow one probe attempt.
    mlClientState.circuitOpenUntil = 0;
    return false;
  }
  return true;
}

export function resetMlCircuitBreaker(): void {
  mlClientState.circuitOpenUntil = 0;
}

function recordMlFailure(): void {
  mlClientState.circuitOpenUntil = Date.now() + ML_CIRCUIT_BREAKER_RESET_MS;
}

export function clearMlSyncCache(mentorIds?: string[]): void {
  if (!mentorIds) {
    syncedMentorFingerprints.clear();
    return;
  }
  for (const id of mentorIds) {
    syncedMentorFingerprints.delete(id);
  }
}

export function formatMlError(err: unknown): string {
  if (!(err instanceof Error)) return String(err);
  const cause = (err as Error & { cause?: unknown }).cause;
  if (cause instanceof Error) {
    const code = (cause as Error & { code?: string }).code;
    return `${err.message} (${code ? `${code}: ` : ""}${cause.message})`;
  }
  if (cause) return `${err.message} (${String(cause)})`;
  return err.message;
}

export function getMlServiceUrl(): string {
  return (process.env.ALMA_ML_SERVICE_URL || DEFAULT_ML_SERVICE_URL).replace(/\/+$/, "");
}

/**
 * Validates vector dimensions (384), finiteness (no NaN/Inf), and L2-normalizes to float32.
 */
export function validateAndNormalizeEmbedding(
  vector: Float32Array | number[]
): Float32Array {
  const arr = vector instanceof Float32Array ? new Float32Array(vector) : new Float32Array(vector);
  if (arr.length !== EMBEDDING_DIMENSION) {
    throw new Error(`Invalid vector dimension: expected ${EMBEDDING_DIMENSION}, got ${arr.length}`);
  }

  let sumSq = 0;
  for (let i = 0; i < EMBEDDING_DIMENSION; i++) {
    const val = arr[i];
    if (!Number.isFinite(val)) {
      throw new Error("Embedding vector contains NaN or infinite values");
    }
    sumSq += val * val;
  }

  const norm = Math.sqrt(sumSq);
  if (!Number.isFinite(norm) || norm <= 1e-12) {
    throw new Error("Embedding vector has zero or invalid L2 norm");
  }

  for (let i = 0; i < EMBEDDING_DIMENSION; i++) {
    arr[i] = arr[i] / norm;
  }
  return arr;
}

/**
 * Calculates raw Cosine Similarity between two 384-dimensional L2-normalized vectors.
 * Returns raw cosine similarity in [-1.0, 1.0]. Never clamps negative similarities to zero.
 */
export function computeCosineSimilarity(vecA: Float32Array, vecB: Float32Array): number {
  const normA = validateAndNormalizeEmbedding(vecA);
  const normB = validateAndNormalizeEmbedding(vecB);

  let dotProduct = 0;
  for (let i = 0; i < EMBEDDING_DIMENSION; i++) {
    dotProduct += normA[i] * normB[i];
  }

  return Math.max(-1.0, Math.min(1.0, dotProduct));
}

async function postMlJson<TResponse>(
  path: string,
  payload: unknown,
  timeoutMs: number = ML_SEARCH_TIMEOUT_MS
): Promise<TResponse> {
  if (isMlCircuitOpen()) {
    throw new Error("ML service circuit breaker open (cooldown active).");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${getMlServiceUrl()}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
      cache: "no-store",
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => res.statusText);
      if (res.status >= 500) {
        recordMlFailure();
      }
      throw new Error(`ML service ${path} returned HTTP ${res.status}: ${detail}`);
    }

    resetMlCircuitBreaker();
    return (await res.json()) as TResponse;
  } catch (err) {
    if (!(err instanceof Error && err.message.includes("returned HTTP 4"))) {
      recordMlFailure();
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Requests a genuine 384-d BGE-small-en-v1.5 normalized float32 embedding
 * from the FastAPI FastEmbed ONNX CPU service.
 */
export async function getDenseEmbedding(
  text: string,
  isQuery: boolean = false
): Promise<Float32Array> {
  const cleaned = text.trim();
  if (!cleaned) {
    throw new Error("Cannot generate embedding for empty text.");
  }

  const endpoint = isQuery ? "/api/embeddings/query" : "/api/embeddings/document";
  const data = await postMlJson<{
    embedding: number[];
    dimension: number;
    model_name: string;
  }>(endpoint, { text: cleaned });

  return validateAndNormalizeEmbedding(data.embedding);
}

export interface MlSearchResultItem {
  mentor_id: number;
  external_id: string | null;
  name: string;
  similarity_score: number;
  skill_match_score: number;
  career_alignment_score: number;
  interest_alignment_score: number;
  final_score: number;
  matched_skills: string[];
  matched_interests: string[];
  recommendation_reasons: string[];
}

export interface MlSearchResponse {
  results: MlSearchResultItem[];
  total_results: number;
  eligible_candidates: number;
  query_analysis: Record<string, unknown>;
  weights_used: Record<string, number>;
  timing_ms: number;
}

/**
 * Maps sanitized MentorCandidate objects to the FastAPI sync payload.
 * Never includes private email, phone, or physical address (Invariant 2).
 */
export function serializeMentorsForSync(mentors: MentorCandidate[]) {
  return mentors.map((m) => {
    const maxMentees = Math.max(1, m.maxMentees || 5);
    const activeMentees = Math.max(0, m.activeMentees || 0);
    const pendingRes = Math.max(0, m.pendingReservations || 0);
    const menteeSlots = Math.max(0, maxMentees - activeMentees - pendingRes);

    return {
      external_id: m.mentorId,
      institution_id: m.institutionId || "INST-001",
      name: m.name || "Alumni Mentor",
      skills: m.skills || [],
      skills_can_teach: m.skillsCanTeach || [],
      interests: m.interests || m.topicsCanMentor || m.expertiseTags || [],
      career_goals: m.careerGoals || "",
      company: m.company || "",
      job_title: m.jobTitle || "",
      industry: m.industry || "",
      headline: m.headline || "",
      bio: m.bio || "",
      department: m.department || "",
      graduation_year: m.graduationYear ?? null,
      years_of_experience: m.yearsOfExperience ?? 0,
      mentee_slots: menteeSlots,
      max_mentees: maxMentees,
      active_mentees: activeMentees,
      pending_reservations: pendingRes,
      is_active: m.isDeleted !== true,
      is_verified: m.isVerified !== false && (!m.verificationStatus || m.verificationStatus === "verified"),
      accepting_requests: m.acceptingRequests !== false && m.status !== "paused",
      availability: m.availability || "open",
      preferred_mentoring_style: m.preferredMentoringStyle || "any",
      meeting_preference: m.meetingPreference || "remote",
      availability_schedule: m.availabilitySchedule || [],
      reliability_stats: m.reliabilityStats || {},
      average_rating: m.averageRating ?? null,
      review_count: m.reviewCount ?? 0,
    };
  });
}

export async function syncMentorsWithMlService(
  mentors: MentorCandidate[],
  options: { force?: boolean } = {}
): Promise<{ synced: number; reembedded: number; skipped_unchanged: number } | null> {
  if (mentors.length === 0) {
    return { synced: 0, reembedded: 0, skipped_unchanged: 0 };
  }

  const serializedAll = serializeMentorsForSync(mentors);
  const pendingPayloads = options.force
    ? serializedAll
    : serializedAll.filter((item) => {
        const fp = JSON.stringify(item);
        return syncedMentorFingerprints.get(item.external_id) !== fp;
      });

  if (pendingPayloads.length === 0) {
    return { synced: 0, reembedded: 0, skipped_unchanged: mentors.length };
  }

  const res = await postMlJson<{ synced: number; reembedded: number; skipped_unchanged: number }>(
    "/api/mentors/sync",
    {
      mentors: pendingPayloads,
      force_reembed: false,
    },
    ML_SYNC_TIMEOUT_MS
  );

  for (const item of pendingPayloads) {
    if (syncedMentorFingerprints.size >= MAX_SYNC_FINGERPRINTS) {
      const oldest = syncedMentorFingerprints.keys().next().value;
      if (oldest) syncedMentorFingerprints.delete(oldest);
    }
    syncedMentorFingerprints.set(item.external_id, JSON.stringify(item));
  }

  return res;
}

export async function searchMentorsViaMlService(params: {
  query: string;
  topK: number;
  institutionId?: string;
  department?: string;
  industry?: string;
  studentId?: string;
  excludeMentorIds?: string[];
  candidateExternalIds?: string[];
  currentSkills?: string[];
  desiredSkills?: string[];
  careerGoals?: string;
  interests?: string[];
  targetRole?: string;
  targetIndustry?: string;
}): Promise<MlSearchResponse> {
  return postMlJson<MlSearchResponse>("/api/mentors/search", {
    query: params.query,
    top_k: Math.max(1, Math.min(500, params.topK)),
    filters: {
      institution_id: params.institutionId || null,
      department: params.department || null,
      industry: params.industry || null,
    },
    student_id: params.studentId || null,
    exclude_mentor_ids: params.excludeMentorIds || [],
    candidate_external_ids: params.candidateExternalIds || null,
    current_skills: params.currentSkills || [],
    desired_skills: params.desiredSkills || [],
    career_goals: params.careerGoals || null,
    interests: params.interests || [],
    target_role: params.targetRole || null,
    target_industry: params.targetIndustry || null,
  });
}

export async function checkMlServiceHealth(): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1000);
  try {
    const res = await fetch(`${getMlServiceUrl()}/api/health`, {
      method: "GET",
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { status?: string; model_loaded?: boolean };
    const healthy = data.status === "ok" && data.model_loaded === true;
    if (healthy) {
      resetMlCircuitBreaker();
    }
    return healthy;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
