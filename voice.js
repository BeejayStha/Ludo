import { rpc } from "./online.js";
import { TURN_SERVERS } from "./config.js";
const $ = (id) => document.getElementById(id);
const STUN = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  ...TURN_SERVERS,
];
const colors = ["#2779c6", "#d7a61c", "#249b50", "#d94747"];
export function createVoice() {
  let room = null,
    run = null,
    starting = false,
    epoch = 0,
    ctx = null,
    speaker = true,
    volume = 1,
    ptt = false,
    held = false,
    mic = false;
  const setStatus = (s) => {
    $("voiceStatus").textContent = s;
  };
  const send = (r, op, extra = {}) =>
    rpc(op, { code: r.code, session: r.session, ...extra });
  const valid = (r) => run === r;
  function renderControls() {
    $("voiceJoin").hidden = !!run;
    $("voiceJoin").disabled = starting;
    $("voiceControls").hidden = !run;
    $("voiceMic").textContent = ptt
      ? "Push to talk"
      : mic
        ? "Mute mic"
        : "Unmute mic";
    $("voiceMic").disabled = ptt;
    $("voiceMic").setAttribute("aria-pressed", String(mic));
    $("voiceSpeaker").textContent = speaker ? "Speaker on" : "Speaker off";
    $("voiceSpeaker").setAttribute("aria-pressed", String(speaker));
    $("voiceTalk").hidden = !ptt;
    $("voiceTalk").setAttribute("aria-pressed", String(held));
  }
  function trackState() {
    if (run) {
      for (const t of run.stream.getAudioTracks()) t.enabled = mic;
    }
    renderControls();
  }
  function output(p) {
    p.audio.muted = !speaker;
    p.audio.volume = volume;
  }
  function tryPlay(p) {
    if (!speaker || !p.audio.srcObject) return;
    const result = p.audio.play();
    result?.catch(() => {
      if (run && run.peers.get(p.session) === p)
        $("voiceUnlock").hidden = false;
    });
  }
  function meter(stream) {
    if (!ctx) return null;
    try {
      const source = ctx.createMediaStreamSource(stream),
        analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      return { source, analyser, data: new Float32Array(512) };
    } catch {
      return null;
    }
  }
  function disposeMeter(m) {
    try {
      m?.source.disconnect();
      m?.analyser.disconnect();
    } catch {}
  }
  function loud(m) {
    if (!m || ctx?.state !== "running") return false;
    m.analyser.getFloatTimeDomainData(m.data);
    return (
      Math.sqrt(m.data.reduce((s, x) => s + x * x, 0) / m.data.length) > 0.025
    );
  }
  function drawRoster(r) {
    if (!valid(r)) return;
    const roster = $("voiceRoster");
    roster.replaceChildren();
    for (const s of r.members) {
      const node = document.createElement("span");
      node.className = "voice-person";
      node.dataset.session = s.session;
      const dot = document.createElement("i");
      dot.className = "voice-dot";
      dot.style.border = "1px solid " + (colors[s.p] || "#777");
      node.append(dot);
      const peer = r.peers.get(s.session);
      const state =
        s.session === r.session
          ? mic
            ? "Mic on"
            : "Muted"
          : peer?.pc.connectionState === "connected"
            ? s.muted
              ? "Muted"
              : "Mic on"
            : peer?.pc.connectionState === "failed"
              ? "Unavailable"
              : "Connecting";
      node.append(
        document.createTextNode(
          (room?.players[s.p]?.name || "Player") +
            (s.session === r.session ? " (you)" : "") +
            " · " +
            state,
        ),
      );
      roster.append(node);
    }
  }
  function activity(r) {
    if (!valid(r)) return;
    for (const s of r.members) {
      const p = r.peers.get(s.session);
      const talking =
        s.session === r.session
          ? mic && loud(r.meter)
          : !s.muted && speaker && loud(p?.meter);
      for (const el of $("voiceRoster").children) {
        if (el.dataset.session === s.session)
          el.classList.toggle("speaking", talking);
      }
      document
        .querySelector(".seat.s" + s.p)
        ?.classList.toggle("voice-speaking", talking);
    }
  }
  function clearGlow() {
    for (const el of document.querySelectorAll(".voice-speaking"))
      el.classList.remove("voice-speaking");
  }
  function closePeer(r, p) {
    r.peers.delete(p.session);
    p.pc.onicecandidate = p.pc.ontrack = p.pc.onconnectionstatechange = null;
    try {
      p.pc.close();
    } catch {}
    disposeMeter(p.meter);
    p.audio.pause();
    p.audio.srcObject = null;
    p.audio.remove();
  }
  function enqueue(r, to, kind, data) {
    if (valid(r))
      r.out.push({
        id: crypto.randomUUID(),
        to,
        kind,
        data: JSON.stringify(data),
      });
  }
  async function description(r, p, kind) {
    const d =
      kind === "offer" ? await p.pc.createOffer() : await p.pc.createAnswer();
    if (!valid(r) || r.peers.get(p.session) !== p) return;
    await p.pc.setLocalDescription(d);
    enqueue(r, p.session, kind, p.pc.localDescription.toJSON());
  }
  function createPeer(r, member) {
    const pc = new RTCPeerConnection({
      iceServers: STUN,
      iceTransportPolicy: "all",
    });
    const audio = document.createElement("audio");
    audio.autoplay = true;
    audio.playsInline = true;
    audio.setAttribute("playsinline", "");
    $("voiceAudio").append(audio);
    const p = {
      session: member.session,
      pc,
      audio,
      pending: [],
      created: Date.now(),
      failedAt: 0,
      meter: null,
    };
    r.peers.set(p.session, p);
    output(p);
    for (const t of r.stream.getAudioTracks()) pc.addTrack(t, r.stream);
    pc.onicecandidate = (e) => {
      if (e.candidate && r.peers.get(p.session) === p)
        enqueue(r, p.session, "candidate", e.candidate.toJSON());
    };
    pc.ontrack = (e) => {
      if (!valid(r) || r.peers.get(p.session) !== p) return;
      const stream = e.streams[0] || new MediaStream([e.track]);
      audio.srcObject = stream;
      disposeMeter(p.meter);
      p.meter = meter(stream);
      tryPlay(p);
    };
    pc.onconnectionstatechange = () => {
      if (!valid(r)) return;
      const state = pc.connectionState;
      if (["failed", "disconnected"].includes(state)) p.failedAt ||= Date.now();
      else p.failedAt = 0;
      drawRoster(r);
    };
    if (room.me < member.p)
      description(r, p, "offer").catch(() => {
        p.failedAt = Date.now();
      });
    return p;
  }
  async function reconcile(r, data) {
    for (const old of r.members)
      if (!data.members.some((m) => m.session === old.session && m.p === old.p))
        document
          .querySelector(".seat.s" + old.p)
          ?.classList.remove("voice-speaking");
    r.members = data.members;
    const active = new Set(data.members.map((s) => s.session));
    for (const p of [...r.peers.values()])
      if (!active.has(p.session)) closePeer(r, p);
    for (const m of data.members) {
      if (m.session !== r.session && !r.peers.has(m.session)) createPeer(r, m);
    }
    for (const s of data.messages) {
      if (!valid(r)) return;
      if (r.ack.has(s.id)) continue;
      const p = r.peers.get(s.from);
      try {
        if (p) {
          const data = JSON.parse(s.data);
          if (s.kind === "candidate") {
            if (p.pc.remoteDescription) await p.pc.addIceCandidate(data);
            else p.pending.push(data);
          } else if (
            (s.kind === "offer" && p.pc.signalingState === "stable") ||
            (s.kind === "answer" && p.pc.signalingState === "have-local-offer")
          ) {
            await p.pc.setRemoteDescription(data);
            for (const c of p.pending.splice(0)) {
              try {
                await p.pc.addIceCandidate(c);
              } catch {}
            }
            if (s.kind === "offer") await description(r, p, "answer");
          }
        }
      } catch {
        if (p) p.failedAt ||= Date.now();
      } finally {
        r.ack.add(s.id);
      }
    }
    if (!valid(r)) return;
    drawRoster(r);
    const peers = [...r.peers.values()],
      connected = peers.filter(
        (p) => p.pc.connectionState === "connected",
      ).length;
    setStatus(
      !peers.length
        ? "Waiting for players to join voice"
        : connected === peers.length
          ? connected + " connected · " + (mic ? "mic on" : "mic muted")
          : connected + " of " + peers.length + " connected",
    );
    const stalled = peers.some(
      (p) =>
        p.pc.connectionState !== "connected" &&
        ((p.failedAt && Date.now() - p.failedAt > 5000) ||
          Date.now() - p.created > 25000),
    );
    if (stalled) {
      setStatus("Direct connection unavailable · retrying");
      if (Date.now() - r.lastRetry > 35000) {
        r.lastRetry = Date.now();
        await rejoin(r);
      }
    }
  }
  async function rejoin(r) {
    if (!valid(r)) return;
    for (const p of [...r.peers.values()]) closePeer(r, p);
    clearGlow();
    r.out = [];
    r.ack.clear();
    r.members = [];
    r.session = crypto.randomUUID();
    r.joining = true;
  }
  async function poll(r) {
    if (!valid(r)) return;
    const sends = r.out.slice(0, 6),
      ack = [...r.ack].slice(0, 96),
      op = r.joining ? "voiceJoin" : "voiceSync";
    try {
      const req = send(r, op, { sends, ack, muted: !mic });
      r.pending = req;
      const data = await req;
      r.pending = null;
      if (!valid(r)) return;
      r.joining = false;
      r.out = r.out.filter((s) => !sends.some((x) => x.id === s.id));
      for (const id of ack) r.ack.delete(id);
      await reconcile(r, data);
    } catch (e) {
      r.pending = null;
      if (!valid(r)) return;
      if (e.status === 403 || e.status === 404) {
        stop("Room unavailable");
        return;
      }
      if (e.status === 409) {
        if (
          e.message.includes("expired") &&
          !e.message.includes("another tab")
        ) {
          mic = false;
          held = false;
          trackState();
          await rejoin(r);
          setStatus("Voice reconnecting · mic muted");
        } else stop("Voice moved to another tab. Join again.");
        return;
      }
      setStatus("Voice reconnecting…");
    } finally {
      if (valid(r))
        r.timer = setTimeout(() => poll(r), r.out.length ? 150 : 1300);
    }
  }
  async function start() {
    if (!room || run || starting) return;
    if (
      !window.isSecureContext ||
      !navigator.mediaDevices?.getUserMedia ||
      !window.RTCPeerConnection
    ) {
      setStatus("Voice needs HTTPS or localhost and a supported browser.");
      return;
    }
    const ticket = ++epoch,
      code = room.code;
    starting = true;
    renderControls();
    setStatus("Requesting microphone permission…");
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (Audio) {
        try {
          ctx ??= new Audio();
          await ctx.resume();
        } catch {}
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      if (ticket !== epoch || room?.code !== code) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      mic = false;
      held = false;
      stream.getAudioTracks().forEach((t) => {
        t.enabled = false;
        t.onended = () => {
          if (run?.stream === stream)
            stop("Microphone disconnected. Join again.");
        };
      });
      const r = {
        code,
        session: crypto.randomUUID(),
        stream,
        peers: new Map(),
        out: [],
        ack: new Set(),
        members: [],
        joining: true,
        lastRetry: Date.now(),
        meter: meter(stream),
      };
      run = r;
      starting = false;
      renderControls();
      setStatus("Joining voice…");
      r.activity = setInterval(() => activity(r), 150);
      poll(r);
    } catch (e) {
      if (ticket === epoch)
        setStatus(
          e.name === "NotAllowedError"
            ? "Microphone permission denied. Enable it in browser settings."
            : "Microphone unavailable. Try again.",
        );
    } finally {
      if (ticket === epoch) {
        starting = false;
        renderControls();
      }
    }
  }
  function stop(message = "Off · microphone private") {
    epoch++;
    starting = false;
    const r = run;
    run = null;
    mic = false;
    held = false;
    if (r) {
      clearTimeout(r.timer);
      clearInterval(r.activity);
      r.stream.getTracks().forEach((t) => t.stop());
      disposeMeter(r.meter);
      for (const p of [...r.peers.values()]) closePeer(r, p);
      const leave = () => send(r, "voiceLeave").catch(() => {});
      if (r.pending) r.pending.finally(leave).catch(() => {});
      else leave();
    }
    $("voiceRoster").replaceChildren();
    $("voiceUnlock").hidden = true;
    clearGlow();
    renderControls();
    setStatus(message);
  }
  function update(next) {
    if (room && (!next || next.code !== room.code)) stop();
    room = next;
    $("voicePanel").hidden = !next;
  }
  function release() {
    if (held) {
      held = false;
      mic = false;
      trackState();
    }
  }
  $("voiceJoin").onclick = start;
  $("voiceLeave").onclick = () => stop();
  $("voiceMic").onclick = () => {
    if (run && !ptt) {
      mic = !mic;
      trackState();
    }
  };
  $("voiceSpeaker").onclick = () => {
    speaker = !speaker;
    if (run)
      for (const p of run.peers.values()) {
        output(p);
        tryPlay(p);
      }
    renderControls();
  };
  $("voiceVolume").oninput = (e) => {
    volume = Number(e.target.value) / 100;
    if (run) for (const p of run.peers.values()) output(p);
  };
  $("voicePTT").onchange = (e) => {
    ptt = e.target.checked;
    held = false;
    mic = false;
    trackState();
  };
  const talk = $("voiceTalk");
  const hold = (e) => {
    if (!run || !ptt) return;
    e.preventDefault();
    held = true;
    mic = true;
    trackState();
  };
  talk.onpointerdown = (e) => {
    talk.setPointerCapture?.(e.pointerId);
    hold(e);
  };
  talk.onpointerup = release;
  talk.onpointercancel = release;
  talk.onlostpointercapture = release;
  talk.onkeydown = (e) => {
    if (e.code === "Space" || e.code === "Enter") hold(e);
  };
  talk.onkeyup = release;
  talk.onblur = release;
  talk.oncontextmenu = (e) => e.preventDefault();
  $("voiceUnlock").onclick = () => {
    ctx?.resume().catch(() => {});
    $("voiceUnlock").hidden = true;
    if (run) for (const p of run.peers.values()) tryPlay(p);
  };
  window.addEventListener("blur", release);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) release();
  });
  window.addEventListener("pagehide", () => stop());
  window.addEventListener("offline", () => {
    if (run) {
      mic = false;
      held = false;
      trackState();
      setStatus("Offline · microphone muted");
    }
  });
  renderControls();
  return { update, stop 
    
  };
}
