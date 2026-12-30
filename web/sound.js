"use strict";
const workoutAudio = (() => {
  let musicLevel = 0.6,
    cueLevel = 0.75;
  let context,
    source,
    gain,
    decoded,
    offset = 0,
    started = 0,
    generation = 0,
    bell, sample, tickerNode, tickBuffer;
  function unlock() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    const blocked = () => notify("Audio unavailable. Check site sound permissions.");
    try {
      context ??= new Audio();
      if (context.state !== "running") context.resume().catch(blocked);
    } catch {
      blocked();
      return null;
    }
    return context;
  }
  function pause(reset = false) {
    generation++;
    if (source) {
      offset =
        (offset + context.currentTime - started) % source.buffer.duration;
      source.stop();
      source.disconnect();
      source = null;
    }
    if (reset) offset = 0;
  }
  async function play(muted) {
    const ctx = unlock();
    if (!ctx) throw Error("Audio unavailable");
    pause();
    const ticket = generation;
    decoded ??= fetch("Paw-Power-Loop.wav")
      .then((r) => {
        if (!r.ok) throw Error("Music unavailable");
        return r.arrayBuffer();
      })
      .then((bytes) => ctx.decodeAudioData(bytes))
      .catch((err) => {
        decoded = null;
        throw err;
      });
    const buffer = await decoded;
    if (generation !== ticket) return;
    if (!gain) {
      gain = ctx.createGain();
      gain.connect(ctx.destination);
    }
    gain.gain.value = muted ? 0 : musicLevel;
    source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(gain);
    started = ctx.currentTime;
    source.start(started, offset);
  }
  function stop(node) {
    if (!node) return;
    node.stop();
    node.disconnect();
  }
  function cancel() {
    stop(bell);
    stop(sample);
    stop(tickerNode);
    bell = sample = tickerNode = null;
  }
  function tone(ms, kind) {
    if (!context || ms < 0 || !cueLevel) return null;
    const t = context.currentTime + ms / 1000;
    const env = context.createGain();
    const node = context.createOscillator();
    function pulse(start, hz, volume, length) {
      node.frequency.setValueAtTime(hz, start);
      env.gain.setValueAtTime(0, start);
      env.gain.linearRampToValueAtTime(volume * cueLevel, start + 0.008);
      env.gain.setValueAtTime(volume * cueLevel, start + length * 0.55);
      env.gain.linearRampToValueAtTime(0, start + length);
    }
    if (kind === "added") {
      pulse(t, 720, 0.26, 0.18);
      node.frequency.linearRampToValueAtTime(1000, t + 0.14);
    } else {
      pulse(t, 830, 0.3, 0.25);
      pulse(t + 0.33, 830, 0.3, 0.25);
    }
    node.connect(env);
    env.connect(context.destination);
    node.onended = () => {
      node.disconnect();
      env.disconnect();
      if (bell === node) bell = null;
      if (sample === node) sample = null;
    };
    node.start(t);
    node.stop(t + (kind === "added" ? 0.2 : 0.6));
    return node;
  }
  function cue(ms) {
    stop(bell);
    stop(tickerNode);
    tickerNode = null;
    bell = tone(ms, "timer");
    if (!bell || ms <= 1000) return;
    // Loop one quiet tick per second, phase-aligned with the finish chime.
    // Keep a constant amount of audio work even for long cardio sessions.
    const rate = context.sampleRate;
    if (!tickBuffer) {
      tickBuffer = context.createBuffer(1, rate, rate);
      const data = tickBuffer.getChannelData(0);
      for (let i = 0; i < rate * 0.075; i++) {
        const t = i / rate;
        data[i] = Math.sin(2 * Math.PI * 640 * t) * Math.sin(Math.PI * t / 0.075);
      }
    }
    const source = context.createBufferSource(), volume = context.createGain();
    source.buffer = tickBuffer;
    source.loop = true;
    volume.gain.value = 0.14 * cueLevel;
    source.connect(volume);
    volume.connect(context.destination);
    source.onended = () => {
      source.disconnect();
      volume.disconnect();
      if (tickerNode === source) tickerNode = null;
    };
    tickerNode = source;
    const end = context.currentTime + ms / 1000;
    source.start(end - Math.floor((ms - 1) / 1000));
    source.stop(end);
  }
  function preview(added = false) {
    stop(sample);
    sample = tone(0, added ? "added" : "preview");
  }
  return {
    unlock,
    play,
    pause,
    cue,
    preview,
    cancel,
    get playing() {
      return !!source;
    },
    levels(m, c, muted) {
      musicLevel = m / 100;
      cueLevel = Math.max(15, c) / 100;
      this.mute(muted);
    },
    mute(value) {
      if (gain)
        gain.gain.setTargetAtTime(
          value ? 0 : musicLevel,
          context.currentTime,
          0.01,
        );
    },
  };
})();
