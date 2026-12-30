    (function () {
      // If this script ever runs a second time in the same page, the earlier run shuts down first,
      // so there is only ever one live copy of the canvas.
      if (window.__dotGridStop) window.__dotGridStop();
      const ac = new AbortController();
      const on = (target, type, fn, opts) =>
        target.addEventListener(type, fn, Object.assign({ signal: ac.signal }, opts));
      window.__dotGridStop = () => {
        ac.abort();
        document.querySelectorAll('.note').forEach(n => n.remove());
      };

      const canvas = document.getElementById('canvas');
      const sizer  = document.getElementById('sizer');
      const world  = document.getElementById('world');
      const layer  = document.getElementById('links-layer');
      const panel  = document.getElementById('panel');
      const handle = document.getElementById('panel-handle');
      const zoomBtn = document.getElementById('zoom-btn');

      const panelName   = document.getElementById('panel-name');
      const listExits   = document.getElementById('list-exits');
      const listEntries = document.getElementById('list-entries');

      const SVG_NS    = 'http://www.w3.org/2000/svg';
      const WORLD     = 8000;   // world size in px (matches the CSS)
      const GRID      = 24;     // auto-placed boxes snap to the dot grid
      const COL_W     = 288;    // horizontal slot size used by the auto-layout
      const ROW_H     = 144;    // vertical slot size used by the auto-layout
      const MARGIN    = 48;     // minimum free space kept between boxes
      const MIN_PANEL = 260;
      const ARROW_GAP = 10;     // space between a box edge and an arrow tip

      const ZOOM_NEEDS_CTRL = true;   // true: Ctrl/Cmd + scroll zooms, plain scroll pans.
                                      // false: plain scroll wheel zooms.
      const ZOOM_MAX = 2;
      const BOX_FONT = 13;
        
      const snap  = v => Math.round(v / GRID) * GRID;
      const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

      /* =====================================================================
         LOCATIONS  (text boxes)
         To add a text box that everyone sees, add one line to this list:

           { id: 'castle', name: 'Sandcastle Keep' },

         - id   : a unique short label with no spaces. Arrows use it.
         - name : the text shown on the box.
         - x, y : optional position. Leave them out and the box is placed
                  automatically in a free spot with space around it.
                  Add them (e.g. x: 3800, y: 4200) to choose the spot yourself.
         ===================================================================== */
      const places = [
        { id: 'playways',  name: 'The Playways', x: 3248.4, y: 3935.1},
        { id: 'plushways',  name: 'The Plushways', x: 3670.9, y: 3715.3},
        { id: 'bumpysfunland',  name: "Bumpy's Funland", x: 3514.9, y: 3872.1},
        { id: 'anywhereinn',  name: 'The Anywhere Inn', x: 4000, y: 4000},
        { id: 'dreamersdale',  name: "Dreamer's Dale", x: 3871.6, y: 3891.2},
        { id: 'veldtlands',  name: "The Veldtlands", x: 4596.3, y: 3908.3},
        { id: 'aureategrove',  name: "The Aureate Grove", x: 4699.6, y: 3791},
        { id: 'murmurjunction',  name: "Murmur Junction", x: 4000, y: 3742.9},
        { id: 'topiarygrounds',  name: 'The Topiary Grounds', x: 4364.6, y: 3605.7},
        { id: 'rottingspit',  name: 'The Rotting Spit', x: 3534.6, y: 4571.9},
        { id: 'tanglepark',  name: 'The Tanglepark', x: 3312.3, y: 3801},
        { id: 'overgrowth',  name: 'The Overgrowth', x: 4580.5, y: 4129.9},
        { id: 'mall',  name: 'The Mall', x: 3124.4, y: 3577.8},
        { id: 'underways',  name: 'The Underways', x: 4333.9, y: 4347.6},
        { id: 'dryplaces',  name: 'The Dry Places', x: 4537.6, y: 4448.4},
        { id: 'rustwarren',  name: 'The Rustwarren', x: 4714.1, y: 4339.1},
        { id: 'scarletnarrows',  name: 'The Scarlet Narrows', x: 4711.3, y: 4583.9},
        { id: 'heaps',  name: 'The Heaps', x: 4572.4, y: 4708.2},
        { id: 'glassgarden',  name: 'The Glass Garden', x: 4699.6, y: 3983.5},
        { id: 'drippingdowns',  name: 'The Dripping Downs', x: 3434.3, y: 4094},
        { id: 'basement',  name: 'The Basement', x: 4242.4, y: 4234.1},
        { id: 'erstwhilemanor',  name: 'The Erstwhile Manor', x: 4111.2, y: 3853.5},
        { id: 'bubbasnursery',  name: "Bubba's Nursery", x: 3675.9, y: 3520.7},
        { id: 'auburnvale',  name: "The Auburn Vale", x: 5066.1, y: 3834.9}
      ];

      /* =====================================================================
         ARROWS
         To add an arrow that everyone sees, add one line to this list:

           { from: 'plushways', to: 'castle', both: false },

         - from, to : the ids of two locations above.
         - both: false : a person in `from` can exit to `to`, and `to` can be
                         entered from `from` (a one-way arrow).
         - both: true  : the same is true in the opposite direction too
                         (a two-way arrow).
         ===================================================================== */
      const links = [
        { from: 'plushways',  to: 'erstwhilemanor', both: true },
        { from: 'plushways',  to: 'bubbasnursery', both: true },
        { from: 'playways',  to: 'plushways', both: false },
        { from: 'playways',  to: 'mall', both: false },
        { from: 'playways',  to: 'bumpysfunland',    both: true  },
        { from: 'playways',  to: 'anywhereinn',       both: true  },
        { from: 'anywhereinn',  to: 'glassgarden',       both: true  },
        { from: 'anywhereinn',  to: 'drippingdowns',       both: true  },
        { from: 'anywhereinn',  to: 'basement',       both: true  },
        { from: 'bumpysfunland',    to: 'anywhereinn',       both: true  },
        { from: 'bumpysfunland',    to: 'tanglepark',       both: false  },
        { from: 'dreamersdale',      to: 'plushways', both: false },
        { from: 'veldtlands',      to: 'dreamersdale', both: false },
        { from: 'veldtlands',      to: 'aureategrove', both: false },
        { from: 'veldtlands',      to: 'murmurjunction', both: false },
        { from: 'murmurjunction',      to: 'dreamersdale', both: false },
        { from: 'dryplaces',      to: 'underways', both: true },
        { from: 'dryplaces',      to: 'rustwarren', both: true },
        { from: 'dryplaces',      to: 'scarletnarrows', both: true },
        { from: 'dryplaces',      to: 'heaps', both: true },
      ];

      const byId    = new Map(places.map(p => [p.id, p]));
      const nodes   = new Map();   // place id -> { el, t, w, h }   (w/h = cached box size)
      const elNode  = new Map();   // element  -> node
      const linkEls = new Map();   // link object -> { g, line }
      let selectedId = null;
      let zoom = 1;

      /* ---------- Redraw arrows at most once per frame ---------- */
      let drawQueued = false;
      function scheduleDraw() {
        if (drawQueued) return;
        drawQueued = true;
        requestAnimationFrame(() => { drawQueued = false; drawLinks(); });
      }

      // Keep cached box sizes up to date and redraw the arrows.
      const ro = 'ResizeObserver' in window ? new ResizeObserver(entries => {
        entries.forEach(en => {
          const n = elNode.get(en.target);
          if (n) { n.w = en.target.offsetWidth; n.h = en.target.offsetHeight; }
        });
        scheduleDraw();
      }) : null;

      // Boxes are placed with left/top (no transforms), in screen pixels = world position x zoom.
      function placeEl(el, p) {
        el.style.left = p.x * zoom + 'px';
        el.style.top  = p.y * zoom + 'px';
      }

      /* ---------- Zoom ---------- */
      function minZoom() {
        // never zoom out further than the world fills the screen
        return clamp(Math.max(canvas.clientWidth, canvas.clientHeight) / WORLD, 0.15, 1);
      }
      function updateZoomLabel() { zoomBtn.textContent = Math.round(zoom * 100) + '%'; }

      // Set the zoom level, keeping the world point under (mx, my) fixed on screen.
      function setZoom(next, mx, my) {
        next = clamp(next, minZoom(), ZOOM_MAX);
        if (next === zoom) return;
        if (mx == null) { mx = canvas.clientWidth / 2; my = canvas.clientHeight / 2; }
        const wx = (canvas.scrollLeft + mx) / zoom;
        const wy = (canvas.scrollTop  + my) / zoom;
        zoom = next;
        sizer.style.width  = WORLD * zoom + 'px';
        sizer.style.height = WORLD * zoom + 'px';
        sizer.style.setProperty('--cell', GRID * zoom + 'px');
        nodes.forEach((n, id) => {
          n.el.style.fontSize = 16 * zoom + 'px';
          placeEl(n.el, byId.get(id));
        });
        nodes.forEach(n => { n.w = n.el.offsetWidth; n.h = n.el.offsetHeight; });
        drawLinks();
        canvas.scrollLeft = wx * zoom - mx;
        canvas.scrollTop  = wy * zoom - my;
        updateZoomLabel();
      }

      on(canvas, 'wheel', e => {
        if (ZOOM_NEEDS_CTRL && !(e.ctrlKey || e.metaKey)) return;   // plain wheel keeps scrolling
        e.preventDefault();
        let dy = e.deltaY;
        if (e.deltaMode === 1) dy *= 16;          // lines -> pixels
        else if (e.deltaMode === 2) dy *= 400;    // pages -> pixels
        const r = canvas.getBoundingClientRect();
        // gather the wheel ticks of one frame and apply them together
        const f = Math.exp(-dy * 0.0018);
        if (!zoomQueue) zoomQueue = { f: 1, mx: 0, my: 0 };
        zoomQueue.f *= f; zoomQueue.mx = e.clientX - r.left; zoomQueue.my = e.clientY - r.top;
        if (!zoomRaf) zoomRaf = requestAnimationFrame(() => {
          zoomRaf = 0;
          const q = zoomQueue; zoomQueue = null;
          if (q) setZoom(zoom * q.f, q.mx, q.my);
        });
      }, { passive: false });
      let zoomQueue = null, zoomRaf = 0;

      on(zoomBtn, 'click', () => setZoom(1));

      /* ---------- Free-spot finder (keeps boxes apart) ---------- */
      function findFreeSpot(w, h, cx, cy, selfId) {
        const rects = [];
        nodes.forEach((n, id) => {
          if (id === selfId) return;
          const pl = byId.get(id);
          if (pl && pl.x != null) rects.push({ x: pl.x, y: pl.y, w: n.w, h: n.h });
        });
        const cands = [];
        for (let j = -10; j <= 10; j++)
          for (let i = -10; i <= 10; i++)
            cands.push({ i, j, d: Math.hypot(i * COL_W, j * ROW_H) });
        cands.sort((a, b) => a.d - b.d);              // nearest to the target first

        for (const c of cands) {
          const x = snap(cx + c.i * COL_W - w / 2);
          const y = snap(cy + c.j * ROW_H - h / 2);
          if (x < 0 || y < 0 || x + w > WORLD || y + h > WORLD) continue;
          const clash = rects.some(r =>
            x < r.x + r.w + MARGIN && x + w + MARGIN > r.x &&
            y < r.y + r.h + MARGIN && y + h + MARGIN > r.y);
          if (!clash) return { x, y };
        }
        return { x: snap(cx), y: snap(cy) };
      }

      /* ---------- Create one text box (drag, click-for-panel) ---------- */
      function createNote(p) {
        const el = document.createElement('div');
        el.className = 'note';
        el.tabIndex = 0;
        el.setAttribute('role', 'button');

        const t = document.createElement('p');
        t.className = 'note-title';
        t.textContent = p.name;
        el.appendChild(t);
        el.style.fontSize = 16 * zoom + 'px';
        world.appendChild(el);

        const node = { el, t, w: el.offsetWidth, h: el.offsetHeight };
        nodes.set(p.id, node);
        elNode.set(el, node);

        // No coordinates in the list? Find a free spot near the middle of the world.
        if (p.x == null || p.y == null) {
          const s = findFreeSpot(node.w, node.h, WORLD / 2, WORLD / 2, p.id);
          p.x = s.x; p.y = s.y;
        }
        placeEl(el, p);

        /* Drag: free movement, one update per animation frame.
           The box moves with a transform and only the arrows touching it are redrawn. */
        let drag = null;
        let raf = 0;
        let moved = false;        // true if the last press turned into a drag
        let wasOpen = false;      // was this box already open when pressed?

        function applyDrag() {
          raf = 0;
          if (!drag || !drag.moved) return;
          p.x = clamp(drag.ox + (drag.cx - drag.sx) / zoom, 0, WORLD - node.w / zoom);
          p.y = clamp(drag.oy + (drag.cy - drag.sy) / zoom, 0, WORLD - node.h / zoom);
          placeEl(el, p);
          drawLinks(p.id);
        }

        el.addEventListener('pointerdown', e => {
          if (e.button !== 0) return;
          wasOpen = selectedId === p.id && isPanelOpen();
          moved = false;
          setSelected(p.id);                       // outline + arrows right away
          drag = { sx: e.clientX, sy: e.clientY, cx: e.clientX, cy: e.clientY, ox: p.x, oy: p.y, moved: false };
          el.setPointerCapture(e.pointerId);
        });
        el.addEventListener('pointermove', e => {
          if (!drag) return;
          drag.cx = e.clientX; drag.cy = e.clientY;
          if (!drag.moved && Math.hypot(drag.cx - drag.sx, drag.cy - drag.sy) > 3) {
            drag.moved = true;
            moved = true;
            el.classList.add('is-dragging');
          }
          if (drag.moved && !raf) raf = requestAnimationFrame(applyDrag);
        });
        const endDrag = e => {
          if (!drag) return;
          const wasDrag = drag.moved;
          if (raf) { cancelAnimationFrame(raf); applyDrag(); }   // land exactly where the pointer ended
          drag = null;
          el.classList.remove('is-dragging');
          if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
          if (wasDrag) openPanel();
        };
        el.addEventListener('pointerup', endDrag);
        el.addEventListener('pointercancel', endDrag);

        /* Click toggles: first click opens the panel (with outline and arrows),
           clicking the same box again closes them. */
        el.addEventListener('click', () => {
          if (moved) { moved = false; return; }    // the press was a drag, not a click
          if (wasOpen) deselect(); else openPanel();
        });

        /* Keyboard: Enter or Space opens the box */
        el.addEventListener('keydown', e => {
          if (e.target !== el) return;
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(p.id); }
        });

        if (ro) ro.observe(el);
      }

      /* ---------- Arrows ---------- */
      function center(r) { return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; }
      function rectOf(id) {
        const p = byId.get(id), n = nodes.get(id);
        return { x: p.x * zoom, y: p.y * zoom, w: n.w, h: n.h };   // screen pixels
      }
      // Where the line between two box centers leaves `a`'s rectangle, pushed out by a small gap.
      function edgePoint(a, b) {
        const ca = center(a), cb = center(b);
        const dx = cb.x - ca.x, dy = cb.y - ca.y;
        const tx = dx === 0 ? Infinity : (a.w / 2) / Math.abs(dx);
        const ty = dy === 0 ? Infinity : (a.h / 2) / Math.abs(dy);
        const t = Math.min(tx, ty);
        const len = Math.hypot(dx, dy) || 1;
        return {
          x: ca.x + dx * t + (dx / len) * ARROW_GAP,
          y: ca.y + dy * t + (dy / len) * ARROW_GAP
        };
      }

      function createLinkEl(l) {
        if (!byId.has(l.from) || !byId.has(l.to)) {
          console.warn('Arrow skipped: unknown location id in', l);
          return false;
        }
        const g = document.createElementNS(SVG_NS, 'g');
        g.setAttribute('class', 'link');
        const line = document.createElementNS(SVG_NS, 'line');
        line.setAttribute('marker-end', 'url(#head)');
        if (l.both) line.setAttribute('marker-start', 'url(#head)');
        g.appendChild(line);
        layer.appendChild(g);
        linkEls.set(l, { g, line });
        return true;
      }

      // Redraw arrows. Pass an id to redraw only the arrows touching that box (used while dragging).
      function drawLinks(onlyId) {
        links.forEach(l => {
          if (!linkEls.has(l)) return;
          if (onlyId && l.from !== onlyId && l.to !== onlyId) return;
          const { line } = linkEls.get(l);
          const a = rectOf(l.from), b = rectOf(l.to);
          const p1 = edgePoint(a, b), p2 = edgePoint(b, a);
          line.setAttribute('x1', p1.x); line.setAttribute('y1', p1.y);
          line.setAttribute('x2', p2.x); line.setAttribute('y2', p2.y);
        });
      }

      // Arrows are hidden unless they touch the selected box; they fade in and out.
      function updateVisibility() {
        links.forEach(l => {
          const el = linkEls.get(l);
          if (!el) return;
          const show = selectedId && (l.from === selectedId || l.to === selectedId);
          el.g.classList.toggle('is-visible', !!show);
        });
      }

      /* ---------- Panel ---------- */
      function exitsOf(id) {
        return links.filter(l => linkEls.has(l) && (l.from === id || (l.both && l.to === id)))
                    .map(l => (l.from === id ? l.to : l.from));
      }
      function entriesOf(id) {
        return links.filter(l => linkEls.has(l) && (l.to === id || (l.both && l.from === id)))
                    .map(l => (l.to === id ? l.from : l.to));
      }

      function fillList(container, ids) {
        container.textContent = '';
        if (!ids.length) {
          const none = document.createElement('span');
          none.className = 'text-secondary small';
          none.textContent = 'None';
          container.appendChild(none);
          return;
        }
        ids.forEach(id => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'btn btn-sm btn-outline-secondary';
          b.textContent = byId.get(id).name;
          b.addEventListener('click', () => select(id));
          container.appendChild(b);
        });
      }

      function isPanelOpen() { return panel.classList.contains('is-open'); }
      function openPanel() { clampPanel(); panel.classList.add('is-open'); }

      // Outline, arrows and panel contents for a box (without opening the panel).
      function setSelected(id) {
        if (selectedId === id) return;
        selectedId = id;
        nodes.forEach((node, nid) => node.el.classList.toggle('is-selected', nid === id));
        panelName.textContent = byId.get(id).name;
        fillList(listExits,   exitsOf(id));
        fillList(listEntries, entriesOf(id));
        updateVisibility();
      }
      function select(id) { setSelected(id); openPanel(); }

      function deselect() {
        selectedId = null;
        nodes.forEach(node => node.el.classList.remove('is-selected'));
        updateVisibility();
        panel.classList.remove('is-open');   // contents stay put while the panel slides out
      }

      on(document.getElementById('panel-close'), 'click', deselect);
      on(document, 'keydown', e => { if (e.key === 'Escape') deselect(); });

      /* ---------- Panel resizing (drag toward the left edge of the screen) ---------- */
      function setPanelWidth(px) {
        const w = Math.max(MIN_PANEL, Math.min(window.innerWidth, px));
        document.documentElement.style.setProperty('--panel-w', w + 'px');
      }
      function clampPanel() {
        const w = panel.getBoundingClientRect().width;
        if (w > window.innerWidth) setPanelWidth(window.innerWidth);
      }

      on(handle, 'pointerdown', e => {
        handle.setPointerCapture(e.pointerId);
        document.body.classList.add('is-resizing');
      });
      on(handle, 'pointermove', e => {
        if (!handle.hasPointerCapture(e.pointerId)) return;
        setPanelWidth(window.innerWidth - e.clientX);
      });
      const endResize = e => {
        if (handle.hasPointerCapture(e.pointerId)) handle.releasePointerCapture(e.pointerId);
        document.body.classList.remove('is-resizing');
      };
      on(handle, 'pointerup', endResize);
      on(handle, 'pointercancel', endResize);
      on(window, 'resize', () => { clampPanel(); setZoom(zoom); });

      /* ---------- Drag the empty canvas to pan; a plain click on empty canvas deselects ---------- */
      let pan = null;
      on(canvas, 'pointerdown', e => {
        if (e.target !== world && e.target !== sizer && e.target !== canvas) return;   // ignore text boxes / scrollbars
        if (e.button !== 0) return;
        pan = { x: e.clientX, y: e.clientY, left: canvas.scrollLeft, top: canvas.scrollTop, moved: false };
        canvas.setPointerCapture(e.pointerId);
      });
      on(canvas, 'pointermove', e => {
        if (!pan) return;
        const dx = e.clientX - pan.x, dy = e.clientY - pan.y;
        if (!pan.moved && Math.hypot(dx, dy) > 4) {
          pan.moved = true;
          canvas.classList.add('is-panning');
        }
        if (pan.moved) {
          canvas.scrollLeft = pan.left - dx;
          canvas.scrollTop  = pan.top - dy;
        }
      });
      const endPan = e => {
        if (!pan) return;
        const wasClick = !pan.moved;
        pan = null;
        canvas.classList.remove('is-panning');
        if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
        if (wasClick && e.type === 'pointerup') deselect();
      };
      on(canvas, 'pointerup', endPan);
      on(canvas, 'pointercancel', endPan);

      /* ---------- Start up ---------- */
      // Remove any box that this run did not create (for example, left by an older copy of the code).
      function removeStrays() {
        document.querySelectorAll('.note').forEach(n => { if (!elNode.has(n)) n.remove(); });
      }

      // Start from a clean slate so a box or arrow can never be drawn twice.
      world.querySelectorAll('.note').forEach(n => n.remove());
      layer.textContent = '';

      // Boxes with fixed positions go first, so auto-placed boxes steer clear of them.
      places.filter(p => p.x != null && p.y != null).forEach(createNote);
      places.filter(p => p.x == null || p.y == null).forEach(createNote);
      links.forEach(createLinkEl);
      removeStrays();
      drawLinks();
      updateVisibility();
      updateZoomLabel();

      function centerView() {
        canvas.scrollLeft = (sizer.offsetWidth  - canvas.clientWidth)  / 2;
        canvas.scrollTop  = (sizer.offsetHeight - canvas.clientHeight) / 2;
      }
      centerView();
      on(window, 'load', () => { removeStrays(); drawLinks(); centerView(); });
    })();
