import * as THREE from 'three';

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureRepeat(
  tex: THREE.CanvasTexture,
  repeatX: number,
  repeatY: number,
  isColor: boolean,
  anisotropy: number
): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(8, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

export interface ProceduralTextureSet {
  sandstone: THREE.CanvasTexture;
  cedarWood: THREE.CanvasTexture;
  shojiScreen: THREE.CanvasTexture;
  stoneBlock: THREE.CanvasTexture;
  kawaraRoof: THREE.CanvasTexture;
  bambooStalk: THREE.CanvasTexture;
  terrainDetail: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  particleSoft: THREE.CanvasTexture;
  petalSprite: THREE.CanvasTexture;
  waterRipple: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Rajasthan warm sandstone blocks
  const [ssC, ssCtx] = makeCanvas(256);
  ssCtx.fillStyle = '#c89b62';
  ssCtx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) {
    const y = row * 32;
    const offset = (row % 2) * 32;
    for (let col = -1; col < 5; col++) {
      const x = col * 64 + offset;
      const shade = ((row * 17 + col * 31) % 24) - 12;
      ssCtx.fillStyle = `rgb(${198 + shade}, ${152 + Math.floor(shade * 0.8)}, ${94 + Math.floor(shade * 0.5)})`;
      ssCtx.fillRect(x + 2, y + 2, 60, 28);
      ssCtx.strokeStyle = 'rgba(92,58,30,0.45)';
      ssCtx.lineWidth = 2;
      ssCtx.strokeRect(x + 1, y + 1, 62, 30);
    }
  }
  for (let i = 0; i < 600; i++) {
    ssCtx.fillStyle = i % 2 === 0 ? 'rgba(255,228,180,0.08)' : 'rgba(90,50,20,0.09)';
    ssCtx.fillRect((i * 73) % 256, (i * 139) % 256, 3, 2);
  }
  const sandstone = configureRepeat(new THREE.CanvasTexture(ssC), 2, 2, true, maxAnisotropy);

  // 2. Dark aged Kyoto cedar planks
  const [cdC, cdCtx] = makeCanvas(256);
  cdCtx.fillStyle = '#3b2c23';
  cdCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 16; i++) {
    const x = i * 16;
    const v = ((i * 23) % 18) - 9;
    cdCtx.fillStyle = `rgb(${62 + v}, ${45 + Math.floor(v * 0.8)}, ${35 + Math.floor(v * 0.6)})`;
    cdCtx.fillRect(x, 0, 15, 256);
    cdCtx.fillStyle = 'rgba(20,12,8,0.4)';
    cdCtx.fillRect(x + 15, 0, 1, 256);
  }
  for (let i = 0; i < 200; i++) {
    cdCtx.fillStyle = 'rgba(255,210,165,0.05)';
    cdCtx.fillRect((i * 53) % 256, (i * 97) % 256, 1, 24);
  }
  const cedarWood = configureRepeat(new THREE.CanvasTexture(cdC), 1, 1, true, maxAnisotropy);

  // 3. Glowing Kyoto shoji paper screen lattice
  const [shC, shCtx] = makeCanvas(256);
  const shGrad = shCtx.createLinearGradient(0, 0, 0, 256);
  shGrad.addColorStop(0, '#f3d79e');
  shGrad.addColorStop(1, '#cf9448');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 256, 256);
  shCtx.strokeStyle = '#312117';
  shCtx.lineWidth = 8;
  for (let i = 0; i <= 4; i++) {
    shCtx.beginPath();
    shCtx.moveTo(i * 64, 0);
    shCtx.lineTo(i * 64, 256);
    shCtx.stroke();
    shCtx.beginPath();
    shCtx.moveTo(0, i * 64);
    shCtx.lineTo(256, i * 64);
    shCtx.stroke();
  }
  const shojiScreen = configureRepeat(new THREE.CanvasTexture(shC), 1, 1, true, maxAnisotropy);

  // 4. Weathered Varanasi / Kyoto mossy stone blocks
  const [stC, stCtx] = makeCanvas(256);
  stCtx.fillStyle = '#7e766b';
  stCtx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 8; r++) {
    const off = (r % 2) * 24;
    for (let c = -1; c < 6; c++) {
      const shade = ((r * 19 + c * 29) % 22) - 11;
      stCtx.fillStyle = `rgb(${128 + shade}, ${118 + shade}, ${104 + shade})`;
      stCtx.fillRect(c * 48 + off + 2, r * 32 + 2, 44, 28);
    }
  }
  const stoneBlock = configureRepeat(new THREE.CanvasTexture(stC), 3, 2, true, maxAnisotropy);

  // 5. Curved clay kawara roof tiles
  const [kwC, kwCtx] = makeCanvas(256);
  kwCtx.fillStyle = '#34383d';
  kwCtx.fillRect(0, 0, 256, 256);
  for (let c = 0; c < 12; c++) {
    const x = c * (256 / 12);
    const g = kwCtx.createLinearGradient(x, 0, x + 21, 0);
    g.addColorStop(0, '#23272b');
    g.addColorStop(0.5, '#4c535a');
    g.addColorStop(1, '#202428');
    kwCtx.fillStyle = g;
    kwCtx.fillRect(x, 0, 21, 256);
  }
  for (let r = 0; r < 8; r++) {
    kwCtx.fillStyle = 'rgba(10,12,15,0.45)';
    kwCtx.fillRect(0, r * 32, 256, 3);
  }
  const kawaraRoof = configureRepeat(new THREE.CanvasTexture(kwC), 2, 1, true, maxAnisotropy);

  // 6. Arashiyama segmented bamboo stalk
  const [bmC, bmCtx] = makeCanvas(128);
  const bg = bmCtx.createLinearGradient(0, 0, 128, 0);
  bg.addColorStop(0, '#3a572c');
  bg.addColorStop(0.5, '#6b8c47');
  bg.addColorStop(1, '#334d27');
  bmCtx.fillStyle = bg;
  bmCtx.fillRect(0, 0, 128, 128);
  for (let y = 32; y < 128; y += 32) {
    bmCtx.fillStyle = '#25391c';
    bmCtx.fillRect(0, y - 2, 128, 3);
    bmCtx.fillStyle = '#8fa965';
    bmCtx.fillRect(0, y + 1, 128, 2);
  }
  const bambooStalk = configureRepeat(new THREE.CanvasTexture(bmC), 1, 3, true, maxAnisotropy);

  // 7. Subtle micro-grain detail map for terrain
  const [tdC, tdCtx] = makeCanvas(256);
  tdCtx.fillStyle = '#e5e5e5';
  tdCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4000; i++) {
    const v = 185 + ((i * 37) % 68);
    tdCtx.fillStyle = `rgb(${v},${v},${v})`;
    tdCtx.fillRect((i * 71) % 256, (i * 113) % 256, 2, 2);
  }
  const terrainDetail = configureRepeat(new THREE.CanvasTexture(tdC), 28, 28, true, maxAnisotropy);

  // 8. Soft radial contact shadow
  const [csC, csCtx] = makeCanvas(128);
  const cg = csCtx.createRadialGradient(64, 64, 4, 64, 64, 60);
  cg.addColorStop(0, 'rgba(12,10,8,0.58)');
  cg.addColorStop(0.55, 'rgba(12,10,8,0.22)');
  cg.addColorStop(1, 'rgba(12,10,8,0)');
  csCtx.fillStyle = cg;
  csCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(csC);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  // 9. Soft particle sprite
  const [psC, psCtx] = makeCanvas(64);
  const pg = psCtx.createRadialGradient(32, 32, 1, 32, 32, 30);
  pg.addColorStop(0, 'rgba(255,255,255,1)');
  pg.addColorStop(0.45, 'rgba(255,248,230,0.6)');
  pg.addColorStop(1, 'rgba(255,248,230,0)');
  psCtx.fillStyle = pg;
  psCtx.fillRect(0, 0, 64, 64);
  const particleSoft = new THREE.CanvasTexture(psC);
  particleSoft.colorSpace = THREE.SRGBColorSpace;

  // 10. Sakura petal sprite
  const [ptC, ptCtx] = makeCanvas(64);
  ptCtx.fillStyle = '#f6b8c4';
  ptCtx.beginPath();
  ptCtx.ellipse(32, 32, 18, 11, 0.4, 0, Math.PI * 2);
  ptCtx.fill();
  ptCtx.fillStyle = '#fde2e7';
  ptCtx.beginPath();
  ptCtx.ellipse(27, 29, 8, 5, 0.4, 0, Math.PI * 2);
  ptCtx.fill();
  const petalSprite = new THREE.CanvasTexture(ptC);
  petalSprite.colorSpace = THREE.SRGBColorSpace;

  // 11. Water ripple linear map
  const [wrC, wrCtx] = makeCanvas(256);
  wrCtx.fillStyle = '#808080';
  wrCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 65; i++) {
    const x = (i * 59) % 256;
    const y = (i * 97) % 256;
    const r = 14 + (i % 20);
    const wg = wrCtx.createRadialGradient(x, y, 2, x, y, r);
    wg.addColorStop(0, 'rgba(235,235,235,0.45)');
    wg.addColorStop(0.5, 'rgba(90,90,90,0.3)');
    wg.addColorStop(1, 'rgba(128,128,128,0)');
    wrCtx.fillStyle = wg;
    wrCtx.beginPath();
    wrCtx.arc(x, y, r, 0, Math.PI * 2);
    wrCtx.fill();
  }
  const waterRipple = configureRepeat(new THREE.CanvasTexture(wrC), 8, 2, false, maxAnisotropy);

  return {
    sandstone,
    cedarWood,
    shojiScreen,
    stoneBlock,
    kawaraRoof,
    bambooStalk,
    terrainDetail,
    contactShadow,
    particleSoft,
    petalSprite,
    waterRipple,
    dispose: () => {
      sandstone.dispose();
      cedarWood.dispose();
      shojiScreen.dispose();
      stoneBlock.dispose();
      kawaraRoof.dispose();
      bambooStalk.dispose();
      terrainDetail.dispose();
      contactShadow.dispose();
      particleSoft.dispose();
      petalSprite.dispose();
      waterRipple.dispose();
    },
  };
}

/**
 * Dynamic world-space footprint & hoofprint trail canvas mapped across the terrain.
 * Simulates the GDD's orthographic displacement render-target for snow and mud tracks.
 */
export class TrailMap {
  public readonly canvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly size = 256;
  private readonly worldSize: number;
  private fadeTimer = 0;

  constructor(worldSize: number) {
    this.worldSize = worldSize;
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.size;
    this.canvas.height = this.size;
    this.ctx = this.canvas.getContext('2d')!;
    this.ctx.fillStyle = '#000000';
    this.ctx.fillRect(0, 0, this.size, this.size);
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.NoColorSpace;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.needsUpdate = true;
  }

  public stamp(wx: number, wz: number, radiusMeters = 0.75, intensity = 0.7): void {
    const u = (wx + this.worldSize * 0.5) / this.worldSize;
    const v = (wz + this.worldSize * 0.5) / this.worldSize;
    if (u < 0 || u > 1 || v < 0 || v > 1) return;
    const px = u * this.size;
    const py = v * this.size;
    const r = Math.max(1.2, (radiusMeters / this.worldSize) * this.size * 2.2);
    const g = this.ctx.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, `rgba(255,255,255,${intensity})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    this.ctx.fillStyle = g;
    this.ctx.beginPath();
    this.ctx.arc(px, py, r, 0, Math.PI * 2);
    this.ctx.fill();
    this.texture.needsUpdate = true;
  }

  public update(dt: number): void {
    this.fadeTimer += dt;
    if (this.fadeTimer > 0.65) {
      this.fadeTimer = 0;
      this.ctx.fillStyle = 'rgba(0,0,0,0.03)';
      this.ctx.fillRect(0, 0, this.size, this.size);
      this.texture.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.texture.dispose();
  }
}
