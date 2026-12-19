import {
  emojis,
  reactionDisplay,
  reactionOk,
} from "./supabase/functions/_shared/reactions.js";
import { $, el } from "./view.js";
import {
  preload,
  unlockAudio,
  playSound,
  setAudioEnabled,
  stopAudio,
} from "./audio.js";
let enabled = localStorage.getItem("ludo.sound") !== "off";
const last = new Map();
export const sound = playSound;
export const unlock = unlockAudio;
export { stopAudio };
export function showReaction(p, emoji) {
  if (!emojis.includes(emoji)) return;
  const seat = document.querySelector(".s" + p);
  seat.querySelector(".bubble")?.remove();
  const b = el("span", "bubble", reactionDisplay[emoji] ?? emoji);
  b.setAttribute("role", "status");
  seat.append(b);
  playSound("react:" + emoji);
  setTimeout(() => b.remove(), 1500);
}
export function initFeedback(sender, send) {
  const toggle = $("soundToggle");
  function sync() {
    toggle.textContent = "Sound " + (enabled ? "on" : "off");
    toggle.setAttribute("aria-pressed", enabled);
  }
  setAudioEnabled(enabled);
  preload();
  sync();
  toggle.onclick = () => {
    enabled = !enabled;
    localStorage.setItem("ludo.sound", enabled ? "on" : "off");
    setAudioEnabled(enabled);
    sync();
    if (enabled) unlock();
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopAudio();
  });
  document.addEventListener("pointerdown", unlock);
  document.addEventListener("keydown", unlock);
  const tray = $("emojiTray");
  $("smile").onclick = () => {
    tray.hidden = !tray.hidden;
    $("smile").setAttribute("aria-expanded", String(!tray.hidden));
  };
  for (const emoji of emojis) {
    const b = el("button", "", reactionDisplay[emoji] ?? emoji);
    tray.append(b);
    b.onclick = () => {
      const p = sender(),
        now = Date.now();
      tray.hidden = true;
      $("smile").setAttribute("aria-expanded", "false");
      if (p == null || !reactionOk(emoji, now, last.get(p))) return;
      last.set(p, now);
      send(p, emoji);
    };
  }
}
