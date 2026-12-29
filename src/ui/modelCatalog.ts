import { gameLogger } from "../utils/gameLogger";

export interface OpenRouterModelSuggestion {
  id: string;
  name: string;
}

interface CachedModelCatalog {
  fetchedAt: number;
  models: OpenRouterModelSuggestion[];
}

interface LoadOpenRouterModelsOptions {
  forceRefresh?: boolean;
  fetchImpl?: typeof fetch;
  now?: number;
}

export const OPENROUTER_MODELS_URL =
  "https://openrouter.ai/api/v1/models?sort=most-popular&input_modalities=text&supported_parameters=response_format";
export const MODEL_CACHE_STORAGE_KEY = "openrouter_models_cache_v1";
export const MODEL_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
export const MIN_AUTOCOMPLETE_CHARS = 2;
export const MAX_AUTOCOMPLETE_SUGGESTIONS = 5;

let memoryCache: CachedModelCatalog | null = null;
let inFlightFetch: Promise<OpenRouterModelSuggestion[]> | null = null;

function isSuggestion(value: unknown): value is OpenRouterModelSuggestion {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === "string" &&
    candidate.id.trim().length > 0 &&
    typeof candidate.name === "string" &&
    candidate.name.trim().length > 0
  );
}

function readCachedCatalog(
  now = Date.now(),
): { models: OpenRouterModelSuggestion[]; fresh: boolean } | null {
  try {
    if (typeof localStorage === "undefined" || localStorage === null) {
      return null;
    }
    const raw = localStorage.getItem(MODEL_CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const record = parsed as Record<string, unknown>;
    if (
      typeof record.fetchedAt !== "number" ||
      !Number.isFinite(record.fetchedAt) ||
      !Array.isArray(record.models)
    ) {
      return null;
    }
    const models = record.models.filter(isSuggestion);
    if (models.length === 0) return null;
    return {
      models,
      fresh: now - record.fetchedAt < MODEL_CACHE_TTL_MS,
    };
  } catch (error) {
    gameLogger.warn("openrouter_models_cache_read_failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}

function writeCachedCatalog(
  models: OpenRouterModelSuggestion[],
  now = Date.now(),
): void {
  try {
    if (typeof localStorage === "undefined" || localStorage === null) {
      return;
    }
    const payload: CachedModelCatalog = { fetchedAt: now, models };
    localStorage.setItem(MODEL_CACHE_STORAGE_KEY, JSON.stringify(payload));
  } catch (error) {
    gameLogger.warn("openrouter_models_cache_write_failed", {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

function normalizeModelList(rawData: unknown[]): OpenRouterModelSuggestion[] {
  const models: OpenRouterModelSuggestion[] = [];
  for (const entry of rawData) {
    if (typeof entry !== "object" || entry === null) continue;
    const record = entry as Record<string, unknown>;
    if (typeof record.id !== "string") continue;
    const id = record.id.trim();
    if (!id) continue;
    const name =
      typeof record.name === "string" && record.name.trim().length > 0
        ? record.name.trim()
        : id;
    models.push({ id, name });
  }
  return models;
}

export function getCachedOpenRouterModels(
  now = Date.now(),
): OpenRouterModelSuggestion[] {
  if (memoryCache) return memoryCache.models;
  const cached = readCachedCatalog(now);
  if (cached) {
    memoryCache = {
      fetchedAt: cached.fresh ? now : 0,
      models: cached.models,
    };
    return cached.models;
  }
  return [];
}

export async function loadOpenRouterModels(
  apiKey?: string,
  options?: LoadOpenRouterModelsOptions,
): Promise<OpenRouterModelSuggestion[]> {
  const now = options?.now ?? Date.now();
  const forceRefresh = options?.forceRefresh === true;

  if (!forceRefresh) {
    if (memoryCache && now - memoryCache.fetchedAt < MODEL_CACHE_TTL_MS) {
      return memoryCache.models;
    }
    const cached = readCachedCatalog(now);
    if (cached && cached.fresh) {
      memoryCache = { fetchedAt: now, models: cached.models };
      return cached.models;
    }
  }

  if (inFlightFetch) return inFlightFetch;

  const fetchFn = options?.fetchImpl ?? fetch;
  const trimmedKey = apiKey?.trim() ?? "";
  const headers: Record<string, string> | undefined = trimmedKey
    ? {
        Authorization: `Bearer ${trimmedKey}`,
        "X-Title": "Tractor Shengji AI",
      }
    : undefined;

  inFlightFetch = (async () => {
    try {
      const response = await fetchFn(
        OPENROUTER_MODELS_URL,
        headers ? { headers } : undefined,
      );
      if (!response.ok) {
        gameLogger.warn("openrouter_models_fetch_failed", {
          status: response.status,
        });
        return memoryCache?.models ?? readCachedCatalog(now)?.models ?? [];
      }
      const json: unknown = await response.json();
      if (
        typeof json !== "object" ||
        json === null ||
        !Array.isArray((json as Record<string, unknown>).data)
      ) {
        gameLogger.warn("openrouter_models_fetch_failed", {
          reason: "invalid_payload",
        });
        return memoryCache?.models ?? readCachedCatalog(now)?.models ?? [];
      }
      const models = normalizeModelList(
        (json as Record<string, unknown>).data as unknown[],
      );
      memoryCache = { fetchedAt: now, models };
      writeCachedCatalog(models, now);
      return models;
    } catch (error) {
      gameLogger.warn("openrouter_models_fetch_failed", {
        error: error instanceof Error ? error.message : String(error),
      });
      return memoryCache?.models ?? readCachedCatalog(now)?.models ?? [];
    } finally {
      inFlightFetch = null;
    }
  })();

  return inFlightFetch;
}

export function filterModelSuggestions(
  models: OpenRouterModelSuggestion[],
  query: string,
  limit = MAX_AUTOCOMPLETE_SUGGESTIONS,
): OpenRouterModelSuggestion[] {
  const normalized = query.trim().toLowerCase();
  if (normalized.length < MIN_AUTOCOMPLETE_CHARS) return [];
  const tokens = normalized.split(/\s+/).filter(Boolean);
  const matches: OpenRouterModelSuggestion[] = [];
  for (const model of models) {
    const haystack = `${model.id} ${model.name}`.toLowerCase();
    if (tokens.every((token) => haystack.includes(token))) {
      matches.push(model);
      if (matches.length >= limit) break;
    }
  }
  return matches;
}

export function resetModelCatalogCacheForTests(): void {
  memoryCache = null;
  inFlightFetch = null;
}
