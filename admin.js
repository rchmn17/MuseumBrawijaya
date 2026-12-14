/**
 * Mode Admin LOKAL — Virtual Tour Museum Brawijaya
 * Jalankan lewat XAMPP (http://localhost/...). Perubahan disimpan ke data/nodes.json
 * dan gambar ke uploads/info/, lalu di-commit & di-push ke GitHub (deploy Vercel).
 */
(function () {
  'use strict';

  const HR = window.HotspotRenderer;
  const THREE = window.THREE || (window.AFRAME && window.AFRAME.THREE);
  const $ = (id) => document.getElementById(id);

  const DOM = {
    blocked: $('admin-blocked'),
    panel: $('admin-panel'),
    saveStatus: $('save-status'),
    btnSave: $('btn-save'),
    nodeSelect: $('node-select'),
    minimap: $('admin-minimap'),
    calibNodeLabel: $('calib-node-label'),
    calibFields: $('calib-fields'),
    btnAlignFront: $('btn-align-front'),
    btnResetCalib: $('btn-reset-calib'),
    globalFields: $('global-fields'),
    elementList: $('element-list'),
    btnAddInfo: $('btn-add-info'),
    chkPlace: $('chk-place'),
    properties: $('properties'),
    toast: $('toast'),
    scene: $('vr-scene'),
    sky: $('panorama-sky'),
    hotspots: $('hotspots-container'),
    infoMarkers: $('infomarkers-container'),
    camera: $('main-camera')
  };

  const State = {
    meta: {},
    nodes: {},
    order: [],
    currentId: null,
    selected: null, // { type: 'nav'|'info', index }
    dirty: false,
    placing: false,
    pendingDeletes: new Set()
  };

  // ==========================================================================
  // UTIL
  // ==========================================================================
  const isLocalHost = ['localhost', '127.0.0.1', '[::1]', '::1'].includes(window.location.hostname);
  const round = (v, d) => {
    const f = Math.pow(10, d == null ? 1 : d);
    return Math.round(v * f) / f;
  };
  const deg = (r) => (r * 180) / Math.PI;

  let toastTimer = null;
  function toast(msg, type) {
    DOM.toast.textContent = msg;
    DOM.toast.className = 'toast ' + (type || '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => DOM.toast.classList.add('hidden'), type === 'error' ? 5000 : 2200);
  }

  function markDirty() {
    State.dirty = true;
    DOM.saveStatus.textContent = 'Ada perubahan belum disimpan';
    DOM.saveStatus.className = 'save-status dirty';
  }

  function markSaved() {
    State.dirty = false;
    DOM.saveStatus.textContent = 'Tersimpan';
    DOM.saveStatus.className = 'save-status saved';
  }

  function currentNode() {
    return State.nodes[State.currentId];
  }

  function parseRotation(str) {
    const p = String(str || '0 0 0').trim().split(/\s+/).map(Number);
    return { x: p[0] || 0, y: p[1] || 0, z: p[2] || 0 };
  }

  function cameraYawPitch() {
    const v = new THREE.Vector3();
    DOM.scene.camera.getWorldDirection(v);
    return { yaw: (deg(Math.atan2(v.x, -v.z)) + 360) % 360, pitch: deg(Math.asin(Math.max(-1, Math.min(1, v.y)))) };
  }

  // ==========================================================================
  // FORM HELPERS
  // ==========================================================================
  function numberRow(parent, o) {
    const row = document.createElement('div');
    row.className = 'num-row';

    const label = document.createElement('label');
    label.textContent = o.label;

    const range = document.createElement('input');
    range.type = 'range';
    range.min = o.min;
    range.max = o.max;
    range.step = o.step;

    const num = document.createElement('input');
    num.type = 'number';
    num.step = o.step;

    const initial = Number(o.get());
    range.value = initial;
    num.value = round(initial, 2);

    const apply = (raw) => {
      const v = Number(raw);
      if (!Number.isFinite(v)) return;
      o.set(v);
      if (document.activeElement !== range) range.value = v;
      if (document.activeElement !== num) num.value = round(v, 2);
      markDirty();
      if (o.onChange) o.onChange();
    };
    range.addEventListener('input', () => apply(range.value));
    num.addEventListener('input', () => apply(num.value));

    row.append(label, range, num);
    parent.appendChild(row);
    return { range, num };
  }

  function textRow(parent, o) {
    const row = document.createElement('div');
    row.className = 'text-row';
    const label = document.createElement('label');
    label.textContent = o.label;
    const input = document.createElement(o.multiline ? 'textarea' : 'input');
    input.className = o.multiline ? 'textarea' : 'input';
    if (!o.multiline) input.type = 'text';
    input.value = o.get() || '';
    input.addEventListener('input', () => {
      o.set(input.value);
      markDirty();
      if (o.onChange) o.onChange();
    });
    row.append(label, input);
    parent.appendChild(row);
  }

  function groupTitle(parent, text) {
    const t = document.createElement('div');
    t.className = 'prop-group-title';
    t.textContent = text;
    parent.appendChild(t);
  }

  // ==========================================================================
  // RENDER SCENE (renderer bersama dengan halaman pengunjung)
  // ==========================================================================
  function renderScene() {
    HR.renderNode(currentNode(), {
      navContainer: DOM.hotspots,
      infoContainer: DOM.infoMarkers,
      cameraHeight: State.meta.cameraHeight,
      selected: State.selected || {},
      onNavClick: (hs, index) => {
        if (!State.placing) select('nav', index);
      },
      onInfoClick: (m, index) => {
        if (!State.placing) select('info', index);
      }
    });
  }

  function applySkyRotation() {
    DOM.sky.setAttribute('rotation', currentNode().defaultRotation || '0 0 0');
  }

  // ==========================================================================
  // NODE
  // ==========================================================================
  function buildNodeSelect() {
    DOM.nodeSelect.innerHTML = '';
    State.order.forEach((id) => {
      const n = State.nodes[id];
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = `Node ${id} — ${n.title || ''}`;
      DOM.nodeSelect.appendChild(opt);
    });
  }

  function buildMinimap() {
    const NS = 'http://www.w3.org/2000/svg';
    DOM.minimap.innerHTML = '';
    const drawn = new Set();
    State.order.forEach((id) => {
      const n = State.nodes[id];
      if (!n.map) return;
      (n.neighbors || []).forEach((nid) => {
        const o = State.nodes[nid];
        const key = [id, nid].sort().join('-');
        if (!o || !o.map || drawn.has(key)) return;
        drawn.add(key);
        const line = document.createElementNS(NS, 'line');
        line.setAttribute('x1', n.map.x);
        line.setAttribute('y1', n.map.y);
        line.setAttribute('x2', o.map.x);
        line.setAttribute('y2', o.map.y);
        line.setAttribute('class', 'edge');
        DOM.minimap.appendChild(line);
      });
    });
    State.order.forEach((id) => {
      const n = State.nodes[id];
      if (!n.map) return;
      const c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', n.map.x);
      c.setAttribute('cy', n.map.y);
      c.setAttribute('r', 2.4);
      c.setAttribute('class', 'dot');
      c.dataset.id = id;
      const t = document.createElementNS(NS, 'title');
      t.textContent = `Node ${id} — ${n.title || ''}`;
      c.appendChild(t);
      c.addEventListener('click', () => goToNode(id));
      DOM.minimap.appendChild(c);
    });
    refreshMinimap();
  }

  function refreshMinimap() {
    DOM.minimap.querySelectorAll('.dot').forEach((c) => {
      const n = State.nodes[c.dataset.id];
      c.classList.toggle('active', c.dataset.id === State.currentId);
      c.classList.toggle('has-info', Boolean(n && n.infoMarkers && n.infoMarkers.length));
    });
  }

  function goToNode(id) {
    if (!State.nodes[id]) return;
    State.currentId = id;
    State.selected = null;
    const node = currentNode();
    DOM.nodeSelect.value = id;
    DOM.sky.setAttribute('src', node.image || `image360/${id}.JPG`);
    applySkyRotation();
    buildCalibration();
    renderScene();
    buildElementList();
    buildProperties();
    refreshMinimap();
  }

  // ==========================================================================
  // KALIBRASI & GLOBAL
  // ==========================================================================
  function buildCalibration() {
    const node = currentNode();
    DOM.calibNodeLabel.textContent = `Node ${node.id}`;
    DOM.calibFields.innerHTML = '';
    const axes = [
      { key: 'y', label: 'Yaw — arah horizontal (Y)', min: -180, max: 180 },
      { key: 'x', label: 'Pitch — kemiringan vertikal (X)', min: -45, max: 45 },
      { key: 'z', label: 'Roll — kemiringan horizon (Z)', min: -45, max: 45 }
    ];
    axes.forEach((a) => {
      numberRow(DOM.calibFields, {
        label: a.label,
        min: a.min,
        max: a.max,
        step: 1,
        get: () => parseRotation(node.defaultRotation)[a.key],
        set: (v) => {
          const r = parseRotation(node.defaultRotation);
          r[a.key] = Math.round(v);
          node.defaultRotation = `${r.x} ${r.y} ${r.z}`;
        },
        onChange: applySkyRotation
      });
    });
  }

  function alignFront() {
    const node = currentNode();
    const rot = parseRotation(node.defaultRotation);
    const look = DOM.camera.components && DOM.camera.components['look-controls'];
    let camYawDeg = 0;
    if (look && look.yawObject) camYawDeg = THREE.MathUtils.radToDeg(look.yawObject.rotation.y);
    let newYaw = Math.round(rot.y - camYawDeg);
    while (newYaw > 180) newYaw -= 360;
    while (newYaw < -180) newYaw += 360;
    if (look && look.yawObject && look.pitchObject) {
      look.yawObject.rotation.y = 0;
      look.pitchObject.rotation.x = 0;
    }
    node.defaultRotation = `${rot.x} ${newYaw} ${rot.z}`;
    applySkyRotation();
    buildCalibration();
    markDirty();
  }

  function resetCalibration() {
    currentNode().defaultRotation = '0 0 0';
    applySkyRotation();
    buildCalibration();
    markDirty();
  }

  function buildGlobal() {
    DOM.globalFields.innerHTML = '';
    numberRow(DOM.globalFields, {
      label: 'Tinggi kamera dari lantai (meter)',
      min: 0.8,
      max: 2.5,
      step: 0.05,
      get: () => (State.meta.cameraHeight != null ? State.meta.cameraHeight : HR.DEFAULTS.cameraHeight),
      set: (v) => { State.meta.cameraHeight = round(v, 2); },
      onChange: renderScene
    });
  }

  // ==========================================================================
  // DAFTAR ELEMEN & SELEKSI
  // ==========================================================================
  function ensureHotspots(node) {
    if (!Array.isArray(node.hotspots) || node.hotspots.length === 0) {
      node.hotspots = (node.neighbors || []).map((id, i, arr) => ({
        target: id,
        yaw: Math.round((360 / Math.max(arr.length, 1)) * i)
      }));
    }
  }

  function select(type, index) {
    State.selected = type ? { type, index } : null;
    renderScene();
    buildElementList();
    buildProperties();
  }

  function buildElementList() {
    const node = currentNode();
    DOM.elementList.innerHTML = '';
    const sel = State.selected || {};

    const add = (type, index, badge, name) => {
      const item = document.createElement('div');
      item.className = 'element-item' + (sel.type === type && sel.index === index ? ' selected' : '');
      const b = document.createElement('span');
      b.className = 'badge';
      b.textContent = badge;
      const n = document.createElement('span');
      n.className = 'name';
      n.textContent = name;
      item.append(b, n);
      item.addEventListener('click', () => select(type, index));
      DOM.elementList.appendChild(item);
    };

    (node.hotspots || []).forEach((hs, i) => {
      const t = State.nodes[hs.target];
      add('nav', i, 'Arah', `→ Node ${hs.target}${t ? ' — ' + t.title : ''}`);
    });
    (node.infoMarkers || []).forEach((m, i) => add('info', i, 'Info', m.title || '(tanpa judul)'));

    if (!DOM.elementList.children.length) {
      const e = document.createElement('div');
      e.className = 'hint';
      e.textContent = 'Belum ada elemen.';
      DOM.elementList.appendChild(e);
    }
  }

  // ==========================================================================
  // PANEL PROPERTI
  // ==========================================================================
  function buildProperties() {
    const box = DOM.properties;
    box.innerHTML = '';
    const sel = State.selected;
    const node = currentNode();

    if (!sel) {
      box.innerHTML = '<div class="hint">Pilih penunjuk atau informasi di daftar / klik langsung di panorama.</div>';
      return;
    }

    if (sel.type === 'nav') {
      const hs = node.hotspots[sel.index];
      const target = State.nodes[hs.target];
      groupTitle(box, `Penunjuk → Node ${hs.target}${target ? ' — ' + target.title : ''}`);
      const re = () => renderScene();
      numberRow(box, { label: 'Yaw — arah dari kamera (°)', min: 0, max: 360, step: 1, get: () => hs.yaw || 0, set: (v) => { hs.yaw = round(v, 1); }, onChange: re });
      numberRow(box, { label: 'Jarak di lantai (m)', min: 0.8, max: 8, step: 0.1, get: () => (hs.distance != null ? hs.distance : HR.DEFAULTS.arrowDistance), set: (v) => { hs.distance = round(v, 2); }, onChange: re });
      numberRow(box, { label: 'Arah panah (°)', min: -180, max: 180, step: 1, get: () => hs.arrowRotation || 0, set: (v) => { hs.arrowRotation = Math.round(v); }, onChange: re });
      numberRow(box, { label: 'Skala', min: 0.4, max: 2.5, step: 0.05, get: () => (hs.scale != null ? hs.scale : 1), set: (v) => { hs.scale = round(v, 2); }, onChange: re });
      return;
    }

    const m = node.infoMarkers[sel.index];
    groupTitle(box, 'Posisi');
    const re = () => renderScene();
    numberRow(box, { label: 'Yaw (°)', min: 0, max: 360, step: 1, get: () => m.yaw || 0, set: (v) => { m.yaw = round(v, 1); }, onChange: re });
    numberRow(box, { label: 'Pitch (°)', min: -80, max: 80, step: 1, get: () => (m.pitch != null ? m.pitch : HR.DEFAULTS.infoPitch), set: (v) => { m.pitch = round(v, 1); }, onChange: re });
    numberRow(box, { label: 'Jarak (m)', min: 1.5, max: 8, step: 0.1, get: () => (m.distance != null ? m.distance : HR.DEFAULTS.infoDistance), set: (v) => { m.distance = round(v, 2); }, onChange: re });
    numberRow(box, { label: 'Skala', min: 0.4, max: 2.5, step: 0.05, get: () => (m.scale != null ? m.scale : 1), set: (v) => { m.scale = round(v, 2); }, onChange: re });

    groupTitle(box, 'Isi Informasi');
    const relist = () => buildElementList();
    textRow(box, { label: 'Judul', get: () => m.title, set: (v) => { m.title = v; }, onChange: relist });
    textRow(box, { label: 'Subjudul (opsional)', get: () => m.subtitle, set: (v) => { m.subtitle = v; } });
    textRow(box, { label: 'Deskripsi', multiline: true, get: () => m.description, set: (v) => { m.description = v; } });
    textRow(box, { label: 'Tahun (opsional)', get: () => m.year, set: (v) => { m.year = v; } });
    textRow(box, { label: 'Lokasi (opsional)', get: () => m.location, set: (v) => { m.location = v; } });

    groupTitle(box, 'Gambar (opsional)');
    buildImageManager(box, m);

    const del = document.createElement('button');
    del.className = 'btn btn-danger btn-full';
    del.type = 'button';
    del.textContent = 'Hapus informasi ini';
    del.style.marginTop = '12px';
    del.addEventListener('click', () => deleteInfo(sel.index));
    box.appendChild(del);
  }

  // ==========================================================================
  // INFORMASI: TAMBAH / HAPUS / GAMBAR
  // ==========================================================================
  function addInfo() {
    const node = currentNode();
    if (!Array.isArray(node.infoMarkers)) node.infoMarkers = [];
    const cam = cameraYawPitch();
    node.infoMarkers.push({
      id: 'info-' + Math.random().toString(36).slice(2, 9),
      title: 'Informasi Baru',
      subtitle: '',
      description: '',
      year: '',
      location: '',
      yaw: round(cam.yaw, 1),
      pitch: round(Math.max(-30, Math.min(30, cam.pitch)), 1),
      distance: HR.DEFAULTS.infoDistance,
      scale: 1,
      images: []
    });
    markDirty();
    refreshMinimap();
    select('info', node.infoMarkers.length - 1);
  }

  function deleteInfo(index) {
    const node = currentNode();
    const m = node.infoMarkers[index];
    if (!window.confirm(`Hapus informasi "${m.title || ''}"? Gambar yang terkait ikut dihapus saat Simpan.`)) return;
    (m.images || []).forEach((p) => State.pendingDeletes.add(p));
    node.infoMarkers.splice(index, 1);
    markDirty();
    refreshMinimap();
    select(null);
  }

  function buildImageManager(parent, m) {
    if (!Array.isArray(m.images)) m.images = [];
    const grid = document.createElement('div');
    grid.className = 'image-grid';
    parent.appendChild(grid);

    const draw = () => {
      grid.innerHTML = '';
      m.images.forEach((src, i) => {
        const card = document.createElement('div');
        card.className = 'image-card';
        const img = document.createElement('img');
        img.src = src;
        const tools = document.createElement('div');
        tools.className = 'tools';
        const mk = (txt, title, fn, cls) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.textContent = txt;
          b.title = title;
          if (cls) b.className = cls;
          b.addEventListener('click', fn);
          return b;
        };
        tools.append(
          mk('◀', 'Geser ke kiri', () => moveImage(m, i, -1, draw)),
          mk('✕', 'Hapus gambar', () => removeImage(m, i, draw), 'del'),
          mk('▶', 'Geser ke kanan', () => moveImage(m, i, 1, draw))
        );
        card.append(img, tools);
        grid.appendChild(card);
      });
    };
    draw();

    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/jpeg,image/png,image/webp';
    input.multiple = true;
    input.hidden = true;
    input.addEventListener('change', async () => {
      const files = Array.from(input.files || []);
      input.value = '';
      if (!files.length) return;
      btn.disabled = true;
      let ok = 0;
      for (const f of files) {
        btn.textContent = `Mengunggah ${ok + 1}/${files.length}...`;
        try {
          const path = await uploadImage(f);
          m.images.push(path);
          ok++;
          markDirty();
          draw();
        } catch (err) {
          toast(`Gagal mengunggah ${f.name}: ${err.message}`, 'error');
        }
      }
      btn.disabled = false;
      btn.textContent = '+ Upload gambar';
      if (ok) toast(`${ok} gambar diunggah. Jangan lupa Simpan.`, 'ok');
    });

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-outline btn-full';
    btn.textContent = '+ Upload gambar';
    btn.addEventListener('click', () => input.click());
    parent.append(btn, input);
  }

  function moveImage(m, i, dir, redraw) {
    const j = i + dir;
    if (j < 0 || j >= m.images.length) return;
    [m.images[i], m.images[j]] = [m.images[j], m.images[i]];
    markDirty();
    redraw();
  }

  function removeImage(m, i, redraw) {
    const [removed] = m.images.splice(i, 1);
    State.pendingDeletes.add(removed);
    markDirty();
    redraw();
  }

  async function compressImage(file) {
    const bmp = await createImageBitmap(file);
    const MAX = 1920;
    const scale = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const toBlob = (type, q) => new Promise((r) => canvas.toBlob(r, type, q));
    let blob = await toBlob('image/webp', 0.82);
    if (!blob || blob.type !== 'image/webp') blob = await toBlob('image/jpeg', 0.85);
    return blob;
  }

  async function uploadImage(file) {
    const blob = await compressImage(file);
    const fd = new FormData();
    const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
    fd.append('image', blob, `upload.${ext}`);
    const res = await fetch('api/upload_image.php', { method: 'POST', body: fd });
    const data = await parseJson(res);
    if (!data.ok) throw new Error(data.error || 'Upload gagal');
    return data.path;
  }

  async function parseJson(res) {
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch (_) {
      throw new Error('Server tidak membalas JSON (pastikan dibuka lewat XAMPP/PHP)');
    }
  }

  // ==========================================================================
  // PENEMPATAN DENGAN KLIK PADA PANORAMA
  // ==========================================================================
  function setupPlacement() {
    const canvas = DOM.scene.canvas;
    let down = null;
    canvas.addEventListener('mousedown', (e) => { down = { x: e.clientX, y: e.clientY }; });
    canvas.addEventListener('mouseup', (e) => {
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      down = null;
      if (moved < 5 && State.placing) placeSelected(e, canvas);
    });
  }

  function placeSelected(e, canvas) {
    const sel = State.selected;
    if (!sel) {
      toast('Pilih elemen dulu di daftar', 'error');
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, DOM.scene.camera);
    const node = currentNode();

    if (sel.type === 'nav') {
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -HR.floorY(State.meta.cameraHeight));
      const pt = new THREE.Vector3();
      if (!ray.ray.intersectPlane(plane, pt)) {
        toast('Klik pada area lantai (di bawah garis horizon)', 'error');
        return;
      }
      const hs = node.hotspots[sel.index];
      hs.yaw = round((deg(Math.atan2(pt.x, -pt.z)) + 360) % 360, 1);
      hs.distance = round(Math.max(0.8, Math.min(8, Math.hypot(pt.x, pt.z))), 2);
    } else {
      const d = ray.ray.direction.clone().normalize();
      const m = node.infoMarkers[sel.index];
      m.yaw = round((deg(Math.atan2(d.x, -d.z)) + 360) % 360, 1);
      m.pitch = round(deg(Math.asin(Math.max(-1, Math.min(1, d.y)))), 1);
    }
    markDirty();
    renderScene();
    buildProperties();
  }

  // ==========================================================================
  // SIMPAN
  // ==========================================================================
  function referencedImages() {
    const set = new Set();
    Object.values(State.nodes).forEach((n) => (n.infoMarkers || []).forEach((m) => (m.images || []).forEach((p) => set.add(p))));
    return set;
  }

  async function save() {
    DOM.btnSave.disabled = true;
    DOM.btnSave.textContent = 'Menyimpan...';
    try {
      const res = await fetch('api/save_nodes.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ meta: State.meta, nodes: State.nodes })
      });
      const data = await parseJson(res);
      if (!data.ok) throw new Error(data.error || 'Gagal menyimpan');

      // Hapus file gambar yang tidak dipakai lagi (setelah data berhasil tersimpan)
      const used = referencedImages();
      const toDelete = Array.from(State.pendingDeletes).filter((p) => !used.has(p));
      if (toDelete.length) {
        try {
          await fetch('api/delete_image.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ paths: toDelete })
          });
        } catch (_) { /* abaikan */ }
      }
      State.pendingDeletes.clear();
      markSaved();
      toast('Tersimpan ke data/nodes.json', 'ok');
    } catch (err) {
      toast('Gagal menyimpan: ' + err.message, 'error');
    } finally {
      DOM.btnSave.disabled = false;
      DOM.btnSave.textContent = 'Simpan';
    }
  }

  // ==========================================================================
  // BOOTSTRAP
  // ==========================================================================
  async function init() {
    if (!isLocalHost) {
      DOM.blocked.classList.remove('hidden');
      DOM.panel.classList.add('hidden');
      DOM.scene.classList.add('hidden');
      return;
    }

    try {
      const res = await fetch('data/nodes.json?t=' + Date.now(), { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      State.meta = data.meta || {};
      State.nodes = data.nodes || {};
    } catch (err) {
      toast('Gagal memuat data/nodes.json: ' + err.message, 'error');
      return;
    }

    const guided = (State.meta.guidedTourOrder || []).filter((id) => State.nodes[id]);
    const rest = Object.keys(State.nodes).filter((id) => !guided.includes(id));
    State.order = guided.concat(rest);
    Object.values(State.nodes).forEach(ensureHotspots);

    buildNodeSelect();
    buildMinimap();
    buildGlobal();

    DOM.nodeSelect.addEventListener('change', () => goToNode(DOM.nodeSelect.value));
    DOM.btnSave.addEventListener('click', save);
    DOM.btnAddInfo.addEventListener('click', addInfo);
    DOM.btnAlignFront.addEventListener('click', alignFront);
    DOM.btnResetCalib.addEventListener('click', resetCalibration);
    DOM.chkPlace.addEventListener('change', () => {
      State.placing = DOM.chkPlace.checked;
      document.body.classList.toggle('placing', State.placing);
    });
    window.addEventListener('beforeunload', (e) => {
      if (State.dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        save();
      }
    });

    const start = () => {
      setupPlacement();
      goToNode(State.meta.startNode && State.nodes[State.meta.startNode] ? State.meta.startNode : State.order[0]);
    };
    if (DOM.scene.hasLoaded) start();
    else DOM.scene.addEventListener('loaded', start, { once: true });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
