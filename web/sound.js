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
    bell;
  function unlock() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return null;
    context ??= new Audio();
    if (context.state === "suspended") context.resume().catch(() => {});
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
  function cancel() {
    if (bell) {
      bell.stop();
      bell.disconnect();
      bell = null;
    }
  }
  function cue(ms) {
    cancel();
    if (!context || ms < 0 || !cueLevel) return;
    const t = context.currentTime + ms / 1000;
    const env = context.createGain();
    bell = context.createOscillator();
    bell.frequency.setValueAtTime(880, t);
    bell.frequency.exponentialRampToValueAtTime(650, t + 0.45);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(0.18 * cueLevel, t + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.68);
    bell.connect(env);
    env.connect(context.destination);
    bell.start(t);
    bell.stop(t + 0.7);
    const node = bell;
    node.onended = () => {
      node.disconnect();
      env.disconnect();
      if (bell === node) bell = null;
    };
  }
  return {
    unlock,
    play,
    pause,
    cue,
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
