import * as THREE from 'three';
import { createRealisticSkinPbr } from './protagonistTextures.js';

/** ارتفاع تقریبی صورت جن از کف (برای قرار دادن دقیق جلوی دوربین) */
export const JINN_HEAD = new THREE.Vector3(0, 1.98, 0.3);

export class Jinn {
  public readonly group = new THREE.Group();
  public readonly light = new THREE.PointLight(0xaac4d8, 0, 2.6, 1.6);
  private head = new THREE.Group();
  private jaw = new THREE.Group();
  private maw!: THREE.Mesh;
  private arms: Array<{ shoulder: THREE.Group; elbow: THREE.Group; side: number }> = [];
  private hair: THREE.Mesh[] = [];
  public mouth = 0;
  public reach = 0;

  constructor(scene: THREE.Scene) {
    const pbr = createRealisticSkinPbr();
    const skin = new THREE.MeshStandardMaterial({
      color: 0xb4bbb4, map: pbr.map, normalMap: pbr.normalMap, normalScale: new THREE.Vector2(2.4, 2.4),
      roughness: 0.55, emissive: 0x0b0f0e,
    });
    const dark = new THREE.MeshStandardMaterial({ color: 0x07080a, roughness: 0.9, side: THREE.DoubleSide });
    const mouthMat = new THREE.MeshBasicMaterial({ color: 0x050000 });
    const teeth = new THREE.MeshStandardMaterial({ color: 0x9c8a5c, roughness: 0.3 });
    const eye = new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 6, 4.5) });
    const hoof = new THREE.MeshStandardMaterial({ color: 0x14100d, roughness: 0.3, metalness: 0.2 });

    const add = (p: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh => {
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      p.add(mesh);
      return mesh;
    };
    /** استخوان مخروطی از مبدأ به سمت پایین */
    const bone = (p: THREE.Object3D, len: number, r1: number, r2: number, m: THREE.Material = skin): void => {
      add(p, new THREE.CylinderGeometry(r1, r2, len, 10), m, 0, -len / 2, 0);
      add(p, new THREE.SphereGeometry(r2 * 1.35, 10, 8), m, 0, -len, 0);
    };

    // تنه خمیده و دنده‌ها
    const torso = new THREE.Group();
    torso.position.set(0, 1.0, 0);
    torso.rotation.x = 0.28;
    this.group.add(torso);
    add(torso, new THREE.CylinderGeometry(0.2, 0.09, 0.8, 14), skin, 0, 0.42, 0).scale.z = 0.62;
    for (let i = 0; i < 6; i++) {
      const rib = add(torso, new THREE.TorusGeometry(0.175 - i * 0.012, 0.012, 6, 20, Math.PI), skin, 0, 0.68 - i * 0.075, 0.015);
      rib.rotation.x = Math.PI / 2;
    }
    for (let i = 0; i < 9; i++) add(torso, new THREE.SphereGeometry(0.035, 8, 6), skin, 0, 0.08 + i * 0.085, -0.12);

    // ردای پاره
    const robeGeo = new THREE.CylinderGeometry(0.17, 0.42, 0.95, 28, 6, true);
    const rp = robeGeo.attributes.position;
    for (let i = 0; i < rp.count; i++) {
      const y = rp.getY(i);
      if (y < -0.4) rp.setY(i, y + Math.abs(Math.sin(i * 7.3)) * 0.3);
      rp.setX(i, rp.getX(i) * (1 + Math.sin(i * 3.1) * 0.09));
    }
    robeGeo.computeVertexNormals();
    add(this.group, robeGeo, dark, 0, 0.82, 0);

    // پاهای سُم‌دار
    for (const s of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(s * 0.11, 1.0, 0);
      hip.rotation.x = -0.45;
      this.group.add(hip);
      bone(hip, 0.52, 0.065, 0.04);
      const knee = new THREE.Group();
      knee.position.y = -0.52;
      knee.rotation.x = 0.9;
      hip.add(knee);
      bone(knee, 0.62, 0.04, 0.026);
      add(knee, new THREE.CylinderGeometry(0.035, 0.075, 0.12, 8), hoof, 0, -0.66, 0).rotation.x = -0.45;
    }

    // دست‌های بسیار بلند با چنگال
    for (const s of [-1, 1]) {
      const shoulder = new THREE.Group();
      shoulder.position.set(s * 0.24, 1.66, 0.19);
      this.group.add(shoulder);
      bone(shoulder, 0.55, 0.05, 0.03);
      const elbow = new THREE.Group();
      elbow.position.y = -0.55;
      shoulder.add(elbow);
      bone(elbow, 0.62, 0.032, 0.022);
      for (let f = 0; f < 5; f++) {
        const finger = new THREE.Group();
        finger.position.set((f - 2) * 0.022, -0.64, 0);
        finger.rotation.z = (f - 2) * 0.17;
        finger.rotation.x = -0.25;
        elbow.add(finger);
        bone(finger, 0.2, 0.012, 0.007);
        add(finger, new THREE.ConeGeometry(0.01, 0.12, 6), hoof, 0, -0.26, 0.015).rotation.x = Math.PI - 0.25;
      }
      this.arms.push({ shoulder, elbow, side: s });
    }

    // سر، چشم‌ها، فک و دندان
    this.head.position.copy(JINN_HEAD);
    this.group.add(this.head);
    add(torso, new THREE.CylinderGeometry(0.045, 0.06, 0.24, 10), skin, 0, 0.9, 0.03);
    add(this.head, new THREE.SphereGeometry(0.145, 32, 24), skin, 0, 0.03, -0.01).scale.set(0.9, 1.15, 0.95);
    for (const s of [-1, 1]) {
      // حدقه‌های گود و سیاه با مردمک ریز
      add(this.head, new THREE.SphereGeometry(0.047, 16, 12), mouthMat, s * 0.052, 0.055, 0.104).scale.set(0.95, 1.2, 0.55);
      add(this.head, new THREE.SphereGeometry(0.0065, 8, 6), eye, s * (s > 0 ? 0.048 : 0.056), s > 0 ? 0.062 : 0.046, 0.133);
      const horn = add(this.head, new THREE.ConeGeometry(0.022, 0.24, 7), hoof, s * 0.085, 0.21, -0.02);
      horn.rotation.z = -s * 0.5;
      horn.rotation.x = -0.35;
    }
    add(this.head, new THREE.ConeGeometry(0.014, 0.05, 4), mouthMat, 0, 0.005, 0.13).rotation.x = Math.PI;
    this.maw = add(this.head, new THREE.SphereGeometry(0.07, 22, 16), mouthMat, 0, -0.082, 0.082);
    this.jaw.position.set(0, -0.055, 0.02);
    this.head.add(this.jaw);
    add(this.jaw, new THREE.TorusGeometry(0.066, 0.013, 8, 18, Math.PI), skin, 0, -0.052, 0.062).rotation.x = Math.PI * 0.62;
    for (let i = 0; i < 15; i++) {
      const u = (i - 7) / 7;
      const x = u * 0.058 + Math.sin(i * 9.1) * 0.002;
      const z = 0.14 - u * u * 0.034;
      const len = 0.016 + Math.abs(Math.sin(i * 5.7)) * 0.03;
      const top = add(this.head, new THREE.ConeGeometry(0.0038, len, 5), teeth, x, -0.035 - len / 2 - u * u * 0.012, z);
      top.rotation.set(Math.PI, 0, Math.sin(i * 3.3) * 0.18);
      add(this.jaw, new THREE.ConeGeometry(0.0034, len * 0.85, 5), teeth, x, -0.062 + len / 2 + u * u * 0.012, z - 0.018).rotation.z = Math.sin(i * 7) * 0.2;
    }

    // موهای بلند و خیس
    for (let i = 0; i < 90; i++) {
      const a = Math.PI * 0.36 + (i / 89) * Math.PI * 1.28;
      const x = Math.sin(a) * 0.13;
      const z = Math.cos(a) * 0.13;
      const len = 0.45 + Math.abs(Math.sin(i * 12.9)) * 0.55;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(x * 0.3, 0.19, z * 0.3),
        new THREE.Vector3(x * 1.15, 0.08, z * 1.1),
        new THREE.Vector3(x * 1.25, -len * 0.45, z * 1.2 + Math.sin(i) * 0.04),
        new THREE.Vector3(x * 1.1 + Math.sin(i * 5) * 0.06, -len, z),
      ]);
      this.hair.push(add(this.head, new THREE.TubeGeometry(curve, 10, 0.0028, 3), dark));
    }

    this.group.visible = false;
    scene.add(this.group);
    scene.add(this.light); // همیشه در صحنه می‌ماند تا سایه‌زن‌ها دوباره کامپایل نشوند
  }

  public place(pos: THREE.Vector3, lookAt: THREE.Vector3): void {
    this.group.position.copy(pos);
    this.group.lookAt(lookAt.x, pos.y, lookAt.z);
    this.group.visible = true;
  }

  public headWorld(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(JINN_HEAD).applyQuaternion(this.group.quaternion).add(this.group.position);
  }

  public hide(): void {
    this.group.visible = false;
    this.light.intensity = 0;
    this.mouth = 0;
    this.reach = 0;
  }

  public update(t: number): void {
    if (!this.group.visible) return;
    const twitch = Math.sin(t * 2.3) > 0.82 ? Math.sin(t * 61) : 0;
    this.head.rotation.set(Math.sin(t * 1.7) * 0.06, twitch * 0.16, Math.sin(t * 0.9) * 0.22 + twitch * 0.2);
    this.jaw.rotation.x = 0.05 + this.mouth * 0.95 + Math.sin(t * 47) * 0.06 * this.mouth;
    this.jaw.position.y = -0.055 - this.mouth * 0.07;
    this.maw.scale.set(0.95, 0.45 + this.mouth * 1.15, 0.75);
    this.maw.position.y = -0.072 - this.mouth * 0.04;
    for (const a of this.arms) {
      a.shoulder.rotation.set(-this.reach * 1.35 + Math.sin(t * 3 + a.side) * 0.07, 0, a.side * (0.13 + this.reach * 0.25));
      a.elbow.rotation.x = -this.reach * 0.75 - 0.15;
    }
    this.hair.forEach((h, i) => (h.rotation.z = Math.sin(t * 3 + i) * 0.025 * (1 + this.mouth * 3)));
    this.headWorld(this.light.position);
    this.light.position.x += Math.sin(this.group.rotation.y) * 0.45;
    this.light.position.z += Math.cos(this.group.rotation.y) * 0.45;
    this.light.position.y -= 0.3;
    this.light.intensity = 0.25 + this.mouth * 0.7;
  }
}
