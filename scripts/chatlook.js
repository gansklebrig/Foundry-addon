import { MOD } from "./util.js";
import { getD20Roll, getOutcome, isAttack } from "./inspiration.js";
import { pinLabel } from "./pins.js";

const DESCRIPTION = ".card-header .details, .card-header .collapsible-content, .card-description .collapsible-content, .card-description";

export function registerChatLookSettings() {
  const refresh = () => { applyBodyClasses(); refreshCompact(); };
  game.settings.register(MOD, "hoverText", {
    name: "Item-Text beim Überfahren einblenden",
    hint: "Ist der Text einer Item-Karte eingeklappt, erscheint er neben dem Chat, sobald du mit der Maus auf den Kartenkopf gehst.",
    scope: "client", config: true, type: Boolean, default: true
  });
  game.settings.register(MOD, "resultBorder", {
    name: "Farbiger Rand nach Wurfergebnis",
    hint: "Grün = geschafft/getroffen, Rot = misslungen/verfehlt, Gold = kritischer Treffer. Nur wenn ein Zielwert bekannt ist.",
    scope: "client", config: true, type: Boolean, default: true, onChange: refresh
  });
  game.settings.register(MOD, "actorStripe", {
    name: "Farbstreifen je Held/Gegner",
    hint: "Jede Nachricht bekommt links einen Streifen in der Farbe dessen, der gehandelt hat. Helden haben die Farbe ihres Spielers, Gegner eine eigene feste Farbe.",
    scope: "client", config: true, type: Boolean, default: true, onChange: refresh
  });
  game.settings.register(MOD, "compactAfter", {
    name: "Ältere Nachrichten verkleinern ab …",
    hint: "So viele der neuesten Nachrichten bleiben groß; alles davor schrumpft auf eine Zeile (Klick klappt sie auf). 0 = nie verkleinern.",
    scope: "client", config: true, type: Number, default: 10, onChange: refresh
  });
}

function applyBodyClasses() {
  document.body.classList.toggle("imres-results", !!game.settings.get(MOD, "resultBorder"));
  document.body.classList.toggle("imres-stripes", !!game.settings.get(MOD, "actorStripe"));
}

/* ------------------------------ Farbe je Handelndem ------------------------------ */
function actorColor(message) {
  const actor = ChatMessage.getSpeakerActor(message.speaker);
  const name = actor?.name ?? message.speaker?.alias;
  if (!name) return null;
  const user = actor ? game.users.find(u => !u.isGM && u.character?.id === actor.id) : null;
  const color = user?.color?.css ?? (user?.color ? String(user.color) : null);
  if (color) return color;
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
  let hue = hash % 270;          // Blautöne (180–270) auslassen
  if (hue >= 180) hue += 90;
  return `hsl(${hue} 55% 45%)`;
}

/* ------------------------------ Ergebnis-Rand ------------------------------ */
function resultClass(message) {
  const roll = getD20Roll(message);
  if (!roll) return null;
  if (message.blind && !game.user.isGM) return null;
  if (message.isContentVisible === false) return null;
  if (isAttack(message) && !game.user.isGM) {
    try { if (game.settings.get("dnd5e", "attackRollVisibility") === "none") return null; } catch (err) { /* Einstellung fehlt */ }
  }
  const outcome = getOutcome(message, roll);
  if (outcome === "unknown") return null;
  if (isAttack(message) && roll.isCritical) return "imres-res-crit";
  return outcome === "success" ? "imres-res-success" : "imres-res-fail";
}

/* ------------------------------ Einblendung beim Überfahren ------------------------------ */
function getTip() {
  let tip = document.getElementById("imres-tip");
  if (!tip) {
    tip = document.createElement("div");
    tip.id = "imres-tip";
    tip.hidden = true;
    document.body.append(tip);
  }
  return tip;
}

function showTip(html, header) {
  if (!game.settings.get(MOD, "hoverText")) return;
  const collapsed = header.classList.contains("collapsed") || !!html.querySelector(".card-description.collapsed");
  if (!collapsed) return;
  const source = html.querySelector(DESCRIPTION);
  const content = source?.innerHTML?.trim();
  if (!content || !source.textContent.trim()) return;
  const tip = getTip();
  const title = header.querySelector(".title")?.textContent?.trim();
  tip.innerHTML = `${title ? `<h4></h4>` : ""}<div class="imres-tipbody">${content}</div>`;
  if (title) tip.querySelector("h4").textContent = title;
  tip.hidden = false;
  const rect = html.getBoundingClientRect();
  const spaceLeft = rect.left - 24;
  const spaceRight = window.innerWidth - rect.right - 24;
  const onLeft = spaceLeft >= 220 || spaceLeft >= spaceRight;
  const width = Math.min(380, Math.max(180, onLeft ? spaceLeft : spaceRight));
  tip.style.width = `${width}px`;
  tip.style.left = `${Math.max(8, onLeft ? rect.left - width - 12 : rect.right + 12)}px`;
  const height = tip.getBoundingClientRect().height || 200;
  tip.style.top = `${Math.max(8, Math.min(window.innerHeight - height - 8, rect.top))}px`;
}

const hideTip = () => { const tip = document.getElementById("imres-tip"); if (tip) tip.hidden = true; };

/* ------------------------------ Alte Nachrichten verkleinern ------------------------------ */
export function refreshCompact() {
  const keep = Number(game.settings.get(MOD, "compactAfter")) || 0;
  for (const log of document.querySelectorAll(".chat-log")) {
    const items = [...log.querySelectorAll("[data-message-id]")].filter(el => el.parentElement?.closest("[data-message-id]") == null);
    items.forEach((el, i) => {
      const open = !!el.querySelector(".imres-inspiration:not([hidden])"); // hier kann noch gehandelt werden
      const old = keep > 0 && i < items.length - keep && !open;
      el.classList.toggle("imres-compact", old);
      if (!old) el.classList.remove("imres-expanded");
    });
  }
}

function addSummary(message, html) {
  const header = html.querySelector(".message-header");
  if (!header || header.querySelector(".imres-summary")) return;
  let text = "";
  try { text = pinLabel(message).text; } catch (err) { text = ""; }
  const roll = message.rolls?.[0];
  const visible = message.isContentVisible !== false && !(message.blind && !game.user.isGM);
  if (roll && visible && Number.isFinite(roll.total)) text = `${text} · ${roll.total}`;
  const span = document.createElement("span");
  span.className = "imres-summary";
  span.textContent = text;
  header.append(span);
}

function onRender(message, html) {
  try {
    const color = actorColor(message);
    if (color) { html.style.setProperty("--imres-actor", color); html.classList.add("imres-hasactor"); }

    for (const cls of ["imres-res-success", "imres-res-fail", "imres-res-crit"]) html.classList.remove(cls);
    const res = resultClass(message);
    if (res) html.classList.add(res);

    addSummary(message, html);

    if (!html.dataset.imresLook) {
      html.dataset.imresLook = "1";
      html.addEventListener("click", ev => {
        if (!html.classList.contains("imres-compact")) return;
        if (ev.target.closest("a, button, input, select")) return;
        if (!html.classList.contains("imres-expanded")) html.classList.add("imres-expanded");
        else if (ev.target.closest(".message-header")) html.classList.remove("imres-expanded");
      });
    }

    const header = html.querySelector(".card-header");
    if (header && !header.dataset.imresTip) {
      header.dataset.imresTip = "1";
      header.addEventListener("mouseenter", () => showTip(html, header));
      header.addEventListener("mouseleave", hideTip);
      header.addEventListener("click", hideTip);
    }
    scheduleCompact();
  } catch (err) {
    console.error(`${MOD} | Chat-Darstellung`, err);
  }
}

let timer = null;
function scheduleCompact() {
  clearTimeout(timer);
  timer = setTimeout(refreshCompact, 60);
}

export function initChatLook() {
  Hooks.on("dnd5e.renderChatMessage", onRender);
  Hooks.once("ready", () => { applyBodyClasses(); scheduleCompact(); });
  Hooks.on("deleteChatMessage", () => { hideTip(); scheduleCompact(); });
  Hooks.on("updateActor", scheduleCompact);
  window.addEventListener("wheel", hideTip, { passive: true });
  window.addEventListener("blur", hideTip);
  Hooks.on("renderChatLog", scheduleCompact);
}
