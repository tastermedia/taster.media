// 360 look-around for embedded YouTube 360 videos.
//
// Two ways to look around, picked automatically once the video plays:
//  - "sphere": the YouTube player can turn its own camera (desktop Chrome, Firefox, Edge,
//    Android). We steer it with setSphericalProperties.
//  - "pan": the player can only show the 360 frame flat (iPhone, iPad, Mac Safari and every
//    browser on iOS). We blow the flat frame up behind a window and slide it around, so you
//    still look around by dragging, pinching or moving the phone. Our own play bar replaces
//    YouTube's, which ends up off screen.
// Usage: Pano.attach(iframeElement, playerBoxElement)
window.Pano = (function () {
  'use strict';

  var ICON = {
    play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4.5" width="4" height="15" rx="1"/><rect x="14" y="4.5" width="4" height="15" rx="1"/></svg>',
    sound: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16 8.5a5 5 0 010 7M18.5 6a8.5 8.5 0 010 12"/></svg>',
    muted: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16 9l5 6M21 9l-5 6"/></svg>',
    full: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
    exitFull: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>',
    motion: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="7" y="3" width="10" height="18" rx="2"/><path d="M3 9c-1.3 2-1.3 4 0 6M21 9c1.3 2 1.3 4 0 6"/></svg>',
    center: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg>',
    around: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M20 12a8 8 0 11-2.3-5.6"/><path d="M20 4v4h-4"/></svg>'
  };

  function fmt(t) {
    t = Math.max(0, Math.floor(t || 0));
    var h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0');
  }

  function attach(iframe, box) {
    var mode = null;            // null until we know; then 'sphere' or 'pan'
    var playing = false, muted = false, duration = 0, seeking = false;
    var col = box.parentNode;
    var touch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;

    function send(func, args) {
      try { iframe.contentWindow.postMessage(JSON.stringify({ event: 'command', func: func, args: args || [] }), '*'); } catch (e) {}
    }
    function el(tag, cls) { var n = document.createElement(tag); n.className = cls; return n; }

    // ---------- building blocks ----------
    var layer = el('div', 'pano-layer');
    layer.setAttribute('role', 'application');
    layer.setAttribute('aria-label', '360 view. Drag or use the arrow keys to look around. Space plays and pauses.');
    layer.tabIndex = 0;
    layer.hidden = true;
    var hint = el('div', 'pano-hint'); hint.hidden = true;
    layer.appendChild(hint);

    // our own play bar, used in pan mode (YouTube's bar is off screen there)
    var ctrl = el('div', 'pano-ctrl'); ctrl.hidden = true;
    ctrl.innerHTML =
      '<button type="button" class="pc-play" aria-label="Pause">' + ICON.pause + '</button>' +
      '<span class="pc-time">0:00</span>' +
      '<input class="pc-seek" type="range" min="0" max="1000" value="0" step="1" aria-label="Seek" />' +
      '<span class="pc-dur">0:00</span>' +
      '<button type="button" class="pc-mute" aria-label="Mute">' + ICON.sound + '</button>';

    var bar = el('div', 'pano-bar'); bar.hidden = true;
    bar.innerHTML =
      '<button type="button" data-a="center">' + ICON.center + '<span>Starting view</span></button>' +
      '<button type="button" data-a="around">' + ICON.around + '<span>Turn around</span></button>' +
      (touch && window.DeviceOrientationEvent ? '<button type="button" data-a="motion" aria-pressed="false">' + ICON.motion + '<span>Move phone to look</span></button>' : '') +
      '<button type="button" data-a="full" aria-pressed="false">' + ICON.full + '<span>Full screen</span></button>';

    var note = el('p', 'note pano-note'); note.hidden = true;
    box.appendChild(layer);
    box.appendChild(ctrl);
    col.insertBefore(bar, box.nextSibling);
    col.insertBefore(note, bar.nextSibling);
    function say(text) { note.textContent = text; note.hidden = !text; }

    // ---------- the view ----------
    // Where we look: yaw/pitch in degrees, zoom as field of view (sphere) or frame scale (pan).
    var view = { yaw: 0, pitch: 0, fov: 100 }, startView = null;

    // sphere: the player's own camera
    var pending = null, raf = 0;
    function steerSphere() { raf = 0; if (pending) { send('setSphericalProperties', [pending]); pending = null; } }

    // pan: the flat frame is the whole 360 x 180 picture; we show a window onto it.
    var W = 0, H = 0, scale = 2.6;
    var SCALE_MIN = 1.4, SCALE_MAX = 4.5;
    function layoutPan() {
      W = box.clientWidth; H = box.clientHeight;
      iframe.style.width = (W * scale) + 'px';
      iframe.style.height = (H * scale) + 'px';
      placePan();
    }
    function placePan() {
      // yaw 0 = middle of the frame; the frame spans -180..180 across and -90..90 top to bottom
      var fw = W * scale, fh = H * scale;
      var halfX = 180 * (1 - 1 / scale), halfY = 90 * (1 - 1 / scale);
      view.yaw = Math.max(-halfX, Math.min(halfX, view.yaw));
      view.pitch = Math.max(-halfY, Math.min(halfY, view.pitch));
      var cx = fw * (0.5 + view.yaw / 360), cy = fh * (0.5 - view.pitch / 180);
      iframe.style.transform = 'translate3d(' + (W / 2 - cx).toFixed(1) + 'px,' + (H / 2 - cy).toFixed(1) + 'px,0)';
    }

    function look(yaw, pitch, fov) {
      if (mode === 'sphere') {
        view.yaw = ((yaw % 360) + 360) % 360;
        view.pitch = Math.max(-85, Math.min(85, pitch));
        if (fov != null) view.fov = Math.max(40, Math.min(110, fov));
        pending = { yaw: view.yaw, pitch: view.pitch, fov: view.fov };
        if (!raf) raf = requestAnimationFrame(steerSphere);
      } else if (mode === 'pan') {
        view.yaw = yaw; view.pitch = pitch;
        if (!raf) raf = requestAnimationFrame(function () { raf = 0; placePan(); });
      }
    }
    // degrees of picture per screen pixel, so the scene sticks to your finger
    function degPerPx() { return mode === 'pan' ? 360 / (W * scale) : view.fov / box.clientWidth; }
    function zoomBy(f) {
      if (mode === 'sphere') look(view.yaw, view.pitch, view.fov / f);
      else if (mode === 'pan') { scale = Math.max(SCALE_MIN, Math.min(SCALE_MAX, scale * f)); layoutPan(); }
    }

    // ---------- turning it on ----------
    var hintTimer = 0;
    function showHint(t) {
      hint.textContent = t; hint.hidden = false;
      clearTimeout(hintTimer); hintTimer = setTimeout(function () { hint.hidden = true; }, 3500);
    }
    function enterSphere() {
      if (mode) return; mode = 'sphere';
      box.classList.add('pano-sphere');
      layer.hidden = false; bar.hidden = false;
      showHint(touch ? 'Drag or pinch to look around' : 'Drag to look around');
    }
    function enterPan() {
      if (mode) return; mode = 'pan';
      box.classList.add('pano-pan');
      view = { yaw: 0, pitch: 0, fov: 100 };
      layoutPan();
      layer.hidden = false; ctrl.hidden = false; bar.hidden = false;
      showHint(touch ? 'Drag, pinch or move your phone' : 'Drag to look around, scroll to zoom');
      window.addEventListener('resize', onResize);
    }
    function onResize() { if (mode === 'pan') layoutPan(); }

    // Once it plays, ask the player to report its camera. A 360-capable player answers with
    // numbers; a flat-only player stays silent, and we switch to pan.
    var probed = false, forcePan = /[?&]pan=1\b/.test(location.search);
    function probe() {
      if (probed) return; probed = true;
      if (forcePan) { enterPan(); return; }  // ?pan=1 tries the phone-style view on any browser
      send('setSphericalProperties', [{}]);
      setTimeout(function () { if (!mode) enterPan(); }, 1200);
    }

    // ---------- talking to the player ----------
    function onMsg(e) {
      if (e.source !== iframe.contentWindow) return;
      var d; try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch (err) { return; }
      if (!d || !d.info) return;
      var i = d.info, sp = i.sphericalProperties;
      if (sp && typeof sp.yaw === 'number' && typeof sp.fov === 'number') {
        if (!mode) enterSphere();
        if (mode === 'sphere' && !dragging) {
          view.yaw = sp.yaw; view.pitch = sp.pitch || 0; view.fov = sp.fov;
          if (!startView) startView = { yaw: view.yaw, pitch: view.pitch, fov: view.fov };
        }
      }
      if (typeof i.playerState === 'number') {
        playing = i.playerState === 1;
        if (playing) probe();
        var pb = ctrl.querySelector('.pc-play');
        pb.innerHTML = playing ? ICON.pause : ICON.play;
        pb.setAttribute('aria-label', playing ? 'Pause' : 'Play');
      }
      if (typeof i.duration === 'number' && i.duration > 0) { duration = i.duration; ctrl.querySelector('.pc-dur').textContent = fmt(duration); }
      if (typeof i.currentTime === 'number' && !seeking) {
        ctrl.querySelector('.pc-time').textContent = fmt(i.currentTime);
        if (duration) ctrl.querySelector('.pc-seek').value = Math.round(i.currentTime / duration * 1000);
      }
      if (typeof i.muted === 'boolean') setMuteIcon(i.muted);
    }
    function setMuteIcon(m) {
      muted = m;
      var b = ctrl.querySelector('.pc-mute');
      b.innerHTML = m ? ICON.muted : ICON.sound;
      b.setAttribute('aria-label', m ? 'Unmute' : 'Mute');
    }
    window.addEventListener('message', onMsg);
    function listen() { try { iframe.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 'pano', channel: 'widget' }), '*'); } catch (e) {} }
    iframe.addEventListener('load', listen);

    // ---------- play bar ----------
    ctrl.querySelector('.pc-play').addEventListener('click', function () { send(playing ? 'pauseVideo' : 'playVideo'); });
    ctrl.querySelector('.pc-mute').addEventListener('click', function () { send(muted ? 'unMute' : 'mute'); setMuteIcon(!muted); });
    var seek = ctrl.querySelector('.pc-seek');
    seek.addEventListener('input', function () { seeking = true; if (duration) ctrl.querySelector('.pc-time').textContent = fmt(seek.value / 1000 * duration); });
    seek.addEventListener('change', function () { if (duration) send('seekTo', [seek.value / 1000 * duration, true]); seeking = false; });

    // ---------- touch, mouse and keys ----------
    var pointers = {}, dragging = false, moved = false, sx = 0, sy = 0, syaw = 0, spitch = 0, pinch0 = 0, scale0 = 1, fov0 = 100;
    function count() { return Object.keys(pointers).length; }
    function pinchDist() { var p = Object.keys(pointers).map(function (k) { return pointers[k]; }); return Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); }
    layer.addEventListener('pointerdown', function (e) {
      pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      try { layer.setPointerCapture(e.pointerId); } catch (err) {}
      if (count() === 1) { dragging = true; moved = false; sx = e.clientX; sy = e.clientY; syaw = view.yaw; spitch = view.pitch; layer.classList.add('grab'); }
      if (count() === 2) { pinch0 = pinchDist(); scale0 = scale; fov0 = view.fov; moved = true; }
    });
    layer.addEventListener('pointermove', function (e) {
      if (!pointers[e.pointerId]) return;
      pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (count() === 2 && pinch0) {
        var f = pinchDist() / pinch0;
        if (mode === 'pan') { scale = Math.max(SCALE_MIN, Math.min(SCALE_MAX, scale0 * f)); layoutPan(); }
        else look(view.yaw, view.pitch, fov0 / f);
        return;
      }
      if (!dragging) return;
      var dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) + Math.abs(dy) > 6) { moved = true; hint.hidden = true; }
      var k = degPerPx();
      // the scene follows your finger: drag right shows what is to the left
      look(syaw - dx * k, spitch + dy * k);
    });
    function up(e) {
      delete pointers[e.pointerId];
      if (count() < 2) pinch0 = 0;
      if (count() === 0) {
        if (dragging && !moved) send(playing ? 'pauseVideo' : 'playVideo'); // a tap plays and pauses
        dragging = false; layer.classList.remove('grab');
      }
    }
    layer.addEventListener('pointerup', up);
    layer.addEventListener('pointercancel', up);
    layer.addEventListener('wheel', function (e) { e.preventDefault(); zoomBy(e.deltaY > 0 ? 0.92 : 1.08); }, { passive: false });
    layer.addEventListener('keydown', function (e) {
      var k = e.key, step = 15;
      if (k === 'ArrowLeft') look(view.yaw - step, view.pitch);
      else if (k === 'ArrowRight') look(view.yaw + step, view.pitch);
      else if (k === 'ArrowUp') look(view.yaw, view.pitch + step);
      else if (k === 'ArrowDown') look(view.yaw, view.pitch - step);
      else if (k === '+' || k === '=') zoomBy(1.15);
      else if (k === '-') zoomBy(0.87);
      else if (k === ' ' || k === 'k') send(playing ? 'pauseVideo' : 'playVideo');
      else return;
      e.preventDefault();
    });

    // ---------- buttons under the video ----------
    bar.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var a = b.dataset.a;
      hint.hidden = true;
      if (a === 'center') {
        if (mode === 'pan') { scale = 2.6; layoutPan(); look(0, 0); }
        else { var h = startView || { yaw: 0, pitch: 0, fov: 100 }; look(h.yaw, h.pitch, h.fov); }
      }
      if (a === 'around') { if (mode === 'pan') look(view.yaw > 0 ? -180 : 180, 0); else look(view.yaw + 180, 0); }
      if (a === 'motion') toggleMotion(b);
      if (a === 'full') toggleFull(b);
    });

    // Phone motion: turn the view as the phone turns, from wherever it pointed when switched on.
    var motionOn = false, base = null;
    function onTilt(e) {
      if (e.alpha == null) return;
      var ang = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
      var landscape = ang === 90 || ang === -90 || ang === 270;
      var tilt = landscape ? (ang === 90 ? -e.gamma : e.gamma) : e.beta;
      if (!base) { base = { alpha: e.alpha, tilt: tilt, yaw: view.yaw, pitch: view.pitch }; return; }
      var dA = e.alpha - base.alpha;
      if (dA > 180) dA -= 360; if (dA < -180) dA += 360;
      look(base.yaw - dA, base.pitch + (tilt - base.tilt));
    }
    function toggleMotion(b) {
      var label = b.querySelector('span');
      if (motionOn) {
        window.removeEventListener('deviceorientation', onTilt);
        motionOn = false; b.setAttribute('aria-pressed', 'false'); label.textContent = 'Move phone to look';
        return;
      }
      function go() {
        base = null; motionOn = true;
        window.addEventListener('deviceorientation', onTilt);
        b.setAttribute('aria-pressed', 'true'); label.textContent = 'Stop moving';
        say('');
      }
      var DOE = window.DeviceOrientationEvent;
      if (DOE && typeof DOE.requestPermission === 'function') {
        DOE.requestPermission().then(function (r) {
          if (r === 'granted') go(); else say('Motion is blocked for this site. You can still drag to look around.');
        }).catch(function () { say('Motion could not be turned on here. You can still drag to look around.'); });
      } else go();
    }

    // Full screen that keeps our controls (YouTube's own full screen would drop them).
    function toggleFull(b) {
      var on = !col.classList.contains('pano-full');
      col.classList.toggle('pano-full', on);
      document.documentElement.classList.toggle('pano-lock', on);
      b.setAttribute('aria-pressed', String(on));
      b.innerHTML = (on ? ICON.exitFull : ICON.full) + '<span>' + (on ? 'Exit full screen' : 'Full screen') + '</span>';
      try {
        if (on && col.requestFullscreen) col.requestFullscreen().catch(function () {});
        if (!on && document.fullscreenElement) document.exitFullscreen().catch(function () {});
      } catch (err) {}
      setTimeout(onResize, 60); setTimeout(onResize, 400);
    }
    document.addEventListener('fullscreenchange', function () {
      if (!document.fullscreenElement && col.classList.contains('pano-full')) {
        var b = bar.querySelector('[data-a=full]'); if (b) toggleFull(b);
      }
    });

    return {
      _pan: enterPan,
      detach: function () {
        window.removeEventListener('message', onMsg);
        window.removeEventListener('deviceorientation', onTilt);
        window.removeEventListener('resize', onResize);
        layer.remove(); ctrl.remove(); bar.remove(); note.remove();
      }
    };
  }

  return { attach: attach };
})();
