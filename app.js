/**
 * Virtual Tour Museum Brawijaya 360°
 * Pure Vanilla JS + A-Frame 1.6.0 + Three.js Memory & Neighbor Preload Manager
 */

(function () {
  'use strict';

  // ============================================================================
  // A-FRAME CUSTOM COMPONENT: BILLBOARD (Selalu menghadap kamera)
  // ============================================================================
  if (window.AFRAME && !AFRAME.components['look-at-camera']) {
    AFRAME.registerComponent('look-at-camera', {
      tick: function () {
        const cameraEl = this.el.sceneEl && this.el.sceneEl.camera;
        if (!cameraEl) return;
        const camPos = new THREE.Vector3();
        cameraEl.getWorldPosition(camPos);
        this.el.object3D.lookAt(camPos);
      }
    });
  }

  // ============================================================================
  // STATE APLIKASI UTAMA
  // ============================================================================
  const AppState = {
    nodesData: {},
    meta: {},
    currentNodeId: '1',
    isTransitioning: false,
    explorationMode: 'free', // 'free' | 'guided'
    guidedOrder: [],
    isVRMode: false,
    fov: 80,
    minFov: 40,
    maxFov: 100,
    defaultFov: 80,
    soundEnabled: true,
    audioMuted: false,
    activeArtifact: null,
    audioCtx: null,
    calibrationEnabled: false,
    savedRotationsKey: 'museum_brawijaya_360_rotations_v1',
    // Map<nodeId, { img: HTMLImageElement, texture: THREE.Texture | null }>
    textureCache: new Map()
  };

  // ============================================================================
  // REFERENSI DOM
  // ============================================================================
  const DOM = {
    fadeOverlay: document.getElementById('fade-overlay'),
    loadingToast: document.getElementById('loading-toast'),
    loadingText: document.getElementById('loading-text'),
    landingOverlay: document.getElementById('landing-overlay'),
    btnStartTour: document.getElementById('btn-start-tour'),
    btnOpenGuideLanding: document.getElementById('btn-open-guide-landing'),
    hudTopbar: document.getElementById('hud-topbar'),
    hudNodeZone: document.getElementById('hud-node-zone'),
    hudNodeTitle: document.getElementById('hud-node-title'),
    btnModeFree: document.getElementById('btn-mode-free'),
    btnModeGuided: document.getElementById('btn-mode-guided'),
    btnGyroToggle: document.getElementById('btn-gyro-toggle'),
    btnAudioAmbient: document.getElementById('btn-audio-ambient'),
    iconSoundOn: document.getElementById('icon-sound-on'),
    iconSoundOff: document.getElementById('icon-sound-off'),
    btnOpenGuideHud: document.getElementById('btn-open-guide-hud'),
    btnOpenSettings: document.getElementById('btn-open-settings'),
    btnEnterVR: document.getElementById('btn-enter-vr'),
    settingsPanel: document.getElementById('settings-panel'),
    btnCloseSettings: document.getElementById('btn-close-settings'),
    chkEnableCalibration: document.getElementById('chk-enable-calibration'),
    calibrationControls: document.getElementById('calibration-controls'),
    calibNodeId: document.getElementById('calib-node-id'),
    calibSavedBadge: document.getElementById('calib-saved-badge'),
    sliderRotY: document.getElementById('slider-rot-y'),
    sliderRotX: document.getElementById('slider-rot-x'),
    sliderRotZ: document.getElementById('slider-rot-z'),
    numRotY: document.getElementById('num-rot-y'),
    numRotX: document.getElementById('num-rot-x'),
    numRotZ: document.getElementById('num-rot-z'),
    btnAlignCameraFront: document.getElementById('btn-align-camera-front'),
    btnSaveCalibration: document.getElementById('btn-save-calibration'),
    btnResetNodeCalib: document.getElementById('btn-reset-node-calib'),
    btnExportNodesJson: document.getElementById('btn-export-nodes-json'),
    btnCopyNodesJson: document.getElementById('btn-copy-nodes-json'),
    guidedBar: document.getElementById('guided-bar'),
    btnGuidedPrev: document.getElementById('btn-guided-prev'),
    btnGuidedNext: document.getElementById('btn-guided-next'),
    guidedStepText: document.getElementById('guided-step-text'),
    artifactDock: document.getElementById('artifact-dock'),
    minimapPanel: document.getElementById('minimap-panel'),
    minimapActiveBadge: document.getElementById('minimap-active-badge'),
    btnToggleMinimap: document.getElementById('btn-toggle-minimap'),
    minimapEdges: document.getElementById('minimap-edges'),
    minimapNodes: document.getElementById('minimap-nodes'),
    artifactModal: document.getElementById('artifact-modal'),
    btnCloseArtifact: document.getElementById('btn-close-artifact'),
    artifactModalLocation: document.getElementById('artifact-modal-location'),
    artifactModalYear: document.getElementById('artifact-modal-year'),
    artifactModalTitle: document.getElementById('artifact-modal-title'),
    artifactModalSubtitle: document.getElementById('artifact-modal-subtitle'),
    artifactModalDesc: document.getElementById('artifact-modal-desc'),
    audioWaveIndicator: document.getElementById('audio-wave-indicator'),
    audioStatusBadge: document.getElementById('audio-status-badge'),
    btnAudioPlay: document.getElementById('btn-audio-play'),
    btnAudioPause: document.getElementById('btn-audio-pause'),
    btnAudioMute: document.getElementById('btn-audio-mute'),
    audioMuteLabel: document.getElementById('audio-mute-label'),
    artifactAudioEl: document.getElementById('artifact-audio-element'),
    guideModal: document.getElementById('guide-modal'),
    btnCloseGuide: document.getElementById('btn-close-guide'),
    btnGotItGuide: document.getElementById('btn-got-it-guide'),
    scene: document.getElementById('vr-scene'),
    sky: document.getElementById('panorama-sky'),
    hotspotsContainer: document.getElementById('hotspots-container'),
    infoMarkersContainer: document.getElementById('infomarkers-container'),
    mainCamera: document.getElementById('main-camera'),
    gazeReticle: document.getElementById('gaze-reticle')
  };

  // ============================================================================
  // DATA TOPOLOGI CADANGAN (FALLBACK JIKA DIBUKA TANPA FETCH / OFFLINE)
  // ============================================================================
  const GRAPH_TOPOLOGY_SPEC = [
    { id: '1', neighbors: ['B', 'A'], x: 41, y: 95, title: 'Halaman Depan & Monumen Tank', zone: 'Halaman Luar' },
    { id: 'B', neighbors: ['1', '2'], x: 28, y: 95, title: 'Halaman Barat', zone: 'Halaman Luar' },
    { id: 'A', neighbors: ['1', '4'], x: 53, y: 96, title: 'Halaman Timur', zone: 'Halaman Luar' },
    { id: '2', neighbors: ['B', '3'], x: 32, y: 85, title: 'Jalur Masuk Barat', zone: 'Teras Depan' },
    { id: '3', neighbors: ['2', '4', '5'], x: 41, y: 85, title: 'Teras Utama & Pintu Masuk', zone: 'Teras Depan' },
    { id: '4', neighbors: ['3', 'A'], x: 51, y: 85, title: 'Jalur Masuk Timur', zone: 'Teras Depan' },
    { id: '5', neighbors: ['3', '29', '6'], x: 41, y: 65, title: 'Lobby Utama Museum Brawijaya', zone: 'Lobby Utama' },
    { id: '6', neighbors: ['5', '7'], x: 49, y: 65, title: 'Koridor Timur Lobby', zone: 'Sayap Timur' },
    { id: '7', neighbors: ['6', '8'], x: 58, y: 65, title: 'Persimpangan Galeri Timur', zone: 'Sayap Timur' },
    { id: '8', neighbors: ['7', '9', '14', '18'], x: 68, y: 57, title: 'Area Monumen Gerbong Maut & Taman Tengah', zone: 'Halaman Tengah' },
    { id: '9', neighbors: ['8', '10'], x: 77, y: 57, title: 'Koridor Sayap Timur 1', zone: 'Sayap Timur' },
    { id: '10', neighbors: ['9', '11'], x: 87, y: 57, title: 'Koridor Sayap Timur 2', zone: 'Sayap Timur' },
    { id: '11', neighbors: ['10', '12', '15'], x: 97, y: 57, title: 'Simpang Sayap Timur', zone: 'Sayap Timur' },
    { id: '12', neighbors: ['11', '13'], x: 92, y: 70, title: 'Galeri Tenggara 1', zone: 'Galeri Tenggara' },
    { id: '13', neighbors: ['12', '14'], x: 81, y: 70, title: 'Galeri Tenggara 2', zone: 'Galeri Tenggara' },
    { id: '14', neighbors: ['13', '8'], x: 71, y: 70, title: 'Galeri Tenggara 3', zone: 'Galeri Tenggara' },
    { id: '15', neighbors: ['11', '16', '28'], x: 95, y: 45, title: 'Simpang Galeri Timur Tengah', zone: 'Galeri Timur' },
    { id: '16', neighbors: ['15', '17', '21'], x: 87, y: 45, title: 'Simpang Galeri Timur Dalam', zone: 'Galeri Timur' },
    { id: '17', neighbors: ['16', '18'], x: 77, y: 45, title: 'Koridor Tengah Timur', zone: 'Halaman Tengah' },
    { id: '18', neighbors: ['17', '8', '19'], x: 68, y: 45, title: 'Simpang Taman Tengah', zone: 'Halaman Tengah' },
    { id: '19', neighbors: ['18'], x: 68, y: 36, title: 'Anjungan Koleksi Halaman Tengah', zone: 'Halaman Tengah' },
    { id: '21', neighbors: ['16', '22'], x: 87, y: 31, title: 'Galeri Timur Laut 1', zone: 'Galeri Timur Laut' },
    { id: '22', neighbors: ['21', '23'], x: 87, y: 21, title: 'Galeri Timur Laut 2', zone: 'Galeri Timur Laut' },
    { id: '23', neighbors: ['22', '24'], x: 87, y: 12, title: 'Galeri Timur Laut 3', zone: 'Galeri Timur Laut' },
    { id: '24', neighbors: ['23', '25'], x: 87, y: 3, title: 'Sudut Utara Galeri Timur 1', zone: 'Galeri Timur Laut' },
    { id: '25', neighbors: ['24', '26'], x: 95, y: 3, title: 'Sudut Utara Galeri Timur 2', zone: 'Galeri Timur Laut' },
    { id: '26', neighbors: ['25', '27'], x: 95, y: 12, title: 'Galeri Timur Laut 5', zone: 'Galeri Timur Laut' },
    { id: '27', neighbors: ['26', '28'], x: 95, y: 21, title: 'Galeri Timur Laut 6', zone: 'Galeri Timur Laut' },
    { id: '28', neighbors: ['27', '15'], x: 95, y: 31, title: 'Galeri Timur Laut 7', zone: 'Galeri Timur Laut' },
    { id: '29', neighbors: ['5', '30'], x: 33, y: 65, title: 'Koridor Barat Lobby', zone: 'Sayap Barat' },
    { id: '30', neighbors: ['29', '31', '42'], x: 19, y: 65, title: 'Simpang Galeri Barat', zone: 'Sayap Barat' },
    { id: '31', neighbors: ['30', '32'], x: 2, y: 65, title: 'Galeri Barat 1', zone: 'Galeri Barat' },
    { id: '32', neighbors: ['31', '33'], x: 2, y: 50, title: 'Galeri Barat 2', zone: 'Galeri Barat' },
    { id: '33', neighbors: ['32', '34'], x: 2, y: 37, title: 'Galeri Barat 3', zone: 'Galeri Barat' },
    { id: '34', neighbors: ['33', '35'], x: 2, y: 27, title: 'Galeri Barat 4', zone: 'Galeri Barat' },
    { id: '35', neighbors: ['34', '36'], x: 2, y: 16, title: 'Galeri Barat 5', zone: 'Galeri Barat' },
    { id: '36', neighbors: ['35', '37'], x: 2, y: 5, title: 'Sudut Barat Laut 1', zone: 'Galeri Barat' },
    { id: '37', neighbors: ['36', '38'], x: 12, y: 5, title: 'Sudut Barat Laut 2', zone: 'Galeri Barat' },
    { id: '38', neighbors: ['37', '39'], x: 12, y: 16, title: 'Galeri Barat Dalam 1', zone: 'Galeri Barat' },
    { id: '39', neighbors: ['38', '40'], x: 12, y: 24, title: 'Galeri Barat Dalam 2', zone: 'Galeri Barat' },
    { id: '40', neighbors: ['39', '41'], x: 12, y: 34, title: 'Galeri Barat Dalam 3', zone: 'Galeri Barat' },
    { id: '41', neighbors: ['40', '42'], x: 16, y: 44, title: 'Galeri Barat Dalam 4', zone: 'Galeri Barat' },
    { id: '42', neighbors: ['41', '30'], x: 16, y: 54, title: 'Galeri Barat Dalam 5', zone: 'Galeri Barat' }
  ];

  // ============================================================================
  // HELPER AUDIO EFEK UI & WEB SPEECH NARATOR SEJARAH
  // ============================================================================
  function initAudioContext() {
    if (!AppState.audioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        AppState.audioCtx = new AudioCtx();
      }
    }
    if (AppState.audioCtx && AppState.audioCtx.state === 'suspended') {
      AppState.audioCtx.resume();
    }
  }

  function playUiChime(freq = 520, duration = 0.14) {
    if (!AppState.soundEnabled || !AppState.audioCtx) return;
    try {
      const ctx = AppState.audioCtx;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.25, ctx.currentTime + duration);

      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch (_) {
      // Abaikan jika browser memblokir
    }
  }

  // ============================================================================
  // PEMUATAN DATA NODES.JSON
  // ============================================================================
  async function loadGraphData() {
    try {
      const res = await fetch('data/nodes.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      AppState.nodesData = data.nodes || {};
      AppState.meta = data.meta || {};
      AppState.guidedOrder = (data.meta && data.meta.guidedTourOrder) || Object.keys(AppState.nodesData);
    } catch (err) {
      console.warn('Menggunakan fallback topologi internal:', err);
      buildFallbackGraphData();
    }
    loadSavedRotationsFromStorage();
  }

  // ============================================================================
  // FITUR SETELAN & KALIBRASI ROTASI 360 REAL-TIME + SAVE KONFIGURASI
  // ============================================================================
  function parseRotationString(rotStr) {
    if (!rotStr || typeof rotStr !== 'string') return { x: 0, y: 0, z: 0 };
    const parts = rotStr.trim().split(/\s+/).map(Number);
    return {
      x: Number.isFinite(parts[0]) ? parts[0] : 0,
      y: Number.isFinite(parts[1]) ? parts[1] : 0,
      z: Number.isFinite(parts[2]) ? parts[2] : 0
    };
  }

  function formatRotationString(x, y, z) {
    const rx = Math.round(Number(x) || 0);
    const ry = Math.round(Number(y) || 0);
    const rz = Math.round(Number(z) || 0);
    return `${rx} ${ry} ${rz}`;
  }

  function getSavedRotationsMap() {
    try {
      const raw = localStorage.getItem(AppState.savedRotationsKey);
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  function loadSavedRotationsFromStorage() {
    const savedMap = getSavedRotationsMap();
    let hasUnsyncedChanges = false;
    Object.keys(savedMap).forEach((nodeId) => {
      if (AppState.nodesData[nodeId] && typeof savedMap[nodeId] === 'string') {
        if (AppState.nodesData[nodeId].defaultRotation !== savedMap[nodeId]) {
          hasUnsyncedChanges = true;
        }
        AppState.nodesData[nodeId].defaultRotation = savedMap[nodeId];
      }
    });

    // Jika ada kalibrasi di localStorage yang belum tertulis ke data/nodes.json, sinkronkan otomatis ke server lokal
    if (hasUnsyncedChanges) {
      persistNodesJsonToServer();
    }
  }

  async function persistNodesJsonToServer() {
    const isLocalhost = ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname) ||
      window.location.hostname.startsWith('192.168.');
    if (!isLocalhost) return false;

    try {
      const jsonStr = buildFullExportJsonString();
      const res = await fetch('save_nodes.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: jsonStr
      });
      if (!res.ok) return false;
      const result = await res.json();
      return Boolean(result && result.ok);
    } catch (_) {
      return false;
    }
  }

  function syncCalibrationControlsWithNode(nodeId) {
    const node = AppState.nodesData[nodeId];
    if (!node || !DOM.calibNodeId) return;

    DOM.calibNodeId.textContent = `Node ${nodeId}`;
    const rot = parseRotationString(node.defaultRotation || '0 0 0');

    DOM.sliderRotX.value = rot.x;
    DOM.sliderRotY.value = rot.y;
    DOM.sliderRotZ.value = rot.z;
    DOM.numRotX.value = rot.x;
    DOM.numRotY.value = rot.y;
    DOM.numRotZ.value = rot.z;

    const savedMap = getSavedRotationsMap();
    const isSaved = Boolean(savedMap[nodeId]);
    DOM.calibSavedBadge.classList.toggle('hidden', !isSaved);
    if (isSaved) {
      DOM.calibSavedBadge.textContent = 'Tersimpan';
    }
  }

  function applyRealtimeSkyRotation(x, y, z) {
    const rotStr = formatRotationString(x, y, z);
    DOM.sky.setAttribute('rotation', rotStr);

    const node = AppState.nodesData[AppState.currentNodeId];
    if (node) {
      node.defaultRotation = rotStr;
    }
  }

  function saveCurrentNodeCalibration() {
    const nodeId = AppState.currentNodeId;
    const node = AppState.nodesData[nodeId];
    if (!node) return;

    const rotStr = formatRotationString(DOM.numRotX.value, DOM.numRotY.value, DOM.numRotZ.value);
    node.defaultRotation = rotStr;
    DOM.sky.setAttribute('rotation', rotStr);

    try {
      const savedMap = getSavedRotationsMap();
      savedMap[nodeId] = rotStr;
      localStorage.setItem(AppState.savedRotationsKey, JSON.stringify(savedMap));
    } catch (err) {
      console.warn('Gagal menyimpan ke localStorage:', err);
    }

    DOM.calibSavedBadge.textContent = 'Tersimpan ✓';
    DOM.calibSavedBadge.classList.remove('hidden');
    playUiChime(760, 0.16);

    persistNodesJsonToServer().then((savedToDisk) => {
      if (savedToDisk && DOM.calibSavedBadge) {
        DOM.calibSavedBadge.textContent = 'Tersimpan di nodes.json ✓';
      }
    });
  }

  function resetCurrentNodeCalibration() {
    const nodeId = AppState.currentNodeId;
    const node = AppState.nodesData[nodeId];
    if (!node) return;

    node.defaultRotation = '0 0 0';
    DOM.sky.setAttribute('rotation', '0 0 0');

    try {
      const savedMap = getSavedRotationsMap();
      delete savedMap[nodeId];
      localStorage.setItem(AppState.savedRotationsKey, JSON.stringify(savedMap));
    } catch (_) {}

    persistNodesJsonToServer();
    syncCalibrationControlsWithNode(nodeId);
    playUiChime(440, 0.12);
  }

  function alignCurrentCameraAsFront() {
    const lookControls = DOM.mainCamera.components && DOM.mainCamera.components['look-controls'];
    const currentSkyRot = parseRotationString(
      (AppState.nodesData[AppState.currentNodeId] && AppState.nodesData[AppState.currentNodeId].defaultRotation) || '0 0 0'
    );

    let camYawDeg = 0;
    if (lookControls && lookControls.yawObject) {
      camYawDeg = THREE.MathUtils.radToDeg(lookControls.yawObject.rotation.y);
    } else {
      const camRot = DOM.mainCamera.getAttribute('rotation') || { x: 0, y: 0, z: 0 };
      camYawDeg = camRot.y || 0;
    }

    // Geser rotasi Y sky sebesar sudut pandang kamera saat ini, lalu reset kamera ke depan (0)
    let newYaw = Math.round(currentSkyRot.y - camYawDeg);
    while (newYaw > 180) newYaw -= 360;
    while (newYaw < -180) newYaw += 360;

    if (lookControls && lookControls.yawObject && lookControls.pitchObject) {
      lookControls.yawObject.rotation.y = 0;
      lookControls.pitchObject.rotation.x = 0;
    }

    DOM.sliderRotY.value = newYaw;
    DOM.numRotY.value = newYaw;
    applyRealtimeSkyRotation(DOM.numRotX.value, newYaw, DOM.numRotZ.value);
    playUiChime(660, 0.12);
  }

  function buildFullExportJsonString() {
    const payload = {
      meta: AppState.meta,
      nodes: AppState.nodesData
    };
    return JSON.stringify(payload, null, 2);
  }

  function downloadUpdatedNodesJson() {
    const jsonStr = buildFullExportJsonString();
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nodes.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    playUiChime(700, 0.15);
  }

  async function copyUpdatedNodesJson() {
    const jsonStr = buildFullExportJsonString();
    try {
      await navigator.clipboard.writeText(jsonStr);
      const originalText = DOM.btnCopyNodesJson.textContent;
      DOM.btnCopyNodesJson.textContent = '✓ Tersalin!';
      setTimeout(() => {
        DOM.btnCopyNodesJson.textContent = originalText;
      }, 1800);
      playUiChime(720, 0.12);
    } catch (_) {
      downloadUpdatedNodesJson();
    }
  }

  function buildFallbackGraphData() {
    const mapById = {};
    GRAPH_TOPOLOGY_SPEC.forEach((n) => { mapById[n.id] = n; });

    const nodes = {};
    GRAPH_TOPOLOGY_SPEC.forEach((n) => {
      const count = n.neighbors.length;
      const hotspots = n.neighbors.map((targetId, idx) => {
        const targetNode = mapById[targetId];
        let yaw = (360 / Math.max(count, 1)) * idx;
        if (targetNode) {
          const dx = targetNode.x - n.x;
          const dy = targetNode.y - n.y;
          yaw = Math.round((Math.atan2(dx, -dy) * 180) / Math.PI);
          if (yaw < 0) yaw += 360;
        }
        return {
          target: targetId,
          yaw: yaw,
          pitch: -6,
          label: targetNode ? `${targetNode.title} (${targetId})` : `Menuju Node ${targetId}`
        };
      });

      nodes[n.id] = {
        id: n.id,
        title: n.title,
        zone: n.zone,
        image: `image360/${n.id}.JPG`,
        defaultRotation: '0 0 0',
        map: { x: n.x, y: n.y },
        neighbors: n.neighbors,
        hotspots: hotspots,
        infoMarkers: []
      };
    });

    AppState.nodesData = nodes;
    AppState.guidedOrder = GRAPH_TOPOLOGY_SPEC.map((n) => n.id);
  }

  // ============================================================================
  // NEIGHBOR PRELOADING & THREE.JS TEXTURE MEMORY MANAGEMENT
  // ============================================================================
  function getNodeImagePath(nodeId) {
    const node = AppState.nodesData[nodeId];
    const base = node && node.image ? node.image : `image360/${nodeId}.JPG`;
    const ver = (AppState.meta && AppState.meta.assetVersion) || '2';
    return base.includes('?') ? base : `${base}?v=${ver}`;
  }

  function preloadImageForNode(nodeId) {
    if (!nodeId || !AppState.nodesData[nodeId]) {
      return Promise.reject(new Error('Node tidak valid: ' + nodeId));
    }

    const cached = AppState.textureCache.get(nodeId);
    if (cached && cached.img && cached.img.complete && cached.img.naturalWidth > 0) {
      return Promise.resolve(cached);
    }

    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      const src = getNodeImagePath(nodeId);

      img.onload = () => {
        const entry = { img, texture: null, lastUsed: Date.now() };
        AppState.textureCache.set(nodeId, entry);
        resolve(entry);
      };

      img.onerror = () => {
        // Fallback coba huruf kecil .jpg jika server case-sensitive
        const altSrc = src.replace(/\.JPG(\?.*)?$/, '.jpg$1');
        if (img.src.indexOf('.jpg') === -1) {
          img.src = altSrc;
        } else {
          reject(new Error('Gagal memuat panorama ' + src));
        }
      };

      img.src = src;
    });
  }

  /**
   * Hanya simpan tekstur untuk node aktif + tetangga langsungnya.
   * Bersihkan tekstur Three.js dari node yang sudah tidak bertetangga agar hemat VRAM mobile.
   */
  function manageNeighborMemory(activeNodeId) {
    const activeNode = AppState.nodesData[activeNodeId];
    if (!activeNode) return;

    const allowedIds = new Set([activeNodeId, ...(activeNode.neighbors || [])]);

    // 1. Bersihkan tekstur yang berada di luar jangkauan node aktif + tetangga
    for (const [cachedNodeId, entry] of AppState.textureCache.entries()) {
      if (!allowedIds.has(cachedNodeId)) {
        if (entry.texture && typeof entry.texture.dispose === 'function') {
          entry.texture.dispose();
        }
        if (entry.img) {
          entry.img.src = '';
        }
        AppState.textureCache.delete(cachedNodeId);
      }
    }

    // Bersihkan cache internal A-Frame/Three jika ada (pertahankan aset UI)
    if (window.THREE && THREE.Cache && THREE.Cache.files) {
      Object.keys(THREE.Cache.files).forEach((key) => {
        if (key.includes('ui/')) return;
        const keep = Array.from(allowedIds).some((id) => key.endsWith(`/${id}.JPG`) || key.endsWith(`/${id}.jpg`));
        if (!keep) {
          delete THREE.Cache.files[key];
        }
      });
    }

    // 2. Preload gambar tetangga langsung di latar belakang
    (activeNode.neighbors || []).forEach((neighborId) => {
      if (!AppState.textureCache.has(neighborId)) {
        preloadImageForNode(neighborId).catch(() => {});
      }
    });
  }

  /**
   * Terapkan gambar panorama ke <a-sky> menggunakan Three.js Texture langsung
   * agar kontrol dispose memori penuh & bebas flicker.
   */
  function applyPanoramaToSky(nodeId, entry) {
    const node = AppState.nodesData[nodeId];
    const skyMesh = DOM.sky.getObject3D('mesh');

    if (skyMesh && skyMesh.material && window.THREE) {
      if (!entry.texture) {
        const tex = new THREE.Texture(entry.img);
        tex.colorSpace = THREE.SRGBColorSpace || undefined;
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.generateMipmaps = false;
        tex.needsUpdate = true;
        entry.texture = tex;
      }

      const oldMap = skyMesh.material.map;
      skyMesh.material.map = entry.texture;
      skyMesh.material.needsUpdate = true;

      // Jika tekstur lama bukan milik node aktif atau tetangga, dispose segera
      if (oldMap && oldMap !== entry.texture) {
        const stillCached = Array.from(AppState.textureCache.values()).some((v) => v.texture === oldMap);
        if (!stillCached && typeof oldMap.dispose === 'function') {
          oldMap.dispose();
        }
      }
    } else {
      // Fallback atribut src A-Frame
      DOM.sky.setAttribute('src', entry.img.src);
    }

    if (node && node.defaultRotation) {
      DOM.sky.setAttribute('rotation', node.defaultRotation);
    }
  }

  // ============================================================================
  // KONVERSI KOORDINAT BOLA (YAW, PITCH, RADIUS) -> VEKTOR 3D (X, Y, Z)
  // ============================================================================
  function sphericalToCartesian(yawDeg, pitchDeg, radius) {
    const yawRad = THREE.MathUtils.degToRad(yawDeg);
    const pitchRad = THREE.MathUtils.degToRad(pitchDeg);
    // Di A-Frame: -Z adalah arah depan (yaw 0), +X kanan (yaw 90)
    const x = radius * Math.cos(pitchRad) * Math.sin(yawRad);
    const y = radius * Math.sin(pitchRad) + 1.45;
    const z = -radius * Math.cos(pitchRad) * Math.cos(yawRad);
    return { x, y, z };
  }

  // ============================================================================
  // RENDER HOTSPOT NAVIGASI 3D & MARKER INFO ARTEFAK
  // ============================================================================
  function clearContainer(containerEl) {
    while (containerEl.firstChild) {
      containerEl.removeChild(containerEl.firstChild);
    }
  }

  function renderSpatialHotspots(node) {
    clearContainer(DOM.hotspotsContainer);
    clearContainer(DOM.infoMarkersContainer);

    if (!node) return;

    // Pastikan seluruh tetangga memiliki definisi hotspot (auto-distribute yaw jika belum ada)
    const definedHotspots = Array.isArray(node.hotspots) && node.hotspots.length > 0
      ? node.hotspots
      : (node.neighbors || []).map((targetId, idx, arr) => ({
          target: targetId,
          yaw: Math.round((360 / Math.max(arr.length, 1)) * idx),
          pitch: -6,
          label: `Menuju Node ${targetId}`
        }));

    // 1. Buat Hotspot Panah Navigasi 3D (menggunakan ui/ui_penunjuk.png)
    definedHotspots.forEach((hs) => {
      const targetNode = AppState.nodesData[hs.target];
      const pos = sphericalToCartesian(hs.yaw, hs.pitch !== undefined ? hs.pitch : -6, 4.4);

      const wrapper = document.createElement('a-entity');
      wrapper.setAttribute('position', `${pos.x.toFixed(3)} ${pos.y.toFixed(3)} ${pos.z.toFixed(3)}`);
      wrapper.setAttribute('look-at-camera', '');

      // Hitbox klik & gaze dengan gambar ui_penunjuk.png (sedikit tertidur agar menyatu dengan lantai/map)
      const hitPlane = document.createElement('a-plane');
      hitPlane.classList.add('clickable');
      hitPlane.setAttribute('width', '0.96');
      hitPlane.setAttribute('height', '0.96');
      hitPlane.setAttribute('rotation', '-52 0 0');
      hitPlane.setAttribute(
        'material',
        'src: #ui-penunjuk-img; transparent: true; alphaTest: 0.01; shader: flat; side: double; opacity: 0.5'
      );
      hitPlane.setAttribute(
        'animation__pulse',
        'property: scale; dir: alternate; dur: 1100; easing: easeInOutSine; loop: true; to: 1.07 1.07 1.07'
      );

      // Latar lingkaran gelap halus di belakang ikon agar kontras di area terang
      const iconBackdrop = document.createElement('a-circle');
      iconBackdrop.setAttribute('radius', '0.46');
      iconBackdrop.setAttribute('position', '0 0 -0.01');
      iconBackdrop.setAttribute('material', 'color: #0B0D10; opacity: 0.25; shader: flat; side: double');
      hitPlane.appendChild(iconBackdrop);

      // Badge Kode Node Tujuan di bawah ikon
      const nodeCodeText = document.createElement('a-text');
      nodeCodeText.setAttribute('value', `NODE ${hs.target}`);
      nodeCodeText.setAttribute('align', 'center');
      nodeCodeText.setAttribute('position', '0 -0.46 0.02');
      nodeCodeText.setAttribute('width', '2.2');
      nodeCodeText.setAttribute('color', '#FFFFFF');
      nodeCodeText.setAttribute('opacity', '0.5');
      nodeCodeText.setAttribute('font', 'mozillavr');

      // Panel Label Melayang di Atas Hotspot
      const labelBg = document.createElement('a-plane');
      labelBg.setAttribute('position', '0 0.56 0');
      labelBg.setAttribute('width', '2.25');
      labelBg.setAttribute('height', '0.38');
      labelBg.setAttribute('material', 'color: #0B0D10; opacity: 0.45; transparent: true; shader: flat');

      const labelText = document.createElement('a-text');
      const labelTitle = hs.label || (targetNode ? `${targetNode.title} (${hs.target})` : `Node ${hs.target}`);
      labelText.setAttribute('value', labelTitle);
      labelText.setAttribute('align', 'center');
      labelText.setAttribute('position', '0 0 0.02');
      labelText.setAttribute('width', '2.15');
      labelText.setAttribute('color', '#FFFFFF');
      labelText.setAttribute('opacity', '0.5');

      labelBg.appendChild(labelText);

      // Interaksi Hover & Gaze (50% idle -> 100% saat hover)
      hitPlane.addEventListener('mouseenter', () => {
        hitPlane.setAttribute('material', 'opacity', 1);
        iconBackdrop.setAttribute('material', 'opacity', 0.55);
        nodeCodeText.setAttribute('opacity', '1');
        labelBg.setAttribute('material', 'opacity', 0.9);
        labelText.setAttribute('opacity', '1');
        labelBg.setAttribute('scale', '1.08 1.08 1.08');
        playUiChime(640, 0.07);
      });

      hitPlane.addEventListener('mouseleave', () => {
        hitPlane.setAttribute('material', 'opacity', 0.5);
        iconBackdrop.setAttribute('material', 'opacity', 0.25);
        nodeCodeText.setAttribute('opacity', '0.5');
        labelBg.setAttribute('material', 'opacity', 0.45);
        labelText.setAttribute('opacity', '0.5');
        labelBg.setAttribute('scale', '1 1 1');
      });

      hitPlane.addEventListener('click', () => {
        navigateToNode(hs.target);
      });

      wrapper.appendChild(hitPlane);
      wrapper.appendChild(nodeCodeText);
      wrapper.appendChild(labelBg);
      DOM.hotspotsContainer.appendChild(wrapper);
    });

    // 2. Buat Info Marker Artefak 3D (menggunakan ui/ui_informasi.png)
    (node.infoMarkers || []).forEach((marker) => {
      const pos = sphericalToCartesian(marker.yaw || 0, marker.pitch || 2, 4.1);

      const wrapper = document.createElement('a-entity');
      wrapper.setAttribute('position', `${pos.x.toFixed(3)} ${pos.y.toFixed(3)} ${pos.z.toFixed(3)}`);
      wrapper.setAttribute('look-at-camera', '');

      const infoPlane = document.createElement('a-plane');
      infoPlane.classList.add('clickable');
      infoPlane.setAttribute('width', '0.86');
      infoPlane.setAttribute('height', '0.86');
      infoPlane.setAttribute(
        'material',
        'src: #ui-informasi-img; transparent: true; alphaTest: 0.05; shader: flat; side: double; opacity: 0.5'
      );
      infoPlane.setAttribute(
        'animation__float',
        'property: position; dir: alternate; dur: 1400; easing: easeInOutSine; loop: true; from: 0 -0.05 0; to: 0 0.07 0'
      );

      const tagPlane = document.createElement('a-plane');
      tagPlane.setAttribute('position', '0 0.66 0');
      tagPlane.setAttribute('width', '2.5');
      tagPlane.setAttribute('height', '0.42');
      tagPlane.setAttribute('material', 'color: #101820; opacity: 0.45; transparent: true; shader: flat');

      const tagTitle = document.createElement('a-text');
      tagTitle.setAttribute('value', `[i] ${marker.title}`);
      tagTitle.setAttribute('align', 'center');
      tagTitle.setAttribute('position', '0 0 0.02');
      tagTitle.setAttribute('width', '2.3');
      tagTitle.setAttribute('color', '#FFFFFF');
      tagTitle.setAttribute('opacity', '0.5');

      tagPlane.appendChild(tagTitle);

      infoPlane.addEventListener('mouseenter', () => {
        infoPlane.setAttribute('scale', '1.12 1.12 1.12');
        infoPlane.setAttribute('material', 'opacity', 1);
        tagPlane.setAttribute('material', 'opacity', 0.92);
        tagTitle.setAttribute('opacity', '1');
        tagPlane.setAttribute('scale', '1.08 1.08 1.08');
        playUiChime(740, 0.08);
      });

      infoPlane.addEventListener('mouseleave', () => {
        infoPlane.setAttribute('scale', '1 1 1');
        infoPlane.setAttribute('material', 'opacity', 0.5);
        tagPlane.setAttribute('material', 'opacity', 0.45);
        tagTitle.setAttribute('opacity', '0.5');
        tagPlane.setAttribute('scale', '1 1 1');
      });

      infoPlane.addEventListener('click', () => {
        openArtifactModal(marker);
      });

      wrapper.appendChild(infoPlane);
      wrapper.appendChild(tagPlane);
      DOM.infoMarkersContainer.appendChild(wrapper);
    });
  }

  // ============================================================================
  // NAVIGASI SPASIAL DENGAN FADE-TO-BLACK (350ms)
  // ============================================================================
  async function navigateToNode(targetNodeId, options = {}) {
    if (!AppState.nodesData[targetNodeId]) return;
    if (AppState.isTransitioning && !options.instant) return;

    AppState.isTransitioning = true;
    playUiChime(480, 0.12);

    // 1. Trigger Fade-to-Black (350ms)
    if (!options.instant) {
      DOM.fadeOverlay.classList.add('active');
      await new Promise((r) => setTimeout(r, 350));
    }

    try {
      DOM.loadingToast.classList.remove('hidden');
      DOM.loadingText.textContent = `Memuat Node ${targetNodeId}...`;

      const texEntry = await preloadImageForNode(targetNodeId);
      AppState.currentNodeId = targetNodeId;

      applyPanoramaToSky(targetNodeId, texEntry);
      renderSpatialHotspots(AppState.nodesData[targetNodeId]);
      updateHudAndMinimap(targetNodeId);
      syncCalibrationControlsWithNode(targetNodeId);
      manageNeighborMemory(targetNodeId);

      if (options.openInfoId) {
        const node = AppState.nodesData[targetNodeId];
        const marker = (node.infoMarkers || []).find((m) => m.id === options.openInfoId);
        if (marker) {
          setTimeout(() => openArtifactModal(marker), 260);
        }
      }
    } catch (err) {
      console.error('Gagal berpindah ke node:', targetNodeId, err);
    } finally {
      DOM.loadingToast.classList.add('hidden');
      if (!options.instant) {
        DOM.fadeOverlay.classList.remove('active');
        setTimeout(() => {
          AppState.isTransitioning = false;
        }, 350);
      } else {
        AppState.isTransitioning = false;
      }
    }
  }

  // ============================================================================
  // MINI-MAP INTERAKTIF (SVG GRAPH OVERLAY)
  // ============================================================================
  function buildInteractiveMinimap() {
    const svgNS = 'http://www.w3.org/2000/svg';
    DOM.minimapEdges.innerHTML = '';
    DOM.minimapNodes.innerHTML = '';

    const nodes = AppState.nodesData;
    const drawnEdges = new Set();

    // 1. Render Garis Koneksi Antar-Node
    Object.values(nodes).forEach((node) => {
      if (!node.map) return;
      (node.neighbors || []).forEach((neighborId) => {
        const neighbor = nodes[neighborId];
        if (!neighbor || !neighbor.map) return;

        const edgeKey = [node.id, neighborId].sort().join('--');
        if (drawnEdges.has(edgeKey)) return;
        drawnEdges.add(edgeKey);

        const line = document.createElementNS(svgNS, 'line');
        line.setAttribute('x1', node.map.x);
        line.setAttribute('y1', node.map.y);
        line.setAttribute('x2', neighbor.map.x);
        line.setAttribute('y2', neighbor.map.y);
        line.setAttribute('class', 'map-edge');
        line.dataset.from = node.id;
        line.dataset.to = neighborId;
        DOM.minimapEdges.appendChild(line);
      });
    });

    // 2. Render Titik Node Interaktif
    Object.values(nodes).forEach((node) => {
      if (!node.map) return;

      const g = document.createElementNS(svgNS, 'g');
      g.setAttribute('class', 'map-node-group');
      g.dataset.nodeId = node.id;

      const titleTip = document.createElementNS(svgNS, 'title');
      titleTip.textContent = `Node ${node.id} — ${node.title} (Klik untuk Teleport)`;
      g.appendChild(titleTip);

      // Lingkaran Pulse (hanya tampil saat node aktif)
      const pulse = document.createElementNS(svgNS, 'circle');
      pulse.setAttribute('cx', node.map.x);
      pulse.setAttribute('cy', node.map.y);
      pulse.setAttribute('r', '2.8');
      pulse.setAttribute('class', 'map-node-pulse hidden');
      g.appendChild(pulse);

      // Titik Utama Node
      const circle = document.createElementNS(svgNS, 'circle');
      circle.setAttribute('cx', node.map.x);
      circle.setAttribute('cy', node.map.y);
      circle.setAttribute('r', '2.2');
      circle.setAttribute('class', 'map-node-circle');
      if (node.infoMarkers && node.infoMarkers.length > 0) {
        circle.classList.add('is-artifact');
      }
      g.appendChild(circle);

      // Label ID Node
      const label = document.createElementNS(svgNS, 'text');
      label.setAttribute('x', node.map.x);
      label.setAttribute('y', node.map.y - 3.0);
      label.setAttribute('class', 'map-node-label');
      label.textContent = node.id;
      g.appendChild(label);

      g.addEventListener('click', (e) => {
        e.stopPropagation();
        if (node.id !== AppState.currentNodeId) {
          navigateToNode(node.id);
        }
      });

      DOM.minimapNodes.appendChild(g);
    });
  }

  function updateHudAndMinimap(activeNodeId) {
    const node = AppState.nodesData[activeNodeId];
    if (!node) return;

    // Update Top HUD
    DOM.hudNodeZone.textContent = node.zone || 'Area Museum Brawijaya';
    DOM.hudNodeTitle.textContent = `Node ${node.id} — ${node.title}`;
    DOM.minimapActiveBadge.textContent = `Node ${node.id}`;

    // Update Guided Tour Bar
    const guidedIdx = AppState.guidedOrder.indexOf(activeNodeId);
    const stepNum = guidedIdx !== -1 ? guidedIdx + 1 : 1;
    DOM.guidedStepText.textContent = `Titik ${stepNum} / ${AppState.guidedOrder.length} — Node ${node.id}`;

    const neighborsSet = new Set(node.neighbors || []);

    // Highlight Garis Koneksi Aktif
    DOM.minimapEdges.querySelectorAll('.map-edge').forEach((line) => {
      const isConnected = line.dataset.from === activeNodeId || line.dataset.to === activeNodeId;
      line.classList.toggle('active-edge', isConnected);
    });

    // Highlight Titik Node Aktif & Tetangga
    DOM.minimapNodes.querySelectorAll('.map-node-group').forEach((group) => {
      const id = group.dataset.nodeId;
      const circle = group.querySelector('.map-node-circle');
      const pulse = group.querySelector('.map-node-pulse');
      const label = group.querySelector('.map-node-label');

      const isActive = id === activeNodeId;
      const isNeighbor = neighborsSet.has(id);

      circle.classList.toggle('is-active', isActive);
      circle.classList.toggle('is-neighbor', !isActive && isNeighbor);
      circle.setAttribute('r', isActive ? '2.85' : isNeighbor ? '2.45' : '2.1');

      if (pulse) pulse.classList.toggle('hidden', !isActive);
      if (label) label.classList.toggle('active-label', isActive);
    });
  }

  // ============================================================================
  // MODAL INFORMASI ARTEFAK & PEMUTAR AUDIO GUIDE
  // ============================================================================
  function openArtifactModal(marker) {
    AppState.activeArtifact = marker;
    stopAudioGuide();

    DOM.artifactModalLocation.textContent = marker.location || `Node ${AppState.currentNodeId}`;
    DOM.artifactModalYear.textContent = marker.year || 'Koleksi Sejarah';
    DOM.artifactModalTitle.textContent = marker.title;
    DOM.artifactModalSubtitle.textContent = marker.subtitle || '';
    DOM.artifactModalDesc.textContent = marker.description || '';

    if (marker.audioSrc) {
      DOM.artifactAudioEl.src = marker.audioSrc;
    } else {
      DOM.artifactAudioEl.removeAttribute('src');
    }

    DOM.audioStatusBadge.textContent = 'Siap Diputar';
    DOM.audioWaveIndicator.classList.remove('playing');
    DOM.artifactModal.classList.remove('hidden');
    playUiChime(680, 0.14);
  }

  function closeArtifactModal() {
    stopAudioGuide();
    DOM.artifactModal.classList.add('hidden');
    AppState.activeArtifact = null;
  }

  function playAudioGuide() {
    if (!AppState.activeArtifact) return;
    initAudioContext();

    const marker = AppState.activeArtifact;

    // Jika file audio tersedia, gunakan HTML5 Audio; jika kosong, gunakan Web Speech API Bahasa Indonesia
    if (marker.audioSrc) {
      DOM.artifactAudioEl.muted = AppState.audioMuted;
      DOM.artifactAudioEl.play().then(() => {
        DOM.audioStatusBadge.textContent = 'Sedang Memutar Audio';
        DOM.audioWaveIndicator.classList.add('playing');
      }).catch(() => {
        speakNarrationWithTTS(marker.narrationText || marker.description);
      });
    } else {
      speakNarrationWithTTS(marker.narrationText || marker.description);
    }
  }

  function speakNarrationWithTTS(text) {
    if (!('speechSynthesis' in window)) {
      DOM.audioStatusBadge.textContent = 'Browser Tidak Mendukung TTS';
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'id-ID';
    utterance.rate = 0.96;
    utterance.pitch = 1.0;
    utterance.volume = AppState.audioMuted ? 0 : 1;

    utterance.onstart = () => {
      DOM.audioStatusBadge.textContent = 'Narator Aktif';
      DOM.audioWaveIndicator.classList.add('playing');
    };

    utterance.onend = () => {
      DOM.audioStatusBadge.textContent = 'Selesai Diputar';
      DOM.audioWaveIndicator.classList.remove('playing');
    };

    utterance.onerror = () => {
      DOM.audioStatusBadge.textContent = 'Siap Diputar';
      DOM.audioWaveIndicator.classList.remove('playing');
    };

    window.speechSynthesis.speak(utterance);
  }

  function pauseAudioGuide() {
    if (AppState.activeArtifact && AppState.activeArtifact.audioSrc && !DOM.artifactAudioEl.paused) {
      DOM.artifactAudioEl.pause();
      DOM.audioStatusBadge.textContent = 'Dijeda';
      DOM.audioWaveIndicator.classList.remove('playing');
      return;
    }

    if ('speechSynthesis' in window) {
      if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
        window.speechSynthesis.pause();
        DOM.audioStatusBadge.textContent = 'Narator Dijeda';
        DOM.audioWaveIndicator.classList.remove('playing');
      } else if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
        DOM.audioStatusBadge.textContent = 'Narator Aktif';
        DOM.audioWaveIndicator.classList.add('playing');
      }
    }
  }

  function stopAudioGuide() {
    if (!DOM.artifactAudioEl.paused) {
      DOM.artifactAudioEl.pause();
      DOM.artifactAudioEl.currentTime = 0;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    DOM.audioWaveIndicator.classList.remove('playing');
    DOM.audioStatusBadge.textContent = 'Siap Diputar';
  }

  function toggleMuteAudioGuide() {
    AppState.audioMuted = !AppState.audioMuted;
    DOM.artifactAudioEl.muted = AppState.audioMuted;
    DOM.btnAudioMute.setAttribute('aria-pressed', String(AppState.audioMuted));
    DOM.audioMuteLabel.textContent = AppState.audioMuted ? 'Unmute' : 'Mute';

    // Jika sedang berbicara dengan TTS, restart dengan volume baru
    if ('speechSynthesis' in window && window.speechSynthesis.speaking) {
      if (AppState.audioMuted) {
        window.speechSynthesis.cancel();
        DOM.audioStatusBadge.textContent = 'Dibisukan (Muted)';
        DOM.audioWaveIndicator.classList.remove('playing');
      } else {
        playAudioGuide();
      }
    }
  }

  // ============================================================================
  // MULTI-INPUT: SCROLL ZOOM FOV (DESKTOP/MOBILE) & KUNCI OTOMATIS DI MODE VR
  // ============================================================================
  function setupMultiInputControls() {
    // 1. Scroll Wheel Zoom FOV (Hanya aktif bila TIDAK di Mode VR agar bebas motion sickness)
    window.addEventListener(
      'wheel',
      (e) => {
        if (AppState.isVRMode) return;
        // Abaikan jika user sedang scroll di dalam modal
        if (!DOM.artifactModal.classList.contains('hidden') || !DOM.guideModal.classList.contains('hidden')) {
          return;
        }
        const delta = Math.sign(e.deltaY) * 3.5;
        AppState.fov = Math.min(AppState.maxFov, Math.max(AppState.minFov, AppState.fov + delta));
        DOM.mainCamera.setAttribute('camera', 'fov', AppState.fov);
      },
      { passive: true }
    );

    // 2. Pinch-to-Zoom FOV di Layar Sentuh Mobile (Nonaktif saat Mode VR)
    let initialPinchDist = null;
    let initialFov = AppState.fov;

    window.addEventListener('touchstart', (e) => {
      if (AppState.isVRMode) return;
      if (e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        initialPinchDist = Math.hypot(dx, dy);
        initialFov = AppState.fov;
      }
    }, { passive: true });

    window.addEventListener('touchmove', (e) => {
      if (AppState.isVRMode || e.touches.length !== 2 || !initialPinchDist) return;
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const scale = initialPinchDist / Math.max(dist, 1);
      AppState.fov = Math.min(AppState.maxFov, Math.max(AppState.minFov, Math.round(initialFov * scale)));
      DOM.mainCamera.setAttribute('camera', 'fov', AppState.fov);
    }, { passive: true });

    window.addEventListener('touchend', () => {
      initialPinchDist = null;
    }, { passive: true });

    // 3. Listener Enter / Exit VR Mode (Otomatis reset FOV ke 80 & aktifkan Gaze Reticle)
    DOM.scene.addEventListener('enter-vr', () => {
      AppState.isVRMode = true;
      AppState.fov = AppState.defaultFov;
      DOM.mainCamera.setAttribute('camera', 'fov', AppState.defaultFov);
      DOM.gazeReticle.setAttribute('visible', 'true');
    });

    DOM.scene.addEventListener('exit-vr', () => {
      AppState.isVRMode = false;
      DOM.mainCamera.setAttribute('camera', 'fov', AppState.fov);
    });
  }

  // ============================================================================
  // IZIN GIROSKOP iOS (DeviceOrientationEvent.requestPermission) & AUDIO
  // ============================================================================
  async function requestDevicePermissions() {
    initAudioContext();

    if (
      typeof DeviceOrientationEvent !== 'undefined' &&
      typeof DeviceOrientationEvent.requestPermission === 'function'
    ) {
      try {
        const permissionState = await DeviceOrientationEvent.requestPermission();
        if (permissionState === 'granted') {
          DOM.btnGyroToggle.classList.add('active');
        }
      } catch (err) {
        console.warn('Izin giroskop iOS tidak diberikan atau dilewati:', err);
      }
    }
  }

  // ============================================================================
  // MODE EKSPLORASI: FREE EXPLORATION vs GUIDED TOUR
  // ============================================================================
  function setExplorationMode(mode) {
    AppState.explorationMode = mode;
    const isGuided = mode === 'guided';

    DOM.btnModeFree.classList.toggle('active', !isGuided);
    DOM.btnModeGuided.classList.toggle('active', isGuided);
    DOM.guidedBar.classList.toggle('hidden', !isGuided);
    playUiChime(isGuided ? 600 : 500, 0.1);
  }

  function stepGuidedTour(direction) {
    const order = AppState.guidedOrder;
    if (!order || order.length === 0) return;
    const currentIdx = order.indexOf(AppState.currentNodeId);
    const nextIdx = (currentIdx + direction + order.length) % order.length;
    navigateToNode(order[nextIdx]);
  }

  // ============================================================================
  // INISIALISASI EVENT LISTENER UI
  // ============================================================================
  function bindUiEvents() {
    // Tombol Mulai Tur Virtual (Landing Screen)
    DOM.btnStartTour.addEventListener('click', async () => {
      await requestDevicePermissions();
      playUiChime(580, 0.18);

      DOM.landingOverlay.classList.add('hidden');
      DOM.hudTopbar.classList.remove('hidden');
      DOM.minimapPanel.classList.remove('hidden');
      DOM.artifactDock.classList.remove('hidden');
    });

    // Tombol Panduan Navigasi
    DOM.btnOpenGuideLanding.addEventListener('click', () => {
      DOM.guideModal.classList.remove('hidden');
    });
    DOM.btnOpenGuideHud.addEventListener('click', () => {
      DOM.guideModal.classList.remove('hidden');
    });
    DOM.btnCloseGuide.addEventListener('click', () => {
      DOM.guideModal.classList.add('hidden');
    });
    DOM.btnGotItGuide.addEventListener('click', () => {
      DOM.guideModal.classList.add('hidden');
    });

    // Mode Free vs Guided
    DOM.btnModeFree.addEventListener('click', () => setExplorationMode('free'));
    DOM.btnModeGuided.addEventListener('click', () => setExplorationMode('guided'));
    DOM.btnGuidedPrev.addEventListener('click', () => stepGuidedTour(-1));
    DOM.btnGuidedNext.addEventListener('click', () => stepGuidedTour(1));

    // Tombol Giroskop
    DOM.btnGyroToggle.addEventListener('click', async () => {
      await requestDevicePermissions();
      DOM.btnGyroToggle.classList.toggle('active');
    });

    // Tombol Suara Efek UI
    DOM.btnAudioAmbient.addEventListener('click', () => {
      AppState.soundEnabled = !AppState.soundEnabled;
      DOM.btnAudioAmbient.setAttribute('aria-pressed', String(AppState.soundEnabled));
      DOM.iconSoundOn.classList.toggle('hidden', !AppState.soundEnabled);
      DOM.iconSoundOff.classList.toggle('hidden', AppState.soundEnabled);
      if (AppState.soundEnabled) {
        initAudioContext();
        playUiChime(620, 0.12);
      }
    });

    // Tombol Masuk Mode VR
    DOM.btnEnterVR.addEventListener('click', () => {
      if (DOM.scene && typeof DOM.scene.enterVR === 'function') {
        DOM.scene.enterVR();
      }
    });

    // Panel Setelan & Kalibrasi Rotasi 360 Real-Time
    DOM.btnOpenSettings.addEventListener('click', () => {
      const isHidden = DOM.settingsPanel.classList.toggle('hidden');
      DOM.btnOpenSettings.classList.toggle('active', !isHidden);
      if (!isHidden) {
        syncCalibrationControlsWithNode(AppState.currentNodeId);
      }
    });

    DOM.btnCloseSettings.addEventListener('click', () => {
      DOM.settingsPanel.classList.add('hidden');
      DOM.btnOpenSettings.classList.remove('active');
    });

    DOM.chkEnableCalibration.addEventListener('change', (e) => {
      AppState.calibrationEnabled = e.target.checked;
      DOM.calibrationControls.classList.toggle('disabled-panel', !AppState.calibrationEnabled);
      if (AppState.calibrationEnabled) {
        syncCalibrationControlsWithNode(AppState.currentNodeId);
        playUiChime(640, 0.1);
      }
    });

    const handleRealtimeInput = (axis, value) => {
      if (!AppState.calibrationEnabled) return;
      let val = Number(value) || 0;
      if (axis === 'y') {
        DOM.sliderRotY.value = Math.max(-180, Math.min(180, val));
        DOM.numRotY.value = val;
      } else if (axis === 'x') {
        DOM.sliderRotX.value = Math.max(-45, Math.min(45, val));
        DOM.numRotX.value = val;
      } else if (axis === 'z') {
        DOM.sliderRotZ.value = Math.max(-45, Math.min(45, val));
        DOM.numRotZ.value = val;
      }
      DOM.calibSavedBadge.classList.add('hidden');
      applyRealtimeSkyRotation(DOM.numRotX.value, DOM.numRotY.value, DOM.numRotZ.value);
    };

    DOM.sliderRotY.addEventListener('input', (e) => handleRealtimeInput('y', e.target.value));
    DOM.numRotY.addEventListener('input', (e) => handleRealtimeInput('y', e.target.value));
    DOM.sliderRotX.addEventListener('input', (e) => handleRealtimeInput('x', e.target.value));
    DOM.numRotX.addEventListener('input', (e) => handleRealtimeInput('x', e.target.value));
    DOM.sliderRotZ.addEventListener('input', (e) => handleRealtimeInput('z', e.target.value));
    DOM.numRotZ.addEventListener('input', (e) => handleRealtimeInput('z', e.target.value));

    DOM.btnAlignCameraFront.addEventListener('click', () => {
      if (!AppState.calibrationEnabled) return;
      alignCurrentCameraAsFront();
    });

    DOM.btnSaveCalibration.addEventListener('click', () => {
      if (!AppState.calibrationEnabled) return;
      saveCurrentNodeCalibration();
    });

    DOM.btnResetNodeCalib.addEventListener('click', () => {
      if (!AppState.calibrationEnabled) return;
      resetCurrentNodeCalibration();
    });

    DOM.btnExportNodesJson.addEventListener('click', downloadUpdatedNodesJson);
    DOM.btnCopyNodesJson.addEventListener('click', copyUpdatedNodesJson);

    // Toggle Ciutkan/Perluas Mini-Map
    DOM.btnToggleMinimap.addEventListener('click', () => {
      DOM.minimapPanel.classList.toggle('collapsed');
    });

    // Shortcut Dock Artefak Penting
    document.querySelectorAll('.dock-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const targetNode = chip.dataset.teleportNode;
        const infoId = chip.dataset.openInfo;
        if (targetNode === AppState.currentNodeId) {
          const node = AppState.nodesData[targetNode];
          const marker = (node.infoMarkers || []).find((m) => m.id === infoId);
          if (marker) openArtifactModal(marker);
        } else {
          navigateToNode(targetNode, { openInfoId: infoId });
        }
      });
    });

    // Kontrol Modal Artefak & Audio Guide
    DOM.btnCloseArtifact.addEventListener('click', closeArtifactModal);
    DOM.btnAudioPlay.addEventListener('click', playAudioGuide);
    DOM.btnAudioPause.addEventListener('click', pauseAudioGuide);
    DOM.btnAudioMute.addEventListener('click', toggleMuteAudioGuide);

    // Tutup modal saat klik area luar kartu
    DOM.artifactModal.addEventListener('click', (e) => {
      if (e.target === DOM.artifactModal) closeArtifactModal();
    });
    DOM.guideModal.addEventListener('click', (e) => {
      if (e.target === DOM.guideModal) DOM.guideModal.classList.add('hidden');
    });

    // Navigasi Keyboard (Esc untuk tutup modal, Panah Kiri/Kanan untuk Guided Tour)
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeArtifactModal();
        DOM.guideModal.classList.add('hidden');
      } else if (AppState.explorationMode === 'guided') {
        if (e.key === 'ArrowRight') stepGuidedTour(1);
        if (e.key === 'ArrowLeft') stepGuidedTour(-1);
      }
    });
  }

  // ============================================================================
  // BOOTSTRAP APLIKASI
  // ============================================================================
  async function bootstrap() {
    bindUiEvents();
    setupMultiInputControls();
    await loadGraphData();
    buildInteractiveMinimap();

    const startNodeId = (AppState.meta && AppState.meta.startNode) || '1';
    const startScene = () => {
      navigateToNode(startNodeId, { instant: true });
    };

    if (DOM.scene.hasLoaded) {
      startScene();
    } else {
      DOM.scene.addEventListener('loaded', startScene, { once: true });
    }
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})();
