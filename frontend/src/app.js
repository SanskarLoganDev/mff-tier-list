// Browser rendering, interactions and read-only API refresh.
import { MAP, TICKS, chartX, chartY, COLORS, communityCharacter, matches, layoutCharacters, regionFor } from "./model.js";

const $ = (selector) => document.querySelector(selector);
const escape = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const state = { query: "", type: "All", traits: [], scope: "all" };
let data = null;
let points = [];
let busy = false;
let selectedId = null;
let hoveredId = null;

const characterById = (id) => points.find((character) => character.id === id);
const initials = (name) => name.split(/[\s-]+/).filter(Boolean).slice(0, 2).map((word) => word[0]).join("");
function portrait(character, large = false) {
  return `<span class="portrait ${large ? "large" : ""}" style="--type-color:${COLORS[character.type] || COLORS.Unknown}"><span>${escape(initials(character.name))}</span>${character.portrait ? `<img src="${escape(character.portrait)}" alt="" referrerpolicy="no-referrer">` : ""}</span>`;
}

function sourceLabel(character) {
  if (character.group === "beyond") return "Beyond Meta · strong in PvE & PvP";
  if (character.group === "support") return "Support Beyond Meta · top supports";
  if (character.group === "meme") return "Meme Tier";
  return `${character.group.toUpperCase()} · ${character.sourceTier}`;
}

function rankLabel(character) {
  const mode = character.group === "pve" ? "PvE" : "PvP";
  const inTier = `#${character.rankInTier} of ${character.tierSize} in ${character.sourceTier === "Meme Tier" ? "Meme Tier" : character.group === "support" ? "top supports" : character.sourceTier}`;
  if (character.modeRank) return `${inTier} · ${mode} columns #${character.modeRank}`;
  if (character.group === "meme") return inTier;
  return `${inTier} · center column #${character.columnRank}`;
}

function render() {
  if (!data) return;
  hideTooltip();
  const visible = points.filter((character) => matches(character, state));
  $("#result-count").textContent = visible.length;
  $("#total-count").textContent = points.length;
  $("#loading").hidden = true;
  $("#empty-state").hidden = visible.length !== 0;
  $("#map-view").hidden = visible.length === 0;
  const highPvp = points.filter((character) => character.region === "pvp-High Meta");
  const lowPvp = points.filter((character) => character.region === "pvp-Low Meta");
  const boundaryExample = highPvp.length && lowPvp.length
    ? `${highPvp[0].name} → … → ${highPvp.at(-1).name} → ${lowPvp[0].name}`
    : "A stronger tier always outranks the next weaker tier.";
  $("#ranking-example").textContent = boundaryExample;
  $("#map-background").innerHTML = `
    ${TICKS.map((tick) => {
      const words = tick.label.split(" ");
      return `<line x1="${chartX(tick.value)}" y1="${chartY(0)}" x2="${chartX(tick.value)}" y2="${chartY(1)}" class="grid-line"/><line x1="${chartX(0)}" y1="${chartY(tick.value)}" x2="${chartX(1)}" y2="${chartY(tick.value)}" class="grid-line"/><text x="${chartX(tick.value)}" y="${chartY(0) + 25}" class="x-tick">${tick.label}</text><text x="${chartX(0) - 12}" y="${chartY(tick.value) + 4 - (words.length - 1) * 8}" class="y-tick">${words.map((word, index) => `<tspan x="${chartX(0) - 12}" dy="${index ? "1.15em" : "0"}">${word}</tspan>`).join("")}</text>`;
    }).join("")}
    <path d="M${chartX(0)} ${chartY(1)} V${chartY(0)} H${chartX(1)}" class="axis-line"/>
    <text x="${(chartX(0) + chartX(1)) / 2}" y="${MAP.height - 21}" class="axis-title">PvE rank → stronger</text>
    <text transform="translate(18 ${(chartY(0) + chartY(1)) / 2}) rotate(-90)" class="axis-title">PvP rank → stronger</text>`;
  $("#map-dots").innerHTML = visible.map((character) => `<g class="character-dot" data-character="${escape(character.id)}" data-region="${escape(character.region)}" data-type="${escape(character.type)}" data-rank="${character.rankInTier}" data-source-row="${character.sourceRow}" tabindex="0" role="button" aria-label="${escape(`${character.name}, ${character.type}, ${sourceLabel(character)}, ${rankLabel(character)}`)}" transform="translate(${character.x},${character.y})" style="--dot-color:${COLORS[character.type] || COLORS.Unknown}"><circle class="dot-target" r="6"/><circle class="dot-fill" r="${character.radius}"/></g>`).join("");
}

function tooltipAt(dot, event) {
  const tooltip = $("#character-tooltip");
  const bounds = dot.getBoundingClientRect();
  const x = event?.clientX ?? bounds.x + bounds.width / 2;
  const y = event?.clientY ?? bounds.y + bounds.height / 2;
  const width = tooltip.offsetWidth;
  const height = tooltip.offsetHeight;
  tooltip.style.left = `${Math.max(10, Math.min(x + 16, innerWidth - width - 10))}px`;
  tooltip.style.top = `${Math.max(10, y + height + 24 < innerHeight ? y + 17 : y - height - 16)}px`;
}

function showTooltip(dot, event) {
  const character = characterById(dot.dataset.character);
  if (!character || $("#character-dialog").open) return;
  const tooltip = $("#character-tooltip");
  if (hoveredId !== character.id) {
    hoveredId = character.id;
    tooltip.innerHTML = `${portrait(character)}<div><strong>${escape(character.name)}</strong><span class="tooltip-type">${escape(character.type)}</span><span>${escape(sourceLabel(character))}</span><span class="tooltip-rank">${escape(rankLabel(character))}</span></div>`;
  }
  tooltip.hidden = false;
  dot.setAttribute("aria-describedby", "character-tooltip");
  tooltipAt(dot, event);
}

function hideTooltip() {
  $("#character-tooltip").hidden = true;
  document.querySelectorAll("[aria-describedby='character-tooltip']").forEach((dot) => dot.removeAttribute("aria-describedby"));
}

function openCharacter(id, show = true) {
  const character = characterById(id);
  if (!character) return;
  selectedId = id;
  hideTooltip();
  const neighbors = character.modeRank ? points.filter((point) => point.group === character.group).sort((a, b) => a.modeRank - b.modeRank) : points.filter((point) => point.region === character.region).sort((a, b) => a.columnRank - b.columnRank);
  const index = neighbors.findIndex((point) => point.id === character.id);
  $("#character-content").innerHTML = `
    <div class="character-hero">${portrait(character, true)}
      <p class="character-type" style="color:${COLORS[character.type] || COLORS.Unknown}">${escape(character.type)} TYPE</p>
      <h2 id="character-name">${escape(character.name)}</h2><p>${escape(sourceLabel(character))}</p>
    </div>
    <div class="rank-summary">${escape(rankLabel(character))}</div>
    <div class="rank-neighbors"><span>Above: <strong>${escape(neighbors[index - 1]?.name || "First in this list")}</strong></span><span>Below: <strong>${escape(neighbors[index + 1]?.name || "Last in this list")}</strong></span></div>
    <div class="trait-list">${character.traits.map((trait) => `<span>${escape(trait)}</span>`).join("") || "<span>No special traits marked</span>"}</div>
    ${character.group === "beyond" ? '<p class="detail-note">From the center of the guide: a standout for both PvE and PvP.</p>' : ""}
    ${character.group === "support" ? '<p class="detail-note">From the central top-support group. Its source order is preserved.</p>' : ""}
    ${character.traits.includes("Source footnote") ? '<p class="detail-note">The source marks this character with an asterisk; the main legend does not explain it.</p>' : ""}
    <div class="detail-footer"><span>Source: ${escape(character.sourceCell)} · ${escape(data.version)}</span><a href="${escape(data.sourceUrl)}&range=${escape(character.sourceCell)}" target="_blank" rel="noopener noreferrer">View this character in the guide ↗</a></div>`;
  if (show && !$("#character-dialog").open) $("#character-dialog").showModal();
}

async function sync(force = false) {
  if (busy) return;
  busy = true;
  $("#refresh").disabled = true;
  $("#refresh").textContent = "↻ Syncing…";
  try {
    const response = await fetch(`/api/tier-list${force ? "?refresh=1" : ""}`, { signal: AbortSignal.timeout(50000) });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "Could not load the guide.");
    const characters = payload.characters.map(communityCharacter);
    const unknown = characters.filter((character) => !regionFor(character));
    if (unknown.length) throw new Error("The source has new tier groups. Keeping the last complete map until its layout is updated.");
    const changed = !data || data.fetchedAt !== payload.fetchedAt;
    data = { ...payload, characters };
    const live = payload.sync.state === "live";
    $("#version").textContent = payload.version;
    $("#sync-label").textContent = live ? "Connected to Google Sheets" : "Using saved guide";
    $("#status-dot").classList.toggle("offline", !live);
    const time = new Date(payload.fetchedAt);
    $("#sync-time").textContent = `Last synced ${time.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
    $("#sync-time").title = time.toLocaleString();
    $("#connection-message").hidden = live;
    $("#connection-message").textContent = payload.sync.message || "";
    if (changed) {
      const focusedId = document.activeElement?.dataset.character;
      points = layoutCharacters(characters);
      render();
      if ($("#character-dialog").open) openCharacter(selectedId, false);
      else if (focusedId) $(`[data-character="${CSS.escape(focusedId)}"]`)?.focus({ preventScroll: true });
    }
  } catch (error) {
    $("#sync-label").textContent = "Connection unavailable";
    $("#status-dot").classList.add("offline");
    $("#connection-message").hidden = false;
    $("#connection-message").textContent = data ? `Could not refresh. The last complete map is still shown. ${error.message}` : `Could not load the guide. ${error.message} Use Refresh to retry.`;
    $("#loading").hidden = true;
  } finally {
    busy = false;
    $("#refresh").disabled = false;
    $("#refresh").textContent = "↻ Refresh";
  }
}

const map = $("#tier-map");
const explorer = $("#explorer");
// Fullscreen displays only the selected element's descendants. Keep hover and
// detail UI inside it so they remain usable in both normal and fullscreen view.
explorer.append($("#character-tooltip"), $("#character-dialog"));
let nativeFullscreen = false;
let previousScroll = { x: 0, y: 0 };

function fitMap() {
  const scroll = $(".map-scroll");
  let width = Math.max(1000, scroll.clientWidth - 24);
  if (explorer.classList.contains("is-expanded")) {
    width = Math.max(1000, Math.min(scroll.clientWidth - 24, scroll.clientHeight * MAP.width / MAP.height));
  }
  map.style.width = `${Math.max(1, width) * Number($("#zoom").value)}px`;
}

function setExpanded(active) {
  hideTooltip();
  explorer.classList.toggle("is-expanded", active);
  document.body.classList.toggle("map-expanded", active);
  $("#fullscreen").textContent = active ? "Exit fullscreen" : "⛶ Fullscreen";
  $("#fullscreen").setAttribute("aria-pressed", active);
  requestAnimationFrame(() => {
    fitMap();
    if (!active) {
      window.scrollTo(previousScroll.x, previousScroll.y);
      $("#fullscreen").focus({ preventScroll: true });
    }
  });
}

$("#fullscreen").addEventListener("click", async () => {
  if (explorer.classList.contains("is-expanded")) {
    if (document.fullscreenElement === explorer) await document.exitFullscreen();
    else setExpanded(false);
    return;
  }
  previousScroll = { x: window.scrollX, y: window.scrollY };
  try {
    if (!explorer.requestFullscreen || document.fullscreenEnabled === false) {
      setExpanded(true);
      return;
    }
    await explorer.requestFullscreen();
    nativeFullscreen = true;
    setExpanded(true);
  } catch {
    // Browsers without fullscreen support still get an expanded window view.
    setExpanded(true);
  }
});
document.addEventListener("fullscreenchange", () => {
  if (document.fullscreenElement === explorer) {
    nativeFullscreen = true;
    setExpanded(true);
  } else if (nativeFullscreen) {
    nativeFullscreen = false;
    setExpanded(false);
  }
});
new ResizeObserver(() => {
  if (explorer.classList.contains("is-expanded")) fitMap();
}).observe($(".map-scroll"));
map.addEventListener("pointerover", (event) => {
  const dot = event.target.closest(".character-dot");
  if (dot && event.pointerType !== "touch") showTooltip(dot, event);
});
map.addEventListener("pointermove", (event) => {
  const dot = event.target.closest(".character-dot");
  if (dot && !$("#character-tooltip").hidden) tooltipAt(dot, event);
});
map.addEventListener("pointerout", (event) => {
  const dot = event.target.closest(".character-dot");
  if (dot && !dot.contains(event.relatedTarget)) hideTooltip();
});
map.addEventListener("focusin", (event) => {
  const dot = event.target.closest(".character-dot");
  if (dot) showTooltip(dot);
});
map.addEventListener("focusout", hideTooltip);
map.addEventListener("click", (event) => {
  const dot = event.target.closest(".character-dot");
  if (dot) openCharacter(dot.dataset.character);
});
map.addEventListener("keydown", (event) => {
  const dot = event.target.closest(".character-dot");
  if (dot && ["Enter", " "].includes(event.key)) { event.preventDefault(); openCharacter(dot.dataset.character); }
});

document.addEventListener("load", (event) => { if (event.target instanceof HTMLImageElement) event.target.classList.add("loaded"); }, true);
document.addEventListener("error", (event) => { if (event.target instanceof HTMLImageElement) event.target.remove(); }, true);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") hideTooltip();
  if (event.key === "Escape" && explorer.classList.contains("is-expanded")
    && !document.fullscreenElement && !document.querySelector("dialog[open]")) {
    setExpanded(false);
  }
  if (event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey && !event.target.closest("input, select, textarea, dialog")) { event.preventDefault(); $("#search").focus(); }
});
document.addEventListener("click", (event) => {
  const close = event.target.closest("[data-close]");
  if (close) close.closest("dialog").close();
});
document.querySelectorAll("dialog").forEach((dialog) => dialog.addEventListener("click", (event) => {
  const bounds = dialog.getBoundingClientRect();
  if (event.target === dialog && (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom)) dialog.close();
}));
$("#character-dialog").addEventListener("close", () => {
  ($(`[data-character="${CSS.escape(selectedId || "")}"]`) || $("#search")).focus({ preventScroll: true });
  hideTooltip();
});

$("#search").addEventListener("input", (event) => { state.query = event.target.value; render(); });
function updateTraitButtons() {
  document.querySelectorAll("[data-trait]").forEach((button) => {
    const active = button.dataset.trait === "All" ? state.traits.length === 0 : state.traits.includes(button.dataset.trait);
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", active);
  });
}
document.querySelectorAll("[data-trait]").forEach((button) => button.addEventListener("click", () => {
  const trait = button.dataset.trait;
  if (trait === "All") state.traits = [];
  else if (state.traits.includes(trait)) state.traits = state.traits.filter((selected) => selected !== trait);
  else state.traits.push(trait);
  updateTraitButtons();
  render();
}));
$("#scope").addEventListener("change", (event) => { state.scope = event.target.value; render(); });
document.querySelectorAll("[data-type]").forEach((button) => button.addEventListener("click", () => {
  state.type = button.dataset.type;
  document.querySelectorAll("[data-type]").forEach((item) => { item.classList.toggle("active", item === button); item.setAttribute("aria-pressed", item === button); });
  render();
}));
function reset() {
  Object.assign(state, { query: "", type: "All", traits: [], scope: "all" });
  $("#search").value = ""; $("#scope").value = "all";
  updateTraitButtons();
  $("#zoom").value = "1"; fitMap();
  $(".map-scroll").scrollLeft = 0;
  $("[data-type='All']").click();
}
$("#zoom").addEventListener("input", () => {
  hideTooltip();
  fitMap();
});
$("#reset").addEventListener("click", reset);
$("#clear-filters").addEventListener("click", reset);
$("#refresh").addEventListener("click", () => sync(true));
$("#open-about").addEventListener("click", () => $("#about-dialog").showModal());
$(".map-scroll").addEventListener("scroll", hideTooltip);
window.addEventListener("resize", () => { hideTooltip(); fitMap(); });
sync();
setInterval(() => { if (!document.hidden) sync(); }, 60000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) sync(); });
