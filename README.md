# Ludo Club Multiplayer — Game Rules Update

This update keeps the existing Ludo Club board, mobile-first PWA, Supabase room-code multiplayer, private WebRTC voice chat, realistic dice/pawn/capture/home/victory sounds, reactions, bots, and virtual capture-coin ledger. It adds the selected rule set below to the shared game engine and enforces timed turns on the online server.

## Enabled match rules

| Rule | Setting |
| --- | --- |
| Roll 6 to release a pawn | ON |
| Extra roll on six | ON |
| Three consecutive sixes penalty | ON |
| Extra roll after capture | ON |
| Extra roll after reaching home | ON |
| Must capture before entering home lane | OFF |
| Safe star squares | ON |
| Protect same-color pawn groups | ON |
| Allow opponents to share protected squares | ON |
| Block opponents from passing pawn groups | OFF |
| Exact roll to reach home | ON |
| Random starting player | ON |
| Play until all positions are decided | OFF — match ends when the first player gets all four pawns home |
| Allow negative coin balance | ON |
| Deduct coins from captured player | ON |
| Turn timer | ON — 30 seconds |
| Auto-play on timeout | ON |
| Coins per capture | 10 by default; the host can still set the room rate before the match starts |

### Three-sixes penalty

A player who rolls three sixes consecutively forfeits the third roll and their turn passes to the next player. Any pawn moves already completed after the first two sixes remain on the board. A non-six resets the consecutive-six counter.

### Bonus turns

A player gets one bonus turn after rolling a six, capturing at least one pawn, or moving a pawn into home. If more than one condition happens on the same move, it still grants only one bonus turn.

### Protected squares

A star is safe. A square with two or more pawns of the same color is protected from capture. Other players may land on and share that square, and because the passing-block rule is OFF, they may move past it too. A lone opponent pawn on an ordinary square can still be captured.

### Exact home and home lane

A pawn must land on the final home square with an exact die count. There is no capture prerequisite for entering the home lane.

## Turn timer behavior

- The active player gets 30 seconds for the whole turn, including rolling and choosing a pawn.
- Rolling does not restart the timer while the player is still resolving the same turn.
- A bonus turn starts a fresh 30-second timer.
- If the player has rolled but has not moved when time expires, automatic play selects a legal pawn.
- If the player has not rolled when time expires, automatic play rolls and, if a legal move is available, selects a legal pawn immediately.
- Online timeouts are enforced by the Supabase room function, not by the player's device clock. A late manual action is replaced by the server's automatic action.
- Pass & Play and Play vs Bot use the same 30-second rule locally. The local pause menu pauses the timer; online timers continue while a player has the menu open.
- The bot's own turns continue to use the existing bot logic rather than waiting for the human timeout.

## Coin behavior

Each captured pawn transfers the room's locked capture rate from the victim to the capturer. At the default rate of 10, capturing one pawn awards 10 coins and deducts 10 from that pawn's owner. Capturing multiple pawns in one move transfers 10 per captured pawn. Balances may go below zero and the match ledger stays zero-sum. Coins are virtual match points only; they are not money and cannot be redeemed.

## Run on your Mac

Use Node.js 20 or newer. Extract the update over your existing project folder, then run:

```bash
cd ~/Desktop/Ludo-Club-Multiplayer
unzip -o ~/Downloads/Ludo-Club-Game-Rules-Update.zip
npm test
npm run build
npm start
```

Open http://localhost:8008. The local server includes the shared rules engine and server-side room logic for local room-code testing.

## Deploy the online update

If your existing project is already linked to Supabase, deploy the changed Edge Function and rebuild the static PWA:

```bash
cd ~/Desktop/Ludo-Club-Multiplayer
npx supabase functions deploy rooms
npm run build
```

Then redeploy the contents of `dist/` using your existing hosting workflow. Keep your current `SUPABASE_URL` and `SUPABASE_PUBLIC_KEY` build environment variables; do not build the public site with blank settings if it is intended for online rooms. Both players must load the updated frontend and use the same Supabase project. Close and reopen installed PWAs so the updated service-worker cache activates.

**No SQL migration is required.** Room settings and turn deadlines are stored in the existing room JSON document. Existing online rooms are upgraded to the new default settings on their next regular room request. Existing local saved matches receive the new default settings when reopened. Finish active games before deployment if you do not want the new rules to take effect mid-match.

## Verification

Run `npm test`. The suite covers the existing sound, bot, coin-ledger, replay-protection, private-room, and voice-signaling tests, plus random starting seats, three consecutive sixes, capture/home bonus turns, safe stars, protected stacks, sharing/passing behavior, exact home, 30-second deadlines, server timeout auto-play, and late-action replacement.

The automated test suite does not replace a real-device test. After deployment, test one room with two devices on different networks, verify that both clients see the same timer and automatic move, then join voice and confirm that voice, dice sounds, movement sounds, and victory effects still work.

## Existing audio and voice

The `sounds/` folder and `audio.js`, `feedback.js`, and `voice.js` are preserved. Voice remains optional and opt-in. It uses the existing WebRTC mesh and authenticated room signaling; it is not recorded or stored. Direct peer connections may fail on some restrictive networks because this project intentionally does not include a paid TURN relay. The nine locally bundled WAV effects remain available offline after the new PWA cache has installed.
# Ludo

Deployment trigger
