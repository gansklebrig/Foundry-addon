import { MOD } from "./util.js";
import { renderParty } from "./party.js";
import { renderPins } from "./pins.js";
import { refreshCompact } from "./chatlook.js";

/* Aufbau des Fensters: Thema -> Einstellungen. Neue Einstellungen einfach hier eintragen. */
const GROUPS = [
  { title: "Würfe und Inspiration", icon: "fa-solid fa-sun", keys: ["showOnUnknown", "maxAgeMinutes", "bardicButton"] },
  { title: "Konzentration", icon: "fa-solid fa-brain", keys: ["concentrationBar", "autoBreakConcentration"] },
  { title: "Chat übersichtlich halten", icon: "fa-solid fa-comments", keys: ["hideTextToggle", "hoverText", "resultBorder", "actorStripe", "compactAfter", "pins"] },
  { title: "Fenster auf dem Bildschirm", icon: "fa-solid fa-window-restore", keys: ["partyBar"] }
];

const ACTIONS = [
  {
    label: "Fensterpositionen zurücksetzen", hint: "Setzt „Gruppe“ und „Markiert“ an ihren Startplatz – hilfreich, wenn ein Fenster verschwunden ist.", gm: false,
    async run() {
      await game.settings.set(MOD, "partyState", { left: 130, top: 130, collapsed: false });
      await game.settings.set(MOD, "pinState", { left: null, top: 90 });
      renderParty(); renderPins();
      return "Fenster stehen wieder am Startplatz.";
    }
  },
  {
    label: "Meine eingeklappten Item-Texte zurücksetzen", hint: "Vergisst, welche Item-Texte du nur für dich ein- oder aufgeklappt hast.", gm: false,
    async run() {
      await game.settings.set(MOD, "hiddenItems", {});
      return "Deine eigene Auswahl ist gelöscht. Sichtbar wird das bei neuen Nachrichten.";
    }
  },
  {
    label: "Alle Markierungen entfernen", hint: "Löst alle Stecknadeln im Chat, für alle.", gm: true, confirm: true,
    async run() {
      const pinned = game.messages.filter(m => m.getFlag(MOD, "pinned"));
      for (const m of pinned) await m.unsetFlag(MOD, "pinned");
      return `${pinned.length} Markierungen entfernt.`;
    }
  },
  {
    label: "Für alle eingeklappte Item-Texte wieder zeigen", hint: "Hebt bei allen Items auf, dass ihr Text im Chat eingeklappt wird.", gm: true, confirm: true,
    async run() {
      const items = [...(game.items ?? [])];
      for (const actor of game.actors ?? []) items.push(...actor.items);
      const flagged = items.filter(i => i.getFlag?.(MOD, "hideText"));
      for (const i of flagged) await i.unsetFlag(MOD, "hideText");
      return `${flagged.length} Items zurückgesetzt.`;
    }
  },
  {
    label: "Gespeicherte Formation löschen", hint: "Entfernt die gespeicherte Marschformation.", gm: true, confirm: true,
    async run() {
      await game.settings.set(MOD, "formation", { entries: [] });
      return "Formation gelöscht.";
    }
  }
];

function settingRow(key) {
  const config = game.settings.settings.get(`${MOD}.${key}`);
  if (!config) return null;
  const world = config.scope === "world";
  const locked = world && !game.user.isGM;
  const value = game.settings.get(MOD, key);

  const row = document.createElement("label");
  row.className = `imres-set-row ${locked ? "locked" : ""}`;

  const text = document.createElement("div");
  text.className = "imres-set-text";
  const name = document.createElement("div");
  name.className = "imres-set-name";
  name.textContent = config.name ?? key;
  const badge = document.createElement("span");
  badge.className = `imres-set-badge ${world ? "world" : "client"}`;
  badge.textContent = world ? "für alle" : "nur für dich";
  name.append(" ", badge);
  const hint = document.createElement("div");
  hint.className = "imres-set-hint";
  hint.textContent = (config.hint ?? "") + (locked ? " (Kann nur der Spielleiter ändern.)" : "");
  text.append(name, hint);

  const input = document.createElement("input");
  input.name = key;
  input.disabled = locked;
  if (config.type === Boolean) {
    input.type = "checkbox";
    input.checked = !!value;
  } else {
    input.type = "number";
    input.min = "0";
    input.step = "1";
    input.value = String(value ?? "");
  }
  input.addEventListener("change", async () => {
    try {
      let next;
      if (config.type === Boolean) next = input.checked;
      else {
        next = input.value.trim() === "" ? NaN : Math.round(Number(input.value));
        if (!Number.isFinite(next) || next < 0) next = config.default;
        if (key === "maxAgeMinutes" && next < 1) next = config.default;
        input.value = String(next);
      }
      await game.settings.set(MOD, key, next);
      if (key === "compactAfter") refreshCompact();
    } catch (err) {
      console.error(`${MOD} | Einstellung speichern`, err);
      ui.notifications.error("Die Einstellung konnte nicht gespeichert werden (Details in der Konsole, F12).");
    }
  });

  row.append(text, input);
  return row;
}

export function buildSettingsContent() {
  const root = document.createElement("div");
  root.className = "imres-settings";

  const intro = document.createElement("p");
  intro.className = "imres-set-intro";
  intro.textContent = "Häkchen an = eingeschaltet. Jede Änderung wird sofort gespeichert, du musst nichts bestätigen. Braun „für alle“: Das stellt nur der Spielleiter ein, und es gilt für die ganze Runde. Grün „nur für dich“: Das stellst du für deinen eigenen Bildschirm ein. Im Zweifel einfach alles so lassen, wie es ist.";
  root.append(intro);

  for (const group of GROUPS) {
    const rows = group.keys.map(settingRow).filter(Boolean);
    if (!rows.length) continue;
    const section = document.createElement("fieldset");
    const legend = document.createElement("legend");
    legend.innerHTML = `<i class="${group.icon}"></i> `;
    legend.append(group.title);
    section.append(legend, ...rows);
    root.append(section);
  }

  const section = document.createElement("fieldset");
  const legend = document.createElement("legend");
  legend.innerHTML = `<i class="fa-solid fa-broom"></i> `;
  legend.append("Aufräumen, falls etwas durcheinander ist");
  section.append(legend);
  for (const action of ACTIONS) {
    if (action.gm && !game.user.isGM) continue;
    const row = document.createElement("div");
    row.className = "imres-set-row";
    const text = document.createElement("div");
    text.className = "imres-set-text";
    const hint = document.createElement("div");
    hint.className = "imres-set-hint";
    hint.textContent = action.hint + (action.gm ? " (Nur Spielleiter.)" : "");
    text.append(hint);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = action.label;
    btn.addEventListener("click", async () => {
      if (btn.disabled) return;
      btn.disabled = true;
      try {
        if (action.confirm) {
          const ok = await foundry.applications.api.DialogV2.confirm({
            window: { title: action.label }, content: `<p>${action.hint} Wirklich ausführen?</p>`
          });
          if (!ok) return;
        }
        ui.notifications.info(await action.run());
      } catch (err) {
        console.error(`${MOD} | ${action.label}`, err);
        ui.notifications.error("Das hat nicht geklappt (Details in der Konsole, F12).");
      } finally {
        btn.disabled = false;
      }
    });
    row.append(text, btn);
    section.append(row);
  }
  root.append(section);
  return root;
}

export function registerSettingsMenu() {
  const Base = foundry.applications?.api?.ApplicationV2;
  if (!Base) return; // dann bleiben die Einstellungen in der normalen Liste erreichbar

  class ImresSettings extends Base {
    static DEFAULT_OPTIONS = {
      id: "imres-settings",
      tag: "div",
      window: { title: "Imres Toolkit – Einstellungen", icon: "fa-solid fa-sun", resizable: true },
      position: { width: 580, height: "auto" }
    };
    async _renderHTML() { return buildSettingsContent(); }
    _replaceHTML(result, content) { content.replaceChildren(result); }
  }

  game.settings.registerMenu(MOD, "menu", {
    name: "Alle Einstellungen",
    label: "Einstellungsfenster öffnen",
    hint: "Alle Schalter des Imres Toolkit nach Themen sortiert, dazu Aufräum-Knöpfe (Fenster zurücksetzen, Markierungen entfernen …).",
    icon: "fa-solid fa-sun",
    type: ImresSettings,
    restricted: false
  });
  game.modules.get(MOD).api = { ...(game.modules.get(MOD).api ?? {}), openSettings: () => new ImresSettings().render(true) };
}
