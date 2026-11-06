import { describe, expect, it } from "vitest";
import { ModelProviderLayer } from "../src/model-provider.js";

describe("model provider layer", () => {
  it("builds env and config.toml once per task", () => {
    const layer = new ModelProviderLayer();
    const first = layer.inject("task-1", "qwen3-72b-instruct", "2026-11-02T00:00:00.000Z");

    expect(first.env.MODEL_ID).toBe("qwen3-72b-instruct");
    expect(first.env.MODEL_API_KEY.startsWith("mpl-placeholder-")).toBe(true);
    expect(first.env.MODEL_API_BASE).toBe("http://127.0.0.1:9/v1");
    expect(first.configToml).toContain("once = true");
    expect(first.configToml).toContain('id = "qwen3-72b-instruct"');
    expect(first.configToml).toContain(`nonce = "${first.nonce}"`);
    expect(first.sha256).toHaveLength(64);

    expect(() => layer.inject("task-1", "qwen3-72b-instruct", "2026-11-02T00:01:00.000Z")).toThrow(/already injected/);
    expect(layer.calls).toEqual([{ taskId: "task-1", modelId: "qwen3-72b-instruct" }]);

    const second = layer.inject("task-2", "qwen2.5-coder-32b", "2026-11-02T00:02:00.000Z");
    expect(second.modelId).toBe("qwen2.5-coder-32b");
    expect(layer.calls).toHaveLength(2);

    layer.release("task-1");
    expect(() => layer.inject("task-1", "qwen3-32b-instruct", "2026-11-02T00:03:00.000Z")).not.toThrow();
    expect(layer.calls).toHaveLength(3);
  });

  it("rejects an unknown model before recording an injection", () => {
    const layer = new ModelProviderLayer();
    expect(() => layer.inject("task-x", "not-a-model", "2026-11-02T00:00:00.000Z")).toThrow(/Unknown model/);
    expect(layer.calls).toHaveLength(0);
  });
});
