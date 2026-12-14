/**
 * Renderer hotspot bersama (dipakai halaman pengunjung & admin).
 *
 * - Penunjuk arah (ui_penunjuk.png): selalu rebah di lantai virtual.
 *   Data: { target, yaw, distance, arrowRotation, scale }
 * - Info (ui_informasi.png): tegak menghadap kamera.
 *   Data: { yaw, pitch, distance, scale, ... }
 *
 * Konvensi koordinat A-Frame: yaw 0 = -Z (depan), yaw 90 = +X (kanan).
 */
(function (global) {
  'use strict';

  const EYE_HEIGHT = 1.6; // posisi kamera pada a-camera (0 1.6 0)
  const DEFAULTS = {
    cameraHeight: 1.5, // tinggi mata di atas lantai (m)
    arrowDistance: 2.6,
    arrowScale: 1,
    infoDistance: 4.1,
    infoPitch: 2,
    infoScale: 1,
    idleOpacity: 0.5,
    hoverOpacity: 1
  };

  const num = (v, fallback) => (Number.isFinite(Number(v)) && v !== '' && v !== null && v !== undefined ? Number(v) : fallback);
  const rad = (d) => (d * Math.PI) / 180;
  const deg = (r) => (r * 180) / Math.PI;

  function floorY(cameraHeight) {
    return EYE_HEIGHT - num(cameraHeight, DEFAULTS.cameraHeight);
  }

  /** Posisi penunjuk di lantai dari yaw + jarak horizontal. */
  function floorPosition(yawDeg, distance, cameraHeight) {
    const y = rad(yawDeg);
    return { x: distance * Math.sin(y), y: floorY(cameraHeight), z: -distance * Math.cos(y) };
  }

  /** Posisi info pada bola dari yaw/pitch/jarak (relatif terhadap mata). */
  function spherePosition(yawDeg, pitchDeg, distance) {
    const y = rad(yawDeg);
    const p = rad(pitchDeg);
    return {
      x: distance * Math.cos(p) * Math.sin(y),
      y: EYE_HEIGHT + distance * Math.sin(p),
      z: -distance * Math.cos(p) * Math.cos(y)
    };
  }

  /** Rotasi (derajat) agar bidang menghadap kamera di (0, EYE_HEIGHT, 0). Dihitung sekali. */
  function facingCameraRotation(pos) {
    const dx = -pos.x;
    const dz = -pos.z;
    const dy = EYE_HEIGHT - pos.y;
    const horiz = Math.hypot(dx, dz);
    const yRot = deg(Math.atan2(dx, dz));
    const xRot = -deg(Math.atan2(dy, horiz));
    return { x: xRot, y: yRot, z: 0 };
  }

  /** Konversi titik dunia -> {yaw, pitch, distance} relatif terhadap mata. */
  function worldToSpherical(point) {
    const dx = point.x;
    const dy = point.y - EYE_HEIGHT;
    const dz = point.z;
    const horiz = Math.hypot(dx, dz);
    return {
      yaw: (deg(Math.atan2(dx, -dz)) + 360) % 360,
      pitch: deg(Math.atan2(dy, horiz)),
      distance: Math.hypot(dx, dy, dz),
      horizontal: horiz
    };
  }

  function el(tag, attrs) {
    const e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach((k) => e.setAttribute(k, attrs[k]));
    return e;
  }

  /**
   * Buat entity penunjuk arah.
   * opts: { cameraHeight, onClick, onHover, selected }
   */
  function createNavHotspot(hs, opts) {
    opts = opts || {};
    const yaw = num(hs.yaw, 0);
    const distance = num(hs.distance, DEFAULTS.arrowDistance);
    const scale = num(hs.scale, DEFAULTS.arrowScale);
    const arrowRot = num(hs.arrowRotation, 0);
    const pos = floorPosition(yaw, distance, opts.cameraHeight);
    const heading = yaw + arrowRot; // arah ikon "atas" di lantai (searah jarum jam dari atas)

    const wrapper = el('a-entity', {
      position: `${pos.x.toFixed(3)} ${pos.y.toFixed(3)} ${pos.z.toFixed(3)}`,
      rotation: `-90 ${(-heading).toFixed(2)} 0`,
      scale: `${scale} ${scale} ${scale}`
    });
    wrapper.classList.add('hotspot-nav');

    // Ikon rebah di lantai
    const icon = el('a-plane', {
      width: '1',
      height: '1',
      material: `src: #ui-penunjuk-img; transparent: true; alphaTest: 0.01; shader: flat; side: double; opacity: ${DEFAULTS.idleOpacity}`
    });
    icon.setAttribute(
      'animation__pulse',
      'property: scale; dir: alternate; dur: 1100; easing: easeInOutSine; loop: true; to: 1.06 1.06 1.06'
    );

    // Hitbox tak terlihat yang lebih besar (klik/gaze VR)
    const hit = el('a-plane', {
      width: '1.5',
      height: '1.5',
      position: '0 0 0.01',
      material: 'transparent: true; opacity: 0; shader: flat; side: double'
    });
    hit.classList.add('clickable');

    hit.addEventListener('mouseenter', () => {
      icon.setAttribute('material', 'opacity', DEFAULTS.hoverOpacity);
      if (opts.onHover) opts.onHover('nav');
    });
    hit.addEventListener('mouseleave', () => {
      icon.setAttribute('material', 'opacity', opts.selected ? DEFAULTS.hoverOpacity : DEFAULTS.idleOpacity);
    });
    hit.addEventListener('click', () => {
      if (opts.onClick) opts.onClick(hs);
    });

    wrapper.appendChild(icon);
    wrapper.appendChild(hit);

    if (opts.selected) {
      icon.setAttribute('material', 'opacity', DEFAULTS.hoverOpacity);
      wrapper.appendChild(selectionRing(0.62));
    }
    return wrapper;
  }

  /**
   * Buat entity info (tegak menghadap kamera).
   * opts: { onClick, onHover, selected }
   */
  function createInfoMarker(marker, opts) {
    opts = opts || {};
    const yaw = num(marker.yaw, 0);
    const pitch = num(marker.pitch, DEFAULTS.infoPitch);
    const distance = num(marker.distance, DEFAULTS.infoDistance);
    const scale = num(marker.scale, DEFAULTS.infoScale);
    const pos = spherePosition(yaw, pitch, distance);
    const rot = facingCameraRotation(pos);

    const wrapper = el('a-entity', {
      position: `${pos.x.toFixed(3)} ${pos.y.toFixed(3)} ${pos.z.toFixed(3)}`,
      rotation: `${rot.x.toFixed(2)} ${rot.y.toFixed(2)} 0`,
      scale: `${scale} ${scale} ${scale}`
    });
    wrapper.classList.add('hotspot-info');

    const icon = el('a-plane', {
      width: '0.86',
      height: '0.86',
      material: `src: #ui-informasi-img; transparent: true; alphaTest: 0.05; shader: flat; side: double; opacity: ${DEFAULTS.idleOpacity}`
    });
    icon.classList.add('clickable');
    icon.setAttribute(
      'animation__float',
      'property: position; dir: alternate; dur: 1400; easing: easeInOutSine; loop: true; from: 0 -0.05 0; to: 0 0.07 0'
    );

    icon.addEventListener('mouseenter', () => {
      icon.setAttribute('scale', '1.12 1.12 1.12');
      icon.setAttribute('material', 'opacity', DEFAULTS.hoverOpacity);
      if (opts.onHover) opts.onHover('info');
    });
    icon.addEventListener('mouseleave', () => {
      icon.setAttribute('scale', '1 1 1');
      icon.setAttribute('material', 'opacity', opts.selected ? DEFAULTS.hoverOpacity : DEFAULTS.idleOpacity);
    });
    icon.addEventListener('click', () => {
      if (opts.onClick) opts.onClick(marker);
    });

    wrapper.appendChild(icon);

    if (opts.selected) {
      icon.setAttribute('material', 'opacity', DEFAULTS.hoverOpacity);
      wrapper.appendChild(selectionRing(0.56));
    }
    return wrapper;
  }

  function selectionRing(radius) {
    return el('a-ring', {
      'radius-inner': String(radius),
      'radius-outer': String(radius + 0.04),
      'segments-theta': '48',
      position: '0 0 0.02',
      material: 'color: #FFFFFF; shader: flat; side: double; transparent: true; opacity: 0.95'
    });
  }

  function clear(container) {
    while (container && container.firstChild) container.removeChild(container.firstChild);
  }

  /**
   * Render seluruh hotspot & info marker sebuah node.
   * opts: { navContainer, infoContainer, cameraHeight, onNavClick, onInfoClick, onHover,
   *         selected: { type: 'nav'|'info', index } }
   */
  function renderNode(node, opts) {
    clear(opts.navContainer);
    clear(opts.infoContainer);
    if (!node) return;

    const sel = opts.selected || {};

    const hotspots = Array.isArray(node.hotspots) && node.hotspots.length > 0
      ? node.hotspots
      : (node.neighbors || []).map((id, idx, arr) => ({
          target: id,
          yaw: Math.round((360 / Math.max(arr.length, 1)) * idx)
        }));

    hotspots.forEach((hs, index) => {
      opts.navContainer.appendChild(
        createNavHotspot(hs, {
          cameraHeight: opts.cameraHeight,
          selected: sel.type === 'nav' && sel.index === index,
          onClick: (h) => opts.onNavClick && opts.onNavClick(h, index),
          onHover: opts.onHover
        })
      );
    });

    (node.infoMarkers || []).forEach((marker, index) => {
      opts.infoContainer.appendChild(
        createInfoMarker(marker, {
          selected: sel.type === 'info' && sel.index === index,
          onClick: (m) => opts.onInfoClick && opts.onInfoClick(m, index),
          onHover: opts.onHover
        })
      );
    });
  }

  global.HotspotRenderer = {
    EYE_HEIGHT,
    DEFAULTS,
    floorY,
    floorPosition,
    spherePosition,
    facingCameraRotation,
    worldToSpherical,
    createNavHotspot,
    createInfoMarker,
    renderNode
  };
})(window);
