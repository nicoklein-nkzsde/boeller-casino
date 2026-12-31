// 3D-Roulettekessel. Bauen: npx esbuild src/wheel3d.js --bundle --minify --format=esm --outfile=wheel3d.js
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const S = 2 * Math.PI / 37, RB = .15, TR = 3.35;
export function createWheel(host, ORDER, RED) {
  const ren = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  ren.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  ren.toneMapping = THREE.ACESFilmicToneMapping; ren.toneMappingExposure = 1.05;
  ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFSoftShadowMap;
  host.append(ren.domElement);
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, .1, 100);
  const pm = new THREE.PMREMGenerator(ren); sc.environment = pm.fromScene(new RoomEnvironment(), .03).texture; sc.environmentIntensity = .55;
  const key = new THREE.SpotLight(0xffe2b8, 420, 40, .5, .7, 2); key.position.set(-5, 13, 3); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -.0004; key.shadow.radius = 5; sc.add(key);

  const cvs = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const woodTex = cvs(1024, 256, (g, w, h) => {
    g.fillStyle = '#5a2410'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 520; i++) { const y = Math.random() * h, a = 2 + Math.random() * 5, p = Math.random() * 6; g.strokeStyle = `rgba(${Math.random() < .55 ? '28,8,3' : '150,72,30'},${.05 + Math.random() * .16})`; g.lineWidth = .5 + Math.random() * 2; g.beginPath(); for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x / w * 2 * Math.PI + p) * a); g.stroke(); }
  });
  woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping; woodTex.repeat.set(5, 1.5);
  const wood = new THREE.MeshPhysicalMaterial({ map: woodTex, roughness: .42, clearcoat: 1, clearcoatRoughness: .08, side: THREE.DoubleSide });
  const brass = new THREE.MeshStandardMaterial({ color: 0xd9a441, metalness: 1, roughness: .2 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xe6dcc4, metalness: 1, roughness: .25 });
  // Draufsicht-Textur: Zahlenkranz und Fächer
  const face = cvs(2048, 2048, (g) => {
    const k = 1024 / TR; g.translate(1024, 1024);
    ORDER.forEach((n, i) => {
      const a = i * S; g.fillStyle = n ? RED.has(n) ? '#b0101c' : '#0b0b0d' : '#0a7a3c';
      g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 1024, a - S / 2, a + S / 2 + .002); g.fill();
      g.save(); g.rotate(a); g.translate(3.03 * k, 0); g.rotate(Math.PI / 2); g.fillStyle = '#fffaf0'; g.font = '700 104px Georgia,"Times New Roman",serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, 0, 4); g.restore();
    });
    g.strokeStyle = '#d9b45c'; g.lineWidth = 5;
    for (let i = 0; i < 37; i++) { const a = (i + .5) * S; g.beginPath(); g.moveTo(Math.cos(a) * 2.75 * k, Math.sin(a) * 2.75 * k); g.lineTo(Math.cos(a) * 1024, Math.sin(a) * 1024); g.stroke(); }
  });
  const faceMat = new THREE.MeshPhysicalMaterial({ map: face, roughness: .38, clearcoat: .8, clearcoatRoughness: .15, side: THREE.DoubleSide });
  const lathe = (pts, mat, planar) => {
    const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 148);
    if (planar) { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, .5 + p.getX(i) / (2 * TR), .5 - p.getZ(i) / (2 * TR)); }
    const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m;
  };
  // fester Kessel
  const side = new THREE.MeshStandardMaterial({ map: woodTex, roughness: .6, envMapIntensity: .3, side: THREE.DoubleSide });
  sc.add(lathe([[5.02, -.7], [5.1, -.2], [5.1, .7]], side));
  sc.add(lathe([[5.1, .7], [5.05, .86], [4.93, .94], [4.75, .94], [4.62, .88], [4.56, .74], [4.54, .55], [4.48, .42], [4.36, .36], [4.2, .34]], wood));
  sc.add(lathe([[4.2, .34], [3.8, .2], [3.42, .04], [3.4, -.3]], wood));
  sc.add(lathe([[4.585, .8], [4.6, .84], [4.63, .885], [4.67, .915]], brass), lathe([[3.45, .055], [3.42, .075], [3.38, .06], [3.37, -.1]], brass));
  for (let i = 0; i < 8; i++) {
    const d = new THREE.Mesh(new THREE.OctahedronGeometry(.17), brass), a = i * Math.PI / 4 + .2; d.castShadow = true;
    d.scale.set(i % 2 ? .5 : 1.25, .42, i % 2 ? 1.25 : .5); d.position.set(Math.cos(a) * 3.88, .27, Math.sin(a) * 3.88); d.rotation.y = -a; sc.add(d);
  }
  // Drehkranz
  const rot = new THREE.Group(); sc.add(rot);
  rot.add(lathe([[3.35, .03], [2.76, -.1], [2.75, -.12], [2.75, -.36], [2.2, -.38], [2.19, -.1]], faceMat, true));
  rot.add(lathe([[2.78, -.09], [2.755, -.07], [2.73, -.1]], brass), lathe([[2.22, -.11], [2.19, -.08], [2.15, -.09]], brass));
  rot.add(lathe([[2.17, -.1], [1.7, .06], [1.1, .3], [.75, .42], [.7, .42]], wood));
  const fg = new THREE.BoxGeometry(.56, .24, .025);
  for (let i = 0; i < 37; i++) { const a = (i + .5) * S, f = new THREE.Mesh(fg, steel); f.position.set(Math.cos(a) * 2.475, -.25, Math.sin(a) * 2.475); f.rotation.y = -a; f.castShadow = true; rot.add(f); }
  rot.add(lathe([[.78, .4], [.76, .48], [.55, .54], [.36, .62], [.27, .8], [.24, 1.02], [.33, 1.12], [.33, 1.2], [.2, 1.28], [.16, 1.4], [.22, 1.5], [.19, 1.62], [.08, 1.7], [0, 1.72]], brass));
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + S / 2, arm = new THREE.Mesh(new THREE.CylinderGeometry(.045, .06, .95, 16), brass), kn = new THREE.Mesh(new THREE.SphereGeometry(.12, 24, 16), brass);
    arm.position.set(Math.cos(a) * .7, 1.1, Math.sin(a) * .7); arm.rotation.set(0, -a, Math.PI / 2, 'YXZ'); kn.position.set(Math.cos(a) * 1.2, 1.1, Math.sin(a) * 1.2); arm.castShadow = kn.castShadow = true; rot.add(arm, kn);
  }
  const ball = new THREE.Mesh(new THREE.SphereGeometry(RB, 32, 24), new THREE.MeshPhysicalMaterial({ color: 0xfffdf6, roughness: .16, clearcoat: 1 })); ball.castShadow = true; ball.visible = false; sc.add(ball);

  let rho = 0, sp = null, rest = null, raf, last = performance.now(), zoom = 0;
  const size = () => { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; ren.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  const ro = new ResizeObserver(size); ro.observe(host); size();
  const smooth = x => x * x * (3 - 2 * x), cl = x => Math.min(1, Math.max(0, x));
  const surf = r => r > 4.2 ? .34 + (r - 4.2) * .3 : r > 3.4 ? .04 + (r - 3.4) * .375 : r > 2.75 ? -.1 + (r - 2.75) * .2 : -.12;
  const BN = [[.70, .765, .42], [.765, .83, .5], [.83, .88, .3], [.88, .922, .2], [.922, .952, .1]];
  function frame(t) {
    const dt = Math.min(.05, Math.max(0, (t - last) / 1000)); last = t; rho -= dt * .75; rot.rotation.y = -rho;
    let phi, r, y, lean = 0;
    if (sp) {
      const u = cl((performance.now() - sp.t0) / sp.T); phi = sp.end + sp.A * (1 - u) ** 2.2;
      const d = cl((u - .55) / .3); r = 4.36 + (2.48 - 4.36) * d ** 1.6; if (u > .8 && u < .952) r += Math.sin((u - .8) / .152 * Math.PI) * .16;
      y = surf(r) + RB; BN.forEach(([a, b, h], i) => { if (u >= a && u < b) y += 4 * h * ((u - a) / (b - a)) * ((b - u) / (b - a)); if (u >= a && sp.hit <= i) { sp.hit = i + 1; sp.tick(i); } });
      if (u > .952) y -= .24 * cl((u - .952) / .03) ** 2;
      lean = smooth(cl((u - .5) / .4));
      if (u >= 1) { rest = sp.end; const ok = sp.ok; sp = null; ok(); }
    } else if (rest != null) { phi = rest; r = 2.48; y = -.36 + RB; lean = 1; }
    if (phi != null) { ball.visible = true; const a = phi + rho; ball.position.set(Math.cos(a) * r, y, Math.sin(a) * r); }
    zoom += (lean - zoom) * Math.min(1, dt * 2.5);
    const nar = Math.max(1, 1.12 / cam.aspect), D = (20 - 2 * zoom) * nar; cam.position.set(0, D * (.8 + .06 * zoom), D * (.6 - .08 * zoom)); cam.lookAt(0, 0, .1);
    ren.render(sc, cam); raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  return {
    spin: (n, tick, T = 8200) => new Promise(ok => { rest = null; sp = { end: ORDER.indexOf(n) * S, A: 2 * Math.PI * (11 + Math.random() * 3), T, t0: performance.now(), tick, hit: 0, ok }; }),
    // liest die Zahl aus der tatsächlichen Kugelposition (für Tests)
    read: () => { const a = Math.atan2(ball.position.z, ball.position.x) - rho, i = Math.round(a / S); return ORDER[((i % 37) + 37) % 37]; },
    off() { cancelAnimationFrame(raf); ro.disconnect(); ren.dispose(); ren.forceContextLoss(); }
  };
}
