import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { AABB, Interactable, PuzzleFlags } from './types.js';

export interface NoteContent {
  id: string;
  title: string;
  body: string;
}

export const GAME_NOTES: Record<string, NoteContent> = {
  note_corridor: {
    id: 'note_corridor',
    title: 'یادداشت نگهبان شیفت شب — بخش زیرزمینی',
    body: `ساعت ۰۳:۱۵ بامداد
راهرو باز هم عوض شده. تخت بیمارستان را کنار دیوار چپ گذاشته بودم، اما وقتی برگشتم وسط راهرو بود.
درِ میانی از دور نیمه‌باز به نظر می‌رسد؛ گولش را نخور. به محض اینکه نزدیکش شوی کوبیده می‌شود.

برای باز کردن درِ خروجی انتهای راهرو، اول باید دو فیوز (آبی و سرخ) را به جعبه برق اتاق بایگانی سمت راست برگردانی.
یکی را در اتاق بایگانی گذاشتم و دیگری را در انبارک سمت چپ راهرو پنهان کردم.`,
  },
  note_symbols: {
    id: 'note_symbols',
    title: 'برگه رمز اضطراری — اتاق بایگانی',
    body: `بخش قرنطینه و بایگانی — دستورالعمل قفل نمادین:
هرگز رمز را با عدد ننویسید. ترتیب درست صفحه‌ها از راست به چپ این است:

۱) «ماه» — زمانی که همه چراغ‌ها خاموش می‌شوند.
۲) «چشم» — چون کسی همیشه از پشت سرت نگاه می‌کند.
۳) «مارپیچ» — راهی که هرگز به بیرون نمی‌رسد.

(ماه ← چشم ← مارپیچ)
پشت پنل لقِ انبارک سمت چپ، اتاق پنهان نگهبان قرار دارد.`,
  },
  note_secret: {
    id: 'note_secret',
    title: 'یادداشت پنهان — صدای پشت سر',
    body: `اگر این اتاق پنهان را پیدا کردی، یعنی هنوز هوشیاری.
آن چیزی که در راهروها دنبالت می‌آید، فقط وقتی راه می‌رود که پشتت به او باشد.
به محض اینکه برگردی، می‌ایستد و در سکوت محو می‌شود.
در طبقه پلکان، به سایه‌های دور نزدیک نشو — فقط به بازتاب نور و پژواک واقعی زنگوله گوش بده.`,
  },
  note_abyss: {
    id: 'note_abyss',
    title: 'گزارش مهندس نورپردازی — پلکان پرتگاه',
    body: `پرتگاه مرکزی بسیار عمیق است؛ از نرده‌ها خم نشو.
برای باز کردن دروازه هیدرولیک انتهای پلکان، دو سامانه باید فعال شوند:
۱) دو آینه گردان روی پل فلزی را بچرخان تا پرتو نور سبز به گیرنده کریستالی سمت راست بتابد.
۲) به صدای پژواک زنگوله از سه دریچه تهویه گوش بده و دریچه‌ای را فعال کن که صدای واقعی از آن می‌آید.`,
  },
  note_pump: {
    id: 'note_pump',
    title: 'دفترچه ایستگاه پمپاژ — تونل غرقاب',
    body: `سطح آب در تونل پایین بالا آمده و درِ خروج نهایی زیر فشار قفل شده است.
چیزی زیر آب حرکت می‌کند... نباید زیاد در آب بمانی.

برای تخلیه آب، سه شیر فشار را دقیقاً به این ترتیب بچرخان:
اول: شیر آبی (سمت چپ)
دوم: شیر قرمز (میانه ایستگاه)
سوم: شیر زرد (سمت راست)

(راه جایگزین: اگر یکی از شیرها گیر کرد، کلید قطع اضطراری پمپ روی ستون انتهایی سمت چپ نیز تخلیه را آغاز می‌کند.)`,
  },
};

export interface HorrorWorldRefs {
  allTextures: THREE.Texture[];
  colliders: AABB[];
  interactables: Interactable[];
  dustParticles: THREE.Points;
  waterMesh: THREE.Mesh;
  waterMaterial: THREE.ShaderMaterial;
  flashlightViewmodel: THREE.Object3D | null;
  illusionDoorPivot: THREE.Group | null;
  ch1ExitDoorPivot: THREE.Group | null;
  secretPanelMesh: THREE.Mesh | null;
  shiftingBed: THREE.Object3D | null;
  abyssSilhouette: THREE.Mesh;
  peripheralShadow: THREE.Mesh;
  mirror1Obj: THREE.Object3D | null;
  mirror2Obj: THREE.Object3D | null;
  beam1: THREE.Mesh;
  beam2: THREE.Mesh;
  beam3: THREE.Mesh;
  receiverCrystal: THREE.Mesh;
  ch2ExitDoorPivot: THREE.Group | null;
  ventPositions: THREE.Vector3[];
  ventLamps: THREE.Mesh[];
  valveMeshes: Record<string, THREE.Object3D>;
  ch3ExitDoorPivot: THREE.Group | null;
  ch3WaterTargetY: number;
  focalLights: THREE.PointLight[];
  fuseBlueMesh: THREE.Mesh;
  fuseRedMesh: THREE.Mesh;
  fuseBoxLamp: THREE.Mesh;
  underwaterShapes: THREE.Mesh[];
  updateWorld: (dt: number, time: number, flags: PuzzleFlags, playerPos: THREE.Vector3, chapter: number) => void;
}

export interface WorldCallbacks {
  getFlags: () => PuzzleFlags;
  openNote: (noteId: string) => void;
  openKeypad: () => void;
  showToast: (msg: string) => void;
  playSpatial: (key: string, pos: THREE.Vector3, subtitle?: string, isHorror?: boolean) => void;
  play2D: (key: string, vol?: number) => void;
  onChapterUnlocked: (chapter: number) => void;
  onVictory: () => void;
  onFlagsChanged: () => void;
}

function loadPbrSet(
  loader: THREE.TextureLoader,
  base: string,
  repeatX: number,
  repeatY: number,
  allTextures: THREE.Texture[],
  roughness = 0.85,
  metalness = 0.08,
  tile = 3,
): THREE.MeshStandardMaterial {
  const map = loader.load(`assets/textures/${base}_albedo.webp`);
  map.colorSpace = THREE.SRGBColorSpace;
  const normalMap = loader.load(`assets/textures/${base}_normal.data.webp`);
  const roughnessMap = loader.load(`assets/textures/${base}_roughness.data.webp`);

  const aoMap = loader.load(`assets/textures/${base}_ao.data.webp`);

  for (const t of [map, normalMap, roughnessMap, aoMap]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
    allTextures.push(t);
  }

  const mat = new THREE.MeshStandardMaterial({
    map,
    aoMap,
    aoMapIntensity: 1.0,
    normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap,
    roughness,
    metalness,
  });
  mat.userData.tile = tile; // اندازه هر تکرار بافت به متر
  return mat;
}

function makeWaterShader(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uReflectStrength: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec3 p = position;
        float w1 = sin(p.x * 1.4 + uTime * 1.6) * 0.025;
        float w2 = cos(p.y * 1.1 - uTime * 1.2) * 0.02;
        p.z += w1 + w2;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uReflectStrength;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      void main() {
        vec2 p = vWorldPos.xz * 0.65;
        float r1 = sin(p.x * 5.2 + uTime * 1.4) * cos(p.y * 4.6 - uTime * 1.1);
        float r2 = sin((p.x * 1.3 - p.y * 0.9) * 8.5 - uTime * 1.9) * 0.5;
        float r3 = cos((p.x * 0.7 + p.y * 1.4) * 13.0 + uTime * 2.2) * 0.25;
        float ripple = clamp((r1 + r2 + r3) * 0.35 + 0.5, 0.0, 1.0);

        // Concentric eerie disturbance ring from something moving beneath
        float dCenter = length(vWorldPos.xz - vec2(0.0, -82.0));
        float ring = sin(dCenter * 4.2 - uTime * 2.6) * exp(-dCenter * 0.22) * 0.5 + 0.5;

        vec3 deepCol = vec3(0.012, 0.032, 0.042);
        vec3 surfCol = vec3(0.035, 0.085, 0.098);
        vec3 glintCol = vec3(0.24, 0.38, 0.42) * uReflectStrength;

        vec3 col = mix(deepCol, surfCol, ripple * 0.55 + ring * 0.22);
        float spec = pow(max(ripple * 0.8 + ring * 0.2, 0.0), 10.0) * 0.55;
        col += glintCol * spec;

        vec3 view = normalize(cameraPosition - vWorldPos);
        vec3 n = normalize(vec3(r1 * 0.09 + r3 * 0.12, 1.0, r2 * 0.14));
        float fres = pow(1.0 - clamp(dot(view, n), 0.0, 1.0), 4.0);
        col = mix(col, vec3(0.07, 0.13, 0.15) * uReflectStrength, fres * 0.75);
        vec3 refl = reflect(-view, n);
        vec3 lamps[3] = vec3[3](vec3(0.0, 3.9, -70.0), vec3(0.0, 3.9, -82.0), vec3(0.0, 3.9, -92.0));
        for (int i = 0; i < 3; i++) {
          float s = pow(max(dot(refl, normalize(lamps[i] - vWorldPos)), 0.0), 220.0);
          col += (i == 1 ? vec3(0.45, 0.9, 0.65) : vec3(1.0, 0.22, 0.14)) * s * uReflectStrength;
        }
        gl_FragColor = vec4(col, 0.9);
      }
    `,
  });
}

export async function buildHorrorWorld(
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  callbacks: WorldCallbacks,
): Promise<HorrorWorldRefs> {
  const texLoader = new THREE.TextureLoader();
  const gltfLoader = new GLTFLoader();
  const allTextures: THREE.Texture[] = [];
  const colliders: AABB[] = [];
  const interactables: Interactable[] = [];

  // Load our 6 Blender .glb models in parallel
  const [doorGltf, valveGltf, fuseGltf, bedGltf, mirrorGltf, flashGltf] = await Promise.all([
    gltfLoader.loadAsync('assets/models/door_heavy.glb'),
    gltfLoader.loadAsync('assets/models/valve_wheel.glb'),
    gltfLoader.loadAsync('assets/models/fuse_box.glb'),
    gltfLoader.loadAsync('assets/models/hospital_bed.glb'),
    gltfLoader.loadAsync('assets/models/mirror_stand.glb'),
    gltfLoader.loadAsync('assets/models/flashlight_vm.glb'),
  ]);

  const prepGltf = (root: THREE.Object3D, cast = true, recv = true): THREE.Object3D => {
    const clone = root.clone(true);
    clone.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) {
        c.castShadow = cast;
        c.receiveShadow = recv;
      }
    });
    return clone;
  };

  // Shared PBR Materials
  const matHospWall = loadPbrSet(texLoader, 'wall_hospital', 1, 1, allTextures, 0.86, 0.05, 3.2);
  const matHospFloor = loadPbrSet(texLoader, 'floor_tile', 1, 1, allTextures, 0.42, 0.12, 3);
  const matConcrete = loadPbrSet(texLoader, 'concrete_abyss', 1, 1, allTextures, 0.9, 0.06, 4.5);
  const matTunnelWet = loadPbrSet(texLoader, 'tunnel_wet', 1, 1, allTextures, 0.34, 0.18, 3.4);
  const matMetalRust = loadPbrSet(texLoader, 'metal_rust', 1, 1, allTextures, 0.48, 0.62, 2.2);
  const matCeiling = new THREE.MeshStandardMaterial({ color: 0x1b2022, roughness: 0.95, metalness: 0.1 });
  const matNotePaper = new THREE.MeshStandardMaterial({
    color: 0xe6d8b5,
    emissive: 0x3b3120,
    emissiveIntensity: 0.55,
    roughness: 0.8,
  });
  const matLampWarm = new THREE.MeshStandardMaterial({
    color: 0xdff2e1,
    emissive: 0x9de6b8,
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });
  const matLampRed = new THREE.MeshStandardMaterial({
    color: 0xffc6bc,
    emissive: 0xd94330,
    emissiveIntensity: 1.9,
    roughness: 0.2,
  });

  // Helper to add architectural box with optional collider
  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    collide = true,
    castShadow = false,
    receiveShadow = true,
    active?: () => boolean,
  ): THREE.Mesh => {
    const geo = new THREE.BoxGeometry(w, h, d);
    const tile = mat.userData.tile as number | undefined;
    if (tile) {
      // UV بر اساس ابعاد واقعی تا بافت کشیده نشود
      const faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        const [fw, fh] = faces[Math.floor(i / 4)];
        uv.setXY(i, (uv.getX(i) * fw) / tile, (uv.getY(i) * fh) / tile);
      }
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    scene.add(mesh);
    if (collide) {
      colliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minY: y - h / 2,
        maxY: y + h / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        active,
      });
    }
    return mesh;
  };

  // Helper for horizontal pipe run
  const addPipe = (x: number, y: number, z: number, len: number, rotZ = 0, rotX = Math.PI / 2, r = 0.08): void => {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 12), matMetalRust);
    pipe.position.set(x, y, z);
    pipe.rotation.set(rotX, 0, rotZ);
    pipe.castShadow = false;
    pipe.receiveShadow = true;
    scene.add(pipe);
  };

  // Helper for ceiling fluorescent fixture
  const addCeilingLamp = (x: number, y: number, z: number, mat: THREE.Material = matLampWarm): void => {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.24), matMetalRust);
    housing.position.set(x, y, z);
    scene.add(housing);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.05, 0.14), mat);
    bulb.position.set(x, y - 0.05, z);
    scene.add(bulb);
  };

  // Helper for interactive Persian note
  const addNote = (noteId: string, x: number, y: number, z: number, rotY = 0, rotX = -Math.PI / 2): void => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.015), matNotePaper);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rotX, rotY, 0);
    scene.add(mesh);
    interactables.push({
      id: `interact_${noteId}`,
      mesh,
      label: `خواندن: ${GAME_NOTES[noteId].title}`,
      enabled: () => true,
      onInteract: () => {
        callbacks.play2D('paper_note', 0.75);
        callbacks.openNote(noteId);
      },
    });
  };

  // =========================================================================
  // POOLED FOCAL POINT LIGHTS (3 lights kept always visible, repositioned/modulated)
  // =========================================================================
  const focalLights: THREE.PointLight[] = [
    new THREE.PointLight(0x9be0c4, 3.2, 16, 1.6),
    new THREE.PointLight(0xd99262, 2.8, 18, 1.6),
    new THREE.PointLight(0x7ab8d9, 3.0, 22, 1.5),
  ];
  focalLights[0].position.set(0, 2.75, -8);
  focalLights[1].position.set(4.5, 2.6, -15);
  focalLights[2].position.set(0, 2.6, -24);
  for (const l of focalLights) scene.add(l);

  // Flashlight viewmodel attached to camera
  const flashlightViewmodel = prepGltf(flashGltf.scene, false, false);
  flashlightViewmodel.position.set(0.24, -0.22, -0.38);
  camera.add(flashlightViewmodel);

  // =========================================================================
  // CHAPTER 1: CLAUSTROPHOBIC CORRIDOR & TRAPPED ARCHIVE (Z: +2 to -28)
  // =========================================================================
  // Corridor floor & ceiling (X: -1.6..+1.6, Z: +2..-28)
  addBox(3.4, 0.2, 31, 0, -0.1, -13, matHospFloor, false);
  addBox(3.4, 0.2, 31, 0, 3.2, -13, matCeiling, false);
  // Back wall behind spawn
  addBox(3.4, 3.3, 0.3, 0, 1.6, 2.1, matHospWall, true);

  // Left corridor wall segments (leaving doorway gap at Z: -12..-14.4 into Left Storage Niche)
  addBox(0.3, 3.3, 14.2, -1.65, 1.6, -5.0, matHospWall, true);
  addBox(0.3, 3.3, 13.8, -1.65, 1.6, -21.2, matHospWall, true);
  addBox(0.3, 0.8, 2.4, -1.65, 2.85, -13.2, matHospWall, false);

  // Right corridor wall segments (leaving doorway gap at Z: -12.6..-15.2 into Archive Room)
  addBox(0.3, 3.3, 14.8, 1.65, 1.6, -5.3, matHospWall, true);
  addBox(0.3, 3.3, 13.0, 1.65, 1.6, -21.6, matHospWall, true);
  addBox(0.3, 0.8, 2.6, 1.65, 2.85, -13.9, matHospWall, false);

  // Overhead pipes & ceiling fixtures in Chapter 1
  addPipe(-1.32, 2.88, -13, 29, 0, Math.PI / 2, 0.07);
  addPipe(-1.12, 2.95, -13, 29, 0, Math.PI / 2, 0.05);
  addPipe(1.32, 2.88, -13, 29, 0, Math.PI / 2, 0.07);
  addCeilingLamp(0, 3.08, -5);
  addCeilingLamp(0, 3.08, -14);
  addCeilingLamp(0, 3.08, -24, matLampRed);

  // Illusion Door at Z = -18 (starts ajar, slams shut when approached — opens on E once slammed or walked around!)
  // Actually let's make it slam shut & latch briefly, and player can push it open with E after slamming so it never blocks!
  addBox(0.95, 3.3, 0.25, -1.08, 1.6, -18, matHospWall, true);
  addBox(0.95, 3.3, 0.25, 1.08, 1.6, -18, matHospWall, true);
  addBox(1.3, 0.9, 0.25, 0, 2.8, -18, matHospWall, false);

  const illusionDoorPivot = new THREE.Group();
  illusionDoorPivot.position.set(-0.58, 0, -18);
  illusionDoorPivot.rotation.y = 0.65; // Appears open from afar!
  const illusionDoorMesh = prepGltf(doorGltf.scene, true, true);
  illusionDoorPivot.add(illusionDoorMesh);
  scene.add(illusionDoorPivot);

  let illusionDoorReopened = false;
  colliders.push({
    minX: -0.62,
    maxX: 0.62,
    minY: 0,
    maxY: 2.4,
    minZ: -18.2,
    maxZ: -17.8,
    active: () => callbacks.getFlags().illusionDoorSlammed && !illusionDoorReopened,
  });
  interactables.push({
    id: 'illusion_door',
    mesh: illusionDoorMesh,
    label: 'باز کردن درِ راهرو',
    interactionType: 'door',
    enabled: () => callbacks.getFlags().illusionDoorSlammed && !illusionDoorReopened,
    onInteract: () => {
      illusionDoorReopened = true;
      callbacks.playSpatial('door_unlock', illusionDoorPivot.position, '[در با صدای جیرجیر سنگین باز شد]');
    },
  });

  // Shifting Hospital Bed (environmental storytelling + subtle room shift horror!)
  const shiftingBed = prepGltf(bedGltf.scene, true, true);
  shiftingBed.position.set(-0.92, 0, -7.2);
  shiftingBed.rotation.y = 0.08;
  scene.add(shiftingBed);

  // Corridor Note on a small rusted side table near Z = -5.5
  addBox(0.65, 0.85, 0.55, 1.12, 0.425, -5.5, matMetalRust, true, true, true);
  addNote('note_corridor', 1.12, 0.87, -5.5, 0.2, -Math.PI / 2);

  // --- Archive Room (Right side: X: +1.65..+8.6, Z: -10.5..-18.5) ---
  addBox(7.2, 0.2, 8.2, 5.2, -0.1, -14.5, matHospFloor, false);
  addBox(7.2, 0.2, 8.2, 5.2, 3.2, -14.5, matCeiling, false);
  addBox(7.2, 3.3, 0.3, 5.2, 1.6, -10.4, matHospWall, true);
  addBox(7.2, 3.3, 0.3, 5.2, 1.6, -18.6, matHospWall, true);
  addBox(0.3, 3.3, 8.4, 8.75, 1.6, -14.5, matHospWall, true);
  addCeilingLamp(5.2, 3.08, -14.5);

  // Archive desk & shelves
  addBox(1.8, 0.88, 0.9, 6.2, 0.44, -12.4, matMetalRust, true, true, true);
  addBox(0.7, 2.2, 2.8, 8.1, 1.1, -15.8, matMetalRust, true, true, true);
  addNote('note_symbols', 6.0, 0.9, -12.4, -0.15, -Math.PI / 2);

  // Blue Fuse on Archive Desk
  const fuseBlueMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.24, 14),
    new THREE.MeshStandardMaterial({ color: 0x3b8eea, emissive: 0x1c58a6, emissiveIntensity: 1.4, metalness: 0.4, roughness: 0.3 }),
  );
  fuseBlueMesh.position.set(6.75, 0.96, -12.3);
  fuseBlueMesh.rotation.z = Math.PI / 2;
  scene.add(fuseBlueMesh);
  interactables.push({
    id: 'pickup_fuse_blue',
    mesh: fuseBlueMesh,
    label: 'برداشتن فیوز آبی',
    interactionType: 'pickup',
    enabled: () => !callbacks.getFlags().hasBlueFuse,
    onInteract: () => {
      callbacks.getFlags().hasBlueFuse = true;
      fuseBlueMesh.visible = false;
      callbacks.play2D('switch_click', 0.8);
      callbacks.showToast('فیوز آبی برداشته شد.');
      callbacks.onFlagsChanged();
    },
  });

  // Wall-mounted Fuse Box (Blender GLB) in Archive Room
  const fuseBoxObj = prepGltf(fuseGltf.scene, true, true);
  fuseBoxObj.position.set(4.5, 1.05, -18.35);
  scene.add(fuseBoxObj);
  const fuseBoxLamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.06, 12, 12),
    new THREE.MeshStandardMaterial({ color: 0xff3b2f, emissive: 0xff2a1e, emissiveIntensity: 2.0 }),
  );
  fuseBoxLamp.position.set(4.68, 1.7, -18.2);
  scene.add(fuseBoxLamp);

  interactables.push({
    id: 'fuse_box',
    mesh: fuseBoxObj,
    label: 'بررسی جعبه فیوز',
    interactionType: 'switch',
    getLabel: () => {
      const f = callbacks.getFlags();
      if (f.fuseBoxPowered) return 'جعبه برق فعال است';
      if (f.hasBlueFuse && f.hasRedFuse) return 'جاگذاری هر دو فیوز در جعبه برق';
      if (f.hasBlueFuse || f.hasRedFuse) return 'نیازمند هر دو فیوز (آبی و سرخ)';
      return 'جعبه برق خاموش است (۲ فیوز کم است)';
    },
    enabled: () => !callbacks.getFlags().fuseBoxPowered,
    onInteract: () => {
      const f = callbacks.getFlags();
      if (f.hasBlueFuse && f.hasRedFuse) {
        f.fusesInserted = 2;
        f.fuseBoxPowered = true;
        const m = fuseBoxLamp.material as THREE.MeshStandardMaterial;
        m.color.setHex(0x4ef09a);
        m.emissive.setHex(0x2be07a);
        callbacks.playSpatial('switch_click', fuseBoxObj.position, '[جریان برق اضطراری وصل شد!]');
        callbacks.showToast('برق قفل نمادین در انتهای راهرو وصل شد.');
        callbacks.onFlagsChanged();
      } else {
        callbacks.play2D('switch_click', 0.45);
        callbacks.showToast('برای وصل کردن برق به هر دو فیوز آبی و سرخ نیاز دارید.');
      }
    },
  });

  // --- Left Storage Niche (X: -1.65..-5.8, Z: -10.8..-15.6) + Secret Room behind loose panel (X: -5.8..-9.2) ---
  addBox(7.8, 0.2, 5.2, -5.5, -0.1, -13.2, matHospFloor, false);
  addBox(7.8, 0.2, 5.2, -5.5, 3.2, -13.2, matCeiling, false);
  addBox(7.8, 3.3, 0.3, -5.5, 1.6, -10.6, matHospWall, true);
  addBox(7.8, 3.3, 0.3, -5.5, 1.6, -15.8, matHospWall, true);
  addBox(0.3, 3.3, 5.4, -9.35, 1.6, -13.2, matHospWall, true);

  // Red Fuse tucked on a crate in the Left Storage Niche
  addBox(0.85, 0.72, 0.85, -4.6, 0.36, -11.6, matMetalRust, true, true, true);
  const fuseRedMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.24, 14),
    new THREE.MeshStandardMaterial({ color: 0xe64539, emissive: 0xb82218, emissiveIntensity: 1.5, metalness: 0.4, roughness: 0.3 }),
  );
  fuseRedMesh.position.set(-4.6, 0.78, -11.6);
  fuseRedMesh.rotation.z = Math.PI / 2;
  scene.add(fuseRedMesh);
  interactables.push({
    id: 'pickup_fuse_red',
    mesh: fuseRedMesh,
    label: 'برداشتن فیوز سرخ',
    interactionType: 'pickup',
    enabled: () => !callbacks.getFlags().hasRedFuse,
    onInteract: () => {
      callbacks.getFlags().hasRedFuse = true;
      fuseRedMesh.visible = false;
      callbacks.play2D('switch_click', 0.8);
      callbacks.showToast('فیوز سرخ برداشته شد.');
      callbacks.onFlagsChanged();
    },
  });

  // Secret Loose Wall Panel separating Left Niche from Secret Watchman Room at X = -5.8
  addBox(0.25, 3.3, 1.8, -5.8, 1.6, -11.5, matHospWall, true);
  addBox(0.25, 3.3, 1.8, -5.8, 1.6, -14.9, matHospWall, true);
  const secretPanelMesh = addBox(
    0.16,
    2.4,
    1.65,
    -5.8,
    1.2,
    -13.2,
    matMetalRust,
    true,
    true,
    true,
    () => !callbacks.getFlags().secretRoomOpened,
  );
  interactables.push({
    id: 'secret_panel',
    mesh: secretPanelMesh,
    label: 'کنار زدن پنل فلزی لق',
    interactionType: 'door',
    enabled: () => !callbacks.getFlags().secretRoomOpened,
    onInteract: () => {
      callbacks.getFlags().secretRoomOpened = true;
      callbacks.getFlags().secretFound = true;
      secretPanelMesh.position.set(-6.4, 1.2, -14.5);
      secretPanelMesh.rotation.y = 0.65;
      callbacks.playSpatial('door_unlock', secretPanelMesh.position, '[اتاق پنهان نگهبان کشف شد!]');
      callbacks.showToast('اتاق پنهان کشف شد!');
      callbacks.onFlagsChanged();
    },
  });

  // Secret Room Note & Desk
  addBox(0.9, 0.82, 1.3, -8.2, 0.41, -13.2, matMetalRust, true, true, true);
  addNote('note_secret', -8.1, 0.84, -13.2, Math.PI / 2, -Math.PI / 2);

  // --- Chapter 1 Exit Bulkhead & Symbol Lock at Z = -28 ---
  addBox(1.05, 3.3, 0.35, -1.12, 1.6, -28, matConcrete, true);
  addBox(1.05, 3.3, 0.35, 1.12, 1.6, -28, matConcrete, true);
  addBox(1.3, 0.9, 0.35, 0, 2.8, -28, matConcrete, false);

  const ch1ExitDoorPivot = new THREE.Group();
  ch1ExitDoorPivot.position.set(-0.58, 0, -28);
  const ch1ExitMesh = prepGltf(doorGltf.scene, true, true);
  ch1ExitDoorPivot.add(ch1ExitMesh);
  scene.add(ch1ExitDoorPivot);

  colliders.push({
    minX: -0.65,
    maxX: 0.65,
    minY: 0,
    maxY: 2.5,
    minZ: -28.25,
    maxZ: -27.75,
    active: () => !callbacks.getFlags().symbolLockSolved,
  });

  const keypadPanel = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.42, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x263236, emissive: 0x3b6e66, emissiveIntensity: 0.8, metalness: 0.6, roughness: 0.3 }),
  );
  keypadPanel.position.set(0.95, 1.45, -27.78);
  scene.add(keypadPanel);

  interactables.push({
    id: 'ch1_symbol_lock',
    mesh: keypadPanel,
    label: 'قفل نمادین خروجی',
    interactionType: 'switch',
    getLabel: () => {
      const f = callbacks.getFlags();
      if (f.symbolLockSolved) return 'در خروجی باز است';
      if (!f.fuseBoxPowered) return 'قفل نمادین (برق قطع است — جعبه فیوز را فعال کن)';
      return 'وارد کردن رمز نمادین خروجی';
    },
    enabled: () => !callbacks.getFlags().symbolLockSolved,
    onInteract: () => {
      const f = callbacks.getFlags();
      if (!f.fuseBoxPowered) {
        callbacks.play2D('switch_click', 0.4);
        callbacks.showToast('برق این قفل قطع است. اول هر دو فیوز را در اتاق بایگانی جاگذاری کنید.');
        return;
      }
      callbacks.openKeypad();
    },
  });

  // =========================================================================
  // CHAPTER 2: NYCTOPHOBIA & ACROPHOBIA — ABYSSAL SHAFT & CATWALK (Z: -28 to -62)
  // =========================================================================
  // Massive Abyssal Shaft outer walls (X: -12..+12, Z: -28..-62, Y: -22..+12)
  addBox(0.5, 34, 34, -12, -5, -45, matConcrete, true);
  addBox(0.5, 34, 34, 12, -5, -45, matConcrete, true);
  addBox(24, 34, 0.5, 0, -5, -28.25, matConcrete, false); // visual wall around door
  addBox(24, 0.5, 34, 0, 11.5, -45, matCeiling, false);
  // Deep abyssal pit floor far below (purely visual sense of height!)
  addBox(24, 0.5, 34, 0, -20, -45, matConcrete, false);

  // Towering concrete pillars dropping into the abyss
  for (const px of [-8.5, 8.5]) {
    for (const pz of [-34, -44, -54]) {
      addBox(1.4, 32, 1.4, px, -5, pz, matConcrete, false);
    }
  }

  // Exposed Catwalk Deck (main spine X: -2.2..+2.2, Z: -28..-62, plus cross platform X: -7.5..+7.5, Z: -34..-49)
  addBox(4.4, 0.25, 34.4, 0, -0.125, -45, matMetalRust, false);
  addBox(15.2, 0.25, 15.2, 0, -0.125, -41.5, matMetalRust, false);

  // Safety railings & edge colliders so player feels dizzying height without accidentally falling off
  const addRailing = (x: number, z: number, w: number, d: number): void => {
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), matMetalRust);
    topRail.position.set(x, 1.02, z);
    scene.add(topRail);
    const midRail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), matMetalRust);
    midRail.position.set(x, 0.55, z);
    scene.add(midRail);
    colliders.push({
      minX: x - Math.max(w / 2, 0.12),
      maxX: x + Math.max(w / 2, 0.12),
      minY: 0,
      maxY: 2.5,
      minZ: z - Math.max(d / 2, 0.12),
      maxZ: z + Math.max(d / 2, 0.12),
    });
  };
  // Entry spine railings (Z: -28..-34)
  addRailing(-2.15, -31, 0.08, 6);
  addRailing(2.15, -31, 0.08, 6);
  // Cross platform outer railings (X: -7.5..+7.5, Z: -34..-49)
  addRailing(-4.85, -34, 5.4, 0.08);
  addRailing(4.85, -34, 5.4, 0.08);
  addRailing(-7.5, -41.5, 0.08, 15.0);
  addRailing(7.5, -41.5, 0.08, 15.0);
  addRailing(-4.85, -49, 5.4, 0.08);
  addRailing(4.85, -49, 5.4, 0.08);
  // Exit spine railings (Z: -49..-62)
  addRailing(-2.15, -55.5, 0.08, 13);
  addRailing(2.15, -55.5, 0.08, 13);

  // Chapter 2 Note on a railing lectern at entry
  addBox(0.55, 1.0, 0.45, 1.65, 0.5, -31.5, matMetalRust, true);
  addNote('note_abyss', 1.65, 1.02, -31.5, -0.35, -Math.PI / 2);

  // Distant Vanishing Silhouette standing on the far catwalk at (0, 1.15, -54)
  const silGeo = new THREE.PlaneGeometry(0.95, 2.25);
  const silMat = new THREE.MeshBasicMaterial({
    color: 0x050709,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const abyssSilhouette = new THREE.Mesh(silGeo, silMat);
  abyssSilhouette.position.set(0, 1.15, -54);
  scene.add(abyssSilhouette);

  // Peripheral Shadow Dart (reused mesh)
  const peripheralShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.85, 2.1),
    new THREE.MeshBasicMaterial({ color: 0x040507, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false }),
  );
  peripheralShadow.visible = false;
  scene.add(peripheralShadow);

  // --- Puzzle 2A: Light & Reflection Alignment ---
  // Emitter at (-6.2, 1.38, -36) -> Mirror 1 at (0, 0, -36) -> Mirror 2 at (0, 0, -46) -> Receiver at (6.2, 1.38, -46)
  const emitterPed = addBox(0.55, 1.45, 0.55, -6.2, 0.725, -36, matMetalRust, true);
  const emitterLens = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 14, 14),
    new THREE.MeshStandardMaterial({ color: 0x8ef7c5, emissive: 0x4ef0a3, emissiveIntensity: 2.2 }),
  );
  emitterLens.position.set(-5.9, 1.38, -36);
  scene.add(emitterLens);
  void emitterPed;

  const mirror1Obj = prepGltf(mirrorGltf.scene, true, true);
  mirror1Obj.position.set(0, 0, -36);
  scene.add(mirror1Obj);
  colliders.push({ minX: -0.45, maxX: 0.45, minY: 0, maxY: 1.8, minZ: -36.45, maxZ: -35.55 });

  const mirror2Obj = prepGltf(mirrorGltf.scene, true, true);
  mirror2Obj.position.set(0, 0, -46);
  scene.add(mirror2Obj);
  colliders.push({ minX: -0.45, maxX: 0.45, minY: 0, maxY: 1.8, minZ: -46.45, maxZ: -45.55 });

  addBox(0.55, 1.45, 0.55, 6.2, 0.725, -46, matMetalRust, true);
  const receiverCrystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.24, 0),
    new THREE.MeshStandardMaterial({ color: 0x3b5258, emissive: 0x1a3038, emissiveIntensity: 0.8, metalness: 0.3, roughness: 0.2 }),
  );
  receiverCrystal.position.set(6.2, 1.65, -46);
  scene.add(receiverCrystal);

  // Volumetric-style glowing light beam segments
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0x72f5ba,
    transparent: true,
    opacity: 0.52,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const makeBeam = (len: number): THREE.Mesh => {
    const geo = new THREE.CylinderGeometry(0.045, 0.045, len, 10);
    geo.rotateZ(Math.PI / 2);
    const m = new THREE.Mesh(geo, beamMat);
    scene.add(m);
    return m;
  };
  const beam1 = makeBeam(6.0);
  beam1.position.set(-3.0, 1.38, -36);

  const beam2 = makeBeam(10.0);
  beam2.position.set(0, 1.38, -41);
  beam2.rotation.y = Math.PI / 2;

  const beam3 = makeBeam(6.0);
  beam3.position.set(3.0, 1.38, -46);

  // Correct alignment: mirror1Step === 3 (reflects +X incoming into -Z), mirror2Step === 7 (reflects -Z incoming into +X)
  const updateMirrorVisuals = (flags: PuzzleFlags): void => {
    mirror1Obj.rotation.y = (flags.mirror1Step * Math.PI) / 4;
    mirror2Obj.rotation.y = (flags.mirror2Step * Math.PI) / 4;

    const m1Aligned = flags.mirror1Step % 4 === 3;
    const m2Aligned = flags.mirror2Step % 4 === 3;

    // Show beam2 rotated according to mirror1Step so player gets immediate visual feedback!
    const angle1 = (flags.mirror1Step * Math.PI) / 2;
    beam2.visible = true;
    beam2.position.set(Math.cos(angle1) * 4.5, 1.38, -36 + Math.sin(angle1) * 4.5);
    beam2.rotation.y = -angle1;
    if (m1Aligned) {
      beam2.position.set(0, 1.38, -41);
      beam2.rotation.y = Math.PI / 2;
    }

    beam3.visible = m1Aligned;
    if (m1Aligned) {
      if (m2Aligned) {
        beam3.position.set(3.0, 1.38, -46);
        beam3.rotation.y = 0;
      } else {
        const angle2 = (flags.mirror2Step * Math.PI) / 2;
        beam3.position.set(Math.cos(angle2) * 3.0, 1.38, -46 + Math.sin(angle2) * 3.0);
        beam3.rotation.y = -angle2;
      }
    }

    const solved = m1Aligned && m2Aligned;
    if (solved && !flags.lightPuzzleSolved) {
      flags.lightPuzzleSolved = true;
      callbacks.playSpatial('door_unlock', receiverCrystal.position, '[پرتو نور به گیرنده کریستالی رسید! سامانه اول فعال شد]');
      callbacks.showToast('پازل بازتاب نور حل شد!');
      callbacks.onFlagsChanged();
      if (flags.echoVentSolved) {
        callbacks.onChapterUnlocked(3);
      }
    }
    const rMat = receiverCrystal.material as THREE.MeshStandardMaterial;
    rMat.emissive.setHex(flags.lightPuzzleSolved ? 0x4ef0a3 : 0x1a3038);
    rMat.emissiveIntensity = flags.lightPuzzleSolved ? 2.4 : 0.7;
  };

  interactables.push({
    id: 'mirror_1',
    mesh: mirror1Obj,
    label: 'چرخاندن آینه اول (۴۵ درجه)',
    interactionType: 'mirror',
    enabled: () => !callbacks.getFlags().lightPuzzleSolved,
    onInteract: () => {
      const f = callbacks.getFlags();
      f.mirror1Step = (f.mirror1Step + 1) % 8;
      callbacks.playSpatial('switch_click', mirror1Obj.position);
      updateMirrorVisuals(f);
      callbacks.onFlagsChanged();
    },
  });

  interactables.push({
    id: 'mirror_2',
    mesh: mirror2Obj,
    label: 'چرخاندن آینه دوم (۴۵ درجه)',
    interactionType: 'mirror',
    enabled: () => !callbacks.getFlags().lightPuzzleSolved,
    onInteract: () => {
      const f = callbacks.getFlags();
      f.mirror2Step = (f.mirror2Step + 1) % 8;
      callbacks.playSpatial('switch_click', mirror2Obj.position);
      updateMirrorVisuals(f);
      callbacks.onFlagsChanged();
    },
  });

  // --- Puzzle 2B: 3D Audio-Direction Echo Vent Puzzle ---
  const ventPositions = [
    new THREE.Vector3(-7.1, 1.5, -42), // 0: Left
    new THREE.Vector3(0.0, 1.5, -59.5), // 1: Ahead near gate
    new THREE.Vector3(7.1, 1.5, -39), // 2: Right (default true vent)
  ];
  const ventNames = ['دریچه تهویه سمت چپ', 'دریچه تهویه انتهای پل', 'دریچه تهویه سمت راست'];
  const ventLamps: THREE.Mesh[] = [];

  ventPositions.forEach((vp, idx) => {
    const grate = addBox(0.32, 0.9, 0.9, vp.x, vp.y, vp.z, matMetalRust, false);
    if (idx === 1) grate.rotation.y = Math.PI / 2;
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0x8ea8a2, emissive: 0x3b6068, emissiveIntensity: 1.0 }),
    );
    lamp.position.set(vp.x, vp.y + 0.62, vp.z);
    scene.add(lamp);
    ventLamps.push(lamp);

    interactables.push({
      id: `echo_vent_${idx}`,
      mesh: grate,
      label: `فعال‌سازی ${ventNames[idx]}`,
      interactionType: 'switch',
      enabled: () => !callbacks.getFlags().echoVentSolved,
      onInteract: () => {
        const f = callbacks.getFlags();
        if (idx === f.trueVentIndex) {
          f.echoVentSolved = true;
          (lamp.material as THREE.MeshStandardMaterial).emissive.setHex(0x4ef0a3);
          callbacks.playSpatial('door_unlock', vp, '[منبع واقعی پژواک شناسایی شد! قفل صوتی باز شد]');
          callbacks.showToast('پازل پژواک صوتی حل شد!');
          callbacks.onFlagsChanged();
          if (f.lightPuzzleSolved) {
            callbacks.onChapterUnlocked(3);
          }
        } else {
          callbacks.playSpatial('pipe_creak', vp, '[این دریچه فقط پژواک کاذب دارد... دوباره گوش بده]', true);
          callbacks.showToast('این دریچه درست نبود. به جهت دقیق صدای زنگوله گوش بده.');
        }
      },
    });
  });

  // Chapter 2 Exit Hydraulic Gate at Z = -62
  addBox(10.8, 12, 0.45, -6.6, 5.5, -62, matConcrete, true);
  addBox(10.8, 12, 0.45, 6.6, 5.5, -62, matConcrete, true);
  addBox(2.8, 9.2, 0.45, 0, 7.1, -62, matConcrete, false);

  const ch2ExitDoorPivot = new THREE.Group();
  ch2ExitDoorPivot.position.set(-0.58, 0, -62);
  const ch2ExitMesh = prepGltf(doorGltf.scene, true, true);
  ch2ExitDoorPivot.add(ch2ExitMesh);
  scene.add(ch2ExitDoorPivot);

  colliders.push({
    minX: -1.2,
    maxX: 1.2,
    minY: 0,
    maxY: 2.6,
    minZ: -62.35,
    maxZ: -61.65,
    active: () => !(callbacks.getFlags().lightPuzzleSolved && callbacks.getFlags().echoVentSolved),
  });

  // =========================================================================
  // CHAPTER 3: THALASSOPHOBIA — FLOODED TUNNEL & PUMP STATION (Z: -62 to -96)
  // =========================================================================
  // Flooded hall floor at Y = -1.2 (Z: -62..-96, X: -6.5..+6.5)
  // Short ramp/step transition from Z = -62 (Y=0) to Z = -66 (Y=-1.2)
  addBox(13.2, 0.25, 34.4, 0, -1.32, -79, matTunnelWet, false);
  addBox(13.2, 0.25, 34.4, 0, 4.1, -79, matCeiling, false);
  addBox(0.4, 5.6, 34.4, -6.6, 1.4, -79, matTunnelWet, true);
  addBox(0.4, 5.6, 34.4, 6.6, 1.4, -79, matTunnelWet, true);

  // Heavy industrial pipes & support columns in Pump Station
  for (const cz of [-72, -80, -88]) {
    addBox(0.85, 5.4, 0.85, -4.4, 1.4, cz, matConcrete, true);
    addBox(0.85, 5.4, 0.85, 4.4, 1.4, cz, matConcrete, true);
    addPipe(0, 3.6, cz, 12.6, Math.PI / 2, 0, 0.16);
  }
  addCeilingLamp(0, 3.92, -70, matLampRed);
  addCeilingLamp(0, 3.92, -82, matLampWarm);
  addCeilingLamp(0, 3.92, -92, matLampRed);

  // Reflective Animated Water Plane (starts at Y = -0.68, drains down to Y = -1.19 when solved)
  const waterMaterial = makeWaterShader();
  const waterGeo = new THREE.PlaneGeometry(13.0, 31.0, 44, 64);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMesh = new THREE.Mesh(waterGeo, waterMaterial);
  waterMesh.position.set(0, -0.68, -80.5);
  scene.add(waterMesh);

  // Unsettling dark submerged shapes slowly gliding beneath the water surface
  const underwaterShapes: THREE.Mesh[] = [];
  const subMat = new THREE.MeshStandardMaterial({ color: 0x05090b, roughness: 0.9, metalness: 0.1 });
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 1.8, 6, 12), subMat);
    s.rotation.x = Math.PI / 2;
    s.position.set((i - 1) * 2.5, -1.02, -76 - i * 5);
    scene.add(s);
    underwaterShapes.push(s);
  }

  // Chapter 3 Note on a dry concrete control podium near entry (-2.2, -0.1, -67.5)
  addBox(0.75, 1.15, 0.65, -2.2, -0.62, -67.5, matConcrete, true);
  addNote('note_pump', -2.2, -0.02, -67.5, 0.3, -Math.PI / 2);

  // --- Puzzle 3: Three Color-Coded Pressure Valves (Order: blue -> red -> yellow) ---
  const valveDefs: Array<{ id: 'blue' | 'red' | 'yellow'; label: string; pos: [number, number, number]; rotY: number; color: number }> = [
    { id: 'blue', label: 'شیر فشار آبی', pos: [-6.15, 0.35, -75], rotY: Math.PI / 2, color: 0x3b8eea },
    { id: 'red', label: 'شیر فشار قرمز', pos: [0.0, 0.35, -80], rotY: 0, color: 0xe64539 },
    { id: 'yellow', label: 'شیر فشار زرد', pos: [6.15, 0.35, -85], rotY: -Math.PI / 2, color: 0xe8c547 },
  ];
  const valveMeshes: Record<string, THREE.Object3D> = {};

  // Central pipe stand for Red Valve
  addBox(0.45, 2.2, 0.45, 0, -0.2, -80.25, matMetalRust, true);

  for (const vd of valveDefs) {
    const vObj = prepGltf(valveGltf.scene, true, true);
    vObj.position.set(vd.pos[0], vd.pos[1], vd.pos[2]);
    vObj.rotation.y = vd.rotY;
    scene.add(vObj);
    valveMeshes[vd.id] = vObj;

    // Color indicator beacon right above valve
    const badge = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 12, 12),
      new THREE.MeshStandardMaterial({ color: vd.color, emissive: vd.color, emissiveIntensity: 1.5 }),
    );
    badge.position.set(vd.pos[0], vd.pos[1] + 0.55, vd.pos[2]);
    scene.add(badge);

    interactables.push({
      id: `valve_${vd.id}`,
      mesh: vObj,
      label: `چرخاندن ${vd.label}`,
      interactionType: 'valve',
      enabled: () => !callbacks.getFlags().waterDrained,
      onInteract: () => {
        const f = callbacks.getFlags();
        const expected = ['blue', 'red', 'yellow'];
        const step = f.valvesTurned.length;
        vObj.rotation.z += Math.PI * 0.75;
        callbacks.playSpatial('valve_turn', vObj.position);

        if (vd.id === expected[step]) {
          f.valvesTurned.push(vd.id);
          if (f.valvesTurned.length === 3) {
            f.waterDrained = true;
            f.finalDoorOpen = true;
            callbacks.playSpatial('door_unlock', new THREE.Vector3(0, 0.2, -95), '[آب تونل تخلیه شد! درِ خروج نهایی باز شد!]');
            callbacks.showToast('آب تخلیه شد! به سمت در خروج نهایی بروید.');
          } else {
            callbacks.showToast(`${vd.label} در جای درست قفل شد (${f.valvesTurned.length} از ۳).`);
          }
        } else {
          f.valvesTurned = [];
          callbacks.playSpatial('pipe_creak', vObj.position, '[فشار برگشت! ترتیب شیرها اشتباه بود — دوباره از آبی شروع کن]');
          callbacks.showToast('ترتیب اشتباه بود! ترتیب درست: آبی ← قرمز ← زرد.');
        }
        callbacks.onFlagsChanged();
      },
    });
  }

  // Alternate Solution: Emergency Pump Override Switch on column (-4.4, 0.4, -88)
  const overrideBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.44, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x3b484d, emissive: 0xd98a2b, emissiveIntensity: 1.1, metalness: 0.6, roughness: 0.35 }),
  );
  overrideBox.position.set(-4.4, 0.45, -87.52);
  scene.add(overrideBox);
  interactables.push({
    id: 'pump_override',
    mesh: overrideBox,
    label: 'فعال‌سازی کلید تخلیه اضطراری پمپ (مسیر جایگزین)',
    interactionType: 'switch',
    enabled: () => !callbacks.getFlags().waterDrained,
    onInteract: () => {
      const f = callbacks.getFlags();
      f.pumpOverrideUsed = true;
      f.waterDrained = true;
      f.finalDoorOpen = true;
      callbacks.playSpatial('door_unlock', overrideBox.position, '[تخلیه اضطراری فعال شد! درِ خروج نهایی باز شد]');
      callbacks.showToast('پمپ اضطراری فعال شد! آب تخلیه و در خروج باز شد.');
      callbacks.onFlagsChanged();
    },
  });

  // Final Exit Bulkhead at Z = -95.8
  addBox(5.8, 5.6, 0.45, -3.6, 1.4, -95.8, matConcrete, true);
  addBox(5.8, 5.6, 0.45, 3.6, 1.4, -95.8, matConcrete, true);
  addBox(1.8, 3.0, 0.45, 0, 2.7, -95.8, matConcrete, false);

  const ch3ExitDoorPivot = new THREE.Group();
  ch3ExitDoorPivot.position.set(-0.58, -1.2, -95.8);
  const ch3ExitMesh = prepGltf(doorGltf.scene, true, true);
  ch3ExitDoorPivot.add(ch3ExitMesh);
  scene.add(ch3ExitDoorPivot);

  // Warm daylight / exit beacon glow behind final door
  const exitGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 2.6),
    new THREE.MeshBasicMaterial({ color: 0xe8f5ed }),
  );
  exitGlow.position.set(0, 0.05, -96.2);
  scene.add(exitGlow);

  interactables.push({
    id: 'final_exit',
    mesh: ch3ExitMesh,
    label: 'خروج از زیرزمین تاریک',
    interactionType: 'door',
    getLabel: () => (callbacks.getFlags().finalDoorOpen ? 'خروج از مجموعه (پایان بازی)' : 'درِ خروج زیر فشار آب قفل است'),
    enabled: () => true,
    onInteract: () => {
      if (!callbacks.getFlags().finalDoorOpen) {
        callbacks.play2D('switch_click', 0.45);
        callbacks.showToast('درِ خروج قفل است. اول آب ایستگاه پمپاژ را تخلیه کنید.');
        return;
      }
      callbacks.onVictory();
    },
  });

  // =========================================================================
  // AMBIENT FLOATING DUST / MOISTURE PARTICLES
  // =========================================================================
  const pCount = 420;
  const pPositions = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    pPositions[i * 3] = (Math.random() - 0.5) * 16;
    pPositions[i * 3 + 1] = Math.random() * 4.2 - 1.0;
    pPositions[i * 3 + 2] = -Math.random() * 96;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0xa6bfb9,
    size: 0.045,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const dustParticles = new THREE.Points(dustGeo, dustMat);
  scene.add(dustParticles);

  // Initial puzzle visuals sync
  updateMirrorVisuals(callbacks.getFlags());

  const refs: HorrorWorldRefs = {
    allTextures,
    colliders,
    interactables,
    dustParticles,
    waterMesh,
    waterMaterial,
    flashlightViewmodel,
    illusionDoorPivot,
    ch1ExitDoorPivot,
    secretPanelMesh,
    shiftingBed,
    abyssSilhouette,
    peripheralShadow,
    mirror1Obj,
    mirror2Obj,
    beam1,
    beam2,
    beam3,
    receiverCrystal,
    ch2ExitDoorPivot,
    ventPositions,
    ventLamps,
    valveMeshes,
    ch3ExitDoorPivot,
    ch3WaterTargetY: -0.68,
    focalLights,
    fuseBlueMesh,
    fuseRedMesh,
    fuseBoxLamp,
    underwaterShapes,
    updateWorld: (dt, time, flags, playerPos, chapter) => {
      // Animate water shader & level
      waterMaterial.uniforms.uTime.value = time;
      const targetWaterY = flags.waterDrained ? -1.19 : -0.68;
      waterMesh.position.y = THREE.MathUtils.lerp(waterMesh.position.y, targetWaterY, dt * 1.4);

      // Animate submerged shapes beneath water
      for (let i = 0; i < underwaterShapes.length; i++) {
        const s = underwaterShapes[i];
        s.position.x = Math.sin(time * 0.45 + i * 2.1) * 3.6;
        s.rotation.y = Math.cos(time * 0.45 + i * 2.1) * 0.6;
      }

      // Smooth door swings
      const illTarget = flags.illusionDoorSlammed ? (illusionDoorReopened ? 1.42 : 0.0) : 0.65;
      illusionDoorPivot.rotation.y = THREE.MathUtils.lerp(
        illusionDoorPivot.rotation.y,
        illTarget,
        flags.illusionDoorSlammed && !illusionDoorReopened ? dt * 14 : dt * 4,
      );

      const ch1Target = flags.symbolLockSolved ? 1.45 : 0.0;
      ch1ExitDoorPivot.rotation.y = THREE.MathUtils.lerp(ch1ExitDoorPivot.rotation.y, ch1Target, dt * 3.5);

      const ch2Target = flags.lightPuzzleSolved && flags.echoVentSolved ? 1.45 : 0.0;
      ch2ExitDoorPivot.rotation.y = THREE.MathUtils.lerp(ch2ExitDoorPivot.rotation.y, ch2Target, dt * 3.5);

      const ch3Target = flags.finalDoorOpen ? 1.45 : 0.0;
      ch3ExitDoorPivot.rotation.y = THREE.MathUtils.lerp(ch3ExitDoorPivot.rotation.y, ch3Target, dt * 3.5);

      // Rotate receiver crystal subtly
      receiverCrystal.rotation.y += dt * 0.9;

      // Sync fuse visibility on load
      fuseBlueMesh.visible = !flags.hasBlueFuse;
      fuseRedMesh.visible = !flags.hasRedFuse;
      if (flags.fuseBoxPowered) {
        const m = fuseBoxLamp.material as THREE.MeshStandardMaterial;
        m.color.setHex(0x4ef09a);
        m.emissive.setHex(0x2be07a);
      }

      // Sync mirror angles on load
      mirror1Obj.rotation.y = (flags.mirror1Step * Math.PI) / 4;
      mirror2Obj.rotation.y = (flags.mirror2Step * Math.PI) / 4;

      // Subtle dust drift
      dustParticles.position.y = Math.sin(time * 0.25) * 0.18;

      // Reposition pooled 3 focal PointLights smoothly to active chapter (zero shader recompiles!)
      if (chapter === 1) {
        focalLights[0].position.set(0, 2.7, -5.5);
        focalLights[0].color.setHex(0x9be0c4);
        focalLights[0].intensity = 2.8 + Math.sin(time * 9.3) * 0.25;
        focalLights[1].position.set(5.2, 2.6, -14.5);
        focalLights[1].color.setHex(0xdcb486);
        focalLights[1].intensity = flags.fuseBoxPowered ? 3.8 : 2.2;
        focalLights[2].position.set(0, 2.6, -24.5);
        focalLights[2].color.setHex(flags.symbolLockSolved ? 0x6ef0ad : 0xd94e3b);
        focalLights[2].intensity = 2.6;
      } else if (chapter === 2) {
        focalLights[0].position.set(-4.5, 2.8, -36);
        focalLights[0].color.setHex(0x7af0be);
        focalLights[0].intensity = 4.2;
        focalLights[1].position.set(4.5, 2.8, -46);
        focalLights[1].color.setHex(flags.lightPuzzleSolved ? 0x62f2b0 : 0x769ec4);
        focalLights[1].intensity = 3.8;
        focalLights[2].position.set(0, 2.8, -59);
        focalLights[2].color.setHex(flags.echoVentSolved ? 0x6ef0ad : 0xc45e4b);
        focalLights[2].intensity = 3.4;
      } else {
        focalLights[0].position.set(0, 3.2, -70);
        focalLights[0].color.setHex(0xd9604a);
        focalLights[0].intensity = 3.8;
        focalLights[1].position.set(0, 3.2, -82);
        focalLights[1].color.setHex(0x6fb8cc);
        focalLights[1].intensity = 4.2;
        focalLights[2].position.set(0, 2.2, -93);
        focalLights[2].color.setHex(flags.finalDoorOpen ? 0xc2f5dd : 0xd94330);
        focalLights[2].intensity = 4.5;
      }
      void playerPos;
    },
  };

  return refs;
}
