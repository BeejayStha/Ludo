import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { server } from "../server.js";
const files = [
  "roll-1",
  "roll-2",
  "roll-3",
  "move-1",
  "move-2",
  "move-3",
  "capture",
  "home",
  "win",
];
const root = new URL("../", import.meta.url);
test("all nine WAV clips are valid, served locally and precached", async () => {
  const worker = await readFile(new URL("sw.js", root), "utf8");
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  try {
    for (const n of files) {
      const path = "sounds/" + n + ".wav";
      assert(worker.includes('"' + path + '"') || worker.includes("'" + path + "'"));
      const response = await fetch(
        "http://127.0.0.1:" + server.address().port + "/" + path,
      );
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("content-type"), "audio/wav");
      const data = Buffer.from(await response.arrayBuffer());
      assert.equal(data.toString("ascii", 0, 4), "RIFF");
      assert.equal(data.toString("ascii", 8, 12), "WAVE");
      assert.equal(data.readUInt16LE(22), 1);
      assert.equal(data.readUInt32LE(24), 32000);
      assert.equal(data.readUInt16LE(34), 16);
      const duration = (data.length - 44) / 64000;
      if (n.startsWith("roll")) assert(duration > 0.68 && duration < 0.8);
      if (n.startsWith("move")) assert(duration > 0.08 && duration < 0.145);
      if (n === "win") assert(duration > 2 && duration < 3);
    }
  } finally {
    await new Promise((r) => server.close(r));
  }
});
test("audio engine preloads clips, varies repeated effects and honors mute", async () => {
  const starts = [],
    stops = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => ({
    ok: true,
    arrayBuffer: async () => {
      const b = await readFile(url);
      return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
    },
  });
  globalThis.document = { hidden: false };
  globalThis.window = {
    AudioContext: class {
      state = "running";
      destination = {};
      async decodeAudioData(bytes) {
        return { bytes };
      }
      createGain() {
        return { gain: { value: 0 }, connect() {}, disconnect() {} };
      }
      createBufferSource() {
        return {
          playbackRate: { value: 1 },
          connect() {},
          disconnect() {},
          start() {
            starts.push(this);
          },
          stop() {
            stops.push(this);
            this.onended?.();
          },
        };
      }
    },
  };
  try {
    const a = await import("../audio.js");
    await a.preload();
    a.unlockAudio();
    await new Promise((r) => setImmediate(r));
    a.playSound("roll");
    a.playSound("roll");
    assert.equal(starts.length, 2);
    assert.notEqual(starts[0].buffer, starts[1].buffer);
    for (let i = 0; i < 6; i++) a.playSound("move");
    assert.equal(starts.length, 8);
    a.playSound("win");
    assert.equal(starts.length, 9);
    a.setAudioEnabled(false);
    assert.equal(stops.length, 9);
    a.playSound("roll");
    assert.equal(starts.length, 9);
    a.setAudioEnabled(true);
    document.hidden = true;
    a.playSound("roll");
    assert.equal(starts.length, 9);
    document.hidden = false;
    a.playSound("capture");
    assert.equal(starts.length, 10);
    a.stopAudio();
    assert.equal(stops.length, 10);
  } finally {
    globalThis.fetch = realFetch;
    delete globalThis.window;
    delete globalThis.document;
  }
});
