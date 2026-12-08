(function () {
  var canvas = document.getElementById("wave");
  if (!canvas) return;
  var ctx = canvas.getContext("2d");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var raf = 0;
  var running = true;

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = canvas.clientWidth;
    var h = canvas.clientHeight;
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function draw(ts) {
    var w = canvas.clientWidth;
    var h = canvas.clientHeight;
    ctx.clearRect(0, 0, w, h);
    var t = (ts || 0) * 0.001;
    if (reduce) t = 0.8;
    var mid = h * 0.62;
    var layers = [
      { amp: h * 0.16, freq: 0.0065, speed: 1.1, color: "rgba(226,195,122,0.55)", width: 1.6 },
      { amp: h * 0.11, freq: 0.01, speed: -0.8, color: "rgba(168,155,255,0.45)", width: 1.3 },
      { amp: h * 0.07, freq: 0.018, speed: 1.6, color: "rgba(244,239,230,0.22)", width: 1 }
    ];
    layers.forEach(function (layer, i) {
      ctx.beginPath();
      for (var x = 0; x <= w; x += 3) {
        var y = mid
          + Math.sin(x * layer.freq + t * layer.speed + i) * layer.amp
          + Math.sin(x * layer.freq * 0.45 + t * 0.7) * layer.amp * 0.35;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = layer.color;
      ctx.lineWidth = layer.width;
      ctx.shadowColor = layer.color;
      ctx.shadowBlur = 12;
      ctx.stroke();
    });
    if (!reduce && running) raf = requestAnimationFrame(draw);
  }

  resize();
  draw(0);
  if (!reduce) raf = requestAnimationFrame(draw);

  window.addEventListener("resize", function () {
    resize();
    if (reduce) draw(0);
  });

  document.addEventListener("visibilitychange", function () {
    if (reduce) return;
    if (document.hidden) {
      running = false;
      cancelAnimationFrame(raf);
    } else {
      running = true;
      raf = requestAnimationFrame(draw);
    }
  });
})();

(function () {
  var TRACK = {
    title: "백허그",
    mp3: "assets/backhug.mp3"
  };

  var audio = document.getElementById("bgm-audio");
  var btn = document.getElementById("bgm-toggle");
  var widget = document.querySelector(".bgm-widget");
  var titleEl = document.getElementById("bgm-title");
  if (!audio || !btn || !widget || !titleEl) return;

  var KEY = "norae-bgm-muted";
  var TARGET_VOL = 0.35;
  var FADE_MS = 1400;
  var fadeRaf = 0;
  var unlockAttached = false;

  audio.loop = true;
  audio.setAttribute("loop", "");

  function prefersReduce() {
    try {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch (e) {
      return false;
    }
  }

  function readMuted() {
    try {
      return localStorage.getItem(KEY) === "1";
    } catch (e) {
      return false;
    }
  }

  function writeMuted(muted) {
    try {
      localStorage.setItem(KEY, muted ? "1" : "0");
    } catch (e) {}
  }

  function syncUi(muted) {
    widget.classList.toggle("is-muted", muted);
    btn.setAttribute("aria-pressed", muted ? "false" : "true");
  }

  function cancelFade() {
    if (fadeRaf) {
      cancelAnimationFrame(fadeRaf);
      fadeRaf = 0;
    }
  }

  function fadeIn() {
    cancelFade();
    if (prefersReduce()) {
      audio.volume = TARGET_VOL;
      return;
    }
    audio.volume = 0;
    var start = performance.now();
    function step(now) {
      var t = Math.min(1, (now - start) / FADE_MS);
      audio.volume = TARGET_VOL * t;
      if (t < 1) fadeRaf = requestAnimationFrame(step);
      else fadeRaf = 0;
    }
    fadeRaf = requestAnimationFrame(step);
  }

  function tryPlay() {
    if (readMuted()) return Promise.resolve(false);
    try {
      audio.loop = true;
      audio.volume = 0;
      var playPromise = audio.play();
      if (!playPromise || typeof playPromise.then !== "function") {
        fadeIn();
        syncUi(false);
        return Promise.resolve(true);
      }
      return playPromise.then(function () {
        fadeIn();
        syncUi(false);
        return true;
      }).catch(function () {
        return false;
      });
    } catch (e) {
      return Promise.resolve(false);
    }
  }

  function detachUnlock() {
    if (!unlockAttached) return;
    unlockAttached = false;
    ["pointerdown", "click", "touchstart", "keydown", "scroll", "wheel"].forEach(function (ev) {
      window.removeEventListener(ev, onUnlock, true);
    });
  }

  function onUnlock() {
    tryPlay().then(function (ok) {
      if (ok) detachUnlock();
    });
  }

  function armUnlock() {
    if (unlockAttached || readMuted()) return;
    unlockAttached = true;
    ["pointerdown", "click", "touchstart", "keydown", "scroll", "wheel"].forEach(function (ev) {
      window.addEventListener(ev, onUnlock, { capture: true, passive: true });
    });
  }

  audio.addEventListener("ended", function () {
    if (readMuted()) return;
    audio.loop = true;
    audio.currentTime = 0;
    audio.play().catch(function () {
      armUnlock();
    });
  });

  btn.addEventListener("click", function (e) {
    e.preventDefault();
    e.stopPropagation();
    if (!readMuted()) {
      cancelFade();
      audio.pause();
      writeMuted(true);
      syncUi(true);
      detachUnlock();
    } else {
      writeMuted(false);
      syncUi(false);
      tryPlay().then(function (ok) {
        if (!ok) armUnlock();
      });
    }
  });

  titleEl.textContent = TRACK.title;

  if (readMuted()) {
    syncUi(true);
    audio.pause();
  } else {
    syncUi(false);
    tryPlay().then(function (ok) {
      if (!ok) armUnlock();
    });
  }
})();
