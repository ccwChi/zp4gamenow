import { expect, it } from "vitest";
import { compareSkillTotals, distributeDrifts, driftPool, driftSkillTotals, equipmentDriftSlots, equipmentSkillTotals, replaceComparisonGear } from "./gearComparison";
import { initialBuildState, setOwnedGrade, updateBuild, gearId } from "./buildStore";

const series: Parameters<typeof equipmentSkillTotals>[1] = [
  { key: "a", skills: {
    helm: [{ skill: "攻擊", levels: [{ grade: 2, level: 1 }, { grade: 8, level: 2 }] }],
    mail: [{ skill: "看破", levels: [{ grade: 4, level: 2 }] }],
    weapon: [{ skill: "攻擊", levels: [{ grade: 2, level: 1 }] }],
  }, weaponSkills: { bow: [{ skill: "集中", levels: [{ grade: 4, level: 3 }] }] }, slots: { helm: [5, 8], mail: [5] } },
  { key: "b", skills: { helm: [{ skill: "看破", levels: [{ grade: 6, level: 3 }] }] }, slots: { helm: [5] } },
];
const equipped = () => ({ ...initialBuildState().builds[0], gear: { weapon: "a::bow", helm: "a", mail: "a" },
  drifts: { helm: [{ skill: "攻擊", color: "" }, { skill: "連擊", color: "" }], mail: [{ skill: "攻擊", color: "" }] },
});

it("totals native gear and weapon overrides without counting selected stones", () => {
  expect(equipmentSkillTotals(equipped(), series)).toEqual({ 集中: 3, 攻擊: 2, 看破: 2 });
  expect(equipmentSkillTotals(initialBuildState().builds[0], series)).toEqual({});
});

it("replaces native skills without changing the source or stored stones", () => {
  const build = equipped();
  const preview = replaceComparisonGear(build, "helm", "b");
  expect(preview.gear.helm).toBe("b");
  expect(build.gear.helm).toBe("a");
  expect(preview.gear.weapon).toBe(build.gear.weapon);
  expect(preview.drifts).toBe(build.drifts);
  expect(equipmentSkillTotals(preview, series)).toEqual({ 集中: 3, 看破: 5 });
  expect(replaceComparisonGear(build, "helm", "a")).toBe(build);
  const removed = replaceComparisonGear(build, "helm", "");
  expect("helm" in removed.gear).toBe(false);
  expect(removed.drifts).toBe(build.drifts);
  expect(replaceComparisonGear(removed, "helm", "")).toBe(removed);
  const differences = compareSkillTotals(equipmentSkillTotals(build, series), equipmentSkillTotals(preview, series), ["看破", "心眼"]);
  expect(differences.slice(0, 2).map((item) => item.name)).toEqual(["看破", "心眼"]);
  expect(differences).toEqual(expect.arrayContaining([
    { name: "看破", before: 2, after: 5, delta: 3 },
    { name: "攻擊", before: 2, after: 0, delta: -2 },
    { name: "心眼", before: 0, after: 0, delta: 0 },
  ]));
});

it("uses the same totals after the real selection synchronizes owned grades", () => {
  const build = equipped();
  const state = setOwnedGrade({ active: build.id, builds: [build] }, gearId("helm", "b::armor"), "6-1");
  const preview = replaceComparisonGear(build, "helm", "b");
  const applied = updateBuild(state, build.id, (current) => replaceComparisonGear(current, "helm", "b"));
  expect(applied.builds[0].pieces.helm.current).toBe("6-1");
  expect(equipmentSkillTotals(applied.builds[0], series)).toEqual(equipmentSkillTotals(preview, series));
  expect(applied.builds[0].drifts).toEqual(build.drifts);
});

it("switches weapon types using their own skills and ignores stones on empty equipment", () => {
  const build = equipped();
  const switched = replaceComparisonGear(build, "weapon", "a::hammer");
  expect(equipmentSkillTotals(switched, series)).toEqual({ 攻擊: 3, 看破: 2 });
  const emptySlot = { ...build, gear: { weapon: "missing::bow", helm: "missing" } };
  expect(equipmentSkillTotals(emptySlot, series)).toEqual({});
});

it("counts available holes independently of equipped stones and updates after replacement", () => {
  expect(equipmentDriftSlots(equipped(), series)).toBe(3);
  expect(equipmentDriftSlots(replaceComparisonGear(equipped(), "helm", "b"), series)).toBe(2);
  expect(equipmentDriftSlots(initialBuildState().builds[0], series)).toBe(0);
});


it("drops a weapon style that does not belong to the new weapon type", () => {
  const build = { ...equipped(), style: "absolute_power_shot" };
  expect(replaceComparisonGear(build, "weapon", "a::bow").style).toBe("absolute_power_shot");
  expect(replaceComparisonGear(build, "weapon", "a::hammer").style).toBeUndefined();
  expect(replaceComparisonGear(build, "helm", "b").style).toBe("absolute_power_shot");
});

it("treats drift stones as one pool and refills holes in slot order", () => {
  const holes: Parameters<typeof distributeDrifts>[1] = [
    { key: "two", skills: {}, slots: { helm: [1, 2], mail: [1, 2] } },
    { key: "one", skills: {}, slots: { helm: [1], mail: [1] } },
  ];
  const pick = (skill: string) => ({ skill, color: "" });
  const base = initialBuildState().builds[0];
  const build = { ...base, gear: { helm: "two", mail: "one" } };
  const placed = distributeDrifts(build, holes, [pick("a"), pick("b"), pick("c"), pick("d")]);
  expect(placed.drifts.helm?.map((item) => item?.skill)).toEqual(["a", "b"]);
  expect(placed.drifts.mail?.map((item) => item?.skill)).toEqual(["c"]);
  // 放不下的接在最後一個部位後面保留，不計入技能。
  expect(placed.drifts.greaves?.map((item) => item?.skill)).toEqual(["d"]);
  expect(driftPool(placed).map((item) => item.skill)).toEqual(["a", "b", "c", "d"]);
  expect(driftSkillTotals(placed, holes)).toEqual({ a: 1, b: 1, c: 1 });
  // 換成洞多的裝備，保留的那顆自動補上。
  const upgraded = distributeDrifts({ ...placed, gear: { helm: "two", mail: "two" } }, holes, driftPool(placed));
  expect(driftSkillTotals(upgraded, holes)).toEqual({ a: 1, b: 1, c: 1, d: 1 });
  expect(upgraded.drifts.greaves).toBeUndefined();
});
