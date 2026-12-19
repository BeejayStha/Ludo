import { emojis } from "./supabase/functions/_shared/reactions.js";
// Local, original board-game foley. No network service or external audio library.
const clips = {
  roll: ["roll-1", "roll-2", "roll-3"],
  move: ["move-1", "move-2", "move-3"],
  capture: ["capture"],
  home: ["home"],
  win: ["win"],
  // Placeholder emoji sounds: replace the files in sounds/ to change them.
};
for (const id of emojis) clips["react:" + id] = ["react-" + id];
const levels = { roll: 0.78, move: 0.65, capture: 0.8, home: 0.72, win: 0.78 };
const bytes = new Map(),
  buffers = new Map(),
  active = new Set(),
  last = new Map(),
  reactionSources = new Set();
let context,
  enabled = true,
  loading;
export function preload() {
  if (loading) return loading;
  loading = Promise.all(
    Object.values(clips)
      .flat()
      .map(async (name) => {
        try {
          const r = await fetch(
            new URL("./sounds/" + name + ".wav", import.meta.url),
          );
          if (!r.ok) throw Error("Audio unavailable");
          bytes.set(name, await r.arrayBuffer());
        } catch {}
      }),
  );
  return loading;
}
let decoding;
function prepare() {
  if (decoding) return decoding;
  decoding = preload().then(() =>
    Promise.all(
      [...bytes].map(async ([name, data]) => {
        try {
          buffers.set(name, await context.decodeAudioData(data.slice(0)));
        } catch {}
      }),
    ),
  );
  return decoding;
}
export function unlockAudio() {
  if (!enabled) return;
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    context ??= new Audio();
    // Call resume directly from the user gesture for iOS and installed PWAs.
    if (context.state !== "running") context.resume().catch(() => {});
    prepare();
  } catch {}
}
export function stopAudio() {
  for (const source of active) {
    try {
      source.stop();
    } catch {}
  }
  active.clear();
}
export function setAudioEnabled(value) {
  enabled = value;
  if (!value) stopAudio();
}
export function playSound(type) {
  if (
    !enabled ||
    context?.state !== "running" ||
    document.hidden ||
    !clips[type]
  )
    return;
  const choices = clips[type].filter((name) => buffers.has(name));
  if (!choices.length) return;
  const different = choices.filter((name) => name !== last.get(type));
  const pool = different.length ? different : choices;
  const name = pool[Math.floor(Math.random() * pool.length)];
  last.set(type, name);
  const isReaction = type.startsWith("react:");
  if (isReaction) {
    for (const s of reactionSources) {
      try {
        s.stop();
      } catch {}
    }
    reactionSources.clear();
  }
  try {
    const source = context.createBufferSource(),
      gain = context.createGain();
    source.buffer = buffers.get(name);
    gain.gain.value = levels[type] ?? 0.7;
    // Slightly varied pawn impacts, but never stretch the dice or victory cue.
    if (type === "move")
      source.playbackRate.value = 0.93 + Math.random() * 0.14;
    source.connect(gain);
    gain.connect(context.destination);
    active.add(source);
    if (isReaction) reactionSources.add(source);
    source.onended = () => {
      active.delete(source);
      reactionSources.delete(source);
      source.disconnect();
      gain.disconnect();
    };
    source.start();
  } catch {}
}
