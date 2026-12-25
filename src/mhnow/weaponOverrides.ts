/**
 * 同一個系列有好幾種武器、其中一種有自己的名稱與圖示時（例如冬祭25 的雙劍叫「花環雙劍」，弓仍是冬祭25），
 * 畫面上都改用這裡的名稱與圖示。鍵是 "系列::武器種類"（跟配裝的武器值同格式）。
 */
// icon 可省略：沒有專屬圖示時用系列圖示（monster-icons.json）。
export const WEAPON_OVERRIDES: Record<string, { name: string; icon?: string }> = {
  "winter-25::dual-blades": { name: "花環雙劍", icon: "/mhnow/monsters/twin_wreathes.webp" },
  "winter-25::bow": { name: "包裝禮物弓", icon: "/mhnow/monsters/winter-25-bow.webp" },
  "winter-26::shield-sword": { name: "雪鏟", icon: "/mhnow/monsters/winter-26-shield_sword.webp" },
  "halloween-24::long-sword": { name: "禍鐮瓦爾納烏斯", icon: "/mhnow/monsters/halloween-long_sword.png" },
  "halloween-25::hunting-horn": { name: "骸骨之笛", icon: "/mhnow/monsters/halloween-hunting_horn.png" },
};

/** 系列名稱：該武器種類有專屬名稱就用它。 */
export const weaponSeriesName = (key: string, type: string, name: string | undefined) => WEAPON_OVERRIDES[`${key}::${type}`]?.name ?? name ?? "";

/** 完整標題：有專屬名稱就只顯示名稱（不會變成「花環雙劍雙劍」），否則是「系列名＋種類名」。 */
export const weaponTitle = (key: string, type: string, seriesName: string, typeName: string) => WEAPON_OVERRIDES[`${key}::${type}`]?.name ?? `${seriesName}${typeName}`;

/** 裝備圖示；gearKey 是 "系列::武器種類"、"系列::armor" 或 "系列"。 */
export const gearIcon = (icons: Record<string, string>, gearKey: string): string | undefined => WEAPON_OVERRIDES[gearKey]?.icon ?? icons[gearKey.split("::")[0]];

/** 系列圖示表：該武器種類有專屬圖示時，蓋掉這個系列的圖示（回傳新的表，不改原本的）。 */
export const iconsForWeapon = (icons: Record<string, string>, type: string) => {
  const entries = Object.entries(WEAPON_OVERRIDES).filter(([id, value]) => id.endsWith(`::${type}`) && value.icon);
  return entries.length ? { ...icons, ...Object.fromEntries(entries.map(([id, value]) => [id.split("::")[0], value.icon!])) } : icons;
};

/**
 * 選武器時的格子：系列裡有武器設了專屬名稱（WEAPON_OVERRIDES），就拆成一把一格，鍵是 "系列::武器種類"，
 * 名稱、圖示用那把武器的（例如冬祭25 拆成花環雙劍、包裝禮物弓）。只有一種武器的系列不拆，只換名稱。
 * 回傳新的系列清單與補上這些格子圖示的圖示表。
 */
export function splitWeaponTiles<Item extends { key: string; name: string; weaponTypes: string[] }>(
  series: Item[], icons: Record<string, string>, typeName: (type: string) => string,
): { tiles: Item[]; icons: Record<string, string> } {
  const tileIcons = { ...icons };
  const tiles = series.flatMap((item) => {
    if (!item.weaponTypes.some((type) => WEAPON_OVERRIDES[`${item.key}::${type}`])) return [item];
    if (item.weaponTypes.length === 1) {
      const icon = WEAPON_OVERRIDES[`${item.key}::${item.weaponTypes[0]}`]?.icon;
      if (icon) tileIcons[item.key] = icon;
      return [{ ...item, name: weaponSeriesName(item.key, item.weaponTypes[0], item.name) }];
    }
    return item.weaponTypes.map((type) => {
      const key = `${item.key}::${type}`;
      const icon = WEAPON_OVERRIDES[key]?.icon ?? icons[item.key];
      if (icon) tileIcons[key] = icon;
      return { ...item, key, name: weaponTitle(item.key, type, item.name, typeName(type)), weaponTypes: [type] };
    });
  });
  return { tiles, icons: tileIcons };
}
