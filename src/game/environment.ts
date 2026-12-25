import * as THREE from 'three';
import type { WeatherMode } from './types';
import type { ProceduralTextureSet, TrailMap } from './textures';
import {
  BAMBOO_CENTER,
  BRIDGE_HALF_WIDTH,
  BRIDGE_X_CENTER,
  BRIDGE_Z_END,
  BRIDGE_Z_START,
  FORT_CENTER,
  FUJI_SHRINE,
  KYOTO_CENTER,
  TERRAIN_SIZE,
  WATERFALL_POS,
  WATER_LEVEL,
  bridgeDeckHeightAt,
  getBiomeWeights,
  groundHeightAt,
  riverCenterZ,
  riverHalfWidth,
} from './worldMath';
import {
  buildKyotoMachiya,
  buildRajasthanFort,
  buildShrinePavilion,
  buildStoneLantern,
  buildToriiGate,
  buildTree,
  buildVaranasiTemple,
  buildWoodenBoat,
} from './models';

export interface WorldCollider {
  x: number;
  z: number;
  radius: number;
}

export interface BuiltEnvironment {
  skyUniforms: {
    uSunDir: { value: THREE.Vector3 };
    uTopColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uGroundColor: { value: THREE.Color };
    uCloudDensity: { value: number };
    uTime: { value: number };
  };
  terrainUniforms: {
    uWetness: { value: number };
  };
  bambooUniforms: {
    uTime: { value: number };
    uWindStrength: { value: number };
  };
  waterMat: THREE.ShaderMaterial;
  rainPoints: THREE.Points;
  snowPoints: THREE.Points;
  sakuraPoints: THREE.Points;
  dustPoints: THREE.Points;
  boats: THREE.Group[];
  diyaFlames: THREE.Mesh[];
  waterfallFoam: THREE.Mesh;
  colliders: WorldCollider[];
  update: (
    time: number,
    dt: number,
    weather: WeatherMode,
    wetness: number,
    playerPos: THREE.Vector3,
    sunDir: THREE.Vector3,
    skyTop: THREE.Color,
    skyHorizon: THREE.Color,
    timeOfDay: number
  ) => void;
  dispose: () => void;
}

export function buildWorldEnvironment(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  trailMap: TrailMap,
  isSoftwareGl: boolean
): BuiltEnvironment {
  const colliders: WorldCollider[] = [];
  const boats: THREE.Group[] = [];
  const diyaFlames: THREE.Mesh[] = [];

  // 1. Atmospheric Rayleigh/Mie Sky Dome Shader
  const skyUniforms = {
    uSunDir: { value: new THREE.Vector3(0.55, 0.35, -0.75).normalize() },
    uTopColor: { value: new THREE.Color(0x284e75) },
    uHorizonColor: { value: new THREE.Color(0xe6b57c) },
    uGroundColor: { value: new THREE.Color(0x4a392d) },
    uCloudDensity: { value: 0.25 },
    uTime: { value: 0 },
  };
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGroundColor;
      uniform float uCloudDensity;
      uniform float uTime;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.58));
        if (d.y < 0.0) {
          col = mix(uHorizonColor, uGroundColor, clamp(-d.y * 4.5, 0.0, 1.0));
        }

        // Mie forward scattering + solar disc
        float sunAmt = max(dot(d, normalize(uSunDir)), 0.0);
        col += vec3(1.0, 0.72, 0.42) * pow(sunAmt, 6.0) * 0.38;
        col += vec3(1.0, 0.92, 0.76) * smoothstep(0.9965, 0.9992, sunAmt) * 1.4;

        // Soft drifting clouds
        if (d.y > 0.03) {
          vec2 cuv = d.xz / (d.y + 0.18) * 1.6 + vec2(uTime * 0.008, uTime * 0.003);
          float c = vnoise(cuv) * 0.6 + vnoise(cuv * 2.4 + 4.1) * 0.4;
          float cloudMask = smoothstep(0.68 - uCloudDensity * 0.45, 0.92, c) * smoothstep(0.03, 0.25, d.y);
          vec3 cloudCol = mix(vec3(0.95, 0.88, 0.78), uTopColor * 0.95, uCloudDensity * 0.55);
          col = mix(col, cloudCol, cloudMask * 0.65);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(360, 28, 16), skyMat);
  scene.add(skyDome);

  // 2. Multi-Biome Heightmap Terrain with Splatmap Vertex Colors + Wetness & Trail Shader Extension
  const segs = isSoftwareGl ? 104 : 156;
  const terrainGeo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const cSand = new THREE.Color(0xc99c62);
  const cMud = new THREE.Color(0x5d4a36);
  const cGrass = new THREE.Color(0x4b6338);
  const cSnow = new THREE.Color(0xd9e2ea);
  const cStone = new THREE.Color(0x7c7468);
  const cTmp = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = groundHeightAt(x, z);
    posAttr.setY(i, y);

    const w = getBiomeWeights(x, z);
    cTmp.setRGB(0, 0, 0);
    cTmp.r += cSand.r * w.sand + cMud.r * w.mud + cGrass.r * w.grass + cSnow.r * w.snow + cStone.r * w.stone;
    cTmp.g += cSand.g * w.sand + cMud.g * w.mud + cGrass.g * w.grass + cSnow.g * w.snow + cStone.g * w.stone;
    cTmp.b += cSand.b * w.sand + cMud.b * w.mud + cGrass.b * w.grass + cSnow.b * w.snow + cStone.b * w.stone;

    // Slight darkening in river bed & rock peaks
    if (y < -0.3) {
      cTmp.multiplyScalar(0.68);
    }
    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainUniforms = {
    uWetness: { value: 0.08 },
    uTrailMap: { value: trailMap.texture },
  };
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: textures.terrainDetail,
    roughness: 0.88,
    metalness: 0.02,
  });
  terrainMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWetness = terrainUniforms.uWetness;
    shader.uniforms.uTrailMap = terrainUniforms.uTrailMap;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vTerrainUv;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vTerrainUv = uv;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWetness;
        uniform sampler2D uTrailMap;
        varying vec2 vTerrainUv;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float trail = texture2D(uTrailMap, vTerrainUv).r;
        diffuseColor.rgb *= (1.0 - trail * 0.34);
        diffuseColor.rgb *= (1.0 - uWetness * 0.28);`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.14, clamp(uWetness * 0.72, 0.0, 0.8));`
      );
  };

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  // 3. Reflective Flowing River Water Shader (Beer-Lambert depth + Fresnel sky reflection)
  const waterMat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: skyUniforms.uSunDir.value.clone() },
      uHorizonColor: { value: new THREE.Color(0xe6b57c) },
      uDeepColor: { value: new THREE.Color(0x163236) },
      uRippleMap: { value: textures.waterRipple },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uHorizonColor;
      uniform vec3 uDeepColor;
      uniform sampler2D uRippleMap;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      void main() {
        vec2 uv1 = vWorldPos.xz * 0.045 + vec2(uTime * 0.032, 0.0);
        vec2 uv2 = vWorldPos.xz * 0.08 - vec2(uTime * 0.018, uTime * 0.012);
        float w1 = texture2D(uRippleMap, uv1).r - 0.5;
        float w2 = texture2D(uRippleMap, uv2).r - 0.5;
        vec3 n = normalize(vec3((w1 + w2) * 0.45, 1.0, (w1 - w2) * 0.45));

        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(dot(viewDir, n), 0.0), 3.2);
        vec3 col = mix(uDeepColor, uHorizonColor * 0.85, clamp(fresnel * 0.9, 0.08, 0.82));

        vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
        float spec = pow(max(dot(n, halfVec), 0.0), 72.0);
        col += vec3(1.0, 0.86, 0.62) * spec * 0.95;

        gl_FragColor = vec4(col, 0.86);
      }
    `,
  });
  const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(360, 120), waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.y = WATER_LEVEL;
  scene.add(waterMesh);

  // 4. Grand Arched Frontier Bridge connecting India (Varanasi) & Japan (Kyoto)
  const bridgeGroup = new THREE.Group();
  const cedarMat = new THREE.MeshStandardMaterial({ map: textures.cedarWood, roughness: 0.82 });
  const vermilionMat = new THREE.MeshStandardMaterial({ color: 0x9f3328, roughness: 0.68 });
  const stoneMat = new THREE.MeshStandardMaterial({ map: textures.stoneBlock, roughness: 0.88 });
  const deckSteps = 18;
  for (let i = 0; i <= deckSteps; i++) {
    const t = i / deckSteps;
    const z = THREE.MathUtils.lerp(BRIDGE_Z_START, BRIDGE_Z_END, t);
    const y = bridgeDeckHeightAt(BRIDGE_X_CENTER, z)!;
    const nextZ = THREE.MathUtils.lerp(BRIDGE_Z_START, BRIDGE_Z_END, Math.min(1, t + 0.04));
    const nextY = bridgeDeckHeightAt(BRIDGE_X_CENTER, nextZ)!;
    const slope = Math.atan2(nextY - y, nextZ - z);

    const plank = new THREE.Mesh(new THREE.BoxGeometry(BRIDGE_HALF_WIDTH * 2, 0.36, 1.85), cedarMat);
    plank.position.set(BRIDGE_X_CENTER, y - 0.18, z);
    plank.rotation.x = -slope;
    plank.receiveShadow = true;
    plank.castShadow = true;
    bridgeGroup.add(plank);

    if (i % 3 === 0) {
      [-BRIDGE_HALF_WIDTH + 0.22, BRIDGE_HALF_WIDTH - 0.22].forEach((px) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.25, 8), vermilionMat);
        post.position.set(px, y + 0.55, z);
        post.castShadow = true;
        bridgeGroup.add(post);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshStandardMaterial({ color: 0xd9a642, roughness: 0.35, metalness: 0.72 }));
        cap.position.set(px, y + 1.22, z);
        bridgeGroup.add(cap);
      });
    }
  }
  // Curved bridge side railings
  [-BRIDGE_HALF_WIDTH + 0.22, BRIDGE_HALF_WIDTH - 0.22].forEach((rx) => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 12; i++) {
      const z = THREE.MathUtils.lerp(BRIDGE_Z_START, BRIDGE_Z_END, i / 12);
      const y = bridgeDeckHeightAt(BRIDGE_X_CENTER, z)! + 1.02;
      pts.push(new THREE.Vector3(rx, y, z));
    }
    const rail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.11, 6, false), vermilionMat);
    bridgeGroup.add(rail);
  });
  // Bridge stone abutments
  [BRIDGE_Z_START + 1.5, BRIDGE_Z_END - 1.5].forEach((az) => {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(BRIDGE_HALF_WIDTH * 2 + 1.2, 4.2, 3.0), stoneMat);
    pier.position.set(0, -0.4, az);
    bridgeGroup.add(pier);
  });
  scene.add(bridgeGroup);

  // 5. Varanasi River Ghats: Shikharas, Rowboats, Diyas & Saffron Flags
  const shikharaCoords: [number, number, number][] = [
    [-16, 22, 0.1],
    [19, 21.5, -0.15],
    [31, 20, -0.2],
  ];
  shikharaCoords.forEach(([tx, tz, rot]) => {
    const t = buildVaranasiTemple(textures);
    t.position.set(tx, groundHeightAt(tx, tz) - 0.1, tz);
    t.rotation.y = rot;
    scene.add(t);
    colliders.push({ x: tx, z: tz, radius: 4.1 });
  });

  // Wooden rowboats gently bobbing on the river
  [[-12, 4.5, 0.3], [14, 3.8, -0.45], [27, 4.2, 0.18], [-25, 2.2, 0.85]].forEach(([bx, bz, ry]) => {
    const b = buildWoodenBoat();
    b.position.set(bx, WATER_LEVEL + 0.05, riverCenterZ(bx) + bz);
    b.rotation.y = ry;
    scene.add(b);
    boats.push(b);
  });

  // Floating clay diyas along Varanasi ghats
  const diyaMat = new THREE.MeshBasicMaterial({ color: 0xffba42 });
  for (let i = 0; i < 28; i++) {
    const dx = -20 + i * 1.9 + (Math.sin(i * 3.1) * 0.4);
    const cz = riverCenterZ(dx);
    const rw = riverHalfWidth(dx);
    const dz = cz + rw - 1.2 + Math.sin(i * 2.3) * 1.8;
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), diyaMat);
    f.position.set(dx, WATER_LEVEL + 0.14, dz);
    f.userData.baseY = WATER_LEVEL + 0.14;
    f.userData.phase = i * 0.9;
    scene.add(f);
    diyaFlames.push(f);
  }

  // 6. Rajasthan Sandstone Fort & Desert Bazaar
  const fort = buildRajasthanFort(textures);
  fort.position.set(FORT_CENTER.x, groundHeightAt(FORT_CENTER.x, FORT_CENTER.z) - 0.15, FORT_CENTER.z);
  fort.rotation.y = -0.3;
  scene.add(fort);
  // Colliders for fort outer walls
  colliders.push(
    { x: FORT_CENTER.x - 10, z: FORT_CENTER.z - 2, radius: 5.2 },
    { x: FORT_CENTER.x - 10, z: FORT_CENTER.z + 8, radius: 4.5 },
    { x: FORT_CENTER.x - 2, z: FORT_CENTER.z - 11, radius: 5.0 }
  );

  // 7. Feudal Kyoto Machiya Townhouses & Stone Lanterns
  const machiyaLayout: [number, number, number, number][] = [
    [25, -34, Math.PI * 0.5, 0x2a4562],
    [25, -45, Math.PI * 0.5, 0x8f2e24],
    [25, -56, Math.PI * 0.5, 0x3b4d3a],
    [47, -34, -Math.PI * 0.5, 0x8f2e24],
    [47, -45, -Math.PI * 0.5, 0x2a4562],
    [47, -56, -Math.PI * 0.5, 0x4b3b52],
  ];
  machiyaLayout.forEach(([mx, mz, rot, nc]) => {
    const m = buildKyotoMachiya(textures, nc);
    m.position.set(mx, groundHeightAt(mx, mz) - 0.1, mz);
    m.rotation.y = rot;
    scene.add(m);
    colliders.push({ x: mx, z: mz, radius: 3.6 });
  });

  // Stone lanterns along Kyoto lane & bridge entrance
  [
    [-4.2, -13], [4.2, -13], [31, -28], [41, -28], [31, -40], [41, -40], [31, -52], [41, -52],
  ].forEach(([lx, lz]) => {
    const l = buildStoneLantern();
    l.position.set(lx, groundHeightAt(lx, lz), lz);
    scene.add(l);
  });

  // 8. Mount Fuji Vermilion Torii Gate Stairway & Summit Sanctuary
  const toriiCount = 8;
  for (let i = 0; i < toriiCount; i++) {
    const t = i / (toriiCount - 1);
    const tx = THREE.MathUtils.lerp(-18, FUJI_SHRINE.x + 5, t);
    const tz = THREE.MathUtils.lerp(-18, FUJI_SHRINE.z + 5, t);
    const gate = buildToriiGate(0.95 + t * 0.25);
    gate.position.set(tx, groundHeightAt(tx, tz) - 0.15, tz);
    gate.rotation.y = Math.atan2(FUJI_SHRINE.x - tx, FUJI_SHRINE.z - tz);
    scene.add(gate);
    // Flanking stone lanterns at every other gate
    if (i % 2 === 0) {
      const l = buildStoneLantern();
      l.position.set(tx + 2.6, groundHeightAt(tx + 2.6, tz - 1.2), tz - 1.2);
      scene.add(l);
    }
  }
  const pavilion = buildShrinePavilion(textures);
  pavilion.position.set(FUJI_SHRINE.x, groundHeightAt(FUJI_SHRINE.x, FUJI_SHRINE.z) - 0.1, FUJI_SHRINE.z);
  pavilion.rotation.y = Math.PI * 0.25;
  scene.add(pavilion);
  colliders.push({ x: FUJI_SHRINE.x - 1, z: FUJI_SHRINE.z - 1, radius: 4.0 });

  // 9. Western Ghats Monsoon Waterfall
  const waterfallGroup = new THREE.Group();
  const wfMat = new THREE.MeshBasicMaterial({ color: 0xcbe2ec, transparent: true, opacity: 0.72, side: THREE.DoubleSide });
  const waterfallMesh = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 13.5), wfMat);
  waterfallMesh.position.set(WATERFALL_POS.x, groundHeightAt(WATERFALL_POS.x, WATERFALL_POS.z) + 5.8, WATERFALL_POS.z + 3.2);
  waterfallMesh.rotation.y = -0.35;
  waterfallGroup.add(waterfallMesh);
  const waterfallFoam = new THREE.Mesh(
    new THREE.CircleGeometry(4.8, 16),
    new THREE.MeshBasicMaterial({ color: 0xdff0f5, transparent: true, opacity: 0.5 })
  );
  waterfallFoam.rotation.x = -Math.PI / 2;
  waterfallFoam.position.set(WATERFALL_POS.x - 0.8, groundHeightAt(WATERFALL_POS.x, WATERFALL_POS.z) + 0.22, WATERFALL_POS.z + 1.5);
  waterfallGroup.add(waterfallFoam);
  scene.add(waterfallGroup);

  // 10. Instanced Swaying Arashiyama Moso Bamboo Forest (vertex shader wind wave!)
  const bambooUniforms = {
    uTime: { value: 0 },
    uWindStrength: { value: 0.42 },
  };
  const bambooGeo = new THREE.CylinderGeometry(0.11, 0.16, 15, 7, 5);
  bambooGeo.translate(0, 7.5, 0);
  const bambooMat = new THREE.MeshStandardMaterial({
    map: textures.bambooStalk,
    color: 0xffffff,
    roughness: 0.68,
    metalness: 0.04,
  });
  bambooMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = bambooUniforms.uTime;
    shader.uniforms.uWindStrength = bambooUniforms.uWindStrength;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uWindStrength;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float hFrac = clamp(position.y / 15.0, 0.0, 1.0);
        float sway = sin(uTime * 1.4 + instanceMatrix[3].x * 0.22 + instanceMatrix[3].z * 0.18) * uWindStrength * hFrac * hFrac;
        transformed.x += sway;
        transformed.z += sway * 0.45;`
      );
  };
  const bambooCount = 190;
  const bambooInst = new THREE.InstancedMesh(bambooGeo, bambooMat, bambooCount);
  bambooInst.castShadow = !isSoftwareGl;
  bambooInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const bCol = new THREE.Color();
  let placed = 0;
  for (let i = 0; i < bambooCount * 3 && placed < bambooCount; i++) {
    const a = i * 2.39996;
    const r = 4 + Math.sqrt((i % 240) / 240) * 34;
    const bx = BAMBOO_CENTER.x + Math.cos(a) * r + Math.sin(i * 1.7) * 3.5;
    const bz = BAMBOO_CENTER.z + Math.sin(a) * r + Math.cos(i * 2.1) * 3.5;
    const by = groundHeightAt(bx, bz);
    if (by < 0.8) continue;
    // Leave a quiet central walking path
    if (Math.abs(bz - (BAMBOO_CENTER.z + 2)) < 2.2) continue;
    dummy.position.set(bx, by - 0.15, bz);
    dummy.rotation.set((Math.sin(i) * 0.05), i * 1.3, (Math.cos(i * 0.7) * 0.05));
    const s = 0.82 + ((i * 37) % 100) / 210;
    dummy.scale.set(s, 0.85 + ((i * 19) % 100) / 170, s);
    dummy.updateMatrix();
    bambooInst.setMatrixAt(placed, dummy.matrix);
    bCol.setHSL(0.24 + ((i * 11) % 20) * 0.002, 0.32, 0.46 + ((i * 7) % 15) * 0.01);
    bambooInst.setColorAt(placed, bCol);
    placed++;
  }
  bambooInst.count = placed;
  bambooInst.instanceMatrix.needsUpdate = true;
  if (bambooInst.instanceColor) bambooInst.instanceColor.needsUpdate = true;
  bambooInst.computeBoundingSphere();
  scene.add(bambooInst);

  // 11. Regional Trees (Teak, Acacia, Sakura, Alpine Pine)
  // Western Ghats Teak
  for (let i = 0; i < 24; i++) {
    const a = i * 2.39996;
    const r = 8 + (i % 10) * 4.5;
    const tx = 68 + Math.cos(a) * r;
    const tz = 56 + Math.sin(a) * r;
    if (groundHeightAt(tx, tz) < 1.0) continue;
    const tree = buildTree('teak');
    tree.position.set(tx, groundHeightAt(tx, tz) - 0.1, tz);
    tree.scale.setScalar(0.85 + (i % 5) * 0.14);
    tree.rotation.y = i * 1.1;
    scene.add(tree);
  }
  // Rajasthan Acacia
  for (let i = 0; i < 14; i++) {
    const tx = -36 - (i % 5) * 14 + Math.sin(i * 2.1) * 5;
    const tz = 28 + Math.floor(i / 5) * 20 + Math.cos(i * 1.7) * 6;
    if (Math.hypot(tx - FORT_CENTER.x, tz - FORT_CENTER.z) < 19) continue;
    const tree = buildTree('acacia');
    tree.position.set(tx, groundHeightAt(tx, tz) - 0.08, tz);
    tree.scale.setScalar(0.85 + (i % 4) * 0.12);
    scene.add(tree);
  }
  // Kyoto Sakura trees
  [[16, -24], [54, -28], [58, -50], [18, -52], [36, -64], [10, -34]].forEach(([sx, sz], i) => {
    const tree = buildTree('sakura');
    tree.position.set(sx, groundHeightAt(sx, sz) - 0.08, sz);
    tree.scale.setScalar(0.9 + (i % 3) * 0.14);
    scene.add(tree);
  });
  // Mount Fuji Alpine Pines
  for (let i = 0; i < 20; i++) {
    const a = -Math.PI * 0.9 + i * 0.34;
    const r = 24 + (i % 4) * 8;
    const px = -56 + Math.cos(a) * r;
    const pz = -56 + Math.sin(a) * r;
    if (Math.hypot(px - FUJI_SHRINE.x, pz - FUJI_SHRINE.z) < 10) continue;
    if (groundHeightAt(px, pz) < 1.2) continue;
    const tree = buildTree('pine');
    tree.position.set(px, groundHeightAt(px, pz) - 0.1, pz);
    tree.scale.setScalar(0.8 + (i % 5) * 0.15);
    scene.add(tree);
  }

  // 12. Instanced Rocks & Boulders scattered naturally
  const rockGeo = new THREE.DodecahedronGeometry(1.0, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6f6960, roughness: 0.92 });
  const rockCount = 120;
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockInst.receiveShadow = true;
  for (let i = 0; i < rockCount; i++) {
    const a = i * 2.39996;
    const r = 18 + ((i * 23) % 105);
    const rx = Math.cos(a) * r;
    const rz = Math.sin(a) * r;
    const ry = groundHeightAt(rx, rz);
    dummy.position.set(rx, ry - 0.18, rz);
    dummy.rotation.set(i * 0.4, i * 1.1, i * 0.25);
    const s = 0.45 + ((i * 17) % 100) / 70;
    dummy.scale.set(s * 1.3, s * 0.72, s);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
    bCol.setHSL(0.08 + (i % 5) * 0.01, 0.08, 0.42 + (i % 6) * 0.04);
    rockInst.setColorAt(i, bCol);
  }
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  scene.add(rockInst);

  // 13. Weather & Atmospheric Particles (Rain, Snow, Sakura Petals, Golden Dust Motes)
  const makeParticleSystem = (
    count: number,
    spreadX: number,
    spreadY: number,
    spreadZ: number,
    color: number,
    size: number,
    map: THREE.Texture | null,
    opacity: number
  ): THREE.Points => {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * spreadX;
      pos[i * 3 + 1] = Math.random() * spreadY;
      pos[i * 3 + 2] = (Math.random() - 0.5) * spreadZ;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color,
      size,
      map: map ?? undefined,
      transparent: true,
      opacity,
      depthWrite: false,
    });
    return new THREE.Points(geo, mat);
  };

  const rainPoints = makeParticleSystem(550, 56, 26, 56, 0xbcd4e6, 0.24, textures.particleSoft, 0.0);
  const snowPoints = makeParticleSystem(420, 62, 24, 62, 0xf2f7fc, 0.26, textures.particleSoft, 0.0);
  const sakuraPoints = makeParticleSystem(140, 52, 16, 52, 0xf6b8c4, 0.34, textures.petalSprite, 0.72);
  const dustPoints = makeParticleSystem(160, 60, 10, 60, 0xf5cf87, 0.2, textures.particleSoft, 0.42);
  scene.add(rainPoints, snowPoints, sakuraPoints, dustPoints);

  // Subtle update helper
  const update = (
    time: number,
    dt: number,
    weather: WeatherMode,
    wetness: number,
    playerPos: THREE.Vector3,
    sunDir: THREE.Vector3,
    skyTop: THREE.Color,
    skyHorizon: THREE.Color,
    timeOfDay: number
  ) => {
    skyUniforms.uTime.value = time;
    skyUniforms.uSunDir.value.copy(sunDir);
    skyUniforms.uTopColor.value.copy(skyTop);
    skyUniforms.uHorizonColor.value.copy(skyHorizon);
    skyUniforms.uCloudDensity.value =
      weather === 'monsoon' ? 0.92 : weather === 'snow' ? 0.78 : weather === 'haze' ? 0.42 : 0.24;

    terrainUniforms.uWetness.value = wetness;
    bambooUniforms.uTime.value = time;
    bambooUniforms.uWindStrength.value =
      weather === 'monsoon' ? 0.95 : weather === 'snow' ? 0.72 : 0.42;

    waterMat.uniforms.uTime.value = time;
    waterMat.uniforms.uSunDir.value.copy(sunDir);
    waterMat.uniforms.uHorizonColor.value.copy(skyHorizon);

    // Bob rowboats & diyas gently
    for (let i = 0; i < boats.length; i++) {
      const b = boats[i];
      b.position.y = WATER_LEVEL + 0.04 + Math.sin(time * 1.1 + i * 1.7) * 0.06;
      b.rotation.z = Math.sin(time * 0.9 + i) * 0.03;
    }
    const duskBoost = timeOfDay < 6.5 || timeOfDay > 17.5 ? 1.35 : 0.85;
    for (let i = 0; i < diyaFlames.length; i++) {
      const f = diyaFlames[i];
      f.position.y = (f.userData.baseY as number) + Math.sin(time * 1.8 + (f.userData.phase as number)) * 0.04;
      f.scale.setScalar((0.8 + Math.sin(time * 7 + i) * 0.2) * duskBoost);
    }

    waterfallFoam.scale.setScalar(0.95 + Math.sin(time * 4.5) * 0.08);

    // Weather particles follow player cleanly
    const rainMat = rainPoints.material as THREE.PointsMaterial;
    rainMat.opacity = THREE.MathUtils.damp(rainMat.opacity, weather === 'monsoon' ? 0.65 : 0, 2.2, dt);
    if (rainMat.opacity > 0.02) {
      rainPoints.position.set(playerPos.x, playerPos.y - 2, playerPos.z);
      const rp = rainPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < rp.count; i++) {
        let y = rp.getY(i) - dt * 28;
        if (y < -2) y = 24;
        rp.setY(i, y);
      }
      rp.needsUpdate = true;
    }

    const snowMat = snowPoints.material as THREE.PointsMaterial;
    const inSnowZone = playerPos.x < -22 && playerPos.z < -22;
    const targetSnow = weather === 'snow' ? 0.85 : inSnowZone ? 0.48 : 0;
    snowMat.opacity = THREE.MathUtils.damp(snowMat.opacity, targetSnow, 1.8, dt);
    if (snowMat.opacity > 0.02) {
      snowPoints.position.set(playerPos.x, playerPos.y - 1, playerPos.z);
      const sp = snowPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < sp.count; i++) {
        let y = sp.getY(i) - dt * 3.4;
        let x = sp.getX(i) + Math.sin(time + i) * dt * 1.1;
        if (y < -1) y = 22;
        if (x > 31) x -= 62;
        sp.setY(i, y);
        sp.setX(i, x);
      }
      sp.needsUpdate = true;
    }

    const sakuraMat = sakuraPoints.material as THREE.PointsMaterial;
    const nearKyoto = playerPos.z < -8 && playerPos.x > -10;
    sakuraMat.opacity = THREE.MathUtils.damp(sakuraMat.opacity, nearKyoto ? 0.82 : 0.08, 1.5, dt);
    sakuraPoints.position.set(playerPos.x, playerPos.y, playerPos.z);
    const kp = sakuraPoints.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < kp.count; i++) {
      let y = kp.getY(i) - dt * 1.1;
      let x = kp.getX(i) + Math.sin(time * 0.7 + i) * dt * 0.9;
      if (y < 0) y = 15;
      if (x > 26) x -= 52;
      kp.setY(i, y);
      kp.setX(i, x);
    }
    kp.needsUpdate = true;

    dustPoints.position.set(playerPos.x, playerPos.y, playerPos.z);
    dustPoints.rotation.y = time * 0.025;
  };

  return {
    skyUniforms,
    terrainUniforms,
    bambooUniforms,
    waterMat,
    rainPoints,
    snowPoints,
    sakuraPoints,
    dustPoints,
    boats,
    diyaFlames,
    waterfallFoam,
    colliders,
    update,
    dispose: () => {
      terrainGeo.dispose();
      terrainMat.dispose();
      waterMat.dispose();
      skyMat.dispose();
      bambooGeo.dispose();
      bambooMat.dispose();
      rockGeo.dispose();
      rockMat.dispose();
    },
  };
}
