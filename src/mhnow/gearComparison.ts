import type { Build, DriftPick } from "./buildStore";
import { skillsAtGrade, type SeriesSkill } from "./skills";
import { styleFits } from "./weaponStyles";

type SkillSource = {
  key: string; skills: Record<string, SeriesSkill[]>; weaponSkills?: Record<string, SeriesSkill[]>;
  slots?: Partial<Record<"helm" | "mail" | "gloves" | "belt" | "greaves", number[]>>;
};
const ARMOR_SLOTS = ["helm", "mail", "gloves", "belt", "greaves"] as const;

export function equipmentDriftSlots(build: Build, series: SkillSource[]): number {
  return ARMOR_SLOTS.reduce((sum, slot) => sum + (series.find((item) => item.key === build.gear[slot])?.slots?.[slot]?.length ?? 0), 0);
}

/**
 * 漂流石不綁裝備：整組配裝的漂流石當成一池（各防具依部位順序串起來，含放不下的），
 * 要放回去時依頭→腳的順序填進目前裝備的洞；洞不夠的接在最後一個部位後面保留著（不計入技能），換成洞多的裝備就會自動補上。
 */
export function driftPool(build: Build): DriftPick[] {
  return ARMOR_SLOTS.flatMap((slot) => (build.drifts[slot] ?? []).filter((pick): pick is DriftPick => !!pick));
}

export function distributeDrifts(build: Build, series: SkillSource[], pool: DriftPick[]): Build {
  const drifts: Build["drifts"] = { ...build.drifts };
  let offset = 0;
  ARMOR_SLOTS.forEach((slot, index) => {
    const holes = series.find((item) => item.key === build.gear[slot])?.slots?.[slot]?.length ?? 0;
    const take = index === ARMOR_SLOTS.length - 1 ? pool.length - offset : Math.min(holes, pool.length - offset);
    const picks = pool.slice(offset, offset + take);
    offset += picks.length;
    if (picks.length) drifts[slot] = picks; else delete drifts[slot];
  });
  return { ...build, drifts };
}

/** 有放進洞裡的漂流石各給幾級（每顆 +1）。 */
export function driftSkillTotals(build: Build, series: SkillSource[]): Record<string, number> {
  const total: Record<string, number> = {};
  for (const slot of ARMOR_SLOTS) {
    const holes = series.find((item) => item.key === build.gear[slot])?.slots?.[slot]?.length ?? 0;
    for (const pick of (build.drifts[slot] ?? []).slice(0, holes)) if (pick) total[pick.skill] = (total[pick.skill] ?? 0) + 1;
  }
  return total;
}

/** Maximum native equipment skills; stones are managed separately from this comparison. */
export function equipmentSkillTotals(build: Build, series: SkillSource[]): Record<string, number> {
  const byKey = new Map(series.map((item) => [item.key, item]));
  const total: Record<string, number> = {};
  const add = (skills: Record<string, number>) => {
    for (const [name, level] of Object.entries(skills)) total[name] = (total[name] ?? 0) + level;
  };
  const [weaponKey, weaponType] = (build.gear.weapon ?? "").split("::");
  const weapon = weaponType ? byKey.get(weaponKey) : undefined;
  if (weapon) add(skillsAtGrade(weapon.weaponSkills?.[weaponType] ?? weapon.skills.weapon, 10));
  for (const slot of ARMOR_SLOTS) {
    const item = byKey.get(build.gear[slot]);
    if (!item) continue;
    add(skillsAtGrade(item.skills[slot], 10));
  }
  return total;
}

/** Preview and selection use the same replacement rule; clicking equipped gear never removes it. */
/** key 給空字串是卸下這個部位（漂流石照樣保留，換回裝備時還在）。 */
export function replaceComparisonGear(build: Build, slot: string, key: string): Build {
  if (!key) {
    if (!build.gear[slot]) return build;
    const gear = { ...build.gear };
    delete gear[slot];
    return { ...build, gear };
  }
  if (build.gear[slot] === key) return build;
  const next = { ...build, gear: { ...build.gear, [slot]: key } };
  // 換成別種武器時，原本的風格就不屬於這把武器了。
  if (slot === "weapon" && next.style && !styleFits(key.split("::")[1] ?? "", next.style)) delete next.style;
  return next;
}

export function compareSkillTotals(before: Record<string, number>, after: Record<string, number>, selected: string[] = []) {
  return [...new Set([...Object.keys(before), ...Object.keys(after), ...selected])].map((name) => ({
    name, before: before[name] ?? 0, after: after[name] ?? 0, delta: (after[name] ?? 0) - (before[name] ?? 0),
  })).sort((a, b) => Number(selected.includes(b.name)) - Number(selected.includes(a.name))
    || Math.abs(b.delta) - Math.abs(a.delta) || b.after - a.after || a.name.localeCompare(b.name, "zh-Hant"));
}
