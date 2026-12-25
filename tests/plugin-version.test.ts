import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { parse as parseYaml } from "yaml"
import {
  generateClaudeMarketplace,
  generateCodexMarketplace,
  generateCursorMarketplace,
  type MarketplaceConfig,
} from "../scripts/marketplace-generator.js"
import { bumpPluginVersion, incrementPatchVersion } from "../scripts/plugin-version.js"

const ROOT = new URL("../", import.meta.url).pathname.replace(/\/$/, "")

const MARKETPLACE = `name: example
plugins:
  - name: base
    version: "0.0.1"
    description: Base
  - name: plus
    version: "1.2.3"
    description: Plus
`

describe("plugin-version", () => {
  it("increments only the patch component", () => {
    expect(incrementPatchVersion("0.0.1")).toBe("0.0.2")
    expect(incrementPatchVersion("2.4.9")).toBe("2.4.10")
  })

  it("bumps only the selected plugin in the plugins array", () => {
    const result = bumpPluginVersion(MARKETPLACE, "plus")
    const parsed = parseYaml(result.content) as {
      plugins: Array<{ name: string; version: string }>
    }

    expect(result.previousVersion).toBe("1.2.3")
    expect(result.nextVersion).toBe("1.2.4")
    expect(parsed.plugins).toEqual([
      { name: "base", version: "0.0.1", description: "Base" },
      { name: "plus", version: "1.2.4", description: "Plus" },
    ])
  })

  it("bumps core in the repository's real marketplace.yaml and keeps manifests valid", () => {
    const realYaml = readFileSync(join(ROOT, "marketplace.yaml"), "utf-8")
    const result = bumpPluginVersion(realYaml, "core")
    const parsed = parseYaml(result.content) as MarketplaceConfig

    expect(result.nextVersion).toBe(incrementPatchVersion(result.previousVersion))
    expect(parsed.plugins.find((p) => p.name === "core")?.version).toBe(result.nextVersion)
    expect(() => generateClaudeMarketplace(parsed)).not.toThrow()
    expect(() => generateCursorMarketplace(parsed)).not.toThrow()
    expect(() => generateCodexMarketplace(parsed)).not.toThrow()
  })

  it("rejects invalid or missing versions", () => {
    expect(() => incrementPatchVersion("v1")).toThrow("SemVer")
    expect(() => bumpPluginVersion(MARKETPLACE, "absent")).toThrow("不存在 plugin")
  })
})