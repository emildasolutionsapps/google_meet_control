(function () {
  var lastState = { muted: null, cameraOff: null };

  function isVisible(el) {
    try {
      var r = el.getBoundingClientRect();
      return r.width > 2 && r.height > 2 && r.bottom > 0 && r.right > 0;
    } catch (e) {
      return false;
    }
  }

  function getButtonsDeep() {
    var out = [];
    function walk(root) {
      if (!root || !root.querySelectorAll) return;
      try {
        var bs = root.querySelectorAll('button');
        for (var i = 0; i < bs.length; i++) out.push(bs[i]);
        var all = root.querySelectorAll('*');
        for (var j = 0; j < all.length; j++) {
          if (all[j].shadowRoot) walk(all[j].shadowRoot);
        }
      } catch (e) {}
    }
    walk(document.documentElement);
    return out;
  }

  /** @returns {boolean|null} true = mic muted (not sending audio) */
  function parseMicMuted(label) {
    if (!label) return null;
    var s = label.toLowerCase();
    if (!/microphone|\bmic\b/.test(s)) return null;
    if (/setting|device|problem|noise|audio\s+settings/.test(s) && !/mute|unmute|turn\s+on|turn\s+off/.test(s))
      return null;

    if (/\bunmute\b/i.test(label)) return true;
    if (/turn\s+on/i.test(s) && /microphone|\bmic\b/.test(s)) return true;

    if (/turn\s+off/i.test(s) && /microphone|\bmic\b/.test(s)) return false;
    if (/\bmute\b/i.test(s) && !/\bunmute\b/i.test(s)) return false;
    return null;
  }

  /** @returns {boolean|null} true = camera off */
  function parseCamOff(label) {
    if (!label) return null;
    var s = label.toLowerCase();
    if (!/camera|\bvideo\b|videocam/.test(s)) return null;
    if (/background|blur|effect|setting|virtual/i.test(s) && !/turn\s+on|turn\s+off|start|stop|mute|unmute/i.test(s))
      return null;

    if (/turn\s+on/i.test(s) && /camera|video|videocam/.test(s)) return true;
    if (/\bstart\b/i.test(s) && /(camera|video)/.test(s)) return true;
    if (/\b(resume|send)\b/i.test(s) && /(camera|video)/.test(s)) return true;

    if (/turn\s+off|stop|pause/i.test(s) && /camera|video|videocam/.test(s)) return false;
    return null;
  }

  function pickState(buttons, parser) {
    var best = null;
    var bestScore = 1e9;
    var i;
    var btn;
    var lab;
    var v;
    var r;
    var area;
    var sq;
    var score;
    for (i = 0; i < buttons.length; i++) {
      btn = buttons[i];
      if (!isVisible(btn)) continue;
      lab = btn.getAttribute('aria-label');
      if (!lab) continue;
      v = parser(lab);
      if (v === null) continue;
      r = btn.getBoundingClientRect();
      area = r.width * r.height;
      if (area < 350 || area > 18000) continue;
      sq = Math.abs(r.width - r.height);
      score = sq + Math.abs(Math.sqrt(area) - 44) * 2;
      if (score < bestScore) {
        bestScore = score;
        best = v;
      }
    }
    if (best !== null) return best;
    for (i = 0; i < buttons.length; i++) {
      btn = buttons[i];
      if (!isVisible(btn)) continue;
      lab = btn.getAttribute('aria-label');
      if (!lab) continue;
      v = parser(lab);
      if (v !== null) return v;
    }
    return null;
  }

  function checkAndPush() {
    try {
      var buttons = getButtonsDeep();
      var muted = pickState(buttons, parseMicMuted);
      var cameraOff = pickState(buttons, parseCamOff);

      if (muted === null && cameraOff === null) return;

      if (muted !== null && cameraOff === null) {
        cameraOff = lastState.cameraOff !== null ? lastState.cameraOff : false;
      }
      if (cameraOff !== null && muted === null) {
        muted = lastState.muted !== null ? lastState.muted : false;
      }

      if (muted === null || cameraOff === null) return;
      if (muted === lastState.muted && cameraOff === lastState.cameraOff) return;
      lastState = { muted: muted, cameraOff: cameraOff };
      fetch('http://localhost:8080/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ muted: muted, cameraOff: cameraOff }),
      }).catch(function () {});
    } catch (e) {}
  }

  setInterval(checkAndPush, 800);
})();
