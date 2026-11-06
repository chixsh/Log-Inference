export interface CatalogSkill {
  id: string;
}

/** Keep the current choice only when this response still lists it. An empty catalog has no default. */
export function chooseProjectSkill(skills: CatalogSkill[], current: string): string {
  if (skills.some((item) => item.id === current)) return current;
  return skills[0]?.id ?? "";
}

export function canCreateWithSkill(skill: string): boolean {
  return skill.length > 0;
}
