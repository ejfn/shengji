import { describe, expect, it } from "vitest";

function isSimplifiedChineseTag(tag: string): boolean {
  const simplified = new Set([
    "zh",
    "zh-cn",
    "zh-sg",
    "zh-hans",
    "zh-hans-cn",
    "zh-hans-sg",
  ]);
  const normalized = tag.trim().toLowerCase().replaceAll("_", "-");
  if (simplified.has(normalized)) return true;
  return normalized.startsWith("zh-hans");
}

describe("language support", () => {
  it("treats Simplified Chinese tags as Chinese", () => {
    expect(isSimplifiedChineseTag("zh")).toBe(true);
    expect(isSimplifiedChineseTag("zh-CN")).toBe(true);
    expect(isSimplifiedChineseTag("zh-Hans")).toBe(true);
    expect(isSimplifiedChineseTag("zh-SG")).toBe(true);
  });

  it("does not treat Traditional Chinese tags as Simplified Chinese", () => {
    expect(isSimplifiedChineseTag("zh-TW")).toBe(false);
    expect(isSimplifiedChineseTag("zh-HK")).toBe(false);
    expect(isSimplifiedChineseTag("zh-Hant")).toBe(false);
    expect(isSimplifiedChineseTag("zh-Hant-TW")).toBe(false);
  });
});
