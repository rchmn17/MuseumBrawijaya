/**
 * Virtual Tour Museum Brawijaya 360°
 * Pure Vanilla JS + A-Frame 1.6.0 + Three.js Memory & Neighbor Preload Manager
 */

(function () {
  'use strict';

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
    galleryIndex: 0,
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
    btnEnterVR: document.getElementById('btn-enter-vr'),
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
    artifactModalTagRow: document.getElementById('artifact-modal-tags'),
    artifactGallery: document.getElementById('artifact-gallery'),
    galleryMain: document.getElementById('gallery-main'),
    galleryThumbs: document.getElementById('gallery-thumbs'),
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
  // RENDER HOTSPOT NAVIGASI (REBAH DI LANTAI) & MARKER INFO (renderer bersama)
  // ============================================================================
  function renderSpatialHotspots(node) {
    HotspotRenderer.renderNode(node, {
      navContainer: DOM.hotspotsContainer,
      infoContainer: DOM.infoMarkersContainer,
      cameraHeight: AppState.meta && AppState.meta.cameraHeight,
      onNavClick: (hs) => navigateToNode(hs.target),
      onInfoClick: (marker) => openArtifactModal(marker),
      onHover: (kind) => playUiChime(kind === 'info' ? 740 : 640, 0.07)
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

    // Field opsional: sembunyikan bila kosong
    DOM.artifactModalLocation.textContent = marker.location || '';
    DOM.artifactModalLocation.classList.toggle('hidden', !marker.location);
    DOM.artifactModalYear.textContent = marker.year || '';
    DOM.artifactModalYear.classList.toggle('hidden', !marker.year);
    DOM.artifactModalTagRow.classList.toggle('hidden', !marker.location && !marker.year);
    DOM.artifactModalTitle.textContent = marker.title || '';
    DOM.artifactModalSubtitle.textContent = marker.subtitle || '';
    DOM.artifactModalSubtitle.classList.toggle('hidden', !marker.subtitle);
    DOM.artifactModalDesc.textContent = marker.description || '';
    renderArtifactGallery(marker.images);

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

  function renderArtifactGallery(images) {
    const list = Array.isArray(images) ? images.filter(Boolean) : [];
    DOM.artifactGallery.classList.toggle('hidden', list.length === 0);
    DOM.galleryMain.removeAttribute('src');
    DOM.galleryThumbs.innerHTML = '';
    if (list.length === 0) return;

    const show = (idx) => {
      DOM.galleryMain.src = list[idx];
      Array.from(DOM.galleryThumbs.children).forEach((t, i) => t.classList.toggle('active', i === idx));
    };

    list.forEach((src, idx) => {
      const thumb = document.createElement('img');
      thumb.src = src;
      thumb.alt = `Gambar ${idx + 1}`;
      thumb.loading = 'lazy';
      thumb.className = 'gallery-thumb';
      thumb.addEventListener('click', () => show(idx));
      DOM.galleryThumbs.appendChild(thumb);
    });
    DOM.galleryThumbs.classList.toggle('hidden', list.length < 2);
    show(0);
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
