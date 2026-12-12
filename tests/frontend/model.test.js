import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MAP, REGIONS, communityCharacter, matches, layoutCharacters, regionFor } from "../../frontend/src/model.js";

const source = JSON.parse(readFileSync(new URL("../../data/snapshot.json", import.meta.url), "utf8"));
const characters = source.characters.map(communityCharacter);
const filters = { query: "", type: "All", trait: "All", scope: "all" };

test("each legend marker selects exactly the characters marked in the source", () => {
  const markers = { "🤝": "Support", "🧩": "Needs artifact", "👑": "Leadership", "📆": "Seasonal uniform", "😈": "Easy PvE" };
  for (const [marker, trait] of Object.entries(markers)) {
    const expected = characters.filter((character) => character.raw.includes(marker)).map((character) => character.id);
    const actual = characters.filter((character) => matches(character, { ...filters, traits: [trait] })).map((character) => character.id);
    assert.deepEqual(actual, expected, marker);
  }
});

test("multiple trait selections intersect with type, mode and search without changing positions", () => {
  const points = layoutCharacters(characters);
  const selected = { ...filters, query: "", type: "Universal", scope: "pvp", traits: ["Support", "Needs artifact", "Leadership"] };
  const expected = points.filter((character) => character.type === "Universal" && character.pvp !== null
    && ["🤝", "🧩", "👑"].every((marker) => character.raw.includes(marker)));
  const actual = points.filter((character) => matches(character, selected));
  assert.ok(actual.length > 0);
  assert.deepEqual(actual, expected);
  assert.deepEqual(points.filter((character) => matches(character, { ...filters, traits: [] })), points);
});

test("every source character has exactly one dot, including both central groups and Meme Tier", () => {
  const points = layoutCharacters(characters);
  assert.equal(points.length, characters.length);
  assert.equal(new Set(points.map((point) => point.id)).size, characters.length);
  assert.deepEqual(new Set(points.map((point) => point.id)), new Set(characters.map((character) => character.id)));
  for (const group of ["pve", "pvp", "beyond", "support", "meme"]) {
    assert.equal(points.filter((point) => point.group === group).length, characters.filter((character) => character.group === group).length);
  }
});

test("the central Beyond Meta group is strong in both modes, including legacy cache data", () => {
  const jean = communityCharacter({ id: "jean-grey", group: "beyond", sourceTier: "Beyond Meta", pve: null, pvp: null });
  assert.equal(jean.pve, "Beyond Meta");
  assert.equal(jean.pvp, "Beyond Meta");
  assert.equal(matches({ ...jean, name: "Jean Grey", type: "Universal", traits: [] }, { ...filters, scope: "both" }), true);
});

test("support is included in both-mode filters while preserving its separate source group", () => {
  const support = characters.find((character) => character.group === "support");
  assert.equal(support.pve, "Beyond Meta");
  assert.equal(support.pvp, "Beyond Meta");
  assert.equal(regionFor(support).key, "central");
});

test("PvE tiers improve rightward, PvP tiers improve upward, and both end at the upper right", () => {
  const tiers = ["Useable", "Useful", "Low Meta", "High Meta"];
  const points = layoutCharacters(characters);
  const pve = tiers.map((tier) => points.filter((point) => point.region === `pve-${tier}`));
  const pvp = tiers.map((tier) => points.filter((point) => point.region === `pvp-${tier}`));
  for (let i = 1; i < tiers.length; i++) {
    assert.ok(Math.min(...pve[i].map((point) => point.x)) > Math.max(...pve[i - 1].map((point) => point.x)));
    assert.ok(Math.max(...pvp[i].map((point) => point.y)) < Math.min(...pvp[i - 1].map((point) => point.y)));
  }
  const both = points.filter((point) => point.region === "central");
  assert.ok(Math.min(...both.map((point) => point.x)) > Math.max(...pve.at(-1).map((point) => point.x)));
  assert.ok(Math.max(...both.map((point) => point.y)) < Math.min(...pvp.at(-1).map((point) => point.y)));
});

test("no circles overlap, and every character is inside the same scatter plot", () => {
  const points = layoutCharacters(characters);
  for (const point of points) {
    assert.ok(point.x - point.radius >= MAP.left, point.name);
    assert.ok(point.x + point.radius <= MAP.width - MAP.right, point.name);
    assert.ok(point.y - point.radius >= MAP.top, point.name);
    assert.ok(point.y + point.radius <= MAP.height - MAP.bottom, point.name);
  }
  for (let i = 0; i < points.length; i++) for (let j = i + 1; j < points.length; j++) {
    assert.ok(Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y) > points[i].radius + points[j].radius,
      `${points[i].name} overlaps ${points[j].name}`);
  }
});

test("filters intersect without changing the position of remaining dots", () => {
  const points = layoutCharacters(characters);
  const storm = points.find((point) => point.id === "storm");
  const visible = points.filter((point) => matches(point, { ...filters, query: " storm ", type: "Blast", trait: "Support", scope: "pve" }));
  assert.ok(visible.some((point) => point.id === "storm"));
  assert.equal(visible.find((point) => point.id === "storm").x, storm.x);
  assert.equal(matches(storm, { ...filters, type: "Speed" }), false);
  assert.equal(matches(storm, { ...filters, scope: "pvp" }), false);
});

test("moving a character to a new source tier changes region without losing identity", () => {
  const storm = characters.find((character) => character.id === "storm");
  assert.equal(regionFor(storm).key, "pve-Low Meta");
  assert.equal(regionFor({ ...storm, sourceTier: "High Meta" }).key, "pve-High Meta");
  assert.equal(layoutCharacters([{ ...storm, sourceTier: "High Meta" }])[0].id, storm.id);
});

test("every source row has a distinct, correctly ordered coordinate in every group", () => {
  const points = layoutCharacters(characters);
  for (const region of REGIONS) {
    const members = points.filter((point) => point.region === region.key).sort((a, b) => a.sourceRow - b.sourceRow);
    for (let i = 1; i < members.length; i++) {
      const [better, worse] = [members[i - 1], members[i]];
      if (region.group !== "pvp") assert.ok(better.x > worse.x, `${better.name} must be right of ${worse.name}`);
      if (region.group === "pvp" || region.key === "central") assert.ok(better.y < worse.y, `${better.name} must be above ${worse.name}`);
      assert.equal(worse.columnRank, better.columnRank + 1);
    }
  }
});

test("the entire stronger tier outranks the next weaker tier, across all PvE/PvP characters", () => {
  const points = layoutCharacters(characters);
  for (const mode of ["pve", "pvp"]) {
    const ordered = points.filter((point) => point.group === mode).sort((a, b) => a.modeRank - b.modeRank);
    for (let i = 1; i < ordered.length; i++) {
      assert.equal(ordered[i].modeRank, ordered[i - 1].modeRank + 1);
      assert.ok(mode === "pve" ? ordered[i - 1].x > ordered[i].x : ordered[i - 1].y < ordered[i].y,
        `${ordered[i - 1].name} must outrank ${ordered[i].name}`);
    }
  }
});

test("user example: Galactus is first, Stryfe last in High Meta, and Stryfe still outranks Wasp", () => {
  const points = layoutCharacters(characters);
  const get = (id) => points.find((point) => point.id === id);
  const galactus = get("galactus"), stryfe = get("stryfe"), wasp = get("wasp");
  assert.equal(galactus.rankInTier, 1);
  assert.equal(stryfe.rankInTier, stryfe.tierSize);
  assert.equal(wasp.rankInTier, 1);
  assert.equal(wasp.modeRank, stryfe.modeRank + 1);
  assert.ok(galactus.y < stryfe.y);
  assert.ok(stryfe.y < wasp.y);
});

test("central characters are higher and farther right than every specialist", () => {
  const points = layoutCharacters(characters);
  const center = points.filter((point) => point.region === "central");
  const pve = points.filter((point) => point.group === "pve");
  const pvp = points.filter((point) => point.group === "pvp");
  assert.ok(Math.min(...center.map((point) => point.x)) > Math.max(...pve.map((point) => point.x)));
  assert.ok(Math.max(...center.map((point) => point.y)) < Math.min(...pvp.map((point) => point.y)));
});

test("a source row swap changes the plotted ranks without depending on input array order", () => {
  const altered = characters.map((character) => ({ ...character,
    sourceCell: character.id === "galactus" ? "F19" : character.id === "stryfe" ? "F5" : character.sourceCell }));
  const points = layoutCharacters(altered.reverse());
  const galactus = points.find((point) => point.id === "galactus");
  const stryfe = points.find((point) => point.id === "stryfe");
  assert.equal(stryfe.rankInTier, 1);
  assert.equal(galactus.rankInTier, galactus.tierSize);
  assert.ok(stryfe.y < galactus.y);
});

test("changing cosmetic spread cannot change any source rank or ranked-axis coordinate", () => {
  const original = layoutCharacters(characters);
  const differentSpread = layoutCharacters(characters.map((character) => ({ ...character, id: `different-spread-${character.id}` })));
  const byCell = new Map(differentSpread.map((point) => [point.sourceCell, point]));
  let spreadChanged = false;
  for (const point of original) {
    const changed = byCell.get(point.sourceCell);
    assert.equal(changed.rankInTier, point.rankInTier, point.name);
    assert.equal(changed.modeRank, point.modeRank, point.name);
    assert.equal(changed.columnRank, point.columnRank, point.name);
    if (point.group === "pvp") assert.equal(changed.y, point.y, point.name);
    else assert.equal(changed.x, point.x, point.name);
    if (point.region === "central") assert.equal(changed.y, point.y, point.name);
    else if (changed.x !== point.x || changed.y !== point.y) spreadChanged = true;
  }
  assert.ok(spreadChanged, "The visual spread must actually change for this check to be meaningful.");
});
