import * as THREE from 'three';
import type { OutfitId } from './types';
import { OUTFITS } from './types';
import type { ProceduralTextureSet } from './textures';

export interface CharacterRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  cloak: THREE.Mesh;
  katanaInHand: THREE.Group;
  katanaSheath: THREE.Group;
  revolverInHand: THREE.Group;
  rifleInHand: THREE.Group;
  bowInHand: THREE.Group;
  torsoMat: THREE.MeshStandardMaterial;
  cloakMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  shadowPlane: THREE.Mesh;
}

export function buildHeroRig(textures: ProceduralTextureSet, outfit: OutfitId): CharacterRig {
  const o = OUTFITS[outfit];
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xb98561, roughness: 0.72, metalness: 0.02 });
  const torsoMat = new THREE.MeshStandardMaterial({ color: o.torsoColor, roughness: 0.85, metalness: 0.02 });
  const cloakMat = new THREE.MeshStandardMaterial({ color: o.cloakColor, roughness: 0.88, metalness: 0.04, side: THREE.DoubleSide });
  const accentMat = new THREE.MeshStandardMaterial({ color: o.accentColor, roughness: 0.65, metalness: 0.15 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x3b271a, roughness: 0.58, metalness: 0.08 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x2f3338, roughness: 0.28, metalness: 0.88 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc89a45, roughness: 0.25, metalness: 0.9 });

  // Ground contact shadow
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.35, 1.35),
    new THREE.MeshBasicMaterial({ map: textures.contactShadow, transparent: true, depthWrite: false, opacity: 0.6 })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.04;
  root.add(shadowPlane);

  // Legs (pivoted at hip y=0.86)
  const makeLeg = (x: number): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(x, 0.86, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.44, 8), leatherMat);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    g.add(thigh);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.075, 0.42, 8), new THREE.MeshStandardMaterial({ color: 0x261d17, roughness: 0.62 }));
    shin.position.y = -0.6;
    shin.castShadow = true;
    g.add(shin);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.26), leatherMat);
    boot.position.set(0, -0.81, 0.05);
    boot.castShadow = true;
    g.add(boot);
    return g;
  };
  const leftLeg = makeLeg(-0.14);
  const rightLeg = makeLeg(0.14);
  body.add(leftLeg, rightLeg);

  // Torso
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.62, 10), torsoMat);
  torso.position.y = 1.15;
  torso.scale.set(1.12, 1, 0.72);
  torso.castShadow = true;
  body.add(torso);

  // Sash / belt
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.11, 12), accentMat);
  belt.position.y = 0.92;
  belt.scale.set(1.12, 1, 0.78);
  body.add(belt);

  // Shoulder mantle / shawl (Indo-Japanese frontier silhouette!)
  const mantle = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.18, 12), cloakMat);
  mantle.position.y = 1.42;
  mantle.scale.set(1.1, 1, 0.85);
  mantle.castShadow = true;
  body.add(mantle);

  // Flowing cloak tail
  const cloak = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.68, 0.05), cloakMat);
  cloak.position.set(0, 1.06, -0.2);
  cloak.rotation.x = 0.14;
  cloak.castShadow = true;
  body.add(cloak);

  // Head + Conical Roningasa/Frontier Hat
  const head = new THREE.Group();
  head.position.y = 1.54;
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), skinMat);
  cranium.position.y = 0.11;
  cranium.castShadow = true;
  head.add(cranium);

  const headband = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.018, 6, 16), accentMat);
  headband.position.y = 0.15;
  headband.rotation.x = Math.PI / 2;
  head.add(headband);

  // Woven frontier bamboo kasa hat
  const hatMat = new THREE.MeshStandardMaterial({ color: 0xb08a52, roughness: 0.92, metalness: 0.0 });
  const hatBrim = new THREE.Mesh(new THREE.ConeGeometry(0.44, 0.17, 16), hatMat);
  hatBrim.position.y = 0.25;
  hatBrim.castShadow = true;
  head.add(hatBrim);
  const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.04, 12), accentMat);
  hatBand.position.y = 0.24;
  head.add(hatBand);
  body.add(head);

  // Arms
  const makeArm = (x: number): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(x, 1.4, 0);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.34, 8), cloakMat);
    upper.position.y = -0.17;
    upper.castShadow = true;
    g.add(upper);
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.052, 0.3, 8), torsoMat);
    fore.position.set(0, -0.44, 0.03);
    fore.castShadow = true;
    g.add(fore);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), skinMat);
    hand.position.set(0, -0.59, 0.04);
    g.add(hand);
    return g;
  };
  const leftArm = makeArm(-0.29);
  const rightArm = makeArm(0.29);
  body.add(leftArm, rightArm);

  // Katana sheath on left hip
  const katanaSheath = new THREE.Group();
  katanaSheath.position.set(-0.27, 0.95, -0.05);
  katanaSheath.rotation.set(0.32, 0.05, 0.15);
  const scabbard = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.02, 0.98, 8), new THREE.MeshStandardMaterial({ color: 0x1b1918, roughness: 0.35, metalness: 0.35 }));
  scabbard.rotation.x = Math.PI / 2;
  scabbard.position.z = -0.25;
  katanaSheath.add(scabbard);
  const tsubaHip = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.015, 10), brassMat);
  tsubaHip.rotation.x = Math.PI / 2;
  tsubaHip.position.z = 0.24;
  katanaSheath.add(tsubaHip);
  body.add(katanaSheath);

  // Katana in right hand
  const katanaInHand = new THREE.Group();
  katanaInHand.position.set(0, -0.58, 0.08);
  katanaInHand.rotation.x = Math.PI * 0.42;
  const kHilt = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.26, 8), new THREE.MeshStandardMaterial({ color: 0x261717, roughness: 0.85 }));
  kHilt.position.y = 0.1;
  katanaInHand.add(kHilt);
  const kGuard = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.014, 12), brassMat);
  kGuard.position.y = 0.23;
  katanaInHand.add(kGuard);
  const kBlade = new THREE.Mesh(
    new THREE.BoxGeometry(0.014, 0.96, 0.036),
    new THREE.MeshStandardMaterial({ color: 0xdce4eb, roughness: 0.14, metalness: 0.96 })
  );
  kBlade.position.y = 0.72;
  katanaInHand.add(kBlade);
  katanaInHand.visible = false;
  rightArm.add(katanaInHand);

  // Revolver in right hand
  const revolverInHand = new THREE.Group();
  revolverInHand.position.set(0, -0.56, 0.1);
  revolverInHand.rotation.x = Math.PI * 0.48;
  const rGrip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.06), leatherMat);
  revolverInHand.add(rGrip);
  const rBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.3, 8), darkMetal);
  rBarrel.position.set(0, 0.16, 0.03);
  revolverInHand.add(rBarrel);
  const rCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.075, 10), brassMat);
  rCyl.position.set(0, 0.06, 0.02);
  revolverInHand.add(rCyl);
  rightArm.add(revolverInHand);

  // Bolt-Action Rifle in right hand
  const rifleInHand = new THREE.Group();
  rifleInHand.position.set(0, -0.52, 0.12);
  rifleInHand.rotation.x = Math.PI * 0.46;
  const rfStock = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.65, 0.075), leatherMat);
  rfStock.position.y = 0.12;
  rifleInHand.add(rfStock);
  const rfBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.92, 8), darkMetal);
  rfBarrel.position.set(0, 0.44, 0.035);
  rifleInHand.add(rfBarrel);
  rifleInHand.visible = false;
  rightArm.add(rifleInHand);

  // Yumi Bow in left hand
  const bowInHand = new THREE.Group();
  bowInHand.position.set(0, -0.55, 0.12);
  bowInHand.rotation.x = -0.15;
  const bowCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.78, -0.16),
    new THREE.Vector3(0, -0.35, 0.06),
    new THREE.Vector3(0, 0.15, 0.12),
    new THREE.Vector3(0, 0.55, 0.05),
    new THREE.Vector3(0, 0.92, -0.2),
  ]);
  const bowMesh = new THREE.Mesh(new THREE.TubeGeometry(bowCurve, 18, 0.019, 6, false), new THREE.MeshStandardMaterial({ color: 0x8f2e24, roughness: 0.45, metalness: 0.12 }));
  bowInHand.add(bowMesh);
  const stringGeo = new THREE.CylinderGeometry(0.004, 0.004, 1.68, 4);
  const stringMesh = new THREE.Mesh(stringGeo, new THREE.MeshBasicMaterial({ color: 0xe6dec9 }));
  stringMesh.position.set(0, 0.06, -0.18);
  bowInHand.add(stringMesh);
  bowInHand.visible = false;
  leftArm.add(bowInHand);

  return {
    root,
    body,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    cloak,
    katanaInHand,
    katanaSheath,
    revolverInHand,
    rifleInHand,
    bowInHand,
    torsoMat,
    cloakMat,
    accentMat,
    shadowPlane,
  };
}

export function applyOutfitToRig(rig: CharacterRig, outfit: OutfitId): void {
  const o = OUTFITS[outfit];
  rig.torsoMat.color.setHex(o.torsoColor);
  rig.cloakMat.color.setHex(o.cloakColor);
  rig.accentMat.color.setHex(o.accentColor);
}

export interface HorseRig {
  root: THREE.Group;
  body: THREE.Group;
  neckPivot: THREE.Group;
  tailPivot: THREE.Group;
  legs: THREE.Group[]; // FL, FR, BL, BR
  saddleSeatY: number;
}

export function buildHorseRig(textures: ProceduralTextureSet, coatHex = 0x5c3621): HorseRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const coatMat = new THREE.MeshStandardMaterial({ color: coatHex, roughness: 0.68, metalness: 0.04 });
  const maneMat = new THREE.MeshStandardMaterial({ color: 0x1e1612, roughness: 0.9 });
  const tackMat = new THREE.MeshStandardMaterial({ color: 0x3b2315, roughness: 0.52, metalness: 0.08 });
  const blanketMat = new THREE.MeshStandardMaterial({ color: 0x9c3226, roughness: 0.88 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc99c45, roughness: 0.25, metalness: 0.88 });
  const hoofMat = new THREE.MeshStandardMaterial({ color: 0x181513, roughness: 0.45 });

  // Ground shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 3.6),
    new THREE.MeshBasicMaterial({ map: textures.contactShadow, transparent: true, depthWrite: false, opacity: 0.62 })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.05;
  root.add(shadow);

  // Barrel torso
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 1.85, 12), coatMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 1.38, 0);
  barrel.castShadow = true;
  body.add(barrel);

  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.43, 12, 10), coatMat);
  chest.position.set(0, 1.4, 0.86);
  chest.castShadow = true;
  body.add(chest);

  const rump = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 10), coatMat);
  rump.position.set(0, 1.41, -0.86);
  rump.castShadow = true;
  body.add(rump);

  // Saddle blanket & leather saddle
  const blanket = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.24, 0.92), blanketMat);
  blanket.position.set(0, 1.72, -0.05);
  body.add(blanket);
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.72), tackMat);
  saddle.position.set(0, 1.82, -0.05);
  body.add(saddle);
  const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.18, 8), tackMat);
  pommel.position.set(0, 1.94, 0.24);
  body.add(pommel);
  const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.64, 8), new THREE.MeshStandardMaterial({ color: 0xbba478, roughness: 0.92 }));
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0, 1.92, -0.42);
  body.add(bedroll);

  // Neck + Head
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 1.56, 0.92);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 0.92, 10), coatMat);
  neck.position.set(0, 0.38, 0.28);
  neck.rotation.x = 0.56;
  neck.castShadow = true;
  neckPivot.add(neck);
  const mane = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.8, 0.16), maneMat);
  mane.position.set(0, 0.48, 0.14);
  mane.rotation.x = 0.56;
  neckPivot.add(mane);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.3, 0.62), coatMat);
  skull.position.set(0, 0.78, 0.68);
  skull.rotation.x = 0.35;
  skull.castShadow = true;
  neckPivot.add(skull);
  const earL = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.18, 6), coatMat);
  earL.position.set(-0.09, 0.99, 0.49);
  earL.rotation.x = 0.25;
  const earR = earL.clone();
  earR.position.x = 0.09;
  neckPivot.add(earL, earR);
  const bridle = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.018, 6, 12), brassMat);
  bridle.position.set(0, 0.7, 0.9);
  neckPivot.add(bridle);
  body.add(neckPivot);

  // Tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 1.48, -1.26);
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.04, 0.88, 7), maneMat);
  tail.position.set(0, -0.38, -0.14);
  tail.rotation.x = 0.28;
  tailPivot.add(tail);
  body.add(tailPivot);

  // 4 Articulated Legs
  const makeHorseLeg = (x: number, z: number): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(x, 1.18, z);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.085, 0.58, 8), coatMat);
    upper.position.y = -0.29;
    upper.castShadow = true;
    g.add(upper);
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.058, 0.54, 8), coatMat);
    lower.position.y = -0.82;
    lower.castShadow = true;
    g.add(lower);
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.082, 0.12, 8), hoofMat);
    hoof.position.y = -1.12;
    g.add(hoof);
    return g;
  };
  const legs = [
    makeHorseLeg(-0.26, 0.78),
    makeHorseLeg(0.26, 0.78),
    makeHorseLeg(-0.27, -0.78),
    makeHorseLeg(0.27, -0.78),
  ];
  legs.forEach((l) => body.add(l));

  return { root, body, neckPivot, tailPivot, legs, saddleSeatY: 1.78 };
}

export function buildNpcModel(
  kind: 'pilgrim' | 'merchant' | 'boatman' | 'watchman' | 'bandit',
  region: 'india' | 'japan'
): THREE.Group {
  const g = new THREE.Group();
  const robeColors: Record<typeof kind, number> = {
    pilgrim: region === 'india' ? 0xd97d28 : 0x6b705c,
    merchant: region === 'india' ? 0x8d4a3a : 0x3b4d63,
    boatman: 0x5c4c3e,
    watchman: 0x2a313a,
    bandit: 0x38201e,
  };
  const robeMat = new THREE.MeshStandardMaterial({ color: robeColors[kind], roughness: 0.88 });
  const skinMat = new THREE.MeshStandardMaterial({ color: region === 'india' ? 0xa36e4c : 0xd4aa87, roughness: 0.74 });
  const accentMat = new THREE.MeshStandardMaterial({ color: kind === 'bandit' ? 0x9c2820 : 0xd29c46, roughness: 0.6 });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 1.32, 10), robeMat);
  body.position.y = 0.68;
  body.castShadow = true;
  g.add(body);

  const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.31, 0.14, 10), accentMat);
  sash.position.y = 0.88;
  g.add(sash);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), skinMat);
  head.position.y = 1.5;
  head.castShadow = true;
  g.add(head);

  if (region === 'india') {
    const turban = new THREE.Mesh(
      new THREE.TorusGeometry(0.15, 0.068, 7, 14),
      new THREE.MeshStandardMaterial({ color: kind === 'bandit' ? 0x261717 : 0xd89b38, roughness: 0.85 })
    );
    turban.position.y = 1.62;
    turban.rotation.x = Math.PI / 2;
    g.add(turban);
  } else {
    const hat = new THREE.Mesh(
      new THREE.ConeGeometry(0.36, 0.16, 12),
      new THREE.MeshStandardMaterial({ color: kind === 'bandit' ? 0x2a2420 : 0xa68352, roughness: 0.9 })
    );
    hat.position.y = 1.68;
    g.add(hat);
  }

  // Watchman lantern / Bandit sword
  if (kind === 'watchman') {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.4, 6), new THREE.MeshStandardMaterial({ color: 0x3b281d }));
    pole.position.set(0.35, 0.95, 0.15);
    const lantern = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.09, 0.22, 8),
      new THREE.MeshStandardMaterial({ color: 0xf4c878, emissive: 0xe88b2a, emissiveIntensity: 1.5, roughness: 0.6 })
    );
    lantern.position.set(0.35, 1.62, 0.15);
    g.add(pole, lantern);
  } else if (kind === 'bandit') {
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.025, 0.85, 0.05),
      new THREE.MeshStandardMaterial({ color: 0xc2c8cf, roughness: 0.22, metalness: 0.92 })
    );
    blade.position.set(0.34, 1.02, 0.22);
    blade.rotation.x = 0.65;
    g.add(blade);
  }

  return g;
}

export function buildWildlifeModel(kind: 'deer' | 'tiger' | 'elephant' | 'macaque'): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'deer') {
    const coat = new THREE.MeshStandardMaterial({ color: 0xa67446, roughness: 0.84 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 1.15, 10), coat);
    body.rotation.x = Math.PI / 2;
    body.position.y = 0.92;
    body.castShadow = true;
    g.add(body);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.55, 8), coat);
    neck.position.set(0, 1.24, 0.5);
    neck.rotation.x = 0.45;
    g.add(neck);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.34), coat);
    head.position.set(0, 1.5, 0.72);
    g.add(head);
    const antlerMat = new THREE.MeshStandardMaterial({ color: 0xddd1bd, roughness: 0.75 });
    [-0.08, 0.08].forEach((ax) => {
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.025, 0.36, 5), antlerMat);
      ant.position.set(ax * 1.4, 1.72, 0.64);
      ant.rotation.z = ax > 0 ? -0.35 : 0.35;
      g.add(ant);
    });
    [[-0.16, 0.42], [0.16, 0.42], [-0.16, -0.42], [0.16, -0.42]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.032, 0.85, 6), coat);
      leg.position.set(lx, 0.42, lz);
      g.add(leg);
    });
  } else if (kind === 'tiger') {
    const fur = new THREE.MeshStandardMaterial({ color: 0xc97028, roughness: 0.78 });
    const stripe = new THREE.MeshStandardMaterial({ color: 0x241912, roughness: 0.9 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 1.5, 10), fur);
    body.rotation.x = Math.PI / 2;
    body.position.y = 0.76;
    body.castShadow = true;
    g.add(body);
    [-0.35, 0.0, 0.35].forEach((sz) => {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.11, 10), stripe);
      band.rotation.x = Math.PI / 2;
      band.position.set(0, 0.77, sz);
      g.add(band);
    });
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), fur);
    head.position.set(0, 0.9, 0.9);
    g.add(head);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.9, 6), fur);
    tail.position.set(0, 0.82, -1.05);
    tail.rotation.x = 1.1;
    g.add(tail);
    [[-0.2, 0.52], [0.2, 0.52], [-0.2, -0.52], [0.2, -0.52]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.07, 0.7, 7), fur);
      leg.position.set(lx, 0.35, lz);
      g.add(leg);
    });
  } else if (kind === 'elephant') {
    const hide = new THREE.MeshStandardMaterial({ color: 0x625f5c, roughness: 0.92 });
    const tuskMat = new THREE.MeshStandardMaterial({ color: 0xe6dcc8, roughness: 0.38 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(1.45, 12, 10), hide);
    body.scale.set(0.92, 0.9, 1.32);
    body.position.set(0, 2.15, 0);
    body.castShadow = true;
    g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.92, 12, 10), hide);
    head.position.set(0, 2.55, 1.72);
    head.castShadow = true;
    g.add(head);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.14, 1.75, 8), hide);
    trunk.position.set(0, 1.65, 2.48);
    trunk.rotation.x = 0.28;
    g.add(trunk);
    [-0.95, 0.95].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 0.85), hide);
      ear.position.set(ex, 2.65, 1.48);
      ear.rotation.y = ex > 0 ? -0.45 : 0.45;
      g.add(ear);
      const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.95, 8), tuskMat);
      tusk.position.set(ex * 0.45, 1.98, 2.55);
      tusk.rotation.x = Math.PI * 0.38;
      g.add(tusk);
    });
    [[-0.78, 0.95], [0.78, 0.95], [-0.78, -0.95], [0.78, -0.95]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 1.75, 8), hide);
      leg.position.set(lx, 0.88, lz);
      leg.castShadow = true;
      g.add(leg);
    });
  } else {
    // Japanese macaque
    const fur = new THREE.MeshStandardMaterial({ color: 0x8f8374, roughness: 0.94 });
    const face = new THREE.MeshStandardMaterial({ color: 0xb97768, roughness: 0.8 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 9, 8), fur);
    body.position.y = 0.38;
    body.scale.set(0.9, 1.15, 0.9);
    g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 9, 8), fur);
    head.position.set(0, 0.72, 0.08);
    g.add(head);
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), face);
    muzzle.position.set(0, 0.7, 0.2);
    g.add(muzzle);
  }
  return g;
}

export function buildToriiGate(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const vermilion = new THREE.MeshStandardMaterial({ color: 0xb83628, roughness: 0.62, metalness: 0.05 });
  const baseStone = new THREE.MeshStandardMaterial({ color: 0x2f2f31, roughness: 0.88 });

  [-1.95, 1.95].forEach((x) => {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.75, 10), baseStone);
    base.position.set(x, 0.37, 0);
    g.add(base);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 4.7, 12), vermilion);
    pillar.position.set(x, 2.7, 0);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    g.add(pillar);
  });

  const lowerBeam = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.28, 0.28), vermilion);
  lowerBeam.position.set(0, 4.0, 0);
  lowerBeam.castShadow = true;
  g.add(lowerBeam);

  const upperBeam = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.36, 0.44), vermilion);
  upperBeam.position.set(0, 4.95, 0);
  upperBeam.castShadow = true;
  g.add(upperBeam);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(6.3, 0.2, 0.52), baseStone);
  cap.position.set(0, 5.2, 0);
  g.add(cap);

  const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.78, 0.12), baseStone);
  plaque.position.set(0, 4.48, 0);
  g.add(plaque);

  g.scale.setScalar(scale);
  return g;
}

export function buildStoneLantern(): THREE.Group {
  const g = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: 0x76746e, roughness: 0.92 });
  const glow = new THREE.MeshStandardMaterial({
    color: 0xffd585,
    emissive: 0xff9f38,
    emissiveIntensity: 2.0,
    roughness: 0.4,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.28, 6), stone);
  base.position.y = 0.14;
  g.add(base);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.95, 6), stone);
  shaft.position.y = 0.74;
  shaft.castShadow = true;
  g.add(shaft);
  const chamber = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.42), glow);
  chamber.position.y = 1.4;
  g.add(chamber);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.6, 0.34, 6), stone);
  roof.position.y = 1.78;
  roof.castShadow = true;
  g.add(roof);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), stone);
  finial.position.y = 1.98;
  g.add(finial);
  return g;
}

export function buildShrineBrazier(lit: boolean): {
  group: THREE.Group;
  flame: THREE.Mesh;
  light: THREE.PointLight;
} {
  const group = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: 0x5c5348, roughness: 0.88 });
  const bronze = new THREE.MeshStandardMaterial({ color: 0x4f3e2b, roughness: 0.4, metalness: 0.78 });

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 0.5, 8), stone);
  plinth.position.y = 0.25;
  plinth.castShadow = true;
  group.add(plinth);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.46, 0.65, 10), bronze);
  bowl.position.y = 0.85;
  bowl.castShadow = true;
  group.add(bowl);

  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.48, 1.35, 8),
    new THREE.MeshBasicMaterial({ color: 0xffa838 })
  );
  flame.position.y = 1.68;
  flame.visible = lit;
  group.add(flame);

  const light = new THREE.PointLight(0xff9a36, lit ? 16 : 0, 22, 1.5);
  light.position.y = 2.0;
  group.add(light);

  return { group, flame, light };
}

export function buildRajasthanFort(textures: ProceduralTextureSet): THREE.Group {
  const g = new THREE.Group();
  const ssMat = new THREE.MeshStandardMaterial({ map: textures.sandstone, roughness: 0.86, metalness: 0.02 });
  const darkSS = new THREE.MeshStandardMaterial({ color: 0x9b6640, roughness: 0.9 });
  const goldTrim = new THREE.MeshStandardMaterial({ color: 0xd9a855, roughness: 0.42, metalness: 0.35 });
  const clothRed = new THREE.MeshStandardMaterial({ color: 0x9f3328, roughness: 0.92, side: THREE.DoubleSide });

  // Outer rampart walls (open entrance facing +X/+Z toward player crossroads)
  const wallGeoH = new THREE.BoxGeometry(22, 7.2, 2.2);
  const backWall = new THREE.Mesh(wallGeoH, ssMat);
  backWall.position.set(0, 3.6, -10.5);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  g.add(backWall);

  const westWall = new THREE.Mesh(new THREE.BoxGeometry(2.2, 7.2, 21), ssMat);
  westWall.position.set(-10.5, 3.6, 0);
  westWall.castShadow = true;
  westWall.receiveShadow = true;
  g.add(westWall);

  const southWall = new THREE.Mesh(wallGeoH, ssMat);
  southWall.position.set(0, 3.6, 10.5);
  southWall.castShadow = true;
  southWall.receiveShadow = true;
  g.add(southWall);

  // Corner bastions with chhatri domes
  [[-10.5, -10.5], [10.5, -10.5], [-10.5, 10.5], [10.5, 10.5]].forEach(([bx, bz]) => {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.1, 10.2, 12), ssMat);
    tower.position.set(bx, 5.1, bz);
    tower.castShadow = true;
    tower.receiveShadow = true;
    g.add(tower);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.85, 2.1, 8), darkSS);
    neck.position.set(bx, 11.1, bz);
    g.add(neck);

    const dome = new THREE.Mesh(new THREE.SphereGeometry(2.1, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), darkSS);
    dome.position.set(bx, 11.8, bz);
    dome.castShadow = true;
    g.add(dome);

    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.2, 6), goldTrim);
    finial.position.set(bx, 14.2, bz);
    g.add(finial);
  });

  // Grand arched gateway on east wall facing crossroads
  const gateL = new THREE.Mesh(new THREE.BoxGeometry(2.6, 8.2, 6.4), ssMat);
  gateL.position.set(10.5, 4.1, -6.5);
  gateL.castShadow = true;
  const gateR = gateL.clone();
  gateR.position.z = 6.5;
  const gateTop = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.4, 7.6), ssMat);
  gateTop.position.set(10.5, 7.2, 0);
  gateTop.castShadow = true;
  g.add(gateL, gateR, gateTop);

  // Overhanging jharokha balcony
  const jharokha = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.2, 3.8), darkSS);
  jharokha.position.set(11.6, 7.1, 0);
  g.add(jharokha);

  // Bazaar awning banner inside courtyard
  const awning = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 3.2), clothRed);
  awning.position.set(-4.5, 4.2, -6.8);
  awning.rotation.x = Math.PI * 0.42;
  g.add(awning);

  // Saffron flag pole
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 5.5, 6), darkSS);
  pole.position.set(10.5, 11.6, 0);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 0.06), new THREE.MeshStandardMaterial({ color: 0xe87b22, roughness: 0.9 }));
  flag.position.set(11.6, 13.7, 0);
  g.add(pole, flag);

  return g;
}

export function buildVaranasiTemple(textures: ProceduralTextureSet): THREE.Group {
  const g = new THREE.Group();
  const ssMat = new THREE.MeshStandardMaterial({ map: textures.sandstone, roughness: 0.88 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xa44b32, roughness: 0.85 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd9a642, roughness: 0.28, metalness: 0.78 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(7.2, 4.6, 7.2), ssMat);
  base.position.y = 2.3;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const porch = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.2, 2.2), redMat);
  porch.position.set(0, 1.6, -4.4);
  g.add(porch);

  // Tiered Shikhara spire
  for (let i = 0; i < 6; i++) {
    const s = 5.4 - i * 0.72;
    const h = 1.45;
    const tier = new THREE.Mesh(new THREE.BoxGeometry(s, h, s), i % 2 === 0 ? ssMat : redMat);
    tier.position.y = 5.2 + i * 1.32;
    tier.castShadow = true;
    g.add(tier);
  }
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 8), goldMat);
  crown.scale.set(1, 0.6, 1);
  crown.position.y = 13.1;
  g.add(crown);
  const kalash = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.5, 8), goldMat);
  kalash.position.y = 14.1;
  g.add(kalash);

  // Saffron pennant
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.5, 6), goldMat);
  mast.position.set(0, 14.9, 0);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.65, 0.05), new THREE.MeshStandardMaterial({ color: 0xea8024, roughness: 0.9 }));
  flag.position.set(0.8, 16.0, 0);
  g.add(mast, flag);

  return g;
}

export function buildWoodenBoat(): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x4c3121, roughness: 0.86 });
  const trim = new THREE.MeshStandardMaterial({ color: 0xb94a2d, roughness: 0.78 });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.45, 4.4), wood);
  hull.position.y = 0.22;
  hull.castShadow = true;
  g.add(hull);
  const bow = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.4, 4), trim);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.position.set(0, 0.34, 2.5);
  const stern = bow.clone();
  stern.rotation.x = -Math.PI / 2;
  stern.position.z = -2.5;
  g.add(bow, stern);
  const bench = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.1, 0.4), wood);
  bench.position.set(0, 0.48, 0);
  g.add(bench);
  return g;
}

export function buildKyotoMachiya(textures: ProceduralTextureSet, norenColor = 0x263f5b): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ map: textures.cedarWood, roughness: 0.84 });
  const roofMat = new THREE.MeshStandardMaterial({ map: textures.kawaraRoof, roughness: 0.72, metalness: 0.12 });
  const shojiMat = new THREE.MeshStandardMaterial({
    map: textures.shojiScreen,
    emissive: 0xd99238,
    emissiveIntensity: 0.7,
    roughness: 0.7,
  });
  const norenMat = new THREE.MeshStandardMaterial({ color: norenColor, roughness: 0.92, side: THREE.DoubleSide });

  const body = new THREE.Mesh(new THREE.BoxGeometry(7.2, 5.4, 5.8), woodMat);
  body.position.y = 2.7;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Glowing shoji front panels
  const shojiL = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.9), shojiMat);
  shojiL.position.set(-1.7, 1.45, 2.93);
  const shojiR = shojiL.clone();
  shojiR.position.x = 1.7;
  const upperWindow = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.15), shojiMat);
  upperWindow.position.set(0, 4.05, 2.93);
  g.add(shojiL, shojiR, upperWindow);

  // Swaying noren curtain panels above entrance
  for (let i = -1; i <= 1; i++) {
    const noren = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.78), norenMat);
    noren.position.set(i * 0.7, 2.25, 3.35);
    g.add(noren);
  }

  // Lower projecting awning roof
  const eave = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.24, 1.8), roofMat);
  eave.position.set(0, 2.72, 3.5);
  eave.rotation.x = 0.24;
  eave.castShadow = true;
  g.add(eave);

  // Curved gable kawara roof
  const roof = new THREE.Mesh(new THREE.ConeGeometry(6.2, 2.75, 4), roofMat);
  roof.position.y = 6.6;
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.22, 1, 0.96);
  roof.castShadow = true;
  g.add(roof);

  return g;
}

export function buildShrinePavilion(textures: ProceduralTextureSet): THREE.Group {
  const g = new THREE.Group();
  const cedar = new THREE.MeshStandardMaterial({ map: textures.cedarWood, roughness: 0.85 });
  const vermilion = new THREE.MeshStandardMaterial({ color: 0xb23426, roughness: 0.62 });
  const roofMat = new THREE.MeshStandardMaterial({ map: textures.kawaraRoof, roughness: 0.68, metalness: 0.14 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xcab072, roughness: 0.96 });

  const deck = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.8, 7.2), cedar);
  deck.position.y = 0.4;
  deck.castShadow = true;
  deck.receiveShadow = true;
  g.add(deck);

  [[-3.2, -2.6], [3.2, -2.6], [-3.2, 2.6], [3.2, 2.6]].forEach(([px, pz]) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 3.9, 10), vermilion);
    col.position.set(px, 2.7, pz);
    col.castShadow = true;
    g.add(col);
  });

  const sanctum = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.5, 3.4), cedar);
  sanctum.position.set(0, 2.55, -1.0);
  sanctum.castShadow = true;
  g.add(sanctum);

  const shimenawa = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.18, 8, 18, Math.PI), ropeMat);
  shimenawa.position.set(0, 3.7, 2.7);
  shimenawa.rotation.z = Math.PI;
  g.add(shimenawa);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(7.2, 3.2, 4), roofMat);
  roof.position.y = 6.0;
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.22, 1, 1.02);
  roof.castShadow = true;
  g.add(roof);

  return g;
}

export function buildTree(kind: 'teak' | 'acacia' | 'sakura' | 'pine'): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({
    color: kind === 'acacia' ? 0x5d442b : kind === 'sakura' ? 0x4b352c : 0x3b2c20,
    roughness: 0.94,
  });

  if (kind === 'teak') {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.56, 6.2, 8), trunkMat);
    trunk.position.y = 3.1;
    trunk.castShadow = true;
    g.add(trunk);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f532c, roughness: 0.88 });
    [[0, 6.8, 0, 2.9], [-1.4, 5.9, 0.9, 2.1], [1.6, 6.1, -0.6, 2.2]].forEach(([x, y, z, r]) => {
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), leafMat);
      crown.position.set(x, y, z);
      crown.scale.set(1, 0.72, 1);
      crown.castShadow = true;
      g.add(crown);
    });
  } else if (kind === 'acacia') {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 3.6, 7), trunkMat);
    trunk.position.y = 1.8;
    trunk.rotation.z = 0.08;
    trunk.castShadow = true;
    g.add(trunk);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x6b723e, roughness: 0.92 });
    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 1.4, 0.75, 9), leafMat);
    canopy.position.set(0.25, 3.7, 0);
    canopy.castShadow = true;
    g.add(canopy);
  } else if (kind === 'sakura') {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.4, 3.9, 8), trunkMat);
    trunk.position.y = 1.95;
    trunk.rotation.z = -0.1;
    trunk.castShadow = true;
    g.add(trunk);
    const blossomMat = new THREE.MeshStandardMaterial({ color: 0xefa7b6, roughness: 0.82 });
    [[0, 4.4, 0, 2.3], [1.5, 4.0, 0.6, 1.7], [-1.3, 3.9, -0.7, 1.65]].forEach(([x, y, z, r]) => {
      const cloud = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), blossomMat);
      cloud.position.set(x, y, z);
      cloud.scale.set(1.1, 0.65, 1.1);
      cloud.castShadow = true;
      g.add(cloud);
    });
  } else {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.38, 4.4, 7), trunkMat);
    trunk.position.y = 2.2;
    trunk.castShadow = true;
    g.add(trunk);
    const needleMat = new THREE.MeshStandardMaterial({ color: 0x263e31, roughness: 0.92 });
    [0, 1.4, 2.6].forEach((off, i) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.4 - i * 0.52, 2.6, 8), needleMat);
      cone.position.y = 3.2 + off;
      cone.castShadow = true;
      g.add(cone);
    });
  }
  return g;
}
