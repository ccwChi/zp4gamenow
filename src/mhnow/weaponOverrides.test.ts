import { expect, it } from "vitest";
import { gearIcon, splitWeaponTiles, weaponTitle } from "./weaponOverrides";

it("names only the overridden weapon of a series", () => {
  expect(weaponTitle("winter-25", "dual-blades", "冬祭25", "雙劍")).toBe("花環雙劍");
  expect(weaponTitle("winter-25", "bow", "冬祭25", "弓")).toBe("包裝禮物弓");
});

it("uses the weapon's icon, falling back to the series icon", () => {
  const icons = { kulu: "/kulu.webp" };
  expect(gearIcon(icons, "winter-25::dual-blades")).toBe("/mhnow/monsters/twin_wreathes.webp");
  expect(gearIcon(icons, "winter-25::bow")).toBe("/mhnow/monsters/winter-25-bow.webp");
  expect(gearIcon(icons, "kulu::bow")).toBe("/kulu.webp");
  expect(gearIcon(icons, "kulu::armor")).toBe("/kulu.webp");
});

it("splits event series with named weapons into one tile per weapon", () => {
  const series = [
    { key: "winter-25", name: "冬祭25", weaponTypes: ["dual-blades", "bow"] },
    { key: "winter-26", name: "冬祭26", weaponTypes: ["shield-sword"] },
    { key: "rathi", name: "火龍", weaponTypes: ["bow", "great-sword"] },
  ];
  const { tiles, icons } = splitWeaponTiles(series, { "winter-25": "/bow.webp" }, (type) => type);
  expect(tiles.map((tile) => [tile.key, tile.name])).toEqual([
    ["winter-25::dual-blades", "花環雙劍"], ["winter-25::bow", "包裝禮物弓"], ["winter-26", "雪鏟"], ["rathi", "火龍"],
  ]);
  expect(icons["winter-25::dual-blades"]).toBe("/mhnow/monsters/twin_wreathes.webp");
  expect(icons["winter-25::bow"]).toBe("/mhnow/monsters/winter-25-bow.webp");
});
