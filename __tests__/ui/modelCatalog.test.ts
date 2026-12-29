import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  filterModelSuggestions,
  getCachedOpenRouterModels,
  loadOpenRouterModels,
  MODEL_CACHE_STORAGE_KEY,
  MODEL_CACHE_TTL_MS,
  OPENROUTER_MODELS_URL,
  resetModelCatalogCacheForTests,
  type OpenRouterModelSuggestion,
} from "../../src/ui/modelCatalog";

const SAMPLE_MODELS: OpenRouterModelSuggestion[] = [
  { id: "anthropic/claude-opus-5.5", name: "Anthropic: Claude Opus 5.5" },
  { id: "anthropic/claude-haiku-5.5", name: "Anthropic: Claude Haiku 5.5" },
  { id: "anthropic/claude-sonnet-5.5", name: "Anthropic: Claude Sonnet 5.5" },
  { id: "anthropic/claude-sonnet-5.6", name: "Anthropic: Claude Sonnet 5.6" },
  { id: "anthropic/claude-opus-5.6", name: "Anthropic: Claude Opus 5.6" },
  { id: "anthropic/claude-instant", name: "Anthropic: Claude Instant" },
  { id: "google/gemini-3.5-flash-lite", name: "Google: Gemini 3.5 Flash Lite" },
];

function mockFetchOk(models: unknown[]) {
  return vi.fn<typeof fetch>().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ data: models }),
  } as Response);
}

describe("modelCatalog", () => {
  beforeEach(() => {
    localStorage.clear();
    resetModelCatalogCacheForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    resetModelCatalogCacheForTests();
  });

  describe("filterModelSuggestions", () => {
    it("requires at least 2 characters", () => {
      expect(filterModelSuggestions(SAMPLE_MODELS, "")).toEqual([]);
      expect(filterModelSuggestions(SAMPLE_MODELS, " c ")).toEqual([]);
    });

    it("matches case-insensitive multi-token queries across id and name and preserves order", () => {
      const results = filterModelSuggestions(SAMPLE_MODELS, "CLAUDE sonnet");
      expect(results).toEqual([
        { id: "anthropic/claude-sonnet-5.5", name: "Anthropic: Claude Sonnet 5.5" },
        { id: "anthropic/claude-sonnet-5.6", name: "Anthropic: Claude Sonnet 5.6" },
      ]);
    });

    it("caps suggestions at 5 by default", () => {
      const results = filterModelSuggestions(SAMPLE_MODELS, "claude");
      expect(results).toHaveLength(5);
      expect(results[0].id).toBe("anthropic/claude-opus-5.5");
      expect(results[4].id).toBe("anthropic/claude-opus-5.6");
    });
  });

  describe("loadOpenRouterModels", () => {
    it("fetches without auth header when apiKey is empty and caches in localStorage", async () => {
      const fetchImpl = mockFetchOk(SAMPLE_MODELS);
      const t0 = 1_000_000;

      const first = await loadOpenRouterModels("", { fetchImpl, now: t0 });
      expect(first).toEqual(SAMPLE_MODELS);
      expect(fetchImpl).toHaveBeenCalledTimes(1);
      expect(fetchImpl).toHaveBeenCalledWith(OPENROUTER_MODELS_URL, undefined);

      // Reset memory cache and verify warm localStorage hit skips fetch.
      resetModelCatalogCacheForTests();
      expect(getCachedOpenRouterModels(t0 + 1000)).toEqual(SAMPLE_MODELS);
      const second = await loadOpenRouterModels("", {
        fetchImpl,
        now: t0 + 1000,
      });
      expect(second).toEqual(SAMPLE_MODELS);
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    });

    it("sends Authorization header when apiKey is provided and refreshes after TTL expiry", async () => {
      const fetchImpl = mockFetchOk(SAMPLE_MODELS);
      const t0 = 2_000_000;

      await loadOpenRouterModels("  sk-or-test  ", { fetchImpl, now: t0 });
      expect(fetchImpl).toHaveBeenCalledWith(OPENROUTER_MODELS_URL, {
        headers: {
          Authorization: "Bearer sk-or-test",
          "X-Title": "Tractor Shengji AI",
        },
      });

      const fresh = await loadOpenRouterModels("sk-or-test", {
        fetchImpl,
        now: t0 + MODEL_CACHE_TTL_MS - 1,
      });
      expect(fresh).toEqual(SAMPLE_MODELS);
      expect(fetchImpl).toHaveBeenCalledTimes(1);

      await loadOpenRouterModels("sk-or-test", {
        fetchImpl,
        now: t0 + MODEL_CACHE_TTL_MS,
      });
      expect(fetchImpl).toHaveBeenCalledTimes(2);
    });

    it("deduplicates concurrent fetches", async () => {
      let resolveFetch!: (res: Response) => void;
      const fetchImpl = vi.fn<typeof fetch>().mockReturnValue(
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        }),
      );

      const p1 = loadOpenRouterModels("", { fetchImpl, now: 1000 });
      const p2 = loadOpenRouterModels("", { fetchImpl, now: 1000 });
      expect(fetchImpl).toHaveBeenCalledTimes(1);

      resolveFetch({
        ok: true,
        status: 200,
        json: async () => ({ data: SAMPLE_MODELS.slice(0, 2) }),
      } as Response);

      const [r1, r2] = await Promise.all([p1, p2]);
      expect(r1).toEqual(SAMPLE_MODELS.slice(0, 2));
      expect(r2).toEqual(SAMPLE_MODELS.slice(0, 2));
    });

    it("handles corrupted localStorage gracefully and falls back to stale cache on fetch errors", async () => {
      localStorage.setItem(MODEL_CACHE_STORAGE_KEY, "{broken");
      expect(getCachedOpenRouterModels()).toEqual([]);

      const okFetch = mockFetchOk(SAMPLE_MODELS.slice(0, 2));
      const t0 = 5_000_000;
      await loadOpenRouterModels("", { fetchImpl: okFetch, now: t0 });

      // Simulate expired cache + network failure.
      resetModelCatalogCacheForTests();
      const failingFetch = vi
        .fn<typeof fetch>()
        .mockRejectedValue(new Error("offline"));
      const fallback = await loadOpenRouterModels("", {
        fetchImpl: failingFetch,
        now: t0 + MODEL_CACHE_TTL_MS + 1000,
      });
      expect(fallback).toEqual(SAMPLE_MODELS.slice(0, 2));

      // No cache + non-OK response returns [] without throwing.
      localStorage.clear();
      resetModelCatalogCacheForTests();
      const errFetch = vi.fn<typeof fetch>().mockResolvedValue({
        ok: false,
        status: 429,
        json: async () => ({}),
      } as Response);
      await expect(
        loadOpenRouterModels("", { fetchImpl: errFetch, now: t0 }),
      ).resolves.toEqual([]);
    });
  });
});
