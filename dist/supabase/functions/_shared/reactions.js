// id = sound file name: 'laugh' plays sounds/react-laugh.wav
export const emojis = [
  "laugh",
  "wow",
  "clap",
  "fire",
  "cry",
  "handshake",
  "thumbsup",
  "party",
  "angry",
  "cool",
  "pray",
  "think",
];
// Text shown on the button and in the bubble. Put an emoji here too if you like, e.g. '😂 Laugh'.
export const reactionDisplay = {
  laugh: "Laugh",
  wow: "Wow",
  clap: "Are Bap Ray",
  fire: "Chup",
  cry: "Cry",
  handshake: "Not Good",
  thumbsup: "गदबद",
  party: "Depression",
  angry: "Gote-Gale",
  cool: "Sorry",
  pray: "Leave Me Alone",
  think: "Niggers",
};
export const cooldown = 1800;
export function reactionOk(emoji, now, last) {
  return emojis.includes(emoji) && (last == null || now - last >= cooldown);
}
