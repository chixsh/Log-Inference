import { createHash, randomBytes } from "node:crypto";
import { getModel, type ModelInfo } from "@vtask/shared";

export interface ModelInjection {
  modelId: string;
  displayName: string;
  env: Record<string, string>;
  configToml: string;
  nonce: string;
  injectedAt: string;
  sha256: string;
}

/**
 * Builds the env and config.toml that a container receives.
 * The orchestrator calls inject exactly once per task, at container creation.
 */
export class ModelProviderLayer {
  readonly calls: Array<{ taskId: string; modelId: string }> = [];
  private readonly injected = new Set<string>();

  inject(taskId: string, modelId: string, injectedAt: string): ModelInjection {
    if (this.injected.has(taskId)) {
      throw new Error(`Model Provider Layer already injected config for task ${taskId}`);
    }
    const model = getModel(modelId);
    if (!model) {
      throw new Error(`Unknown model: ${modelId}`);
    }
    this.injected.add(taskId);
    this.calls.push({ taskId, modelId });
    return buildInjection(taskId, model, injectedAt);
  }

  /** Forget a task so a later id reuse can inject again. Calls stay as a history of inject(). */
  release(taskId: string): void {
    this.injected.delete(taskId);
  }
}

function buildInjection(taskId: string, model: ModelInfo, injectedAt: string): ModelInjection {
  const nonce = randomBytes(8).toString("hex");
  const configToml = [
    "# Written once at container creation by the Model Provider Layer.",
    "# Execute calls must not rewrite this file or call the provider again.",
    "",
    "[model]",
    `id = "${model.id}"`,
    `display_name = "${model.displayName}"`,
    `provider = "${model.provider}"`,
    `context_window = ${model.contextWindow}`,
    'api_base = "http://127.0.0.1:9/v1"',
    'api_key_env = "MODEL_API_KEY"',
    "",
    "[injection]",
    "once = true",
    `task_id = "${taskId}"`,
    `injected_at = "${injectedAt}"`,
    `nonce = "${nonce}"`,
    "",
  ].join("\n");
  const sha256 = createHash("sha256").update(configToml).digest("hex");
  return {
    modelId: model.id,
    displayName: model.displayName,
    nonce,
    injectedAt,
    sha256,
    configToml,
    env: {
      MODEL_ID: model.id,
      MODEL_DISPLAY_NAME: model.displayName,
      MODEL_API_BASE: "http://127.0.0.1:9/v1",
      MODEL_API_KEY: `mpl-placeholder-${nonce}`,
      MODEL_CONTEXT_WINDOW: String(model.contextWindow),
      MODEL_INJECTION_NONCE: nonce,
      MODEL_INJECTED_AT: injectedAt,
    },
  };
}
