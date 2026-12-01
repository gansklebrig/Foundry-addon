import { MOD } from "./util.js";

const TARGETS = ".card-header, .card-description, .description.collapsible";

export function registerHideTextSettings() {
  game.settings.register(MOD, "hideTextToggle", {
    name: "Item-Texte im Chat einzeln einklappbar machen",
    hint: "Zeigt an jeder Item-Karte im Chat ein kleines Augen-Symbol. Damit lässt sich der Beschreibungstext dieses einen Items dauerhaft einklappen. Ein Klick auf den Kartenkopf klappt ihn jederzeit wieder auf.",
    scope: "world", config: true, type: Boolean, default: true
  });
  // Für Items, die man nicht bearbeiten darf: Auswahl nur für den eigenen Bildschirm
  game.settings.register(MOD, "hiddenItems", { scope: "client", config: false, type: Object, default: {} });
}

function isPersisted(item) {
  return !!item?.id && (item.parent ? item.parent.items?.get(item.id) === item : game.items?.get(item.id) === item);
}

function canSetForAll(item) {
  return isPersisted(item) && item.isOwner;
}

function isHidden(item) {
  // Eigene Wahl (nur dieser Bildschirm) geht vor; sonst gilt, was der Besitzer für alle eingestellt hat
  const local = (game.settings.get(MOD, "hiddenItems") ?? {})[item.uuid];
  if (typeof local === "boolean") return local;
  return !!item.getFlag?.(MOD, "hideText");
}

async function setHidden(item, hidden) {
  const map = { ...(game.settings.get(MOD, "hiddenItems") ?? {}) };
  if (canSetForAll(item)) {
    if (hidden) await item.setFlag(MOD, "hideText", true);
    else await item.unsetFlag(MOD, "hideText");
    delete map[item.uuid];
  } else {
    map[item.uuid] = !!hidden;
  }
  await game.settings.set(MOD, "hiddenItems", map);
}

function applyState(root, hidden, forAll) {
  for (const el of root.querySelectorAll(TARGETS)) el.classList.toggle("collapsed", hidden);
  const btn = root.querySelector(".imres-hidetext");
  if (!btn) return;
  btn.classList.toggle("active", hidden);
  btn.innerHTML = `<i class="fa-solid ${hidden ? "fa-eye-slash" : "fa-eye"}"></i>`;
  const scope = forAll ? "für alle" : "nur für dich";
  btn.dataset.tooltip = hidden
    ? `Text dieses Items wird im Chat immer eingeklappt (${scope}) – klicken, um ihn wieder immer zu zeigen`
    : `Text dieses Items im Chat ab jetzt immer einklappen (${scope})`;
}

function refreshAll(item) {
  const hidden = isHidden(item);
  for (const root of document.querySelectorAll(".imres-itemcard")) {
    if (root.dataset.imresItem === item.uuid) applyState(root, hidden, canSetForAll(item));
  }
}

function onRender(message, html) {
  try {
    if (!game.settings.get(MOD, "hideTextToggle")) return;
    const item = message.getAssociatedItem?.();
    if (!item?.uuid) return;
    const header = html.querySelector(".card-header");
    if (!header || !html.querySelector(TARGETS)) return;
    if (html.querySelector(".imres-hidetext")) return;

    html.classList.add("imres-itemcard");
    html.dataset.imresItem = item.uuid;

    const btn = document.createElement("a");
    btn.className = "imres-hidetext";
    btn.addEventListener("click", async ev => {
      ev.preventDefault();
      ev.stopPropagation();
      try {
        await setHidden(item, !isHidden(item));
        refreshAll(item);
      } catch (err) {
        console.error(`${MOD} | Item-Text ausblenden`, err);
        ui.notifications.error("Die Einstellung für dieses Item konnte nicht gespeichert werden (Details in der Konsole, F12).");
      }
    });
    (header.querySelector(".summary") ?? header).append(btn);

    const hidden = isHidden(item);
    if (hidden) applyState(html, true, canSetForAll(item));
    else applyState({ querySelectorAll: () => [], querySelector: s => html.querySelector(s) }, false, canSetForAll(item));
  } catch (err) {
    console.error(`${MOD} | Item-Text`, err);
  }
}

export function initHideText() {
  // dnd5e baut die Karte erst nach dem normalen Render-Hook fertig, daher der System-Hook
  Hooks.on("dnd5e.renderChatMessage", onRender);
  Hooks.on("updateItem", (item, changes) => {
    if (foundry.utils.hasProperty(changes, `flags.${MOD}`)) refreshAll(item);
  });
}
