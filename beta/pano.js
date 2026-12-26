// 360 look-around controls for embedded YouTube 360 videos.
// YouTube's own drag-to-look does not work in every browser (and not at all when the
// player sits inside another page's overlay), so this puts a drag layer over the player
// and steers the camera itself through the player's setSphericalProperties command.
// Usage: Pano.attach(iframeElement, containerElement)
window.Pano = (function () {
  'use strict';

  function attach(iframe, box) {
    var view = { yaw: 0, pitch: 0, fov: 100 };
    var playing = false, pending = null, raf = 0, start = null;

    function send(func, args) {
      try { iframe.contentWindow.postMessage(JSON.stringify({ event: 'command', func: func, args: args || [] }), '*'); } catch (e) {}
    }
    function steer() {
      raf = 0;
      if (!pending) return;
      send('setSphericalProperties', [pending]);
      pending = null;
    }
    function look(yaw, pitch, fov) {
      view.yaw = ((yaw % 360) + 360) % 360;
      view.pitch = Math.max(-85, Math.min(85, pitch));
      if (fov != null) view.fov = Math.max(40, Math.min(110, fov));
      pending = { yaw: view.yaw, pitch: view.pitch, fov: view.fov };
      if (!raf) raf = requestAnimationFrame(steer);
    }

    // Keep our numbers in sync with what the player reports.
    function onMsg(e) {
      if (e.source !== iframe.contentWindow) return;
      var d; try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch (err) { return; }
      if (!d || d.event !== 'infoDelivery' || !d.info) return;
      var spx = d.info.sphericalProperties;
      if (spx && typeof spx.fov === 'number' && typeof spx.yaw === 'number') enable();
      if (spx && !dragging) {
        var sp = spx;
        if (typeof sp.yaw === 'number') view.yaw = sp.yaw;
        if (typeof sp.pitch === 'number') view.pitch = sp.pitch;
        if (typeof sp.fov === 'number') view.fov = sp.fov;
        if (!start) start = { yaw: view.yaw, pitch: view.pitch, fov: view.fov };
      }
      if (typeof d.info.playerState === 'number') {
        playing = d.info.playerState === 1;
        hint.hidden = !playing || moved;
        if (playing) probe();
      }
    }
    window.addEventListener('message', onMsg);
    iframe.addEventListener('load', function () {
      try { iframe.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 'pano', channel: 'widget' }), '*'); } catch (e) {}
    });

    // Drag layer: covers the picture but leaves YouTube's control bar (bottom) clickable.
    var layer = document.createElement('div');
    layer.className = 'pano-layer';
    layer.setAttribute('role', 'application');
    layer.setAttribute('aria-label', '360 view. Drag or use the arrow keys to look around. Press space to play or pause.');
    layer.tabIndex = 0;
    var hint = document.createElement('div');
    hint.className = 'pano-hint';
    hint.textContent = 'Drag to look around';
    hint.hidden = true;
    layer.appendChild(hint);

    var bar = document.createElement('div');
    bar.className = 'pano-bar';
    bar.innerHTML =
      '<button type="button" data-a="left" aria-label="Look left">&#8592;</button>' +
      '<button type="button" data-a="stage">Starting view</button>' +
      '<button type="button" data-a="around">Turn around</button>' +
      '<button type="button" data-a="right" aria-label="Look right">&#8594;</button>' +
      '<button type="button" data-a="in" aria-label="Zoom in">+</button>' +
      '<button type="button" data-a="out" aria-label="Zoom out">&minus;</button>' +
      (('ontouchstart' in window) && window.DeviceOrientationEvent ? '<button type="button" data-a="motion" aria-pressed="false">Move phone to look</button>' : '') +
      '<button type="button" data-a="full" aria-pressed="false">Full screen</button>';
    var note = document.createElement('p');
    note.className = 'note pano-note';
    note.hidden = true;
    layer.hidden = true;   // until the video plays, YouTube's own play button stays tappable
    bar.hidden = true;
    box.appendChild(layer);
    box.parentNode.insertBefore(bar, box.nextSibling);
    box.parentNode.insertBefore(note, bar.nextSibling);

    // Can this browser's player turn the 360 view? Ask it to report its view; a 360-capable
    // player answers with yaw/pitch/fov numbers. iPhones and some phone browsers do not.
    var probed = false, canTurn = false;
    function probe() {
      if (probed) return; probed = true;
      send('setSphericalProperties', [{}]);
      setTimeout(function () {
        if (canTurn) return;
        note.hidden = false;
        note.innerHTML = 'This browser can only show the 360 video flat. To look around, <a href="https://www.youtube.com/watch?v=' + (iframe.src.match(/embed\/([^?]+)/) || [])[1] + '" target="_blank" rel="noopener">open it in the YouTube app</a> and move your phone, or watch on a computer.';
      }, 2500);
    }
    function enable() {
      if (canTurn) return; canTurn = true;
      layer.hidden = false; bar.hidden = false; note.hidden = true;
    }

    var dragging = false, moved = false, sx = 0, sy = 0, syaw = 0, spitch = 0;
    layer.addEventListener('pointerdown', function (e) {
      dragging = true; moved = false; sx = e.clientX; sy = e.clientY; syaw = view.yaw; spitch = view.pitch;
      layer.setPointerCapture(e.pointerId);
      layer.classList.add('grab');
    });
    layer.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      var dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) + Math.abs(dy) > 4) { moved = true; hint.hidden = true; }
      // Drag the picture: moving right pulls the scene right, so the camera turns left.
      var perPx = view.fov / layer.clientWidth;
      look(syaw - dx * perPx, spitch + dy * perPx);
    });
    function end(e) {
      if (!dragging) return;
      dragging = false;
      layer.classList.remove('grab');
      if (!moved) send(playing ? 'pauseVideo' : 'playVideo'); // a tap still plays and pauses
    }
    layer.addEventListener('pointerup', end);
    layer.addEventListener('pointercancel', end);
    layer.addEventListener('wheel', function (e) { e.preventDefault(); look(view.yaw, view.pitch, view.fov + (e.deltaY > 0 ? 6 : -6)); }, { passive: false });
    layer.addEventListener('keydown', function (e) {
      var k = e.key;
      if (k === 'ArrowLeft') look(view.yaw - 15, view.pitch);
      else if (k === 'ArrowRight') look(view.yaw + 15, view.pitch);
      else if (k === 'ArrowUp') look(view.yaw, view.pitch + 10);
      else if (k === 'ArrowDown') look(view.yaw, view.pitch - 10);
      else if (k === ' ' || k === 'k') send(playing ? 'pauseVideo' : 'playVideo');
      else return;
      e.preventDefault();
    });
    bar.addEventListener('click', function (e) {
      var a = e.target.closest('button'); if (!a) return;
      var act = a.dataset.a;
      moved = true; hint.hidden = true;
      if (act === 'left') look(view.yaw - 45, view.pitch);
      if (act === 'right') look(view.yaw + 45, view.pitch);
      if (act === 'stage') { var h = start || { yaw: 0, pitch: 0, fov: 100 }; look(h.yaw, h.pitch, h.fov); }
      if (act === 'around') look(view.yaw + 180, 0);
      if (act === 'in') look(view.yaw, view.pitch, view.fov - 15);
      if (act === 'out') look(view.yaw, view.pitch, view.fov + 15);
      if (act === 'motion') toggleMotion(a);
      if (act === 'full') toggleFull(a);
    });

    // Phone motion: turn the view as the phone turns. Relative to where the phone was pointing when switched on.
    var motionOn = false, base = null;
    function onTilt(e) {
      if (e.alpha == null) return;
      var landscape = Math.abs((screen.orientation && screen.orientation.angle) || window.orientation || 0) === 90;
      var tilt = landscape ? -e.gamma * Math.sign((screen.orientation && screen.orientation.angle) || window.orientation || 90) : e.beta;
      if (!base) { base = { alpha: e.alpha, tilt: tilt, yaw: view.yaw, pitch: view.pitch }; return; }
      var dYaw = e.alpha - base.alpha;
      if (dYaw > 180) dYaw -= 360; if (dYaw < -180) dYaw += 360;
      look(base.yaw - dYaw, base.pitch + (tilt - base.tilt));
    }
    function toggleMotion(btn) {
      if (motionOn) {
        window.removeEventListener('deviceorientation', onTilt);
        motionOn = false; btn.setAttribute('aria-pressed', 'false'); btn.textContent = 'Move phone to look';
        return;
      }
      var start = function () {
        base = null; motionOn = true;
        window.addEventListener('deviceorientation', onTilt);
        btn.setAttribute('aria-pressed', 'true'); btn.textContent = 'Stop motion';
      };
      var DOE = window.DeviceOrientationEvent;
      if (DOE && typeof DOE.requestPermission === 'function') {
        DOE.requestPermission().then(function (r) {
          if (r === 'granted') start(); else { note.hidden = false; note.textContent = 'Motion is off for this site. You can still drag to look around.'; }
        }).catch(function () { note.hidden = false; note.textContent = 'Motion could not be turned on. You can still drag to look around.'; });
      } else start();
    }

    // Full screen that keeps these controls (YouTube's own full screen button would drop them).
    var col = box.parentNode;
    function toggleFull(btn) {
      var on = !col.classList.contains('pano-full');
      col.classList.toggle('pano-full', on);
      document.documentElement.classList.toggle('pano-lock', on);
      btn.setAttribute('aria-pressed', String(on)); btn.textContent = on ? 'Exit full screen' : 'Full screen';
      try {
        if (on && col.requestFullscreen) col.requestFullscreen().catch(function () {});
        if (!on && document.fullscreenElement) document.exitFullscreen().catch(function () {});
      } catch (err) {}
    }
    document.addEventListener('fullscreenchange', function () {
      if (!document.fullscreenElement && col.classList.contains('pano-full')) {
        var b = bar.querySelector('[data-a=full]'); if (b) toggleFull(b);
      }
    });

    return { detach: function () { window.removeEventListener('deviceorientation', onTilt); window.removeEventListener('message', onMsg); layer.remove(); bar.remove(); note.remove(); } };
  }

  return { attach: attach };
})();
