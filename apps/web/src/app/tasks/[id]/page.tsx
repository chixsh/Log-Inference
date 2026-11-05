import { LiveTaskPage } from "@/app/tasks/[id]/live-task-page";
import { loadOtaScenePromptTemplates } from "@/lib/ota-scene-prompts.server";

export default function TaskPage() {
  const { execute } = loadOtaScenePromptTemplates();
  return <LiveTaskPage executePrompt={execute} />;
}
