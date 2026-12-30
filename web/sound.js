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
    bell, sample;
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
    bell = sample = null;
  }
  function tone(ms) {
    if (!context || ms < 0 || !cueLevel) return null;
    const t = context.currentTime + ms / 1000;
    const env = context.createGain();
    const node = context.createOscillator();
    node.frequency.value = 830;
    // Two sustained pulses with short fades to avoid clicks.
    for (const start of [t, t + 0.33]) {
      env.gain.setValueAtTime(0, start);
      env.gain.linearRampToValueAtTime(0.3 * cueLevel, start + 0.015);
      env.gain.setValueAtTime(0.3 * cueLevel, start + 0.16);
      env.gain.linearRampToValueAtTime(0, start + 0.25);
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
    node.stop(t + 0.6);
    return node;
  }
  function cue(ms) {
    stop(bell);
    bell = tone(ms);
  }
  function preview() {
    stop(sample);
    sample = tone(0);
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
      cueLevel = c / 100;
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
