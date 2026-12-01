import * as THREE from 'three';

export interface ProceduralTextureSet {
  roadAlbedo: THREE.CanvasTexture;
  roadBump: THREE.CanvasTexture;
  roadRoughness: THREE.CanvasTexture;
  hazardStripe: THREE.CanvasTexture;
  buildingFacade: THREE.CanvasTexture;
  sidewalkSlab: THREE.CanvasTexture;
  hulkSkinDetail: THREE.CanvasTexture;
  hulkSkinBump: THREE.CanvasTexture;
  denimTorn: THREE.CanvasTexture;
  denimBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  skyDome: THREE.CanvasTexture;
  thanosSkinDetail: THREE.CanvasTexture;
  thanosSkinBump: THREE.CanvasTexture;
  thanosArmorWeave: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const aniso = Math.max(1, Math.min(maxAnisotropy, 8));

  const roadAlbedo = createRoadTexture(aniso);
  const roadBump = createRoadBumpTexture(aniso);
  const roadRoughness = createRoadRoughnessTexture(aniso);
  const hazardStripe = createHazardTexture(aniso);
  const buildingFacade = createBuildingFacadeTexture(aniso);
  const sidewalkSlab = createSidewalkTexture(aniso);
  const hulkSkinDetail = createHulkSkinTexture(aniso);
  const hulkSkinBump = createHulkSkinBumpTexture(aniso);
  const denimTorn = createDenimTexture(aniso);
  const denimBump = createDenimBumpTexture(aniso);
  const contactShadow = createContactShadowTexture();
  const skyDome = createSkyDomeTexture();
  const thanosSkinDetail = createThanosSkinTexture(aniso);
  const thanosSkinBump = createThanosSkinBumpTexture(aniso);
  const thanosArmorWeave = createThanosArmorWeaveTexture(aniso);

  return {
    roadAlbedo,
    roadBump,
    roadRoughness,
    hazardStripe,
    buildingFacade,
    sidewalkSlab,
    hulkSkinDetail,
    hulkSkinBump,
    denimTorn,
    denimBump,
    contactShadow,
    skyDome,
    thanosSkinDetail,
    thanosSkinBump,
    thanosArmorWeave,
    dispose: () => {
      roadAlbedo.dispose();
      roadBump.dispose();
      roadRoughness.dispose();
      hazardStripe.dispose();
      buildingFacade.dispose();
      sidewalkSlab.dispose();
      hulkSkinDetail.dispose();
      hulkSkinBump.dispose();
      denimTorn.dispose();
      denimBump.dispose();
      contactShadow.dispose();
      skyDome.dispose();
      thanosSkinDetail.dispose();
      thanosSkinBump.dispose();
      thanosArmorWeave.dispose();
    },
  };
}

function createRoadTexture(aniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#181c1f';
  ctx.fillRect(0, 0, 512, 512);

  // Fine asphalt mineral grain
  for (let i = 0; i < 12000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 18 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${v}, ${v + 2}, ${v + 4})`;
    ctx.fillRect(x, y, 1.8, 1.8);
  }

  // Realistic tire wear streaks down each of the 3 lanes
  const laneCenters = [85, 256, 427];
  for (const cx of laneCenters) {
    for (const tireOff of [-22, 22]) {
      const grad = ctx.createLinearGradient(cx + tireOff - 16, 0, cx + tireOff + 16, 0);
      grad.addColorStop(0, 'rgba(8,10,12,0)');
      grad.addColorStop(0.5, 'rgba(8,10,12,0.36)');
      grad.addColorStop(1, 'rgba(8,10,12,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(cx + tireOff - 16, 0, 32, 512);
    }
  }

  // Double yellow/amber curb shoulder lines
  ctx.fillStyle = '#d4941c';
  ctx.fillRect(8, 0, 5, 512);
  ctx.fillRect(499, 0, 5, 512);

  // Dashed weathered white lane dividers
  ctx.fillStyle = 'rgba(218, 224, 228, 0.85)';
  const div1 = 171;
  const div2 = 341;
  for (let y = 14; y < 512; y += 64) {
    ctx.fillRect(div1 - 4, y, 8, 36);
    ctx.fillRect(div2 - 4, y, 8, 36);
  }

  // Tarred road cracks
  ctx.strokeStyle = 'rgba(6, 8, 10, 0.82)';
  ctx.lineWidth = 1.8;
  for (let c = 0; c < 14; c++) {
    ctx.beginPath();
    let x = Math.random() * 512;
    let y = Math.random() * 512;
    ctx.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += (Math.random() - 0.5) * 30;
      y += Math.random() * 22;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  tex.anisotropy = aniso;
  return tex;
}

function createRoadBumpTexture(aniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 9000; i++) {
    const v = 90 + Math.floor(Math.random() * 80);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 6);
  tex.anisotropy = aniso;
  return tex;
}

function createRoadRoughnessTexture(aniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#d4d4d4';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle damp asphalt patches (lower roughness = darker grey)
  for (let i = 0; i < 12; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 18 + Math.random() * 34;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, 'rgba(65, 65, 65, 0.75)');
    grad.addColorStop(1, 'rgba(212, 212, 212, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  tex.anisotropy = aniso;
  return tex;
}

function createHazardTexture(aniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 0, 256, 64);

  ctx.fillStyle = '#18181b';
  for (let x = -64; x < 320; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 18, 0);
    ctx.lineTo(x - 14, 64);
    ctx.lineTo(x - 32, 64);
    ctx.closePath();
    ctx.fill();
  }

  // Scuff weathering
  for (let i = 0; i < 400; i++) {
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(Math.random() * 256, Math.random() * 64, 3, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = aniso;
  return tex;
}

function createBuildingFacadeTexture(aniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#182026';
  ctx.fillRect(0, 0, 512, 512);

  // Architectural mullions and floor bands
  ctx.fillStyle = '#0f1419';
  for (let y = 0; y < 512; y += 32) {
    ctx.fillRect(0, y, 512, 5);
  }

  for (let row = 0; row < 16; row++) {
    for (let col = 0; col < 10; col++) {
      const wx = 12 + col * 49;
      const wy = 9 + row * 32;
      const r = Math.random();
      if (r < 0.24) {
        ctx.fillStyle = '#f3cc84';
      } else if (r < 0.4) {
        ctx.fillStyle = '#74b5d6';
      } else if (r < 0.46) {
        ctx.fillStyle = '#4ade80';
      } else {
        ctx.fillStyle = '#0c1116';
      }
      ctx.fillRect(wx, wy, 36, 18);

      // Subtle window frame highlight
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      ctx.strokeRect(wx, wy, 36, 18);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = aniso;
  return tex;
}

function createSidewalkTexture(aniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#363e42';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 2500; i++) {
    const v = 46 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${v}, ${v + 3}, ${v + 5})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }

  ctx.strokeStyle = '#1f2528';
  ctx.lineWidth = 3;
  for (let y = 0; y < 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(128, 0);
  ctx.lineTo(128, 256);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 6);
  tex.anisotropy = aniso;
  return tex;
}

function createHulkSkinTexture(aniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Organic deep gamma green skin gradient with muscular warmth
  const baseGrad = ctx.createLinearGradient(0, 0, 0, 512);
  baseGrad.addColorStop(0, '#44a846');
  baseGrad.addColorStop(0.5, '#3b973d');
  baseGrad.addColorStop(1, '#2f7e32');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Fine skin pores & mottled organic variation
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(110, 210, 102, 0.16)' : 'rgba(20, 68, 24, 0.18)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Prominent branching comic-realistic veins (matching reference drawing)
  ctx.strokeStyle = 'rgba(18, 66, 26, 0.52)';
  for (let v = 0; v < 24; v++) {
    ctx.lineWidth = 1.2 + Math.random() * 1.4;
    ctx.beginPath();
    let x = Math.random() * 512;
    let y = Math.random() * 512;
    ctx.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += (Math.random() - 0.5) * 44;
      y += (Math.random() - 0.5) * 44;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = aniso;
  return tex;
}

function createHulkSkinBumpTexture(aniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#787878';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle muscle striation & pores
  for (let i = 0; i < 3500; i++) {
    const v = 105 + Math.floor(Math.random() * 35);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 3);
  }

  // Raised vein ridges
  ctx.strokeStyle = '#d0d0d0';
  for (let v = 0; v < 22; v++) {
    ctx.lineWidth = 1.6 + Math.random() * 1.4;
    ctx.beginPath();
    let x = Math.random() * 512;
    let y = Math.random() * 512;
    ctx.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += (Math.random() - 0.5) * 42;
      y += (Math.random() - 0.5) * 42;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = aniso;
  return tex;
}

function createDenimTexture(aniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#4c2c6b';
  ctx.fillRect(0, 0, 512, 512);

  // Diagonal denim twill weave
  ctx.strokeStyle = 'rgba(26, 12, 42, 0.36)';
  ctx.lineWidth = 1.2;
  for (let i = -512; i < 512; i += 4) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 512, 512);
    ctx.stroke();
  }

  // Frayed stress lines & white denim threads
  for (let r = 0; r < 48; r++) {
    ctx.fillStyle = r % 3 === 0 ? 'rgba(215, 198, 232, 0.35)' : 'rgba(138, 102, 178, 0.25)';
    ctx.fillRect(Math.random() * 460, Math.random() * 500, 14 + Math.random() * 32, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = aniso;
  return tex;
}

function createDenimBumpTexture(aniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#a4a4a4';
  ctx.lineWidth = 1;
  for (let i = -256; i < 256; i += 4) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = aniso;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.38)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSkyDomeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#070b0f');
  grad.addColorStop(0.48, '#101d1c');
  grad.addColorStop(0.78, '#1c2b27');
  grad.addColorStop(1, '#101614');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Distant atmospheric urban glow near horizon
  const glow = ctx.createRadialGradient(256, 185, 10, 256, 185, 220);
  glow.addColorStop(0, 'rgba(64, 152, 96, 0.24)');
  glow.addColorStop(0.6, 'rgba(234, 179, 8, 0.08)');
  glow.addColorStop(1, 'rgba(16, 22, 20, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 60, 512, 196);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createThanosSkinTexture(aniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#8573ab');
  grad.addColorStop(0.5, '#726298');
  grad.addColorStop(1, '#5a4d7d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 3800; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(170, 152, 212, 0.14)' : 'rgba(42, 32, 68, 0.16)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }

  ctx.strokeStyle = 'rgba(48, 36, 74, 0.42)';
  for (let v = 0; v < 16; v++) {
    ctx.lineWidth = 1.1 + Math.random();
    ctx.beginPath();
    let x = Math.random() * 512;
    let y = Math.random() * 512;
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (Math.random() - 0.5) * 40;
      y += (Math.random() - 0.5) * 40;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = aniso;
  return tex;
}

function createThanosSkinBumpTexture(aniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#7c7c7c';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 2400; i++) {
    const v = 104 + Math.floor(Math.random() * 40);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = aniso;
  return tex;
}

function createThanosArmorWeaveTexture(aniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 1;
  for (let y = 0; y < 256; y += 6) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  for (let x = 0; x < 256; x += 6) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = aniso;
  return tex;
}
