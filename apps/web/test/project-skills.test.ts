import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { canCreateWithSkill, chooseProjectSkill } from "../src/lib/project-skills";

const page = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "../src/app/page.tsx"), "utf8");
const skillsPage = fs.readFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), "../src/app/skills/page.tsx"),
  "utf8",
);

describe("project skill catalog", () => {
  it("selects only an id from the server list and leaves an empty list without a default", () => {
    expect(chooseProjectSkill([{ id: "ota-scene-reconstruct" }], "")).toBe("ota-scene-reconstruct");
    expect(chooseProjectSkill([{ id: "ota-scene-reconstruct" }], "ota-scene-reconstruct")).toBe("ota-scene-reconstruct");
    expect(chooseProjectSkill([{ id: "ota-scene-reconstruct" }], "verify-ota-flow")).toBe("ota-scene-reconstruct");
    expect(chooseProjectSkill([], "verify-ota-flow")).toBe("");
    expect(chooseProjectSkill([], "")).toBe("");
    expect(canCreateWithSkill("")).toBe(false);
    expect(canCreateWithSkill("ota-scene-reconstruct")).toBe(true);
  });

  it("does not hardcode a skill option in the create or skills pages", () => {
    expect(page).toContain("chooseProjectSkill");
    expect(page).not.toContain("verify-ota-flow");
    expect(page).toContain("catalog?.skills");
    expect(page).toContain("This project has no readable skill package");
    expect(skillsPage).not.toContain("verify-ota-flow");
    expect(skillsPage).toContain("catalog?.skills");
  });
});
