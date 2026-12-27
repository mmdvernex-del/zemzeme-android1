import * as THREE from 'three';

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
}

/** Deterministic PRNG for consistent high-detail procedural skin/fabric/paper noise */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Converts a grayscale height canvas into a tangent-space normal map CanvasTexture */
function heightToNormalCanvas(heightCanvas: HTMLCanvasElement, strength: number): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const outCtx = out.getContext('2d')!;
  const img = outCtx.createImageData(w, h);
  const dst = img.data;

  const sample = (x: number, y: number): number => {
    const cx = (x + w) % w;
    const cy = (y + h) % h;
    return src[(cy * w + cx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dZ = 1.0;
      const invLen = 1.0 / Math.hypot(dX, dY, dZ);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((-dX * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((-dY * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dZ * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(img, 0, 0);
  return out;
}

function toTexture(canvas: HTMLCanvasElement, isColor: boolean, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates high-detail 1024x1024 realistic human skin PBR maps:
 * - Natural pale/exhausted horror tone with subtle subsurface warmth
 * - Fine pores, micro-wrinkles, knuckle redness, dorsal veins, faint scuffs & dirt
 */
export function createRealisticSkinPbr(): PbrTextureSet {
  const size = 512; // Fast startup while remaining super crisp on close-up hands
  const rand = mulberry32(41907);

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const actx = albedoCanvas.getContext('2d')!;

  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = size;
  heightCanvas.height = size;
  const hctx = heightCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  const aoCanvas = document.createElement('canvas');
  aoCanvas.width = size;
  aoCanvas.height = size;
  const octx = aoCanvas.getContext('2d')!;

  // Base warm-pale exhausted skin tone
  actx.fillStyle = '#c89f87';
  actx.fillRect(0, 0, size, size);
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#9c9c9c'; // ~0.61 roughness base
  rctx.fillRect(0, 0, size, size);
  octx.fillStyle = '#efefef';
  octx.fillRect(0, 0, size, size);

  // Subtle organic skin mottling (warm capillary reds + cool desaturated hollows)
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 14 + rand() * 58;
    const g = actx.createRadialGradient(x, y, 0, x, y, rad);
    const tone = rand();
    if (tone < 0.45) {
      g.addColorStop(0, 'rgba(168, 92, 76, 0.08)');
    } else if (tone < 0.8) {
      g.addColorStop(0, 'rgba(126, 114, 102, 0.075)');
    } else {
      g.addColorStop(0, 'rgba(226, 192, 168, 0.07)');
    }
    g.addColorStop(1, 'rgba(0,0,0,0)');
    actx.fillStyle = g;
    actx.beginPath();
    actx.arc(x, y, rad, 0, Math.PI * 2);
    actx.fill();
  }

  // Subtle bluish-green subcutaneous veins
  actx.lineCap = 'round';
  for (let v = 0; v < 9; v++) {
    let vx = rand() * size;
    let vy = rand() * size;
    actx.beginPath();
    actx.moveTo(vx, vy);
    hctx.beginPath();
    hctx.moveTo(vx, vy);
    for (let s = 0; s < 8; s++) {
      vx += (rand() - 0.5) * 44;
      vy += 22 + rand() * 34;
      actx.lineTo(vx, vy);
      hctx.lineTo(vx, vy);
    }
    actx.strokeStyle = 'rgba(72, 102, 108, 0.14)';
    actx.lineWidth = 3.2 + rand() * 3.0;
    actx.stroke();

    hctx.strokeStyle = 'rgba(154, 154, 154, 0.25)';
    hctx.lineWidth = 3.0;
    hctx.stroke();
  }

  // Fine skin micro-creases & knuckle/joint fold lines
  for (let c = 0; c < 180; c++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 14 + rand() * 42;
    const ang = (rand() - 0.5) * 0.42;
    const x2 = x + Math.cos(ang) * len;
    const y2 = y + Math.sin(ang) * len;

    hctx.strokeStyle = 'rgba(70, 70, 70, 0.28)';
    hctx.lineWidth = 0.9 + rand() * 0.8;
    hctx.beginPath();
    hctx.moveTo(x, y);
    hctx.lineTo(x2, y2);
    hctx.stroke();

    octx.strokeStyle = 'rgba(145, 145, 145, 0.22)';
    octx.lineWidth = 1.2;
    octx.beginPath();
    octx.moveTo(x, y);
    octx.lineTo(x2, y2);
    octx.stroke();

    actx.strokeStyle = 'rgba(98, 66, 52, 0.11)';
    actx.lineWidth = 1.0;
    actx.beginPath();
    actx.moveTo(x, y);
    actx.lineTo(x2, y2);
    actx.stroke();
  }

  // Realistic skin pores & micro-grain
  for (let p = 0; p < 5400; p++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.6 + rand() * 1.3;
    const dark = rand() > 0.35;
    hctx.fillStyle = dark ? 'rgba(84, 84, 84, 0.22)' : 'rgba(165, 165, 165, 0.18)';
    hctx.fillRect(x, y, r, r);

    rctx.fillStyle = dark ? 'rgba(182, 182, 182, 0.2)' : 'rgba(115, 115, 115, 0.22)';
    rctx.fillRect(x, y, r * 1.4, r * 1.4);

    if (rand() < 0.08) {
      // Faint freckle / blemish / grime speck
      actx.fillStyle = 'rgba(86, 58, 44, 0.18)';
      actx.fillRect(x, y, r + 0.8, r + 0.8);
    }
  }

  // Subtle grime, dried dirt & tiny abrasion scratches from exploring the basement
  for (let d = 0; d < 28; d++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 10 + rand() * 28;
    const g = actx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, 'rgba(64, 54, 46, 0.2)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    actx.fillStyle = g;
    actx.beginPath();
    actx.arc(x, y, rad, 0, Math.PI * 2);
    actx.fill();

    // Dirt makes surface rougher
    const rg = rctx.createRadialGradient(x, y, 0, x, y, rad);
    rg.addColorStop(0, 'rgba(225, 225, 225, 0.32)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    rctx.fillStyle = rg;
    rctx.beginPath();
    rctx.arc(x, y, rad, 0, Math.PI * 2);
    rctx.fill();
  }

  const normalCanvas = heightToNormalCanvas(heightCanvas, 2.2);

  return {
    map: toTexture(albedoCanvas, true, 1.5, 1.5),
    normalMap: toTexture(normalCanvas, false, 1.5, 1.5),
    roughnessMap: toTexture(roughCanvas, false, 1.5, 1.5),
    aoMap: toTexture(aoCanvas, false, 1.5, 1.5),
  };
}

/**
 * Generates weathered dark coat/sleeve PBR maps:
 * - Woven twill fiber texture, seam stitching, dust smudges, damp moisture patches
 */
export function createWeatheredFabricPbr(): PbrTextureSet {
  const size = 512;
  const rand = mulberry32(99173);

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const actx = albedoCanvas.getContext('2d')!;

  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = size;
  heightCanvas.height = size;
  const hctx = heightCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  const aoCanvas = document.createElement('canvas');
  aoCanvas.width = size;
  aoCanvas.height = size;
  const octx = aoCanvas.getContext('2d')!;

  // Dark weathered olive-charcoal horror coat
  actx.fillStyle = '#252a27';
  actx.fillRect(0, 0, size, size);
  hctx.fillStyle = '#7c7c7c';
  hctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#dcdcdc'; // Matte cloth (~0.86)
  rctx.fillRect(0, 0, size, size);
  octx.fillStyle = '#d8d8d8';
  octx.fillRect(0, 0, size, size);

  // Fine woven warp & weft threads
  for (let i = 0; i < size; i += 3) {
    const alpha = 0.08 + rand() * 0.08;
    actx.fillStyle = i % 6 === 0 ? `rgba(58, 66, 60, ${alpha})` : `rgba(18, 22, 20, ${alpha})`;
    actx.fillRect(0, i, size, 1.4);
    actx.fillRect(i, 0, 1.4, size);

    hctx.fillStyle = i % 6 === 0 ? 'rgba(170, 170, 170, 0.32)' : 'rgba(72, 72, 72, 0.32)';
    hctx.fillRect(0, i, size, 1.4);
    hctx.fillRect(i, 0, 1.4, size);
  }

  // Diagonal twill weave & subtle folds
  for (let i = -size; i < size * 2; i += 10) {
    hctx.strokeStyle = 'rgba(155, 155, 155, 0.16)';
    hctx.lineWidth = 2;
    hctx.beginPath();
    hctx.moveTo(i, 0);
    hctx.lineTo(i + size * 0.4, size);
    hctx.stroke();
  }

  // Dust & faded wear patches
  for (let d = 0; d < 65; d++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 16 + rand() * 52;
    const g = actx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, 'rgba(116, 112, 102, 0.14)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    actx.fillStyle = g;
    actx.beginPath();
    actx.arc(x, y, rad, 0, Math.PI * 2);
    actx.fill();
  }

  // Damp moisture stains (darker albedo, smoother/lower roughness)
  for (let m = 0; m < 18; m++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 20 + rand() * 64;
    const ag = actx.createRadialGradient(x, y, 0, x, y, rad);
    ag.addColorStop(0, 'rgba(10, 13, 12, 0.34)');
    ag.addColorStop(1, 'rgba(0,0,0,0)');
    actx.fillStyle = ag;
    actx.beginPath();
    actx.arc(x, y, rad, 0, Math.PI * 2);
    actx.fill();

    const rg = rctx.createRadialGradient(x, y, 0, x, y, rad);
    rg.addColorStop(0, 'rgba(110, 110, 110, 0.45)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    rctx.fillStyle = rg;
    rctx.beginPath();
    rctx.arc(x, y, rad, 0, Math.PI * 2);
    rctx.fill();
  }

  // Cuff seam stitching line near bottom edge
  actx.strokeStyle = 'rgba(102, 98, 86, 0.48)';
  actx.setLineDash([7, 5]);
  actx.lineWidth = 2;
  actx.beginPath();
  actx.moveTo(0, size - 28);
  actx.lineTo(size, size - 28);
  actx.stroke();
  actx.setLineDash([]);

  octx.fillStyle = 'rgba(65, 65, 65, 0.38)';
  octx.fillRect(0, size - 34, size, 12);

  const normalCanvas = heightToNormalCanvas(heightCanvas, 3.0);

  return {
    map: toTexture(albedoCanvas, true, 2, 2),
    normalMap: toTexture(normalCanvas, false, 2, 2),
    roughnessMap: toTexture(roughCanvas, false, 2, 2),
    aoMap: toTexture(aoCanvas, false, 2, 2),
  };
}

/** Shared crease/fiber normal & roughness maps for aged paper letters */
export function createAgedPaperSurfaceMaps(): { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 512;
  const rand = mulberry32(7331);

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hctx = hCanvas.getContext('2d')!;
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, size, size);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rctx = rCanvas.getContext('2d')!;
  rctx.fillStyle = '#d4d4d4';
  rctx.fillRect(0, 0, size, size);

  // Paper fibers
  for (let i = 0; i < 4200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    hctx.fillStyle = rand() > 0.5 ? 'rgba(148,148,148,0.2)' : 'rgba(105,105,105,0.2)';
    hctx.fillRect(x, y, 1 + rand() * 3, 1 + rand() * 2);
  }

  // Horizontal & vertical fold creases
  const drawCrease = (x1: number, y1: number, x2: number, y2: number): void => {
    hctx.strokeStyle = 'rgba(40,40,40,0.65)';
    hctx.lineWidth = 4;
    hctx.beginPath();
    hctx.moveTo(x1, y1);
    hctx.lineTo(x2, y2);
    hctx.stroke();

    hctx.strokeStyle = 'rgba(215,215,215,0.5)';
    hctx.lineWidth = 2.5;
    hctx.beginPath();
    hctx.moveTo(x1 + 3, y1 + 3);
    hctx.lineTo(x2 + 3, y2 + 3);
    hctx.stroke();
  };
  drawCrease(0, size * 0.34, size, size * 0.36);
  drawCrease(0, size * 0.67, size, size * 0.65);
  drawCrease(size * 0.5, 0, size * 0.48, size);

  const normalCanvas = heightToNormalCanvas(hCanvas, 2.6);
  return {
    normalMap: toTexture(normalCanvas, false, 1, 1),
    roughnessMap: toTexture(rCanvas, false, 1, 1),
  };
}

/**
 * Renders a high-detail 1024x1280 aged Persian handwritten letter texture onto a CanvasTexture
 * with folds, coffee/water stains, faded ink, darkened edges, and crisp RTL Persian text.
 */
export function createLetterAlbedoTexture(noteId: string, title: string, body: string): THREE.CanvasTexture {
  const w = 1024;
  const h = 1280;
  let hash = 2166136261;
  for (let i = 0; i < noteId.length; i++) {
    hash ^= noteId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const rand = mulberry32(hash);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // 1. Aged parchment base gradient
  const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.45, 90, w * 0.5, h * 0.5, h * 0.72);
  bgGrad.addColorStop(0, '#dfd0b0');
  bgGrad.addColorStop(0.68, '#cbb58c');
  bgGrad.addColorStop(1, '#8c7250');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // 2. Organic aging blotches & moisture rings
  for (let i = 0; i < 42; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const rad = 35 + rand() * 145;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, rand() < 0.5 ? 'rgba(104, 76, 44, 0.14)' : 'rgba(78, 62, 42, 0.11)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Coffee / water stain ring
  const ringX = w * (0.18 + rand() * 0.25);
  const ringY = h * (0.72 + rand() * 0.16);
  const ringR = 78 + rand() * 45;
  ctx.strokeStyle = 'rgba(92, 58, 30, 0.24)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(ringX, ringY, ringR, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle paper fibers
  for (let i = 0; i < 3200; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(90, 68, 42, 0.08)' : 'rgba(255, 248, 232, 0.09)';
    ctx.fillRect(rand() * w, rand() * h, 1 + rand() * 4, 1 + rand() * 2);
  }

  // 3. Faint ruled notebook lines
  ctx.strokeStyle = 'rgba(84, 72, 58, 0.16)';
  ctx.lineWidth = 1.5;
  for (let y = 215; y < h - 90; y += 54) {
    ctx.beginPath();
    ctx.moveTo(76, y);
    ctx.lineTo(w - 76, y);
    ctx.stroke();
  }

  // 4. Fold crease shadows across the letter
  const drawFoldShadow = (x1: number, y1: number, x2: number, y2: number): void => {
    ctx.save();
    ctx.strokeStyle = 'rgba(54, 38, 22, 0.34)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(248, 238, 214, 0.28)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x1 + 4, y1 + 4);
    ctx.lineTo(x2 + 4, y2 + 4);
    ctx.stroke();
    ctx.restore();
  };
  drawFoldShadow(0, h * 0.34, w, h * 0.36);
  drawFoldShadow(0, h * 0.67, w, h * 0.65);
  drawFoldShadow(w * 0.5, 0, w * 0.48, h);

  // 5. Crisp RTL Persian handwritten-style ink text
  ctx.save();
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';

  // Decorative aged header border
  ctx.strokeStyle = 'rgba(62, 42, 26, 0.45)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(56, 56, w - 112, h - 112);

  // Title
  ctx.fillStyle = '#2e1b12';
  ctx.font = 'bold 38px "Vazirmatn", "IRANSans", "Tahoma", "DejaVu Sans", sans-serif';
  ctx.fillText(title, w - 92, 96, w - 184);

  // Underline ink stroke
  ctx.strokeStyle = 'rgba(82, 34, 24, 0.6)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(w - 92, 160);
  ctx.lineTo(140, 164);
  ctx.stroke();

  // Body lines with word wrapping for RTL Persian
  ctx.font = '600 31px "Vazirmatn", "IRANSans", "Tahoma", "DejaVu Sans", sans-serif';
  const maxWidth = w - 188;
  const paragraphs = body.split('\n');
  let cursorY = 204;

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      cursorY += 28;
      continue;
    }
    const words = trimmed.split(/\s+/);
    let line = '';
    for (let i = 0; i < words.length; i++) {
      const test = line ? `${line} ${words[i]}` : words[i];
      if (ctx.measureText(test).width > maxWidth && line) {
        ctx.fillStyle = `rgba(38, 25, 18, ${0.84 + rand() * 0.14})`;
        ctx.fillText(line, w - 94, cursorY);
        cursorY += 54;
        line = words[i];
      } else {
        line = test;
      }
    }
    if (line) {
      ctx.fillStyle = `rgba(38, 25, 18, ${0.84 + rand() * 0.14})`;
      ctx.fillText(line, w - 94, cursorY);
      cursorY += 54;
    }
  }

  // Small faded ink smudge in lower corner
  const inkG = ctx.createRadialGradient(180, h - 150, 2, 180, h - 150, 34);
  inkG.addColorStop(0, 'rgba(34, 20, 14, 0.36)');
  inkG.addColorStop(1, 'rgba(34, 20, 14, 0)');
  ctx.fillStyle = inkG;
  ctx.beginPath();
  ctx.arc(180, h - 150, 34, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}
