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
      if (d.info.sphericalProperties && !dragging) {
        var sp = d.info.sphericalProperties;
        if (typeof sp.yaw === 'number') view.yaw = sp.yaw;
        if (typeof sp.pitch === 'number') view.pitch = sp.pitch;
        if (typeof sp.fov === 'number') view.fov = sp.fov;
        if (!start) start = { yaw: view.yaw, pitch: view.pitch, fov: view.fov };
      }
      if (typeof d.info.playerState === 'number') {
        playing = d.info.playerState === 1;
        hint.hidden = !playing || moved;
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
      '<button type="button" data-a="out" aria-label="Zoom out">&minus;</button>';
    box.appendChild(layer);
    box.parentNode.insertBefore(bar, box.nextSibling);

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
    });

    return { detach: function () { window.removeEventListener('message', onMsg); layer.remove(); bar.remove(); } };
  }

  return { attach: attach };
})();
