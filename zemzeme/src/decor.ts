import * as THREE from 'three';
import type { Interactable, PuzzleFlags } from './types.js';

export const AMULET_TOTAL = 7;
const AMULETS: Array<[number, number, number]> = [
  [-1.15, 1.05, -3], [7.7, 1.15, -11.2], [-8.6, 1.15, -11.4], [6.8, 1.0, -35],
  [-6.8, 1.0, -48], [5.8, -0.1, -70], [-5.8, -0.1, -92],
];

export function buildDecor(
  scene: THREE.Scene,
  camera: THREE.Camera,
  interactables: Interactable[],
  getFlags: () => PuzzleFlags,
  onAmulet: (count: number) => void,
): (time: number) => void {
  const canvasTex = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture => {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    draw(cv.getContext('2d')!);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const decal = (tex: THREE.Texture, w: number, h: number, x: number, y: number, z: number, ry: number, rx = 0): void => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.25, polygonOffset: true, polygonOffsetFactor: -2 }),
    );
    m.position.set(x, y, z);
    m.rotation.order = 'YXZ';
    m.rotation.set(rx, ry, 0);
    m.receiveShadow = true;
    scene.add(m);
  };
  const writing = (text: string): THREE.CanvasTexture =>
    canvasTex(512, 256, (c) => {
      c.direction = 'rtl';
      c.textAlign = 'center';
      c.font = 'bold 82px Tahoma, sans-serif';
      c.fillStyle = 'rgba(92,6,4,0.92)';
      c.fillText(text, 256, 120, 490);
      for (let i = 0; i < 34; i++) c.fillRect(60 + Math.random() * 390, 105 + Math.random() * 30, 1 + Math.random() * 3, 15 + Math.random() * 90);
    });
  const hand = canvasTex(256, 256, (c) => {
    c.strokeStyle = c.fillStyle = 'rgba(80,5,3,0.85)';
    c.lineCap = 'round';
    c.beginPath();
    c.ellipse(128, 175, 36, 42, 0, 0, Math.PI * 2);
    c.fill();
    [[-70, -20], [-42, -110], [-5, -135], [32, -118], [60, -78]].forEach(([x, y]) => {
      c.lineWidth = 17;
      c.beginPath();
      c.moveTo(128 + x * 0.3, 165);
      c.lineTo(128 + x, 165 + y);
      c.stroke();
    });
    c.fillRect(118, 200, 7, 56);
  });
  const stain = canvasTex(256, 256, (c) => {
    for (let i = 0; i < 90; i++) {
      const r = Math.random() ** 3 * 46 + 3;
      const a = Math.random() * Math.PI * 2;
      const d = Math.random() ** 1.6 * 95;
      c.fillStyle = 'rgba(48,4,2,0.7)';
      c.beginPath();
      c.arc(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, r * 0.5, 0, Math.PI * 2);
      c.fill();
    }
  });

  decal(writing('برنگرد'), 1.7, 0.85, -1.49, 1.7, -9, Math.PI / 2);
  decal(writing('پشت سرت'), 1.8, 0.9, 1.49, 1.55, -22, -Math.PI / 2);
  decal(writing('او می‌بیند'), 2.6, 1.3, 6.38, 1.0, -77, -Math.PI / 2);
  decal(writing('فرار کن'), 2.4, 1.2, -6.38, 1.0, -83, Math.PI / 2);
  for (const [x, y, z, ry] of [[-1.49, 1.2, -16.4, 1], [-1.49, 1.45, -16.9, 1], [1.49, 1.1, -10, -1], [1.49, 1.3, -26, -1], [-1.49, 0.9, -24.5, 1]]) {
    decal(hand, 0.34, 0.34, x, y, z, (ry * Math.PI) / 2);
  }
  for (const [x, z, s] of [[0.3, -10.5, 1.3], [-0.5, -20, 1.0], [3.5, -15.5, 1.8], [-7.4, -13.8, 1.4], [0.4, -26.5, 1.5]]) {
    decal(stain, s, s, x, 0.012, z, x * 3, -Math.PI / 2);
  }

  // سیم‌ها و زنجیرهای آویزان
  const cableMat = new THREE.MeshStandardMaterial({ color: 0x0c0e0f, roughness: 0.6, metalness: 0.5 });
  for (const z of [-4, -11, -17, -23, -26.5, -73, -86]) {
    const y = z < -62 ? 4 : 3.1;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.5, y, z), new THREE.Vector3(-0.3, y - 0.5, z - 0.3), new THREE.Vector3(0.7, y - 0.25, z), new THREE.Vector3(1.5, y, z + 0.2),
    ]);
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.016, 6), cableMat));
  }
  const link = new THREE.TorusGeometry(0.05, 0.012, 6, 12);
  for (const [x, z] of [[-3, -37], [3.5, -44], [-4, -48], [-2, -75], [2.5, -89]]) {
    for (let i = 0; i < 30; i++) {
      const m = new THREE.Mesh(link, cableMat);
      m.position.set(x, 5.2 - i * 0.082, z);
      if (z < -62) m.position.y -= 1.3;
      m.rotation.y = i % 2 ? Math.PI / 2 : 0;
      scene.add(m);
    }
  }

  // خرده‌سنگ کف
  const rubble = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.05, 0), new THREE.MeshStandardMaterial({ color: 0x555a56, roughness: 0.95 }), 320);
  const d = new THREE.Object3D();
  for (let i = 0; i < 320; i++) {
    const inCorridor = i < 230;
    const side = i % 2 ? 1 : -1;
    d.position.set(side * (inCorridor ? 1.15 + Math.random() * 0.3 : 5.4 + Math.random() * 0.9), inCorridor ? 0.02 : -1.17, inCorridor ? -Math.random() * 27 : -66 - Math.random() * 28);
    d.rotation.set(Math.random() * 6, Math.random() * 6, 0);
    d.scale.setScalar(0.25 + Math.random() ** 2 * 1.3);
    d.updateMatrix();
    rubble.setMatrixAt(i, d.matrix);
  }
  rubble.receiveShadow = true;
  scene.add(rubble);

  // مخروط نور حجمی
  const coneMat = (color: number, strength: number): THREE.ShaderMaterial =>
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color(color) }, uK: { value: strength } },
      vertexShader: 'varying vec2 vUv; varying float vF; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.0); vF=abs(dot(normalize(normalMatrix*normal),normalize(-mv.xyz))); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'uniform vec3 uColor; uniform float uK; varying vec2 vUv; varying float vF; void main(){ gl_FragColor=vec4(uColor, uK*pow(vF,2.0)*pow(vUv.y,1.7)); }',
    });
  const lamps: Array<[number, number, number, number, number]> = [
    [0, 3.0, -5, 0x9de6b8, 2.9], [0, 3.0, -14, 0x9de6b8, 2.9], [0, 3.0, -24, 0xd94330, 2.9],
    [0, 3.85, -70, 0xd94330, 4.9], [0, 3.85, -82, 0x9de6b8, 4.9], [0, 3.85, -92, 0xd94330, 4.9],
  ];
  for (const [x, y, z, col, h] of lamps) {
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 1.1, h, 28, 1, true), coneMat(col, 0.11));
    cone.position.set(x, y - h / 2, z);
    scene.add(cone);
  }
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.9, 4.2, 28, 1, true), coneMat(0xffe9cc, 0.035));
  beam.rotation.x = Math.PI / 2;
  beam.position.set(-0.15, -0.14, -2.7);
  beam.name = 'FlashBeam';
  camera.add(beam);

  // تعویذهای گمشده
  const gold = new THREE.MeshStandardMaterial({ color: 0xffc85a, emissive: 0x8a5a10, emissiveIntensity: 1.6, metalness: 0.9, roughness: 0.25 });
  const amulets = AMULETS.map(([x, y, z], i) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.add(new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.016, 10, 28), gold));
    g.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.05), gold));
    const hit = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    g.add(hit);
    scene.add(g);
    const id = `amulet_${i}`;
    interactables.push({
      id, mesh: g, label: 'برداشتن تعویذ', interactionType: 'pickup',
      enabled: () => !getFlags().amulets.includes(id),
      onInteract: () => {
        const f = getFlags();
        if (f.amulets.includes(id)) return;
        f.amulets.push(id);
        g.visible = false;
        onAmulet(f.amulets.length);
      },
    });
    return { g, id, y };
  });

  return (time: number) => {
    const have = getFlags().amulets;
    for (const a of amulets) {
      a.g.visible = !have.includes(a.id);
      a.g.rotation.y = time * 1.4;
      a.g.position.y = a.y + Math.sin(time * 2 + a.y * 9) * 0.05;
    }
  };
}
