/* ============================================
   How AI works under the hood — App
   3D brain (Three.js) + interactive demos
   ============================================ */
(() => {
  'use strict';

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ------------------------------------------
     1. THREE.JS BRAIN
     ------------------------------------------ */
  function initBrain() {
    const canvas = document.getElementById('brainCanvas');
    if (!canvas || typeof THREE === 'undefined') return;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 1);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x000000, 0.035);

    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    camera.position.set(0, 0.1, 7.2);

    const group = new THREE.Group();
    scene.add(group);

    // --- ANATOMICAL BLUE BRAIN (folded cortex + luminous point field) ---
    function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
    function damp(rate, dt) { return 1 - Math.exp(-rate * dt); }
    function smoothstep(a, b, x) {
      const v = x === undefined ? a : (x - a) / (b - a);
      const t = clamp(v, 0, 1);
      return t * t * (3 - 2 * t);
    }

    function hash3(ix, iy, iz) {
      const n = Math.sin(ix * 127.1 + iy * 311.7 + iz * 74.7) * 43758.5453123;
      return n - Math.floor(n);
    }
    function noise3(x, y, z) {
      const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
      const fx = x - ix, fy = y - iy, fz = z - iz;
      const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), uz = fz * fz * (3 - 2 * fz);
      const c000 = hash3(ix, iy, iz),     c100 = hash3(ix + 1, iy, iz);
      const c010 = hash3(ix, iy + 1, iz), c110 = hash3(ix + 1, iy + 1, iz);
      const c001 = hash3(ix, iy, iz + 1), c101 = hash3(ix + 1, iy, iz + 1);
      const c011 = hash3(ix, iy + 1, iz + 1), c111 = hash3(ix + 1, iy + 1, iz + 1);
      const x00 = c000 + (c100 - c000) * ux, x10 = c010 + (c110 - c010) * ux;
      const x01 = c001 + (c101 - c001) * ux, x11 = c011 + (c111 - c011) * ux;
      const y0 = x00 + (x10 - x00) * uy, y1 = x01 + (x11 - x01) * uy;
      return y0 + (y1 - y0) * uz;
    }
    function fbm3(x, y, z) {
      return noise3(x, y, z) * 0.55
           + noise3(x * 2.03 + 7.1, y * 2.03 + 3.7, z * 2.03 + 5.3) * 0.29
           + noise3(x * 4.11 + 13.4, y * 4.11 + 9.2, z * 4.11 + 2.8) * 0.16;
    }

    function brainPoint(u, v) {
      const cu = Math.cos(u), su = Math.sin(u);
      const cv = Math.cos(v), sv = Math.sin(v);

      let x = 1.44 * cv * cu;
      let y = 0.80 * cv * su;
      let z = 0.84 * sv;

      const frontal = smoothstep(0.0, 1.0, x);
      y *= 1 + frontal * 0.10;
      z *= 1 + frontal * 0.05;
      x *= 1 + frontal * 0.03;

      const parietal = Math.exp(-Math.pow((x - 0.05) / 0.45, 2)) * Math.max(0, z);
      z += parietal * 0.12;

      const occipital = smoothstep(0.1, 1.0, -x);
      y *= 1 - occipital * 0.10;
      z *= 1 - occipital * 0.04;
      x *= 1 - occipital * 0.03;

      const temporal = Math.exp(-Math.pow((x + 0.05) / 0.42, 2))
                     * Math.exp(-Math.pow((Math.abs(y) - 0.62) / 0.22, 2))
                     * Math.exp(-Math.pow((z + 0.18) / 0.30, 2));
      y += Math.sign(y || 1) * temporal * 0.22;
      z -= temporal * 0.10;
      x += temporal * 0.02;

      const cereb = Math.exp(-Math.pow((x + 0.72) / 0.28, 2))
                  * Math.exp(-Math.pow((Math.abs(y) - 0.35) / 0.35, 2))
                  * Math.exp(-Math.pow((z + 0.42) / 0.20, 2));
      x -= cereb * 0.10;
      y += Math.sign(y || 1) * cereb * 0.08;
      z -= cereb * 0.06;

      const stem = Math.exp(-Math.pow((x + 0.55) / 0.35, 2)) * Math.exp(-Math.pow(y / 0.25, 2)) * Math.max(0, -z - 0.15);
      y *= 1 - stem * 0.35;
      x -= stem * 0.05;
      z -= stem * 0.08;

      // Longitudinal fissure between hemispheres
      const fissure = Math.exp(-Math.pow(y / 0.14, 2)) * Math.max(0, z + 0.05) * (0.18 + 0.10 * Math.max(0, x));
      z -= fissure;
      y += Math.sign(y || 1) * fissure * 0.28;
      if (z < -0.25) z *= 0.88;

      return new THREE.Vector3(x, y, z);
    }

    // Cortical fold field: domain-warped winding sulci with bright rounded gyri
    function sulcusAt(p) {
      const x = p.x * 5.2 + 2.3, y = p.y * 5.2 + 5.1, z = p.z * 5.2 + 1.7;
      const wx = (fbm3(x * 0.55, y * 0.55, z * 0.55) - 0.5) * 2.1;
      const wy = (fbm3(x * 0.55 + 9.2, y * 0.55 + 3.4, z * 0.55 + 7.1) - 0.5) * 2.1;
      const wz = (fbm3(x * 0.55 + 4.7, y * 0.55 + 8.8, z * 0.55 + 2.2) - 0.5) * 2.1;
      const qx = x + wx, qy = y + wy, qz = z + wz;
      const n1 = fbm3(qx, qy, qz);
      const n2 = fbm3(qx * 1.85 + 6.3, qy * 1.85 + 1.9, qz * 1.85 + 4.4);
      const r1 = Math.pow(Math.max(0, 1 - Math.abs(n1 - 0.5) * 5.8), 1.8);
      const r2 = Math.pow(Math.max(0, 1 - Math.abs(n2 - 0.5) * 6.2), 2.0);
      return clamp(r1 * 0.78 + r2 * 0.30, 0, 1);
    }
    function cortexPoint(p) {
      const sulcus = sulcusAt(p);
      const out = p.clone().multiplyScalar(1 - sulcus * 0.065);
      return { p: out, crest: clamp(1 - sulcus, 0, 1) };
    }

    // --- Deformed cortical surface mesh ---
    const cortexGeo = new THREE.IcosahedronGeometry(1, 5);
    const cPos = cortexGeo.getAttribute('position');
    const cFold = new Float32Array(cPos.count);
    for (let i = 0; i < cPos.count; i++) {
      const u = Math.atan2(cPos.getY(i), cPos.getX(i));
      const lat = Math.asin(clamp(cPos.getZ(i), -1, 1));
      const { p, crest } = cortexPoint(brainPoint(u, lat));
      cPos.setXYZ(i, p.x, p.y, p.z);
      cFold[i] = crest;
    }
    cPos.needsUpdate = true;
    cortexGeo.setAttribute('aFold', new THREE.BufferAttribute(cFold, 1));
    cortexGeo.computeVertexNormals();

    const cortexMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uOpacity: { value: 1 } },
      vertexShader: `
        attribute float aFold;
        varying float vFold;
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          vFold = aFold;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        varying float vFold;
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          float ndv = max(dot(normalize(vNormal), normalize(vView)), 0.0);
          float fres = pow(1.0 - ndv, 2.6);
          float crest = smoothstep(0.08, 0.62, vFold);
          vec3 grooveCol = vec3(0.010, 0.050, 0.11);
          vec3 midCol    = vec3(0.040, 0.28, 0.46);
          vec3 crestCol  = vec3(0.20, 0.63, 0.80);
          vec3 rimCol    = vec3(0.42, 0.80, 0.92);
          vec3 col = mix(grooveCol, midCol, crest);
          col = mix(col, crestCol, pow(crest, 2.2) * 0.78);
          col += rimCol * fres * (0.20 + crest * 0.32);
          float pulse = 0.95 + 0.05 * sin(uTime * 1.5 + vFold * 7.0);
          col *= pulse;
          gl_FragColor = vec4(col, uOpacity);
        }
      `,
      transparent: true,
      depthWrite: true,
      side: THREE.FrontSide
    });
    const cortexMesh = new THREE.Mesh(cortexGeo, cortexMat);
    group.add(cortexMesh);

    // --- Fine luminous point field on the cortical surface ---
    const surfCount = 16000;
    const surfPos = new Float32Array(surfCount * 3);
    const surfCols = new Float32Array(surfCount * 3);
    const deepBlue = new THREE.Color('#106497');
    const brightCyan = new THREE.Color('#79c5e0');
    const hotWhite = new THREE.Color('#d6f8ff');
    function makeSprite() {
      const s = 64;
      const c = document.createElement('canvas');
      c.width = c.height = s;
      const g = c.getContext('2d');
      const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      grd.addColorStop(0, 'rgba(255,255,255,1)');
      grd.addColorStop(0.35, 'rgba(255,255,255,0.55)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd;
      g.fillRect(0, 0, s, s);
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    }
    const sprite = makeSprite();
    for (let i = 0; i < surfCount; i++) {
      const u = Math.random() * Math.PI * 2;
      const v = (Math.random() - 0.5) * Math.PI;
      if (Math.random() > Math.cos(v)) { i--; continue; }
      const { p, crest } = cortexPoint(brainPoint(u, v));
      p.multiplyScalar(1.006);
      surfPos[i * 3] = p.x; surfPos[i * 3 + 1] = p.y; surfPos[i * 3 + 2] = p.z;
      const col = deepBlue.clone().lerp(brightCyan, Math.pow(crest, 1.4) * 0.9 + Math.random() * 0.12);
      if (Math.random() > 0.965) col.lerp(hotWhite, 0.75);
      surfCols[i * 3] = col.r; surfCols[i * 3 + 1] = col.g; surfCols[i * 3 + 2] = col.b;
    }
    const surfGeo = new THREE.BufferGeometry();
    surfGeo.setAttribute('position', new THREE.BufferAttribute(surfPos, 3));
    surfGeo.setAttribute('color', new THREE.BufferAttribute(surfCols, 3));
    const cortexPointsMat = new THREE.PointsMaterial({
      size: 0.022,
      map: sprite,
      vertexColors: true,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true
    });
    const cortexPoints = new THREE.Points(surfGeo, cortexPointsMat);
    group.add(cortexPoints);

    // --- Faint structural wireframe ---
    const wireGeo = new THREE.IcosahedronGeometry(1, 3);
    const wPos = wireGeo.getAttribute('position');
    for (let i = 0; i < wPos.count; i++) {
      const u = Math.atan2(wPos.getY(i), wPos.getX(i));
      const lat = Math.asin(clamp(wPos.getZ(i), -1, 1));
      const { p } = cortexPoint(brainPoint(u, lat));
      wPos.setXYZ(i, p.x * 1.008, p.y * 1.008, p.z * 1.008);
    }
    wPos.needsUpdate = true;
    const cortexWireMat = new THREE.LineBasicMaterial({
      color: 0x5fd4ff,
      transparent: true,
      opacity: 0.075,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const cortexWire = new THREE.LineSegments(new THREE.WireframeGeometry(wireGeo), cortexWireMat);
    group.add(cortexWire);

    // --- Soft blue halo around the silhouette ---
    const haloGeo = new THREE.SphereGeometry(1.26, 40, 32);
    const haloMat = new THREE.ShaderMaterial({
      uniforms: { uOpacity: { value: 1 } },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          float f = pow(1.0 - max(dot(normalize(vNormal), normalize(vView)), 0.0), 3.4);
          gl_FragColor = vec4(vec3(0.08, 0.45, 0.72), f * 0.32 * uOpacity);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.BackSide
    });
    const halo = new THREE.Mesh(haloGeo, haloMat);
    group.add(halo);

    // --- Outer ambient particles ---
    const auraCount = 260;
    const auraPos = [];
    for (let i = 0; i < auraCount; i++) {
      const u = Math.random() * Math.PI * 2;
      const v = (Math.random() - 0.5) * Math.PI;
      auraPos.push(...brainPoint(u, v).multiplyScalar(1.10 + Math.random() * 0.28).toArray());
    }
    const auraGeo = new THREE.BufferGeometry();
    auraGeo.setAttribute('position', new THREE.Float32BufferAttribute(auraPos, 3));
    const auraMat = new THREE.PointsMaterial({
      size: 0.026,
      map: sprite,
      color: 0x67dcff,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const aura = new THREE.Points(auraGeo, auraMat);
    group.add(aura);

    // --- Quiet scanning rings (Ultron feel) ---
    const ringGroup = new THREE.Group();
    group.add(ringGroup);
    function makeRing(radius, rotX, rotY, opacity) {
      const segs = 128;
      const ringPts = [];
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        ringPts.push(new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius, 0));
      }
      const g = new THREE.BufferGeometry().setFromPoints(ringPts);
      const m = new THREE.LineBasicMaterial({ color: 0x63dbff, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
      const line = new THREE.Line(g, m);
      line.rotation.x = rotX; line.rotation.y = rotY;
      return line;
    }
    const ring1 = makeRing(1.55, Math.PI / 2, 0, 0.08);
    const ring2 = makeRing(1.7, Math.PI / 2.4, 0.5, 0.045);
    const ring3 = makeRing(1.45, Math.PI / 1.8, -0.4, 0.04);
    ringGroup.add(ring1, ring2, ring3);

    // --- Firing signals travelling over the cortex ---
    const rings = 40, perRing = 30;
    const pts = [];
    for (let r = 0; r < rings; r++) {
      const v = ((r + 0.5) / rings - 0.5) * Math.PI;
      for (let k = 0; k < perRing; k++) {
        const u = (k / perRing) * Math.PI * 2 + r * 0.21;
        pts.push(cortexPoint(brainPoint(u, v)).p.multiplyScalar(1.012));
      }
    }
    const signalCount = 140;
    const signalPos = new Float32Array(signalCount * 3);
    const signalBase = [];
    for (let i = 0; i < signalCount; i++) {
      const idx = Math.floor(Math.random() * pts.length);
      signalBase.push({ idx, phase: Math.random() * Math.PI * 2, speed: 0.5 + Math.random() * 1.1 });
      const p = pts[idx];
      signalPos[i * 3] = p.x; signalPos[i * 3 + 1] = p.y; signalPos[i * 3 + 2] = p.z;
    }
    const signalGeo = new THREE.BufferGeometry();
    signalGeo.setAttribute('position', new THREE.BufferAttribute(signalPos, 3));
    const signalMat = new THREE.PointsMaterial({
      size: 0.075,
      map: sprite,
      color: 0xe0fcff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const signals = new THREE.Points(signalGeo, signalMat);
    group.add(signals);

    // --- Positioning: heading at top, brain centered below it ---
    let baseZ = 7.4;
    let targetRY = 0, targetRX = 0;
    function layout() {
      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, w > 1400 ? 1.5 : 2));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();

      if (w > 980) {
        group.position.y = -0.26;
        group.scale.setScalar(2.25);
        baseZ = 7.2;
      } else if (w > 700) {
        group.position.y = -0.22;
        group.scale.setScalar(1.95);
        baseZ = 7.4;
      } else {
        group.position.y = -0.14;
        group.scale.setScalar(1.58);
        baseZ = 7.8;
      }
    }
    layout();
    window.addEventListener('resize', layout);

    // --- Subtle outside parallax ---
    let mouseX = 0, mouseY = 0;
    window.addEventListener('pointermove', (e) => {
      mouseX = (e.clientX / window.innerWidth) * 2 - 1;
      mouseY = (e.clientY / window.innerHeight) * 2 - 1;
    }, { passive: true });

    // --- Inner neural volume (first-person travel space) ---
    const innerGroup = new THREE.Group();
    innerGroup.visible = false;
    scene.add(innerGroup);

    const innerCount = 960;
    const innerPts = [];
    const innerPos = [];
    const innerCols = [];
    const innerBlue = new THREE.Color('#1a9fe0');
    const innerCyan = new THREE.Color('#9beeff');
    for (let i = 0; i < innerCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const rad = 0.16 + Math.cbrt(Math.random()) * 2.15;
      const p = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta) * rad * 1.3,
        Math.sin(phi) * Math.sin(theta) * rad * 1.0,
        Math.cos(phi) * rad * 3.0 - 1.3
      );
      innerPts.push(p);
      innerPos.push(p.x, p.y, p.z);
      const c = innerBlue.clone().lerp(innerCyan, Math.random() * 0.8 + 0.15);
      innerCols.push(c.r, c.g, c.b);
    }
    const innerGeo = new THREE.BufferGeometry();
    innerGeo.setAttribute('position', new THREE.Float32BufferAttribute(innerPos, 3));
    innerGeo.setAttribute('color', new THREE.Float32BufferAttribute(innerCols, 3));
    const innerMat = new THREE.PointsMaterial({
      size: 0.068,
      map: sprite,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true
    });
    innerGroup.add(new THREE.Points(innerGeo, innerMat));

    // synapse connections
    const innerLinePos = [];
    const innerPairs = [];
    for (let i = 0; i < innerPts.length; i++) {
      let links = 0;
      for (let j = i + 1; j < innerPts.length && links < 4; j++) {
        const d = innerPts[i].distanceTo(innerPts[j]);
        if (d < 0.62) {
          innerLinePos.push(innerPts[i].x, innerPts[i].y, innerPts[i].z, innerPts[j].x, innerPts[j].y, innerPts[j].z);
          innerPairs.push({ a: innerPts[i], b: innerPts[j] });
          links++;
        }
      }
    }
    const innerLineGeo = new THREE.BufferGeometry();
    innerLineGeo.setAttribute('position', new THREE.Float32BufferAttribute(innerLinePos, 3));
    const innerLineMat = new THREE.LineBasicMaterial({
      color: 0x4fc8ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    innerGroup.add(new THREE.LineSegments(innerLineGeo, innerLineMat));

    // firing signals along synapses (allocation-free per frame)
    const fireCount = 280;
    const firePos = new Float32Array(fireCount * 3);
    const fireState = [];
    function resetFire(i, randomT) {
      const pair = innerPairs[Math.floor(Math.random() * innerPairs.length)] || { a: innerPts[0], b: innerPts[1] || innerPts[0] };
      const t = randomT ? Math.random() : 0;
      fireState[i] = { a: pair.a, b: pair.b, t, speed: 0.22 + Math.random() * 0.55 };
      firePos[i * 3] = pair.a.x + (pair.b.x - pair.a.x) * t;
      firePos[i * 3 + 1] = pair.a.y + (pair.b.y - pair.a.y) * t;
      firePos[i * 3 + 2] = pair.a.z + (pair.b.z - pair.a.z) * t;
    }
    for (let i = 0; i < fireCount; i++) resetFire(i, true);
    const fireGeo = new THREE.BufferGeometry();
    fireGeo.setAttribute('position', new THREE.BufferAttribute(firePos, 3));
    const fireMat = new THREE.PointsMaterial({
      size: 0.115,
      map: sprite,
      color: 0xdfffff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true
    });
    innerGroup.add(new THREE.Points(fireGeo, fireMat));

    // ambient sparks
    const sparkCount = 200;
    const sparkPos = new Float32Array(sparkCount * 3);
    const sparkState = [];
    function resetSpark(i, randomLife) {
      const p = innerPts[Math.floor(Math.random() * innerPts.length)] || innerPts[0];
      sparkState[i] = { x: p.x, y: p.y, z: p.z, life: randomLife ? Math.random() : 1, speed: 0.25 + Math.random() * 0.6 };
      sparkPos[i * 3] = p.x; sparkPos[i * 3 + 1] = p.y; sparkPos[i * 3 + 2] = p.z;
    }
    for (let i = 0; i < sparkCount; i++) resetSpark(i, true);
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
    const sparkMat = new THREE.PointsMaterial({
      size: 0.08, map: sprite, color: 0x7fe9ff, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true
    });
    innerGroup.add(new THREE.Points(sparkGeo, sparkMat));

    // --- Zoom + inertia-based first-person controls ---
    let zoomed = false;
    let zoomProgress = 0;
    let lookYaw = 0, lookPitch = 0, targetYaw = 0, targetPitch = 0;
    let dragging = false, strafeDrag = false, activePointer = null;
    let lastX = 0, lastY = 0, downX = 0, downY = 0, lastToggle = -1000;
    const keys = new Set();
    const outsidePos = new THREE.Vector3(0, 0.1, baseZ);
    const insidePos = new THREE.Vector3(0, 0, 1.4);
    const targetInsidePos = insidePos.clone();
    const travelVel = new THREE.Vector3();
    const forward = new THREE.Vector3();
    const right = new THREE.Vector3();
    const desired = new THREE.Vector3();
    let lastFov = 45;
    camera.rotation.order = 'YXZ';

    const heroEl = document.getElementById('hero');
    const heroOverlay = heroEl ? heroEl.querySelector('.hero-overlay') : null;
    if (heroOverlay) heroOverlay.style.transition = 'opacity 0.5s cubic-bezier(0.22, 1, 0.36, 1)';

    const immersive = document.createElement('div');
    immersive.className = 'brain-immersive';
    heroEl.appendChild(immersive);

    function enterBrain() {
      const now = performance.now();
      if (now - lastToggle < 350) return;
      lastToggle = now;
      zoomed = true;
      targetYaw = 0; targetPitch = 0;
      targetInsidePos.set(0, 0, 1.4);
      insidePos.set(0, 0, 1.4);
      travelVel.set(0, 0, 0);
      keys.clear();
      heroEl.classList.add('is-inside');
      immersive.classList.add('active');
      if (heroOverlay) heroOverlay.style.opacity = '0';
    }
    function exitBrain() {
      const now = performance.now();
      if (now - lastToggle < 350) return;
      lastToggle = now;
      zoomed = false;
      dragging = false;
      activePointer = null;
      travelVel.set(0, 0, 0);
      keys.clear();
      targetYaw = 0; targetPitch = 0;
      heroEl.classList.remove('is-inside', 'is-dragging');
      immersive.classList.remove('active');
      if (heroOverlay) heroOverlay.style.opacity = '1';
    }

    function forwardFrom(yaw, pitch, out) {
      return out.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    }

    // drag to look around freely; right/shift-drag to pan; wheel / WASD / arrows to travel
    heroEl.addEventListener('pointerdown', (e) => {
      if (dragging && activePointer !== e.pointerId) return;
      if (e.target.closest('a, button, input, textarea, select')) return;
      dragging = true;
      activePointer = e.pointerId;
      lastX = downX = e.clientX;
      lastY = downY = e.clientY;
      strafeDrag = e.button === 2 || e.shiftKey;
      heroEl.classList.add('is-dragging');
      try { heroEl.setPointerCapture(e.pointerId); } catch (_) {}
    });
    heroEl.addEventListener('pointermove', (e) => {
      if (!dragging || !zoomed || e.pointerId !== activePointer) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
      if (strafeDrag) {
        right.set(Math.cos(lookYaw), 0, -Math.sin(lookYaw));
        targetInsidePos.addScaledVector(right, -dx * 0.007);
        targetInsidePos.y += dy * 0.007;
      } else {
        targetYaw -= dx * 0.0038;
        targetPitch = clamp(targetPitch - dy * 0.0038, -1.25, 1.25);
      }
    });
    heroEl.addEventListener('pointerup', (e) => {
      if (!dragging || e.pointerId !== activePointer) return;
      dragging = false;
      activePointer = null;
      heroEl.classList.remove('is-dragging');
      try { heroEl.releasePointerCapture(e.pointerId); } catch (_) {}
      if (Math.hypot(e.clientX - downX, e.clientY - downY) < 8) {
        if (zoomed) exitBrain(); else enterBrain();
      }
    });
    heroEl.addEventListener('pointercancel', () => {
      dragging = false;
      activePointer = null;
      heroEl.classList.remove('is-dragging');
    });
    heroEl.addEventListener('contextmenu', (e) => { if (zoomed) e.preventDefault(); });
    heroEl.addEventListener('wheel', (e) => {
      if (!zoomed) return;
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      const delta = clamp(-e.deltaY * unit * 0.0022, -0.85, 0.85);
      forwardFrom(targetYaw, targetPitch, forward);
      targetInsidePos.addScaledVector(forward, delta);
    }, { passive: false });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && zoomed) { exitBrain(); return; }
      const k = e.key.toLowerCase();
      if (zoomed && ['w','a','s','d','q','e','arrowup','arrowdown','arrowleft','arrowright','shift'].includes(k)) {
        keys.add(k);
        if (e.key.startsWith('Arrow')) e.preventDefault();
      }
    });
    window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => { keys.clear(); dragging = false; activePointer = null; heroEl.classList.remove('is-dragging'); });

    // --- Animate ---
    let t0 = performance.now();
    let lastNow = t0;
    let running = true;
    const hero = document.getElementById('hero');
    if ('IntersectionObserver' in window && hero) {
      const io = new IntersectionObserver((entries) => { running = entries[0].isIntersecting; }, { threshold: 0.05 });
      io.observe(hero);
    }
    document.addEventListener('visibilitychange', () => { lastNow = performance.now(); });

    function frame(now) {
      requestAnimationFrame(frame);
      const dt = clamp((now - lastNow) * 0.001, 0, 0.05);
      lastNow = now;
      if (!running || document.hidden || dt === 0) return;
      const t = (now - t0) * 0.001;

      if (!prefersReduced) {
        zoomProgress += ((zoomed ? 1 : 0) - zoomProgress) * damp(4.6, dt);
        if (Math.abs((zoomed ? 1 : 0) - zoomProgress) < 0.0005) zoomProgress = zoomed ? 1 : 0;
        const zoomEase = smoothstep(zoomProgress);
        const innerFade = smoothstep((zoomProgress - 0.12) / 0.62);
        const outsideFade = clamp(1 - zoomProgress * 2.4, 0, 1);
        innerGroup.visible = innerFade > 0.002;

        // smooth first-person look
        lookYaw += (targetYaw - lookYaw) * damp(16, dt);
        lookPitch += (targetPitch - lookPitch) * damp(16, dt);

        // keyboard travel with gentle acceleration and inertia
        if (zoomed) {
          forwardFrom(lookYaw, lookPitch, forward);
          right.set(Math.cos(lookYaw), 0, -Math.sin(lookYaw));
          desired.set(0, 0, 0);
          if (keys.has('w') || keys.has('arrowup')) desired.add(forward);
          if (keys.has('s') || keys.has('arrowdown')) desired.sub(forward);
          if (keys.has('d') || keys.has('arrowright')) desired.add(right);
          if (keys.has('a') || keys.has('arrowleft')) desired.sub(right);
          if (keys.has('e')) desired.y += 1;
          if (keys.has('q')) desired.y -= 1;
          if (desired.lengthSq() > 0) desired.normalize().multiplyScalar(2.3);
          travelVel.lerp(desired, damp(9, dt));
          targetInsidePos.addScaledVector(travelVel, dt);

          // soft bounds: clamp target and bleed off velocity pushing outward
          const bx = 2.6, by = 2.0, bzMin = -5.8, bzMax = 2.2;
          if (targetInsidePos.x < -bx || targetInsidePos.x > bx) {
            targetInsidePos.x = clamp(targetInsidePos.x, -bx, bx);
            travelVel.x *= 0.5;
          }
          if (targetInsidePos.y < -by || targetInsidePos.y > by) {
            targetInsidePos.y = clamp(targetInsidePos.y, -by, by);
            travelVel.y *= 0.5;
          }
          if (targetInsidePos.z < bzMin || targetInsidePos.z > bzMax) {
            targetInsidePos.z = clamp(targetInsidePos.z, bzMin, bzMax);
            travelVel.z *= 0.5;
          }
          insidePos.lerp(targetInsidePos, damp(11, dt));
        } else {
          travelVel.multiplyScalar(Math.exp(-10 * dt));
        }

        outsidePos.set(0, 0.1, baseZ);
        camera.position.lerpVectors(outsidePos, insidePos, zoomEase);
        camera.rotation.set(lookPitch * zoomEase, lookYaw * zoomEase, 0, 'YXZ');
        const fov = 45 + zoomEase * 27;
        if (Math.abs(fov - lastFov) > 0.01) {
          camera.fov = fov;
          camera.updateProjectionMatrix();
          lastFov = fov;
        }

        // outside brain: gentle rotation & pulse, fades out early on entry
        if (outsideFade > 0.002) {
          const spin = 1 - zoomEase;
          targetRY = t * 0.18 * spin + mouseX * 0.22 * spin;
          targetRX = Math.sin(t * 0.25) * 0.08 * spin + mouseY * 0.10 * spin;
          group.rotation.y += (targetRY - group.rotation.y) * damp(2.2, dt);
          group.rotation.x += (targetRX - group.rotation.x) * damp(2.2, dt);

          const pulse = 1 + Math.sin(t * 1.6) * 0.012;
          cortexMesh.scale.setScalar(pulse);
          cortexPoints.scale.setScalar(pulse);
          cortexWire.scale.setScalar(pulse);
          halo.scale.setScalar(pulse);
          cortexMat.uniforms.uTime.value = t;
          cortexMat.uniforms.uOpacity.value = outsideFade;
          cortexPointsMat.opacity = (0.44 + Math.sin(t * 1.3) * 0.05) * outsideFade;
          cortexWireMat.opacity = 0.075 * outsideFade;
          haloMat.uniforms.uOpacity.value = outsideFade;
          auraMat.opacity = (0.42 + Math.sin(t * 1.2) * 0.08) * outsideFade;
          signalMat.opacity = 0.95 * outsideFade;
          aura.rotation.y = -t * 0.06;
          ringGroup.rotation.z = t * 0.08;
          ringGroup.rotation.x = Math.sin(t * 0.2) * 0.1;
          ring1.material.opacity = (0.06 + (Math.sin(t * 1.4) * 0.5 + 0.5) * 0.05) * outsideFade;

          const posAttr = signalGeo.getAttribute('position');
          for (let i = 0; i < signalCount; i++) {
            const b = signalBase[i];
            const path = t * b.speed + b.phase;
            const hop = Math.floor(path) % pts.length;
            const next = (hop + 1) % pts.length;
            const mix = path % 1;
            const p1 = pts[hop] || pts[0];
            const p2 = pts[next] || pts[0];
            if (!p1 || !p2) continue;
            posAttr.array[i * 3] = p1.x + (p2.x - p1.x) * mix;
            posAttr.array[i * 3 + 1] = p1.y + (p2.y - p1.y) * mix;
            posAttr.array[i * 3 + 2] = p1.z + (p2.z - p1.z) * mix;
          }
          posAttr.needsUpdate = true;
        }

        // real-time neural firing inside
        if (innerFade > 0.002) {
          innerMat.opacity = innerFade * (0.88 + Math.sin(t * 1.6) * 0.05);
          innerLineMat.opacity = innerFade * 0.28;
          fireMat.opacity = innerFade * 0.95;
          sparkMat.opacity = innerFade * 0.64;

          const fPos = fireGeo.getAttribute('position');
          const arr = fPos.array;
          for (let i = 0; i < fireCount; i++) {
            const s = fireState[i];
            s.t += s.speed * dt * (0.85 + innerFade * 0.35);
            if (s.t >= 1) resetFire(i, false);
            const a = s.a, b = s.b, k = s.t;
            const j = 0.014;
            arr[i * 3] = a.x + (b.x - a.x) * k + Math.sin(t * 9 + i) * j;
            arr[i * 3 + 1] = a.y + (b.y - a.y) * k + Math.cos(t * 7.5 + i * 0.5) * j;
            arr[i * 3 + 2] = a.z + (b.z - a.z) * k + Math.sin(t * 5.5 + i * 0.3) * j * 0.6;
          }
          fPos.needsUpdate = true;

          const sPos = sparkGeo.getAttribute('position');
          const sArr = sPos.array;
          for (let i = 0; i < sparkCount; i++) {
            const sp = sparkState[i];
            sp.life -= sp.speed * dt;
            if (sp.life <= 0) resetSpark(i, false);
            sArr[i * 3] = sp.x + Math.sin(t * 2 + i) * 0.01;
            sArr[i * 3 + 1] = sp.y + Math.cos(t * 2.4 + i) * 0.01;
            sArr[i * 3 + 2] = sp.z + Math.sin(t * 1.8 + i) * 0.01;
          }
          sPos.needsUpdate = true;
        }
      } else {
        group.rotation.y = 0.4;
        group.rotation.x = 0.1;
      }

      renderer.render(scene, camera);
    }
    requestAnimationFrame(frame);
  }



  /* ------------------------------------------
     2. NEURON CALCULATOR
     ------------------------------------------ */
  function initNeuron() {
    const ids = ['n_x1','n_w1','n_x2','n_w2','n_bias','n_act'];
    const els = {};
    ids.forEach(id => { els[id] = document.getElementById(id); });
    if (!els.n_x1) return;

    function val(id) {
      const el = els[id];
      if (el.tagName === 'SELECT') return el.value;
      return parseFloat(el.value);
    }
    function fmt(n) { return (n >= 0 ? '' : '') + n.toFixed(2); }

    function compute() {
      const x1 = val('n_x1') / 100;
      const w1 = val('n_w1') / 100;
      const x2 = val('n_x2') / 100;
      const w2 = val('n_w2') / 100;
      const b  = val('n_bias') / 100;
      const act = val('n_act');

      document.getElementById('n_x1v').textContent = x1.toFixed(2);
      document.getElementById('n_w1v').textContent = w1.toFixed(2);
      document.getElementById('n_x2v').textContent = x2.toFixed(2);
      document.getElementById('n_w2v').textContent = w2.toFixed(2);
      document.getElementById('n_biasv').textContent = b.toFixed(2);

      const z = x1*w1 + x2*w2 + b;
      let y;
      switch (act) {
        case 'relu': y = Math.max(0, z); break;
        case 'tanh': y = Math.tanh(z); break;
        case 'linear': y = z; break;
        default: y = 1 / (1 + Math.exp(-z)); // sigmoid
      }

      document.getElementById('n_z').textContent = z.toFixed(3);
      document.getElementById('n_y').textContent = y.toFixed(3);

      // bar: normalize to 0-1 for display
      let pct;
      if (act === 'sigmoid') pct = y * 100;
      else if (act === 'tanh') pct = ((y + 1) / 2) * 100;
      else if (act === 'relu') pct = Math.min(1, y / 2) * 100;
      else pct = Math.min(1, Math.max(0, (y + 1) / 2)) * 100;
      document.getElementById('n_bar').style.width = Math.max(0, Math.min(100, pct)) + '%';

      // hint
      const hint = document.getElementById('n_hint');
      const az = Math.abs(z);
      if (act === 'relu' && z <= 0) {
        hint.textContent = 'ReLU outputs 0 when z \u2264 0. The neuron is "dead" for this input \u2014 a common issue in deep nets.';
      } else if (act === 'sigmoid' && az > 4) {
        hint.textContent = 'Sigmoid is saturated. The output is pinned near ' + (z > 0 ? '1' : '0') + ', so gradients become tiny \u2014 this is the vanishing gradient problem.';
      } else if (Math.abs(y) < 0.05) {
        hint.textContent = 'Very low activation. The neuron is barely firing for this combination of inputs.';
      } else if (y > 0.85 || (act === 'linear' && y > 1)) {
        hint.textContent = 'Strong activation. This input pattern strongly triggers the neuron.';
      } else {
        hint.textContent = 'The neuron is moderately activated. Try pushing the bias negative or flipping a weight.';
      }
    }

    ids.forEach(id => {
      const el = els[id];
      el.addEventListener('input', compute);
      el.addEventListener('change', compute);
    });
    compute();
  }

  /* ------------------------------------------
     3. TOKENIZER
     ------------------------------------------ */
  function initTokenizer() {
    const input = document.getElementById('tokenInput');
    const stream = document.getElementById('tokenStream');
    if (!input || !stream) return;

    function tokenize(text) {
      // A simple, illustrative tokenizer (BPE-ish feel):
      // split into words/punctuation/whitespace, then break long words into subword chunks.
      const raw = text.match(/\s+|[A-Za-z0-9']+|[^\sA-Za-z0-9]/g) || [];
      const tokens = [];
      raw.forEach(chunk => {
        if (/^\s+$/.test(chunk)) {
          // represent spaces as a visible token
          tokens.push({ text: chunk.replace(/ /g, '\u00B7').replace(/\n/g, '\u21B5'), type: 'p', raw: chunk });
          return;
        }
        if (/^[^\sA-Za-z0-9]$/.test(chunk)) {
          tokens.push({ text: chunk, type: 'p', raw: chunk });
          return;
        }
        // break words into pseudo-subwords for the demo
        const word = chunk;
        if (word.length <= 4) {
          tokens.push({ text: word, type: 'a', raw: word });
        } else {
          // greedy-ish split into chunks of 3-4 chars, preferring common-ish boundaries
          let i = 0;
          let part = 0;
          while (i < word.length) {
            let size = (word.length - i <= 4) ? (word.length - i) : (part === 0 ? 4 : 3);
            // avoid leaving a 1-char orphan
            if (word.length - (i + size) === 1) size += 1;
            const piece = word.slice(i, i + size);
            tokens.push({ text: (part > 0 ? '##' + piece : piece), type: part === 0 ? 'a' : (part % 2 === 0 ? 'b' : 'c'), raw: piece });
            i += size;
            part++;
          }
        }
      });
      return tokens;
    }

    function render() {
      const text = input.value || '';
      const tokens = tokenize(text);
      stream.innerHTML = '';
      tokens.forEach((t, i) => {
        const span = document.createElement('span');
        span.className = 'tok tok-' + t.type;
        span.textContent = t.text;
        span.title = 'Token ' + (i + 1) + ': "' + t.raw + '"';
        stream.appendChild(span);
      });
      document.getElementById('tChars').textContent = text.length;
      document.getElementById('tTokens').textContent = tokens.filter(t => t.type !== 'p' || t.raw.trim() !== '').length || tokens.length;
      const real = tokens.filter(t => !/^\s+$/.test(t.raw));
      document.getElementById('tTokens').textContent = real.length;
      const ratio = real.length ? (text.length / real.length) : 0;
      document.getElementById('tRatio').textContent = ratio ? ratio.toFixed(1) : '0';
    }

    input.addEventListener('input', render);
    render();
  }

  /* ------------------------------------------
     4. EMBEDDING MAP
     ------------------------------------------ */
  function initEmbeddings() {
    const svg = document.getElementById('embedSvg');
    const pointsG = document.getElementById('embedPoints');
    const line = document.getElementById('embedLine');
    if (!svg || !pointsG) return;

    // Hand-placed 2D points (a projection) with semantic clusters
    const words = [
      // animals
      { word: 'king',   x: 90,  y: 80,  group: 'royal' },
      { word: 'queen',  x: 140, y: 70,  group: 'royal' },
      { word: 'prince', x: 115, y: 115, group: 'royal' },
      // animals
      { word: 'cat',    x: 330, y: 90,  group: 'animal' },
      { word: 'dog',    x: 370, y: 120, group: 'animal' },
      { word: 'kitten', x: 300, y: 130, group: 'animal' },
      // food
      { word: 'apple',  x: 100, y: 250, group: 'food' },
      { word: 'banana', x: 150, y: 275, group: 'food' },
      { word: 'bread',  x: 70,  y: 290, group: 'food' },
      // tech
      { word: 'code',   x: 340, y: 240, group: 'tech' },
      { word: 'data',   x: 385, y: 270, group: 'tech' },
      { word: 'neural', x: 300, y: 280, group: 'tech' },
    ];

    const groupColor = {
      royal: '#FFFFFF',
      animal: '#CFCFCF',
      food: '#A8A8A8',
      tech: '#8C8C8C'
    };

    let selected = [];

    function cosine(a, b) {
      // fake embedding: use position as a 2D vector plus group bias
      const va = [a.x / 460, a.y / 320];
      const vb = [b.x / 460, b.y / 320];
      const dot = va[0]*vb[0] + va[1]*vb[1];
      const ma = Math.sqrt(va[0]*va[0] + va[1]*va[1]);
      const mb = Math.sqrt(vb[0]*vb[0] + vb[1]*vb[1]);
      // boost same group
      let sim = dot / (ma * mb);
      if (a.group === b.group) sim = Math.min(0.99, sim + 0.18);
      else sim = Math.max(-0.1, sim - 0.12);
      return sim;
    }

    function render() {
      pointsG.innerHTML = '';
      words.forEach((w, i) => {
        const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        g.style.cursor = 'pointer';

        const isSel = selected.includes(i);
        const glow = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        glow.setAttribute('cx', w.x);
        glow.setAttribute('cy', w.y);
        glow.setAttribute('r', isSel ? 14 : 8);
        glow.setAttribute('fill', groupColor[w.group]);
        glow.setAttribute('opacity', isSel ? '0.22' : '0.08');
        if (isSel) glow.setAttribute('filter', 'url(#ptGlow)');
        g.appendChild(glow);

        const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        dot.setAttribute('cx', w.x);
        dot.setAttribute('cy', w.y);
        dot.setAttribute('r', isSel ? 5.5 : 4);
        dot.setAttribute('fill', groupColor[w.group]);
        dot.setAttribute('opacity', isSel ? '1' : '0.85');
        g.appendChild(dot);

        const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        label.setAttribute('x', w.x + 10);
        label.setAttribute('y', w.y + 4);
        label.setAttribute('fill', isSel ? '#ECF6FA' : '#9FB2BC');
        label.setAttribute('font-size', '12');
        label.setAttribute('font-family', '-apple-system, BlinkMacSystemFont, SF Pro Text, Helvetica Neue, sans-serif');
        label.textContent = w.word;
        g.appendChild(label);

        g.addEventListener('click', () => {
          if (selected.includes(i)) {
            selected = selected.filter(s => s !== i);
          } else {
            selected.push(i);
            if (selected.length > 2) selected.shift();
          }
          update();
        });

        pointsG.appendChild(g);
      });
    }

    function update() {
      render();
      const pairEl = document.getElementById('embedPair');
      const simEl = document.getElementById('embedSim');
      if (selected.length === 2) {
        const a = words[selected[0]];
        const b = words[selected[1]];
        pairEl.textContent = '"' + a.word + '"  \u2194  "' + b.word + '"';
        const sim = cosine(a, b);
        simEl.textContent = 'cosine similarity: ' + sim.toFixed(2);
        line.setAttribute('x1', a.x); line.setAttribute('y1', a.y);
        line.setAttribute('x2', b.x); line.setAttribute('y2', b.y);
        line.setAttribute('opacity', '0.9');
      } else if (selected.length === 1) {
        pairEl.textContent = '"' + words[selected[0]].word + '" \u2014 pick one more';
        simEl.textContent = 'cosine similarity: \u2014';
        line.setAttribute('opacity', '0');
      } else {
        pairEl.textContent = 'Select two words';
        simEl.textContent = 'cosine similarity: \u2014';
        line.setAttribute('opacity', '0');
      }
    }

    update();
  }

  /* ------------------------------------------
     5. ATTENTION VISUALIZATION
     ------------------------------------------ */
  function initAttention() {
    const wrap = document.getElementById('attnWords');
    const note = document.getElementById('attnNote');
    const picker = document.getElementById('attnPicker');
    if (!wrap || !picker) return;

    const sentences = [
      {
        words: ['The','robot','picked','up','the','ball','because','it','was','light'],
        // attention weights per focus word (index -> weights over all words)
        focus: {
          7:  { weights: [0.04,0.22,0.08,0.03,0.05,0.36,0.06,1.0,0.10,0.06], note: '"it" attends most strongly to "ball" (0.36) and "robot" (0.22) \u2014 the model resolves the pronoun based on context. "Light" gives the clue: balls are light, robots less so.' },
          1:  { weights: [0.06,1.0,0.18,0.10,0.02,0.12,0.04,0.22,0.05,0.03], note: '"robot" attends to "picked" (its action) and to "it" later \u2014 showing how meaning flows both ways across the sentence.' },
          9:  { weights: [0.02,0.05,0.04,0.02,0.03,0.30,0.12,0.28,0.14,1.0], note: '"light" connects to "ball" and "it" \u2014 the adjective resolves what "it" refers to. This is the disambiguation signal.' },
          6:  { weights: [0.05,0.10,0.22,0.05,0.03,0.12,1.0,0.18,0.10,0.15], note: '"because" is a causal connector \u2014 it attends to the action ("picked") and the explanation that follows ("it", "light").' }
        },
        defaultFocus: 7
      },
      {
        words: ['The','bank','approved','the','loan','after','it','reviewed','the','account'],
        focus: {
          6:  { weights: [0.03,0.42,0.10,0.02,0.08,0.05,1.0,0.18,0.03,0.09], note: '"it" attends strongly to "bank" (0.42) \u2014 not the river, but the financial institution. Context from "loan" and "account" makes this unambiguous.' },
          1:  { weights: [0.08,1.0,0.25,0.04,0.18,0.03,0.42,0.10,0.05,0.20], note: '"bank" attends to "approved", "loan", "it", and "account" \u2014 all the financial context that defines its meaning.' },
          9:  { weights: [0.02,0.20,0.06,0.12,0.15,0.04,0.10,0.22,0.08,1.0], note: '"account" connects back to "bank" and "reviewed", reinforcing the financial meaning of the whole sentence.' },
          4:  { weights: [0.04,0.26,0.30,0.10,1.0,0.05,0.06,0.08,0.06,0.12], note: '"loan" attends to "bank" and "approved" \u2014 the core action-object relationship.' }
        },
        defaultFocus: 6
      }
    ];

    let current = 0;
    let focusIdx = sentences[0].defaultFocus;

    function render() {
      const s = sentences[current];
      const focusData = s.focus[focusIdx] || { weights: s.words.map((_,i)=> i===focusIdx?1:0.05), note: 'Hover a highlighted word to see a meaningful attention pattern.' };
      wrap.innerHTML = '';

      s.words.forEach((w, i) => {
        const span = document.createElement('span');
        span.className = 'attn-word' + (i === focusIdx ? ' is-focus' : '');
        const weight = focusData.weights[i] !== undefined ? focusData.weights[i] : 0.05;
        // background intensity based on weight
        const alpha = Math.max(0, Math.min(1, weight));
        span.style.background = 'rgba(255, 255, 255, ' + (alpha * 0.16).toFixed(3) + ')';
        span.style.boxShadow = alpha > 0.3 ? '0 0 ' + (14 * alpha).toFixed(0) + 'px rgba(255,255,255,' + (alpha * 0.08).toFixed(3) + ')' : 'none';

        const wEl = document.createElement('span');
        wEl.className = 'attn-w';
        wEl.textContent = w;
        const sEl = document.createElement('span');
        sEl.className = 'attn-s';
        sEl.textContent = alpha.toFixed(2);
        span.appendChild(wEl);
        span.appendChild(sEl);

        span.addEventListener('mouseenter', () => {
          if (s.focus[i]) { focusIdx = i; render(); }
          else {
            // show a light generic focus
            focusIdx = i;
            // build a generic distribution
            const generic = { weights: s.words.map((_,j)=> j===i?1: Math.max(0.03, 0.12 - Math.abs(j-i)*0.015)), note: 'This word distributes attention broadly. Try hovering "it", "bank", "ball", or "light" for the clearest examples.' };
            renderGeneric(s, i, generic);
          }
        });

        wrap.appendChild(span);
      });

      note.textContent = focusData.note;
    }

    function renderGeneric(s, iFocus, data) {
      wrap.innerHTML = '';
      s.words.forEach((w, i) => {
        const span = document.createElement('span');
        span.className = 'attn-word' + (i === iFocus ? ' is-focus' : '');
        const weight = data.weights[i];
        const alpha = Math.max(0, Math.min(1, weight));
        span.style.background = 'rgba(255, 255, 255, ' + (alpha * 0.16).toFixed(3) + ')';
        const wEl = document.createElement('span'); wEl.className='attn-w'; wEl.textContent = w;
        const sEl = document.createElement('span'); sEl.className='attn-s'; sEl.textContent = alpha.toFixed(2);
        span.appendChild(wEl); span.appendChild(sEl);
        span.addEventListener('mouseenter', () => {
          if (s.focus[i]) { focusIdx = i; render(); }
          else { renderGeneric(s, i, { weights: s.words.map((_,j)=> j===i?1: Math.max(0.03, 0.12 - Math.abs(j-i)*0.015)), note: 'This word distributes attention broadly. Try hovering the highlighted words for the clearest examples.' }); }
        });
        wrap.appendChild(span);
      });
      note.textContent = data.note;
    }

    picker.querySelectorAll('.attn-pick').forEach(btn => {
      btn.addEventListener('click', () => {
        picker.querySelectorAll('.attn-pick').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        current = parseInt(btn.getAttribute('data-sent'), 10) || 0;
        focusIdx = sentences[current].defaultFocus;
        render();
      });
    });

    render();
  }

  /* ------------------------------------------
     6. NETWORK FIRING ANIMATION
     ------------------------------------------ */
  function initNetworkFiring() {
    const svg = document.querySelector('#networkDiagram svg');
    const linesGroup = document.getElementById('nn-lines');
    if (!svg || !linesGroup) return;
    if (prefersReduced) return;

    const ns = 'http://www.w3.org/2000/svg';
    const allLines = Array.from(linesGroup.querySelectorAll('line'));
    const allCircles = Array.from(svg.querySelectorAll('circle'));

    // Build node map by coordinate key
    const nodeMap = new Map();
    allCircles.forEach(c => {
      const x = +c.getAttribute('cx'), y = +c.getAttribute('cy');
      const r = +c.getAttribute('r');
      if (r < 9) return; // skip inner dots
      const key = x + ',' + y;
      nodeMap.set(key, { x, y, r, el: c, baseStroke: c.getAttribute('stroke') || '#FFFFFF', baseFill: c.getAttribute('fill') || '#111' });
    });

    // Build edges with refs
    const edges = allLines.map(line => {
      const x1=+line.getAttribute('x1'), y1=+line.getAttribute('y1'), x2=+line.getAttribute('x2'), y2=+line.getAttribute('y2');
      return { line, x1,y1,x2,y2, from: nodeMap.get(x1+','+y1), to: nodeMap.get(x2+','+y2) };
    }).filter(e => e.from && e.to);

    // Group edges by layer
    const l1 = edges.filter(e => e.x1 === 80);   // input -> hidden1
    const l2 = edges.filter(e => e.x1 === 200);  // hidden1 -> hidden2
    const l3 = edges.filter(e => e.x1 === 320);  // hidden2 -> output

    // Layer node lists
    const inputs = [...new Map(l1.map(e => [e.x1+','+e.y1, e.from])).values()];
    const h1s    = [...new Map(l1.map(e => [e.x2+','+e.y2, e.to])).values()];
    const h2s    = [...new Map(l2.map(e => [e.x2+','+e.y2, e.to])).values()];
    const outs   = [...new Map(l3.map(e => [e.x2+','+e.y2, e.to])).values()];

    // Create glow overlays for nodes
    nodeMap.forEach(n => {
      const glow = document.createElementNS(ns, 'circle');
      glow.setAttribute('cx', n.x); glow.setAttribute('cy', n.y); glow.setAttribute('r', String(n.r + 2));
      glow.setAttribute('fill', '#4CC9FF');
      glow.setAttribute('opacity', '0');
      glow.style.pointerEvents = 'none';
      n.el.parentNode.insertBefore(glow, n.el);
      n.glow = glow;
      n.activation = 0;
    });

    function activateNode(node, amount) {
      node.activation = Math.min(1, node.activation + amount);
      node.glow.setAttribute('opacity', String(node.activation * 0.55));
      node.glow.setAttribute('r', String(node.r + 2 + node.activation * 8));
      node.el.setAttribute('stroke', '#9BEFFF');
      node.el.setAttribute('stroke-width', String(1.5 + node.activation * 1.8));
      node.el.setAttribute('fill', node.activation > 0.3 ? '#0A2230' : node.baseFill);
    }

    function decayNodes() {
      nodeMap.forEach(n => {
        if (n.activation > 0.01) {
          n.activation *= 0.92;
          n.glow.setAttribute('opacity', String(n.activation * 0.55));
          n.glow.setAttribute('r', String(n.r + 2 + n.activation * 8));
          const a = n.activation;
          n.el.setAttribute('stroke', a > 0.15 ? '#9BEFFF' : n.baseStroke);
          n.el.setAttribute('stroke-width', String(1.5 + a * 1.8));
          n.el.setAttribute('fill', a > 0.3 ? '#0A2230' : n.baseFill);
        } else if (n.activation !== 0) {
          n.activation = 0;
          n.glow.setAttribute('opacity', '0');
          n.el.setAttribute('stroke', n.baseStroke);
          n.el.setAttribute('stroke-width', '1.5');
          n.el.setAttribute('fill', n.baseFill);
        }
      });
    }

    const activeParticles = [];

    function spawnParticle(edge, speed, hue) {
      const p = document.createElementNS(ns, 'circle');
      p.setAttribute('r', '3.5');
      p.setAttribute('fill', hue || '#8FF4FF');
      p.setAttribute('opacity', '0');
      svg.appendChild(p);

      const trail = document.createElementNS(ns, 'line');
      trail.setAttribute('stroke', hue || '#4CC9FF');
      trail.setAttribute('stroke-width', '2.2');
      trail.setAttribute('stroke-linecap', 'round');
      trail.setAttribute('opacity', '0');
      svg.insertBefore(trail, svg.querySelector('g[filter]') || linesGroup.nextSibling);

      activeParticles.push({
        edge, p, trail, t: 0, speed: speed || (0.012 + Math.random() * 0.01),
        hue: hue || '#8FF4FF'
      });
    }

    function fireEdge(edge, delay, speed, hue) {
      setTimeout(() => {
        if (!running) return;
        spawnParticle(edge, speed, hue);
        // brighten the line briefly
        edge.line.setAttribute('stroke', hue || '#4CC9FF');
        edge.line.setAttribute('stroke-opacity', '0.9');
        edge.line.setAttribute('stroke-width', '1.4');
        setTimeout(() => {
          edge.line.setAttribute('stroke', 'url(#lineGrad)');
          edge.line.setAttribute('stroke-opacity', '');
          edge.line.setAttribute('stroke-width', '0.8');
        }, 320);
      }, delay);
    }

    function propagate(fromNode, layerEdges, nextLayerEdges, depth) {
      const outgoing = layerEdges.filter(e => e.from === fromNode);
      // fire a subset for organic feel
      outgoing.forEach(e => {
        if (Math.random() < 0.72) {
          const delay = 40 + Math.random() * 120;
          const speed = 0.014 + Math.random() * 0.012;
          const hue = depth === 0 ? '#8FF4FF' : (depth === 1 ? '#5EDCFF' : '#CFFFFF');
          fireEdge(e, delay, speed, hue);
          // schedule activation at destination
          const travel = (1 / speed) * 16.6;
          setTimeout(() => {
            if (!running) return;
            activateNode(e.to, 0.55 + Math.random() * 0.35);
            // continue propagation
            if (depth === 0) {
              setTimeout(() => propagate(e.to, l2, l3, 1), 60 + Math.random() * 80);
            } else if (depth === 1) {
              setTimeout(() => propagate(e.to, l3, null, 2), 60 + Math.random() * 80);
            } else {
              // output reached - stronger pulse
              activateNode(e.to, 0.9);
              pulseRing(e.to.x, e.to.y, '#CFFFFF');
            }
          }, delay + travel * 0.85);
        }
      });
    }

    function pulseRing(x,y,color) {
      const ring = document.createElementNS(ns, 'circle');
      ring.setAttribute('cx', x); ring.setAttribute('cy', y); ring.setAttribute('r', '12');
      ring.setAttribute('fill', 'none'); ring.setAttribute('stroke', color || '#4CC9FF');
      ring.setAttribute('stroke-width', '1.5'); ring.setAttribute('opacity', '0.9');
      svg.appendChild(ring);
      const t0 = performance.now();
      (function anim(now){
        const p = Math.min(1, (now - t0) / 600);
        ring.setAttribute('r', String(12 + p * 16));
        ring.setAttribute('opacity', String(0.8 * (1-p)));
        if (p < 1) requestAnimationFrame(anim); else ring.remove();
      })(t0);
    }

    function stimulate() {
      if (!running) return;
      // pick 1-2 random inputs to fire
      const count = 1 + Math.floor(Math.random() * 2);
      const shuffled = inputs.slice().sort(() => Math.random() - 0.5);
      for (let i = 0; i < count; i++) {
        const n = shuffled[i];
        activateNode(n, 0.9);
        pulseRing(n.x, n.y, '#7DF9FF');
        propagate(n, l1, l2, 0);
      }
    }

    let running = false;
    let raf = null;
    let stimTimer = null;

    function tick() {
      if (!running) return;
      decayNodes();
      // update particles
      for (let i = activeParticles.length - 1; i >= 0; i--) {
        const part = activeParticles[i];
        part.t += part.speed;
        const t = part.t;
        const e = part.edge;
        const x = e.x1 + (e.x2 - e.x1) * t;
        const y = e.y1 + (e.y2 - e.y1) * t;
        part.p.setAttribute('cx', x); part.p.setAttribute('cy', y);
        const op = t < 0.1 ? t/0.1 : (t > 0.85 ? (1-t)/0.15 : 1);
        part.p.setAttribute('opacity', String(op));

        // trail
        const tail = Math.max(0, t - 0.12);
        part.trail.setAttribute('x1', e.x1 + (e.x2 - e.x1) * tail);
        part.trail.setAttribute('y1', e.y1 + (e.y2 - e.y1) * tail);
        part.trail.setAttribute('x2', x);
        part.trail.setAttribute('y2', y);
        part.trail.setAttribute('opacity', String(op * 0.5));

        if (t >= 1) {
          part.p.remove();
          part.trail.remove();
          activeParticles.splice(i, 1);
        }
      }
      raf = requestAnimationFrame(tick);
    }

    function start() {
      if (running) return;
      running = true;
      stimulate();
      stimTimer = setInterval(stimulate, 900);
      raf = requestAnimationFrame(tick);
    }
    function stop() {
      running = false;
      if (stimTimer) { clearInterval(stimTimer); stimTimer = null; }
      if (raf) { cancelAnimationFrame(raf); raf = null; }
    }

    const diagram = document.getElementById('networkDiagram');
    if ('IntersectionObserver' in window && diagram) {
      const io = new IntersectionObserver((entries) => {
        if (entries[0].isIntersecting) start(); else stop();
      }, { threshold: 0.2 });
      io.observe(diagram);
    } else {
      start();
    }
  }


  /* ------------------------------------------
     7. TIME & LOCATION
     ------------------------------------------ */
  function initFooter() {
    const timeEl = document.getElementById('footerTime');
    const locEl = document.getElementById('footerLocation');
    if (timeEl) {
      const tick = () => {
        const now = new Date();
        timeEl.textContent = now.toLocaleString(undefined, {
          weekday: 'short', year: 'numeric', month: 'short', day: 'numeric',
          hour: '2-digit', minute: '2-digit', second: '2-digit'
        });
      };
      tick();
      setInterval(tick, 1000);
    }
    if (locEl) {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
      locEl.textContent = tz ? tz.replace(/_/g, ' ') : 'Location unavailable';
      if ('geolocation' in navigator) {
        navigator.geolocation.getCurrentPosition(async (pos) => {
          try {
            const { latitude, longitude } = pos.coords;
            const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`);
            const data = await res.json();
            const city = data.address && (data.address.city || data.address.town || data.address.village || data.address.county || '');
            const country = data.address && data.address.country || '';
            const place = [city, country].filter(Boolean).join(', ');
            if (place) locEl.textContent = place;
          } catch (e) {
            // keep timezone fallback
          }
        }, () => {
          // permission denied, keep timezone fallback
        }, { timeout: 6000 });
      }
    }
  }

  /* ------------------------------------------
     8. REVEAL ON SCROLL
     ------------------------------------------ */
  function initReveal() {
    const els = document.querySelectorAll('.chapter-header, .block, .intro-grid, .mini-footer-inner');
    els.forEach(el => el.classList.add('reveal'));
    if (prefersReduced || !('IntersectionObserver' in window)) {
      els.forEach(el => el.classList.add('is-visible'));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    els.forEach(el => io.observe(el));
  }

  /* ------------------------------------------
     9. SCROLL PERCENT
     ------------------------------------------ */
  function initScrollPct() {
    const el = document.getElementById('scrollPct');
    if (!el) return;
    function update() {
      const h = document.documentElement;
      const max = h.scrollHeight - h.clientHeight;
      const pct = max > 0 ? Math.round((h.scrollTop / max) * 100) : 0;
      el.textContent = String(pct).padStart(2, '0');
    }
    window.addEventListener('scroll', update, { passive: true });
    update();
  }

  /* ------------------------------------------
     INIT
     ------------------------------------------ */
  function init() {
    initBrain();
    initNeuron();
    initTokenizer();
    initEmbeddings();
    initAttention();
    initNetworkFiring();
    initScrollPct();
    initFooter();
    initReveal();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();





