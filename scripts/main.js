import { MOD, initSocket } from "./util.js";
import { registerInspirationSettings, initInspiration } from "./inspiration.js";
import { registerConcentrationSettings, initConcentration } from "./concentration.js";
import { registerPartySettings, initParty } from "./party.js";
import { registerHideTextSettings, initHideText } from "./hidetext.js";
import { registerPinSettings, initPins } from "./pins.js";
import { registerChatLookSettings, initChatLook } from "./chatlook.js";
import { registerSettingsMenu } from "./settings-menu.js";
import { registerFormationSettings, initFormation, saveFormation, placeFormation } from "./formation.js";

Hooks.once("init", () => {
  registerInspirationSettings();
  registerConcentrationSettings();
  registerPartySettings();
  registerFormationSettings();
  registerHideTextSettings();
  registerPinSettings();
  registerChatLookSettings();
  // Für Makros: game.modules.get("imres-toolkit").api.placeFormation()
  game.modules.get(MOD).api = { saveFormation, placeFormation };
  try { registerSettingsMenu(); } catch (err) { console.error(`${MOD} | Einstellungsfenster`, err); }
});

Hooks.once("ready", initSocket);

initInspiration();
initConcentration();
initParty();
initFormation();
initHideText();
initPins();
initChatLook();
