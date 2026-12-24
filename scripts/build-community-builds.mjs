// 抓 mhnow.me 公開的「社群 Top 100 配裝」，轉成本站格式。
//
// 資料來源：https://mhnow.me/llms-full.txt（站方給機器讀的檔，CC BY 4.0，引用請標示 MHNOW.ME）。
// 每套配裝附一個 ?load= 連結，內容是 lz-string 壓縮的 JSON：
//   [武器種類, 武器魔物, 頭, 胸, 手, 腰, 腳, { head: [洞1技能, 洞2技能], … }]
// 魔物／技能代碼（M_9_2、S_1_1 這類）站方沒公開對照表，這裡從文字表格反推：
// 同一代碼在 100 套裡對到的名稱必須一致，不一致就中止。
// 另外抓站方首頁排行榜的公開端點（幾千套），用上面的代碼表轉成本站格式。
// 輸出：
//   public/mhnow/community-builds.json   給「社群配裝」頁用
//   src/mhnow/popularSkills.json         各武器種類的熱門技能（建議配裝的「熱門使用」）
//   src/mhnow/mhnowMeCodes.json          本站系列／技能 → mhnow.me 代碼（匯出連結、讀取連結用）
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const lz = require("lz-string");
const SOURCE = "https://mhnow.me/llms-full.txt";

const WEAPON_TYPES = {
  shields_sword: "shield-sword", great_sword: "great-sword", hammer: "hammer", long_sword: "long-sword",
  light_bowgun: "light-gun", bow: "bow", dual_blades: "dual-blades", lance: "lance", charge_blade: "charge-blade",
  insect_glaive: "insect-glaive", heavy_bowgun: "heavy-gun", hunting_horn: "hunting-horn", gunlance: "gunlance", switch_axe: "switch-axe",
};
const SLOTS = [["head", "helm"], ["chest", "mail"], ["arms", "gloves"], ["waist", "belt"], ["legs", "greaves"]];
// 兩邊譯名不同的系列：mhnow.me 名稱 → 本站系列代號。
const SERIES_ALIASES = { "新年系列": "ny-24", "花環雙劍": "winter-25" };

// 兩邊技能名稱不同：mhnow.me 名稱 → 本站名稱。
const SKILL_ALIASES = { "完美蓄力釋放": "完美蓄力解放", "最有效距離威力UP": "適中距離威力UP" };
const skillZh = (text) => { const name = text.split(" / ")[0].trim(); return SKILL_ALIASES[name] ?? name; };
const zh = (text) => text.split(" / ")[0].trim();
const index = JSON.parse(await readFile("public/mhnow/series-index.json", "utf8"));
const keyByName = new Map(index.series.map((series) => [series.name, series.key]));
const nameToKey = (name) => keyByName.get(name) ?? SERIES_ALIASES[name] ?? (() => { throw new Error(`找不到系列：${name}`); })();

// 這段文字只用來學新的代碼；站方拿掉或改格式時就跳過，沿用已存的代碼表，配裝照樣從排行榜抓。
const textResponse = await fetch(process.argv[2] ?? SOURCE).catch(() => null);
const text = textResponse?.ok ? await textResponse.text() : "";
const start = text.indexOf("## 5. 社群排行配裝");
if (start < 0) console.warn("⚠️ llms-full.txt 沒有「社群排行配裝」段落（站方可能改了格式），這次不從文字學新代碼，沿用已存的代碼表。");
// Top 100 每天換，之前從文字對出來的代碼要留著（不然掉出榜的配裝就又對不到了）：先讀上次的結果，再累加。
const CODES_FILE = "src/mhnow/mhnowMeCodes.json";
const previous = await readFile(CODES_FILE, "utf8").then(JSON.parse, () => ({ series: {}, skills: {} }));
const seriesCodes = { ...previous.series }, skillCodes = { ...previous.skills };
// 站方把歷年萬聖節裝備放在同一個代碼，本站分成三個系列：要看武器種類／部位才知道是哪個（人工在 mhnow.me 畫面對過）。
const SHARED_SERIES_CODES = { M_10_9: { weapons: { "long-sword": "halloween-24", "hunting-horn": "halloween-25" }, armor: { helm: "halloween", greaves: "halloween-26" } } };
const remember = (table, key, code) => {
  if (table[key] && table[key] !== code) throw new Error(`代碼對不上：${key} 同時是 ${table[key]} 與 ${code}`);
  const owner = Object.keys(table).find((other) => other !== key && table[other] === code);
  if (owner && !SHARED_SERIES_CODES[code]) throw new Error(`代碼對不上：${code} 同時是 ${owner} 與 ${key}`);
  table[key] = code;
};

/**
 * 推得的系列代碼：Top 100 文字裡還沒出現過，但三個獨立的條件都只剩這一個答案，才列進來。
 *   1. M_屬性_序號 的「屬性」：0 無、1 火、2 水、3 雷、4 冰、5 龍、6 毒、7 麻痺、8 睡眠、9 爆破（已知 57 個全部吻合）。
 *   2. 同屬性內的序號大致照 llms-full.txt 魔物清單的順序：要落在前後已知代碼對應的魔物之間。
 *   3. 排行榜裡用到這個代碼的武器種類／防具，本站資料裡這個系列都有（已知代碼的吻合率 99%）。
 * 跑的時候會再驗一次第 3 點，不吻合就中止；之後 Top 100 文字直接對到的代碼若跟這裡不同，remember 也會中止。
 * 活動武器（M_10_x）候選太多、對不出唯一答案，所以不列；技能代碼同理，只用文字對到的。
 */
const INFERRED_SERIES = {
  "M_0_6": "banb", "M_0_12": "arzu", "M_0_15": "serg", "M_1_11": "v-mizu", "M_2_6": "almu", "M_2_7": "s-cean", "M_2_8": "amat", "M_2_9": "daim", "M_3_3": "zino",
  "M_4_8": "velk", "M_4_9": "a-somn", "M_5_5": "s-zino", "M_6_1": "puke", "M_6_7": "v-tobi", "M_7_4": "a-glav", "M_9_3": "brac",
};

// 站方沒公開、文字表格也沒出現過的代碼，由人在 mhnow.me 畫面上對過（data-source/mhnow-me-code-todo.md）。
// 之後站方新增魔物或技能，再對到新的未知代碼時，補在這裡。
const MANUAL_SERIES = { "winter-26": "M_10_12", alloy: "M_10_2", "summer-26": "M_10_7", "spring-26": "M_10_6", guardian: "M_10_8", hope: "M_10_5", leather: "M_10_1" };
const MANUAL_SKILLS = {
  "KO術": "S_1_48", "冰耐性": "S_4_17", "精靈加護": "S_4_5", "以牙還牙": "S_1_55", "團體狩獵強化【攻擊】": "S_1_13", "團體狩獵強化【防禦】": "S_4_3",
  "SP計量表加速【防禦】": "S_3_17", "追擊": "S_1_18", "砲術": "S_1_32", "迴避距離UP": "S_3_6", "SP計量表加速【借力使力】": "S_3_19", "毒屬性強化": "S_2_18",
  "愈戰愈勇": "S_1_5", "爆破屬性強化": "S_2_21", "耐震": "S_4_12", "軀幹強化": "S_3_5", "完美巧擊": "S_1_22", "怨恨": "S_1_10", "雙重打擊": "S_1_59",
  "變形強化": "S_1_33", "麻痺屬性強化": "S_2_19", "毅力": "S_4_7", "防禦": "S_4_1", "SP計量表保險": "S_4_10", "睡眠攻擊強化": "S_2_20", "不屈": "S_1_9",
  "累積狀態異常時威力UP": "S_1_29", "火耐性": "S_4_14",
};

if (start >= 0) for (const block of text.slice(start).split(/\n### #/).slice(1)) {
  const head = block.split("\n")[0].match(/^(\d+) (.+?) \/ (.+?) \| score: (\d+) \| ❤️ (\d+) \| 分享 (\d+)/);
  const load = block.match(/\?load=(\S+)/)?.[1];
  if (!head || !load) throw new Error(`格式不符：${block.slice(0, 80)}`);
  const code = JSON.parse(lz.decompressFromEncodedURIComponent(load));
  const rows = block.split("\n").filter((line) => /^\| (武器|頭部|胸部|手臂|腰部|腳部)/.test(line)).map((line) => line.split("|").slice(1, -1).map((cell) => cell.trim()));
  if (rows.length !== 6) throw new Error(`#${head[1]} 部位數不對`);
  const type = WEAPON_TYPES[code[0]];
  if (!type) throw new Error(`未知武器種類：${code[0]}`);
  // 共用代碼不靠文字對名稱（站方的名稱分不出年份），由 SHARED_SERIES_CODES 決定。
  if (!SHARED_SERIES_CODES[code[1]]) remember(seriesCodes, nameToKey(zh(rows[0][1].match(/（(.+?)）/)[1])), code[1]);
  SLOTS.forEach(([src], position) => {
    if (!SHARED_SERIES_CODES[code[position + 2]]) remember(seriesCodes, nameToKey(zh(rows[position + 1][1])), code[position + 2]);
    const cell = rows[position + 1][3];
    const names = cell === "—" || cell === "無" ? [] : cell.split(" + ").map(skillZh);
    const holes = code[7][src] ?? [];
    if (names.length !== holes.length) throw new Error(`#${head[1]} ${src} 洞數對不上`);
    holes.forEach((skillCode, hole) => remember(skillCodes, names[hole], skillCode));
  });
}

for (const [key, code] of Object.entries(MANUAL_SERIES)) remember(seriesCodes, key, code);
for (const [code, shared] of Object.entries(SHARED_SERIES_CODES)) {
  for (const key of [...Object.values(shared.weapons), ...Object.values(shared.armor)]) remember(seriesCodes, key, code);
}
for (const [name, code] of Object.entries(MANUAL_SKILLS)) remember(skillCodes, name, code);

// 第二步：站方首頁排行榜用的公開讀取端點（robots.txt 明講是渲染主內容所需，開放讀取），
// 一次就有幾千套。只留下每個代碼都認得、而且系列真的有這種武器／防具的。
const RANK_API = "https://mhnow.me/rank.php?act=rank_list";
const rank = await (await fetch(RANK_API)).json();
if (rank.status !== "success" || !Array.isArray(rank.data)) throw new Error("rank_list 格式不對");
const seriesOf = Object.fromEntries(index.series.map((series) => [series.key, series]));
// 推得的系列：用排行榜實際的用法再驗一次（武器種類、防具），吻合率不到 97% 就中止，免得錯的代碼混進來。
for (const [code, key] of Object.entries(INFERRED_SERIES)) {
  const series = seriesOf[key];
  if (!series) throw new Error(`推得的系列不存在：${code} → ${key}`);
  if (seriesCodes[key] && seriesCodes[key] !== code) throw new Error(`推得的 ${code} → ${key} 跟文字對到的 ${seriesCodes[key]} 不同，請移除這筆推論`);
  let fit = 0, total = 0;
  for (const entry of rank.data) {
    const [typeCode, weapon, ...armor] = entry.data;
    if (weapon === code) { total++; if (series.weaponTypes.includes(WEAPON_TYPES[typeCode])) fit++; }
    for (const piece of armor.slice(0, 5)) if (piece === code) { total++; if (series.hasArmor) fit++; }
  }
  if (total && fit / total < 0.97) throw new Error(`推得的 ${code} → ${key} 跟排行榜用法不吻合（${fit}/${total}），請重新檢查`);
  remember(seriesCodes, key, code);
}
// 復刻的活動武器：站方每次復刻給新代碼，本站沿用原本那個系列（數值相同），所以多一個代碼指到同一個系列。
// 匯出 mhnow.me 連結時用的還是原本的代碼（mhnowMeCodes.json）。跑的時候一樣用武器種類驗。
const RERUN_SERIES_CODES = {
  // 冬日祭 2026～2027 復刻的雷屬性弓 Wrapping Bow（去年冬祭25 的弓）
  M_10_13: "winter-25",
};
const keyByCode = Object.fromEntries(Object.entries(seriesCodes).map(([key, code]) => [code, key]));
for (const [code, key] of Object.entries(RERUN_SERIES_CODES)) {
  if (keyByCode[code] && keyByCode[code] !== key) throw new Error(`復刻代碼 ${code} 已經對到 ${keyByCode[code]}，請移除這筆`);
  if (!seriesOf[key]) throw new Error(`復刻代碼指到不存在的系列：${code} → ${key}`);
  keyByCode[code] = key;
}
const nameByCode = Object.fromEntries(Object.entries(skillCodes).map(([name, code]) => [code, name]));
// rest 的前六格（武器＋五件防具）→ 本站系列；共用代碼依武器種類／部位決定，對不到就是 undefined。
const seriesKeysOf = (rest, type) => rest.slice(0, 6).map((code, position) => {
  const shared = SHARED_SERIES_CODES[code];
  if (!shared) return keyByCode[code];
  return position === 0 ? shared.weapons[type] : shared.armor[SLOTS[position - 1][1]];
});
const builds = [];
let skipped = 0;
// 跳過的明細：跑完印出來，才知道要補哪個代碼或核對哪個組合。
const unknownCodes = new Map(), unknownSkills = new Map(), unknownTypes = new Map(), weaponMismatch = new Map(), noArmor = new Map();
const tally = (table, key) => table.set(key, (table.get(key) ?? 0) + 1);
const printTally = (title, table) => {
  if (!table.size) return;
  console.log(`\n${title}`);
  for (const [key, count] of [...table].sort((a, b) => b[1] - a[1])) console.log(`  ${key}：${count}`);
};
const explainSkip = (entry, type, keys, holes) => {
  const [typeCode, ...rest] = entry.data;
  if (!type) tally(unknownTypes, String(typeCode));
  for (const code of new Set(rest.slice(0, 6).filter((_, position) => !keys[position]))) {
    const list = unknownCodes.get(code) ?? [];
    list.push(`https://mhnow.me/?load=${lz.compressToEncodedURIComponent(JSON.stringify(entry.data))}`);
    unknownCodes.set(code, list);
  }
  SLOTS.forEach(([src], position) => (rest[6]?.[src] ?? []).forEach((code, hole) => { if (!holes[position][hole]) tally(unknownSkills, code); }));
  const weapon = seriesOf[keys[0]];
  if (weapon && type && !weapon.weaponTypes.includes(type)) tally(weaponMismatch, `${weapon.key} ${weapon.name} × ${type}`);
  for (const key of keys.slice(1)) if (seriesOf[key] && !seriesOf[key].hasArmor) tally(noArmor, `${key} ${seriesOf[key].name}`);
};
for (const entry of rank.data) {
  const [typeCode, ...rest] = entry.data;
  const type = WEAPON_TYPES[typeCode], drifted = rest[6];
  // rest[7] 是這把武器選的風格代號（"none" 表示沒選；舊資料可能沒有這格，或放的是別的東西）。
  const style = typeof rest[7] === "string" && rest[7] !== "none" ? rest[7] : undefined;
  const keys = seriesKeysOf(rest, type);
  const holes = SLOTS.map(([src]) => (drifted?.[src] ?? []).map((code) => nameByCode[code]));
  const weaponSeries = seriesOf[keys[0]];
  if (!type || keys.includes(undefined) || holes.flat().includes(undefined) || !weaponSeries?.weaponTypes.includes(type)
    || keys.slice(1).some((key) => !seriesOf[key].hasArmor)) { skipped++; explainSkip(entry, type, keys, holes); continue; }
  const gear = { weapon: `${keys[0]}::${type}` }, drifts = {};
  SLOTS.forEach(([, slot], position) => { gear[slot] = keys[position + 1]; drifts[slot] = holes[position]; });
  builds.push({ likes: entry.likes, unlikes: entry.unlikes, shares: entry.count, time: entry.first_time, type, gear, drifts, ...(style ? { style } : {}) });
}
// 站方的 score 欄位不是按讚數（跟 Top 100 的分數也對不上）。預設排序＝按讚數多到少（rank 就是這個名次），
// 畫面上另外可以切成依 time（首次分享的時間，秒）排的「最新」。
builds.sort((a, b) => b.likes - a.likes || a.unlikes - b.unlikes || b.shares - a.shares);
builds.forEach((build, position) => { build.rank = position + 1; });

// 各武器種類的熱門技能：固有技能（武器＋五件防具 G10 的技能）與漂流石技能，各取使用率前 15 名。
// 使用率＝有這個技能的配裝佔該武器種類配裝的比例；少於 MIN_BUILDS 套的武器種類不算，沿用手動快照。
// 多留幾個：畫面上會再把不合武器屬性的技能（例如爆破弓的冰屬性強化）濾掉，再取前 10。
const MIN_BUILDS = 20, TOP = 15;
const grade10 = (entries = []) => entries.filter((entry) => entry.style === undefined)
  .filter((entry) => entry.levels.some((level) => level.grade <= 10)).map((entry) => entry.skill);
const popular = {};
for (const type of new Set(builds.map((build) => build.type))) {
  const group = builds.filter((build) => build.type === type);
  if (group.length < MIN_BUILDS) continue;
  const own = new Map(), drift = new Map();
  const bump = (table, names) => { for (const name of new Set(names)) table.set(name, (table.get(name) ?? 0) + 1); };
  for (const build of group) {
    const [weaponKey] = build.gear.weapon.split("::");
    const weapon = seriesOf[weaponKey];
    bump(own, [...grade10(weapon.weaponSkills?.[type] ?? weapon.skills.weapon),
      ...SLOTS.flatMap(([, slot]) => grade10(seriesOf[build.gear[slot]].skills[slot]))]);
    bump(drift, Object.values(build.drifts).flat());
  }
  const top = (table) => [...table].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "zh-Hant")).slice(0, TOP).map(([name]) => name);
  popular[type] = { builds: group.length, skills: top(own), drifts: top(drift) };
}
await writeFile("src/mhnow/popularSkills.json", JSON.stringify(popular, null, 1) + "\n");

// 跟上次存的資料比，看這次有沒有新東西（排程跑完看 Actions 的摘要就知道有沒有抓到新配裝）。
const signature = (build) => JSON.stringify([build.gear, build.drifts]);
let savedBefore = new Set();
try { savedBefore = new Set(JSON.parse(await readFile("public/mhnow/community-builds.json", "utf8")).builds.map(signature)); } catch { /* 第一次抓 */ }
const current = new Set(builds.map(signature));
const added = [...current].filter((key) => !savedBefore.has(key)).length;
const removed = [...savedBefore].filter((key) => !current.has(key)).length;
const newest = Math.max(...builds.map((build) => build.time ?? 0));

await writeFile("public/mhnow/community-builds.json", JSON.stringify({
  source: "https://mhnow.me/", license: "CC BY 4.0（MHNOW.ME）", fetchedAt: new Date().toISOString(),
  // 站方排行榜總套數：頁面用來說明收錄了多少、其餘為什麼還沒列。
  rankTotal: rank.data.length, builds,
}) + "\n");
const sorted = (table) => Object.fromEntries(Object.entries(table).sort(([a], [b]) => a.localeCompare(b)));
await writeFile(CODES_FILE, JSON.stringify({
  weaponTypes: Object.fromEntries(Object.entries(WEAPON_TYPES).map(([code, type]) => [type, code])),
  series: sorted(seriesCodes), sharedSeries: SHARED_SERIES_CODES, skills: sorted(skillCodes),
}, null, 1) + "\n");
console.log(`抓取時間 ${new Date().toISOString()}；站方最新一筆配裝 ${new Date(newest * 1000).toISOString()}；跟上次存的資料比：新增 ${added} 套、移除 ${removed} 套`);
console.log(`${rank.data.length} 套裡留下 ${builds.length} 套（${skipped} 套有認不得的代碼）；系列代碼 ${Object.keys(seriesCodes).length}、技能代碼 ${Object.keys(skillCodes).length}`);
for (const [code, links] of unknownCodes) {
  console.log(`\n未知系列代碼 ${code}：${links.length} 套，點開對照後補進 MANUAL_SERIES`);
  links.slice(0, 5).forEach((link) => console.log(`  ${link}`));
}
printTally("未知技能代碼（補進 MANUAL_SKILLS）", unknownSkills);
printTally("未知武器種類（補進 WEAPON_TYPES）", unknownTypes);
printTally("系列沒有這種武器（一套可能同時有其他原因）", weaponMismatch);
printTally("系列沒有防具", noArmor);
