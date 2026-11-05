import { CreateTaskForm } from "@/app/create-task-form";
import { loadOtaScenePromptTemplates } from "@/lib/ota-scene-prompts.server";

export default function CreateTaskPage() {
  return <CreateTaskForm prompts={loadOtaScenePromptTemplates()} />;
}
