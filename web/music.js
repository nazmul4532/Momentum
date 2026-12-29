"use strict";
// Audio is played locally. No audio, file names or URLs enter the sync payload.
(() => {
  const player = el("player"),
    panel = el("musicPanel"),
    picker = el("musicFiles");
  const paw = { name: "Paw Power · Loop", builtin: true };
  let active = false,
    tracks = [],
    position = 0,
    src = "",
    shuffle = false;
  const builtin = () => !!tracks[position]?.builtin;
  const paused = () => (builtin() ? !workoutAudio.playing : player.paused);
  async function playCurrent() {
    try {
      if (builtin()) await workoutAudio.play(player.muted);
      else await player.play();
    } catch {
      const message = "Audio unavailable. Open Music and try Play again.";
      el("audioInfo").textContent = message;
      if (!panel.open) notify(message);
    }
    paint();
  }
  function paint() {
    const name = tracks[position]?.name || "Music";
    el("playlist").innerHTML = tracks
      .map(
        (f, i) =>
          `<div class="track-row"><button data-song="${i}" aria-current="${i === position}">${i === position ? "♫" : i + 1} · ${esc(f.name)}</button><button data-remove-song="${i}" aria-label="Remove ${esc(f.name)}">×</button></div>`,
      )
      .join("");
    document.querySelectorAll("[data-sound]").forEach((b) => {
      const a = b.dataset.sound;
      if (a === "music") {
        if (b.id === "musicShortcut") {
          b.classList.toggle("isPlaying", !paused());
          b.setAttribute("aria-label", paused() ? "Music" : "Music playing");
          b.querySelector("span").textContent = paused() ? "Music" : "Playing";
        } else b.textContent = paused() ? "♫ Music" : "♫ Playing";
      }
      if (a === "toggle") b.textContent = paused() ? "▶ Play" : "Ⅱ Pause";
      if (a === "shuffle") b.setAttribute("aria-pressed", shuffle);
      if (a === "mute") {
        if (b.id !== "muteShortcut") b.textContent = player.muted ? "Unmute" : "Mute";
        b.setAttribute("aria-pressed", String(player.muted));
        b.title = player.muted ? "Unmute music" : "Mute music only";
      }
      if (a === "builtin") {
        const on = tracks.includes(paw);
        b.setAttribute("aria-pressed", String(on));
        b.textContent = "♫ Paw Power · " + (on ? "On" : "Off");
      }
      if (["toggle", "prev", "next", "shuffle", "clear"].includes(a))
        b.disabled = !tracks.length;
    });
    document
      .querySelectorAll("[data-track]")
      .forEach((e) => (e.textContent = name));
    player.hidden = !tracks.length || builtin();
    workoutAudio.mute(player.muted);
  }
  function select(i, play = false) {
    position = tracks.length ? (i + tracks.length) % tracks.length : 0;
    workoutAudio.pause(true);
    player.pause();
    player.removeAttribute("src");
    if (src) URL.revokeObjectURL(src);
    src = "";
    if (tracks.length) {
      if (!builtin()) {
        src = URL.createObjectURL(tracks[position]);
        player.src = src;
      }
    }
    player.load();
    paint();
    if (play && tracks.length) playCurrent();
  }
  function next() {
    if (!tracks.length) return;
    const offset =
      shuffle && tracks.length > 1
        ? 1 + Math.floor(Math.random() * (tracks.length - 1))
        : 1;
    let target = (position + offset) % tracks.length;
    if (!builtin() && tracks[target]?.builtin && tracks.length > 1)
      target = (target + 1) % tracks.length;
    select(target, true);
  }
  function save() {
    el("audioInfo").textContent = tracks.length
      ? "This playlist lasts until you reload or sign out."
      : "Playlist cleared.";
  }
  picker.onchange = () => {
    const additions = [...picker.files].filter(
      (f) =>
        f.type.startsWith("audio/") ||
        /\.(flac|mp3|ogg|m4a|wav|opus)$/i.test(f.name),
    );
    picker.value = "";
    if (!additions.length) return;
    const firstFile = tracks.every((t) => t.builtin);
    const start = tracks.length;
    tracks.push(...additions);
    save();
    if (firstFile) select(start);
    else paint();
  };
  player.onended = next;
  player.onvolumechange = paint;
  player.onplay = player.onpause = paint;
  player.onerror = () => {
    if (src)
      el("audioInfo").textContent =
        "Audio format unavailable. Choose another track.";
  };
  document.addEventListener("click", (e) => {
    const { sound, song, removeSong: drop } = e.target.closest("button")?.dataset || {};
    if (sound === "mute") {
      player.muted = !player.muted;
      if (!player.muted && active && builtin() && paused()) playCurrent();
      paint();
    }
    if (sound === "builtin") setPaw(!tracks.includes(paw));
    if (sound === "music") {
      paint();
      panel.showModal();
    }
    if (sound === "toggle") {
      if (paused()) playCurrent();
      else if (builtin()) {
        workoutAudio.pause();
        paint();
      } else player.pause();
    }
    if (sound === "next") next();
    if (sound === "prev") select(position - 1, true);
    if (sound === "shuffle") {
      shuffle = !shuffle;
      paint();
    }
    if (
      sound === "clear" &&
      confirm(
        "Remove all songs from this browser playlist? Your original files stay intact.",
      )
    ) {
      if (tracks.includes(paw)) setPaw(false);
      tracks = [];
      select(0);
      save();
    }
    if (song != null) select(Number(song), true);
    if (drop != null) {
      if (tracks[+drop] === paw) return setPaw(false);
      const wasPlaying = !paused();
      tracks.splice(+drop, 1);
      if (+drop === position) select(position, wasPlaying);
      else {
        if (+drop < position) position--;
        paint();
      }
      save();
    }
  });
  window.syncWorkoutMusic = (on) => {
    if (on === tracks.includes(paw)) return;
    if (on) tracks.push(paw);
    else {
      const i = tracks.indexOf(paw);
      tracks.splice(i, 1);
      if (position === i) select(0);
      else if (position > i) position--;
    }
    paint();
    updateMini();
  };
  function setPaw(on) {
    state.profile.pawPower = on;
    window.syncWorkoutMusic(on);
    if (on) {
      select(
        tracks.indexOf(paw),
        active && !player.muted && state.profile.musicLevel > 0,
      );
      updateMini();
    }
    persist();
  }
  window.beginWorkoutMusic = () => {
    active = true;
    if (builtin() && paused() && !player.muted && state.profile.musicLevel > 0)
      playCurrent();
  };
  window.endWorkoutMusic = () => {
    active = false;
    if (builtin()) {
      workoutAudio.pause(true);
      paint();
    }
  };
  window.musicBar = () => {
    const controls = builtin() || !tracks.length
      ? `<button class="secondary" data-sound="builtin" aria-pressed="${builtin()}">♫ Paw Power · ${builtin() ? "On" : "Off"}</button>`
      : `<small data-track>${esc(tracks[position].name)}</small><button class="secondary" data-sound="toggle">${paused() ? "▶ Play" : "Ⅱ Pause"}</button><button class="secondary" data-sound="next" aria-label="Next song">⏭</button>`;
    return `<div class="mini-player">
      <button class="link" data-sound="music">${paused() ? "♫ Music" : "♫ Playing"}</button>
      <button class="secondary" data-sound="mute" aria-pressed="${player.muted}">${player.muted ? "Unmute" : "Mute"}</button>
      ${controls}</div>`;
  };
  const updateMini = () => {
    const old = document.querySelector(".mini-player");
    if (old) old.outerHTML = window.musicBar();
  };
  panel.addEventListener("close", updateMini);
})();
