import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

interface ManifestIcon {
  src: string;
  sizes: string;
  type: string;
  purpose: string;
}

interface WebAppManifest {
  id: string;
  name: string;
  short_name: string;
  start_url: string;
  scope: string;
  display: string;
  icons: ManifestIcon[];
}

const ROOT = process.cwd();
const PUBLIC_DIR = path.join(ROOT, "public");

function loadManifest(filename: string): WebAppManifest {
  const filePath = path.join(PUBLIC_DIR, filename);
  expect(fs.existsSync(filePath)).toBe(true);
  return JSON.parse(fs.readFileSync(filePath, "utf8")) as WebAppManifest;
}

describe("PWA manifests and runtime preview switch", () => {
  it("uses standalone display and valid relative icon paths for production and preview manifests", () => {
    for (const filename of ["manifest.json", "manifest-preview.json"]) {
      const manifest = loadManifest(filename);
      expect(manifest.display).toBe("standalone");
      expect(manifest.id).toBe("./");
      expect(manifest.start_url).toBe("./");
      expect(manifest.scope).toBe("./");
      expect(manifest.icons.length).toBeGreaterThan(0);

      for (const icon of manifest.icons) {
        expect(icon.src.startsWith("./icons/")).toBe(true);
        const iconPath = path.join(PUBLIC_DIR, icon.src);
        expect(fs.existsSync(iconPath)).toBe(true);
      }
    }
  });

  it("uses the (Preview) suffix only in the preview manifest", () => {
    const prod = loadManifest("manifest.json");
    const preview = loadManifest("manifest-preview.json");

    expect(prod.name).not.toMatch(/\(Preview\)$/);
    expect(prod.short_name).not.toMatch(/\(Preview\)$/);
    expect(preview.name).toMatch(/\(Preview\)$/);
    expect(preview.short_name).toMatch(/\(Preview\)$/);
  });

  it("switches manifest and title synchronously for preview hosts in index.html", () => {
    const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
    const manifestLinkIdx = html.indexOf('<link rel="manifest" href="./manifest.json"');
    const switchScriptIdx = html.indexOf("/^(?:preview|[0-9a-f]{8})-/");

    expect(manifestLinkIdx).toBeGreaterThan(-1);
    expect(switchScriptIdx).toBeGreaterThan(manifestLinkIdx);
    expect(html).toContain("./manifest-preview.json");
    expect(html).toContain("八十分 · 升级 (Preview)");
  });
});
