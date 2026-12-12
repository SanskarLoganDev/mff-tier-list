// Source ranks, chart coordinates and filters; independent of the browser DOM.
export const TIERS = ["Useable", "Useful", "Low Meta", "High Meta", "Beyond Meta"];
export const COLORS = { Combat: "#cf4549", Blast: "#2878bf", Speed: "#26835a", Universal: "#8554b5", Unknown: "#657080" };
export const MAP = { width: 1100, height: 680, left: 96, right: 30, top: 26, bottom: 92 };
export const DOT_RADIUS = 4;
export const TICKS = [
  { label: "Meme", value: 0 }, { label: "Useable", value: .14 },
  { label: "Useful", value: .31 }, { label: "Low Meta", value: .48 },
  { label: "High Meta", value: .65 }, { label: "Beyond Meta", value: .82 },
];

// Group metadata only. There are no spatial boxes or per-group dot grids.
export const REGIONS = [
  ...["pve", "pvp"].flatMap((group) => TIERS.slice(0, 4).map((tier) => ({ key: `${group}-${tier}`, group, tier }))),
  { key: "central", groups: ["beyond", "support"] }, { key: "meme", group: "meme" },
];
export const regionFor = (character) => REGIONS.find((group) =>
  (group.group === character.group || group.groups?.includes(character.group)) && (!group.tier || group.tier === character.sourceTier));

export function communityCharacter(character) {
  const both = ["beyond", "support"].includes(character.group);
  return { ...character, pve: both ? "Beyond Meta" : character.group === "pve" ? character.sourceTier : null,
    pvp: both ? "Beyond Meta" : character.group === "pvp" ? character.sourceTier : null };
}

export function matches(character, { query, type, trait = "All", traits = [], scope }) {
  return (!query || character.name.toLowerCase().includes(query.trim().toLowerCase()))
    && (type === "All" || character.type === type)
    && (trait === "All" || character.traits.includes(trait))
    && traits.every((selected) => character.traits.includes(selected))
    && (scope === "all" || (scope === "pve" && character.pve !== null)
      || (scope === "pvp" && character.pvp !== null)
      || (scope === "both" && character.pve !== null && character.pvp !== null));
}

export const chartX = (position) => MAP.left + position * (MAP.width - MAP.left - MAP.right);
export const chartY = (position) => MAP.height - MAP.bottom - position * (MAP.height - MAP.top - MAP.bottom);

function spread(id) {
  // Stable visual spread on the unspecified axis; it does not change source rank.
  let value = 2166136261;
  for (const letter of id) value = Math.imul(value ^ letter.charCodeAt(0), 16777619);
  return (value >>> 0) / 4294967295;
}

export function layoutCharacters(characters) {
  const row = (character) => Number(character.sourceCell.match(/\d+$/)[0]);
  const modeLists = Object.fromEntries(["pve", "pvp"].map((mode) => [mode,
    characters.filter((character) => character.group === mode)
      .sort((a, b) => TIERS.indexOf(b.sourceTier) - TIERS.indexOf(a.sourceTier) || row(a) - row(b))]));
  const points = [];
  for (const group of REGIONS) {
    const members = characters.filter((character) => regionFor(character)?.key === group.key).sort((a, b) => row(a) - row(b));
    members.forEach((character, index) => {
      const fraction = 1 - (index + 1) / (members.length + 1);
      const primary = group.key === "central" ? .82 + .18 * fraction
        : group.key === "meme" ? .14 * fraction
        : .14 + .17 * (TIERS.indexOf(character.sourceTier) + fraction);
      const secondary = group.key === "meme" ? .015 + .105 * spread(character.id)
        : primary * (.12 + .60 * spread(character.id));
      let x = chartX(group.group === "pvp" ? secondary : primary);
      let y = chartY(group.key === "central" || group.group === "pvp" ? primary : secondary);

      // Move only the visual spread if two circles touch. The ranked coordinate
      // is fixed, so neither row order nor whole-tier precedence can change.
      if (group.key !== "central") {
        const original = group.group === "pvp" ? x : y;
        for (let attempt = 0; attempt < 100; attempt++) {
          const offset = attempt === 0 ? 0 : Math.ceil(attempt / 2) * 9 * (attempt % 2 ? 1 : -1);
          const candidate = original + offset;
          if (group.group === "pvp") x = candidate; else y = candidate;
          if (x < MAP.left + 3.5 || x > MAP.width - MAP.right - 3.5
            || y < MAP.top + 3.5 || y > MAP.height - MAP.bottom - 3.5) continue;
          if (points.every((point) => Math.hypot(point.x - x, point.y - y) >= 8.5)) break;
        }
      }
      const peers = members.filter((member) => member.group === character.group);
      // Keep existing coordinates, including edge dots, when increasing size.
      const radius = Math.min(DOT_RADIUS, x - MAP.left, MAP.width - MAP.right - x,
        y - MAP.top, MAP.height - MAP.bottom - y);
      points.push({ ...character, region: group.key, x, y, radius,
        sourceRow: row(character), rankInTier: peers.findIndex((member) => member.id === character.id) + 1,
        tierSize: peers.length, columnRank: index + 1, columnSize: members.length,
        modeRank: modeLists[character.group] ? modeLists[character.group].findIndex((member) => member.id === character.id) + 1 : null });
    });
  }
  return points;
}
