"use strict";
// Audio is played locally. No audio, file names or URLs enter the sync payload.
(() => {
  const player = el("player"),
    panel = el("musicPanel"),
    picker = el("musicFiles");
  let tracks = [],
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
      el("audioInfo").textContent =
        "Unable to play audio. Try Play again or choose another track.";
    }
    paint();
  }
  function paint() {
    const name = tracks[position]?.name || "Music";
    el("playlist").innerHTML = tracks
      .map(
        (f, i) =>
          `<div class="track-row"><button data-song="${i}" aria-current="${i === position}">${i === position ? "♫" : i + 1} · ${esc(f.name)}</button><button data-drop="${i}" aria-label="Remove ${esc(f.name)}">×</button></div>`,
      )
      .join("");
    document.querySelectorAll("[data-sound]").forEach((b) => {
      const a = b.dataset.sound;
      if (a === "music") b.textContent = paused() ? "♫ Music" : "♫ Playing";
      if (a === "toggle") b.textContent = paused() ? "▶ Play" : "Ⅱ Pause";
      if (a === "shuffle") b.setAttribute("aria-pressed", shuffle);
      if (a === "mute") {
        b.textContent = player.muted ? "Unmute" : "Mute";
        b.setAttribute("aria-pressed", String(player.muted));
      }
      if (a === "builtin") {
        b.disabled = tracks.some((t) => t.builtin);
        b.textContent = b.disabled
          ? "✓ Paw Power added"
          : "♫ Add Paw Power · Loop";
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
    const offset =
      shuffle && tracks.length > 1
        ? 1 + Math.floor(Math.random() * (tracks.length - 1))
        : 1;
    select(position + offset, true);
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
    const empty = !tracks.length;
    tracks.push(...additions);
    save();
    if (empty) select(0);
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
    const { sound, song, drop } = e.target.dataset;
    if (sound === "mute") {
      player.muted = !player.muted;
      paint();
    }
    if (sound === "builtin" && !tracks.some((t) => t.builtin)) {
      tracks.push({ name: "Paw Power · Loop", builtin: true });
      save();
      if (tracks.length === 1) select(0);
      else paint();
    }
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
      tracks = [];
      select(0);
      save();
    }
    if (song != null) select(Number(song), true);
    if (drop != null) {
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
  window.musicBar = () =>
    `<div class="mini-player"><button class="link" data-sound="music">${paused() ? "♫ Music" : "♫ Playing"}</button>${tracks.length ? `<small data-track>${esc(tracks[position].name)}</small><button class="secondary" data-sound="toggle">${paused() ? "▶ Play" : "Ⅱ Pause"}</button><button class="secondary" data-sound="mute" aria-pressed="${player.muted}">${player.muted ? "Unmute" : "Mute"}</button><button class="secondary" data-sound="next" aria-label="Next song">⏭</button>` : ""}</div>`;
  const updateMini = () => {
    const old = document.querySelector(".mini-player");
    if (old) old.outerHTML = window.musicBar();
  };
  panel.addEventListener("close", updateMini);
})();
