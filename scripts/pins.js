import { MOD, gmDo } from "./util.js";

export function registerPinSettings() {
  game.settings.register(MOD, "pins", {
    name: "Chatnachrichten markieren",
    hint: "Jeder kann Nachrichten im Chat mit der Stecknadel markieren. Markierte Nachrichten erscheinen bei allen in einem kleinen Fenster; ein Klick springt zur Nachricht.",
    scope: "world", config: true, type: Boolean, default: true,
    onChange: () => renderPins()
  });
  game.settings.register(MOD, "pinState", {
    scope: "client", config: false, type: Object, default: { left: null, top: 90 }
  });
}

const pinInfo = message => message.getFlag?.(MOD, "pinned") ?? null;

function stripHtml(html) {
  const div = document.createElement("div");
  div.innerHTML = String(html ?? "");
  return (div.textContent ?? "").replace(/\s+/g, " ").trim();
}

export function pinLabel(message) {
  let text = "";
  try { text = message.getAssociatedItem?.()?.name ?? ""; } catch (err) { text = ""; }
  text ||= stripHtml(message.flavor) || stripHtml(message.content) || "Nachricht";
  if (text.length > 42) text = `${text.slice(0, 40)}…`;
  const who = message.speaker?.alias ?? message.alias ?? "";
  return { who, text };
}

async function setPin(message, pinned) {
  try {
    if (message.canUserModify(game.user, "update")) {
      if (pinned) await message.setFlag(MOD, "pinned", { by: game.user.name });
      else await message.unsetFlag(MOD, "pinned");
    } else {
      await gmDo("setPin", { messageId: message.id, pinned, by: game.user.name });
    }
  } catch (err) {
    console.error(`${MOD} | Markieren`, err);
    ui.notifications.error("Die Nachricht konnte nicht markiert werden (Details in der Konsole, F12).");
  }
}

/* ------------------------- Stecknadel an der Nachricht ------------------------- */
function styleButton(btn, pinned) {
  btn.classList.toggle("active", pinned);
  btn.dataset.tooltip = pinned ? "Markierung entfernen" : "Für alle markieren";
}

function onRenderMessage(message, html) {
  try {
    if (!game.settings.get(MOD, "pins") || !message.id) return;
    if (html.querySelector(".imres-pin")) return;
    const host = html.querySelector(".message-metadata") ?? html.querySelector(".message-header");
    if (!host) return;
    const btn = document.createElement("a");
    btn.className = "imres-pin";
    btn.innerHTML = `<i class="fa-solid fa-thumbtack"></i>`;
    styleButton(btn, !!pinInfo(message));
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      ev.stopPropagation();
      const current = game.messages.get(message.id) ?? message;
      setPin(current, !pinInfo(current));
    });
    host.prepend(btn);
  } catch (err) {
    console.error(`${MOD} | Stecknadel`, err);
  }
}

/* ------------------------------ Zur Nachricht springen ------------------------------ */
const findElement = id => document.querySelector(`#chat [data-message-id="${id}"]`)
  ?? document.querySelector(`.chat-log [data-message-id="${id}"]`)
  ?? document.querySelector(`[data-message-id="${id}"]`);

async function jumpTo(messageId) {
  try {
    try { ui.sidebar?.expand?.(); } catch (err) { /* egal */ }
    try { ui.sidebar?.changeTab?.("chat", "primary"); } catch (err) { /* egal */ }
    let el = findElement(messageId);
    // Ältere Nachrichten lädt Foundry erst nach und nach – so lange nachladen, bis sie da ist
    for (let i = 0; !el && i < 40 && typeof ui.chat?.renderBatch === "function"; i++) {
      const before = document.querySelectorAll("[data-message-id]").length;
      await ui.chat.renderBatch(CONFIG.ChatMessage?.batchSize ?? 100);
      el = findElement(messageId);
      if (!el && document.querySelectorAll("[data-message-id]").length === before) break;
    }
    if (!el) {
      ui.notifications.warn("Die Nachricht wurde im Chat nicht gefunden (vielleicht gelöscht).");
      return;
    }
    el.classList.add("imres-expanded");
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    el.classList.add("imres-flash");
    setTimeout(() => el.classList.remove("imres-flash"), 2500);
  } catch (err) {
    console.error(`${MOD} | Springen`, err);
  }
}

/* ------------------------------ Fenster „Markiert“ ------------------------------ */
function getState() {
  return { left: null, top: 90, ...(game.settings.get(MOD, "pinState") ?? {}) };
}

function makeDraggable(panel, handle) {
  handle.addEventListener("pointerdown", ev => {
    if (ev.button !== 0 || ev.target.closest("a, button")) return;
    const rect = panel.getBoundingClientRect();
    const dx = ev.clientX - rect.left;
    const dy = ev.clientY - rect.top;
    const move = e => {
      panel.style.left = `${Math.max(0, Math.min(window.innerWidth - 60, e.clientX - dx))}px`;
      panel.style.top = `${Math.max(0, Math.min(window.innerHeight - 30, e.clientY - dy))}px`;
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      const r = panel.getBoundingClientRect();
      game.settings.set(MOD, "pinState", { left: Math.round(r.left), top: Math.round(r.top) });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  });
}

export function renderPins() {
  if (!game.ready) return;
  let panel = document.getElementById("imres-pins");
  const pinned = game.settings.get(MOD, "pins")
    ? game.messages.filter(m => pinInfo(m) && (m.visible ?? true))
    : [];
  if (!pinned.length) { panel?.remove(); return; }

  if (!panel) {
    panel = document.createElement("div");
    panel.id = "imres-pins";
    document.body.append(panel);
  }
  const state = getState();
  const left = state.left ?? Math.max(0, window.innerWidth - 620);
  panel.style.left = `${Math.max(0, Math.min(window.innerWidth - 80, left))}px`;
  panel.style.top = `${Math.max(0, Math.min(window.innerHeight - 40, state.top))}px`;
  panel.replaceChildren();

  const header = document.createElement("header");
  header.innerHTML = `<span><i class="fa-solid fa-thumbtack"></i> Markiert</span>`;
  panel.append(header);
  makeDraggable(panel, header);

  for (const message of pinned) {
    const { who, text } = pinLabel(message);
    const by = pinInfo(message)?.by;
    const row = document.createElement("div");
    row.className = "imres-pinrow";
    const link = document.createElement("a");
    link.className = "imres-pinlink";
    const strong = document.createElement("strong");
    strong.textContent = who ? `${who}: ` : "";
    link.append(strong, document.createTextNode(text));
    link.dataset.tooltip = `Zur Nachricht springen${by ? ` (markiert von ${by})` : ""}`;
    link.addEventListener("click", () => jumpTo(message.id));
    const x = document.createElement("a");
    x.className = "imres-pinx";
    x.innerHTML = `<i class="fa-solid fa-xmark"></i>`;
    x.dataset.tooltip = "Markierung entfernen";
    x.addEventListener("click", () => setPin(message, false));
    row.append(link, x);
    panel.append(row);
  }
}

export function initPins() {
  Hooks.on("dnd5e.renderChatMessage", onRenderMessage);
  const debounced = foundry.utils.debounce(renderPins, 100);
  Hooks.once("ready", () => { renderPins(); window.addEventListener("resize", debounced); });
  Hooks.on("createChatMessage", () => debounced());
  Hooks.on("deleteChatMessage", () => debounced());
  Hooks.on("updateChatMessage", message => {
    for (const btn of document.querySelectorAll(`[data-message-id="${message.id}"] .imres-pin`)) styleButton(btn, !!pinInfo(message));
    debounced();
  });
}
