import * as THREE from 'three';
import { ProceduralTextureSet } from './textures';

export interface ThanosAnimInput {
  mode: 'idle' | 'run' | 'jump' | 'duck' | 'catch';
  time: number;
  runCycle: number;
  lateralVelocity: number;
  heightY: number;
}

export class ThanosCharacter {
  public readonly root = new THREE.Group();
  public readonly bodyPivot = new THREE.Group();
  public readonly contactShadow: THREE.Mesh;

  private readonly chestPivot = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly leftShoulder = new THREE.Group();
  private readonly leftElbow = new THREE.Group();
  private readonly rightShoulder = new THREE.Group();
  private readonly rightElbow = new THREE.Group();
  private readonly leftHip = new THREE.Group();
  private readonly leftKnee = new THREE.Group();
  private readonly rightHip = new THREE.Group();
  private readonly rightKnee = new THREE.Group();

  private readonly gauntletLight: THREE.PointLight;
  private readonly skinMat: THREE.MeshStandardMaterial;
  private readonly skinShadowMat: THREE.MeshStandardMaterial;
  private readonly vestNavyMat: THREE.MeshStandardMaterial;
  private readonly goldArmorMat: THREE.MeshStandardMaterial;
  private readonly darkArmorMat: THREE.MeshStandardMaterial;
  private readonly pantsMat: THREE.MeshStandardMaterial;
  private readonly eyeMat: THREE.MeshStandardMaterial;
  private readonly stoneMats: THREE.MeshStandardMaterial[] = [];

  // Built facing -Z (chasing behind Hulk!), wearing navy/gold vest, black/gold greaves, and gleaming Infinity Gauntlet on left hand
  constructor(textures: ProceduralTextureSet) {
    this.skinMat = new THREE.MeshStandardMaterial({
      color: 0x8070a6,
      map: textures.thanosSkinDetail,
      bumpMap: textures.thanosSkinBump,
      bumpScale: 0.036,
      roughness: 0.46,
      metalness: 0.04,
    });

    this.skinShadowMat = new THREE.MeshStandardMaterial({
      color: 0x5c4f7d,
      map: textures.thanosSkinDetail,
      bumpMap: textures.thanosSkinBump,
      bumpScale: 0.036,
      roughness: 0.54,
      metalness: 0.04,
    });

    this.vestNavyMat = new THREE.MeshStandardMaterial({
      color: 0x203154,
      map: textures.thanosArmorWeave,
      roughness: 0.62,
      metalness: 0.18,
    });

    this.goldArmorMat = new THREE.MeshStandardMaterial({
      color: 0xd9ad3c,
      roughness: 0.22,
      metalness: 0.88,
    });

    this.darkArmorMat = new THREE.MeshStandardMaterial({
      color: 0x16191f,
      roughness: 0.36,
      metalness: 0.62,
    });

    this.pantsMat = new THREE.MeshStandardMaterial({
      color: 0x1b1e24,
      map: textures.thanosArmorWeave,
      roughness: 0.72,
      metalness: 0.15,
    });

    this.eyeMat = new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      emissive: new THREE.Color(0x3b82f6),
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });

    this.root.add(this.bodyPivot);

    // Grounded contact shadow
    const shadowGeo = new THREE.PlaneGeometry(2.3, 2.3);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
    });
    this.contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.contactShadow.position.y = 0.025;
    this.root.add(this.contactShadow);

    this.buildPelvisAndBelt();
    this.buildTorsoArmor();
    this.buildHead();
    this.gauntletLight = new THREE.PointLight(0xfbbf24, 2.2, 6.5, 1.8);
    this.buildArms();
    this.buildLegs();

    this.root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh && obj !== this.contactShadow) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
  }

  private buildPelvisAndBelt(): void {
    const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.45, 0.44, 16), this.pantsMat);
    pelvis.scale.set(1.04, 1, 0.7);
    pelvis.position.set(0, 1.12, 0);
    this.bodyPivot.add(pelvis);

    // Geometric gold & black belt matching reference photo
    const beltBand = new THREE.Mesh(new THREE.CylinderGeometry(0.515, 0.515, 0.13, 16), this.darkArmorMat);
    beltBand.scale.set(1.05, 1, 0.72);
    beltBand.position.set(0, 1.33, 0);
    this.bodyPivot.add(beltBand);

    const goldBeltTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.525, 0.525, 0.07, 16), this.goldArmorMat);
    goldBeltTrim.scale.set(1.05, 1, 0.73);
    goldBeltTrim.position.set(0, 1.33, 0);
    this.bodyPivot.add(goldBeltTrim);

    // Navy battle coat-tails flaring over hips
    for (const side of [-1, 1]) {
      const coatFlap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 0.52), this.vestNavyMat);
      coatFlap.position.set(side * 0.52, 1.06, 0.04);
      coatFlap.rotation.z = side * -0.14;
      this.bodyPivot.add(coatFlap);
    }
  }

  private buildTorsoArmor(): void {
    this.chestPivot.position.set(0, 1.36, 0);
    this.bodyPivot.add(this.chestPivot);

    // Navy blue armored abdomen + broad chest
    const abdomen = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.48, 0.56, 16), this.vestNavyMat);
    abdomen.scale.set(1.06, 1, 0.72);
    abdomen.position.set(0, 0.28, 0);
    this.chestPivot.add(abdomen);

    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.56, 0.72, 18), this.vestNavyMat);
    chest.scale.set(1.1, 1, 0.68);
    chest.position.set(0, 0.76, 0);
    this.chestPivot.add(chest);

    // Black armhole trim
    for (const side of [-1, 1]) {
      const trim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.055, 8, 16), this.darkArmorMat);
      trim.rotation.y = Math.PI / 2;
      trim.position.set(side * 0.7, 0.9, 0);
      this.chestPivot.add(trim);
    }

    // Iconic Gold Shoulder Yoke, Collar & Chest T-Plate (visible front & back!)
    const yoke = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.68, 0.2, 16), this.goldArmorMat);
    yoke.scale.set(1.08, 1, 0.68);
    yoke.position.set(0, 1.06, 0);
    this.chestPivot.add(yoke);

    // High gold collar framing neck
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.22, 14, 1, true), this.goldArmorMat);
    collar.position.set(0, 1.22, 0.02);
    this.chestPivot.add(collar);

    // Center gold T-bar on front chest (-Z) & back spine plate (+Z)
    const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.48, 0.12), this.goldArmorMat);
    frontPlate.position.set(0, 0.84, -0.45);
    this.chestPivot.add(frontPlate);

    const backGoldSpine = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.56, 0.12), this.goldArmorMat);
    backGoldSpine.position.set(0, 0.84, 0.44);
    this.chestPivot.add(backGoldSpine);

    // Shoulder armor caps
    for (const side of [-1, 1]) {
      const pauldronTrim = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.44), this.goldArmorMat);
      pauldronTrim.position.set(side * 0.62, 1.12, 0);
      pauldronTrim.rotation.z = side * -0.22;
      this.chestPivot.add(pauldronTrim);
    }
  }

  private buildHead(): void {
    this.headGroup.position.set(0, 1.24, -0.06);
    this.chestPivot.add(this.headGroup);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.24, 14), this.skinShadowMat);
    neck.position.set(0, 0, 0.03);
    this.headGroup.add(neck);

    // Bald Titan cranium
    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 14), this.skinMat);
    cranium.scale.set(0.95, 1.12, 1.0);
    cranium.position.set(0, 0.28, 0);
    this.headGroup.add(cranium);

    // Wide heavy jaw + iconic sculpted vertical chin ridges!
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.34), this.skinMat);
    jaw.position.set(0, 0.1, -0.04);
    this.headGroup.add(jaw);

    for (let r = -2; r <= 2; r++) {
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.05), this.skinShadowMat);
      ridge.position.set(r * 0.055, 0.07, -0.21);
      this.headGroup.add(ridge);
    }

    // Furrowed brow & fierce eyes (-Z)
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 0.12), this.skinShadowMat);
    brow.position.set(0, 0.31, -0.21);
    brow.rotation.x = -0.18;
    this.headGroup.add(brow);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.035, 0.04), this.eyeMat);
      eye.position.set(side * 0.09, 0.26, -0.24);
      eye.rotation.z = side * 0.14;
      this.headGroup.add(eye);

      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), this.skinShadowMat);
      ear.scale.set(0.5, 1.1, 0.8);
      ear.position.set(side * 0.24, 0.24, 0.01);
      this.headGroup.add(ear);
    }
  }

  private buildArms(): void {
    // Right arm (-X? Wait: facing -Z, right arm is +X, left arm is -X!)
    // Let's check: facing -Z, left hand is -X, right hand is +X!
    // In the reference photo, Thanos wears the Infinity Gauntlet on his LEFT arm!
    this.buildBareRightArm(this.rightShoulder, this.rightElbow);
    this.buildGauntletLeftArm(this.leftShoulder, this.leftElbow);
  }

  private buildBareRightArm(shoulderPivot: THREE.Group, elbowPivot: THREE.Group): void {
    const side = 1; // +X = Thanos's right arm when facing -Z
    shoulderPivot.position.set(side * 0.84, 0.98, 0);
    this.chestPivot.add(shoulderPivot);

    const delt = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), this.skinMat);
    delt.scale.set(1.04, 1.08, 1.0);
    shoulderPivot.add(delt);

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.38, 8, 14), this.skinMat);
    upperArm.position.set(side * 0.03, -0.32, 0);
    shoulderPivot.add(upperArm);

    elbowPivot.position.set(side * 0.04, -0.62, 0);
    shoulderPivot.add(elbowPivot);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.52, 14), this.skinShadowMat);
    forearm.position.set(0, -0.26, -0.02);
    elbowPivot.add(forearm);

    const fist = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), this.skinMat);
    fist.position.set(0, -0.58, -0.04);
    elbowPivot.add(fist);
  }

  private buildGauntletLeftArm(shoulderPivot: THREE.Group, elbowPivot: THREE.Group): void {
    const side = -1; // -X = Thanos's left arm when facing -Z
    shoulderPivot.position.set(side * 0.84, 0.98, 0);
    this.chestPivot.add(shoulderPivot);

    const delt = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), this.skinMat);
    delt.scale.set(1.04, 1.08, 1.0);
    shoulderPivot.add(delt);

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.38, 8, 14), this.skinMat);
    upperArm.position.set(side * 0.03, -0.32, 0);
    shoulderPivot.add(upperArm);

    elbowPivot.position.set(side * 0.04, -0.62, 0);
    shoulderPivot.add(elbowPivot);

    // Gleaming metallic GOLD Infinity Gauntlet sleeve + flared cuff
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.24, 0.14, 14), this.goldArmorMat);
    cuff.position.set(0, -0.06, -0.01);
    elbowPivot.add(cuff);

    const gauntletForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.21, 0.48, 14), this.goldArmorMat);
    gauntletForearm.position.set(0, -0.28, -0.02);
    elbowPivot.add(gauntletForearm);

    // Articulated gold gauntlet fist
    const gauntletHand = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.34), this.goldArmorMat);
    gauntletHand.position.set(0, -0.58, -0.03);
    elbowPivot.add(gauntletHand);

    // 6 glowing Infinity Stones!
    const stoneColors = [
      { color: 0xfacc15, pos: [-0.15, -0.56, -0.03] }, // Mind (center back of hand, outward -X)
      { color: 0xa855f7, pos: [-0.16, -0.68, -0.14] }, // Power (knuckle)
      { color: 0x3b82f6, pos: [-0.16, -0.68, -0.06] }, // Space (knuckle)
      { color: 0xef4444, pos: [-0.16, -0.68, 0.02] },  // Reality (knuckle)
      { color: 0xf97316, pos: [-0.16, -0.68, 0.1] },   // Soul (knuckle)
      { color: 0x22c55e, pos: [-0.04, -0.55, -0.19] }, // Time (thumb side)
    ];

    const stoneGeo = new THREE.OctahedronGeometry(0.048, 1);
    stoneColors.forEach((s, idx) => {
      const mat = new THREE.MeshStandardMaterial({
        color: s.color,
        emissive: new THREE.Color(s.color),
        emissiveIntensity: idx === 0 ? 2.1 : 1.7,
        roughness: 0.15,
      });
      this.stoneMats.push(mat);
      const gem = new THREE.Mesh(stoneGeo, mat);
      gem.position.set(s.pos[0], s.pos[1], s.pos[2]);
      elbowPivot.add(gem);
    });

    this.gauntletLight.position.set(-0.2, -0.58, -0.05);
    elbowPivot.add(this.gauntletLight);
  }

  private buildLegs(): void {
    this.buildSingleLeg(-1, this.leftHip, this.leftKnee);
    this.buildSingleLeg(1, this.rightHip, this.rightKnee);
  }

  private buildSingleLeg(side: -1 | 1, hipPivot: THREE.Group, kneePivot: THREE.Group): void {
    hipPivot.position.set(side * 0.31, 1.04, 0);
    this.bodyPivot.add(hipPivot);

    // Armored dark charcoal thigh
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.34, 8, 14), this.pantsMat);
    thigh.position.set(0, -0.3, 0);
    hipPivot.add(thigh);

    // Knee pivot + Angular Gold Knee Guard matching reference photo
    kneePivot.position.set(0, -0.54, 0);
    hipPivot.add(kneePivot);

    const kneePad = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.14), this.goldArmorMat);
    kneePad.position.set(0, 0.02, -0.2);
    kneePivot.add(kneePad);

    const kneeCenter = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.16), this.darkArmorMat);
    kneeCenter.position.set(0, 0.02, -0.21);
    kneePivot.add(kneeCenter);

    // Black combat greave + gold shin/calf trim
    const greave = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.44, 14), this.darkArmorMat);
    greave.position.set(0, -0.22, 0);
    kneePivot.add(greave);

    const goldShin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.32, 0.1), this.goldArmorMat);
    goldShin.position.set(0, -0.22, -0.17);
    kneePivot.add(goldShin);

    const goldCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.22, 0.07, 14), this.goldArmorMat);
    goldCollar.position.set(0, -0.05, 0);
    kneePivot.add(goldCollar);

    // Heavy armored combat boot
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.5), this.darkArmorMat);
    boot.position.set(0, -0.45, -0.08);
    kneePivot.add(boot);
  }

  public updateAnimation(input: ThanosAnimInput): void {
    const { mode, time, runCycle, lateralVelocity, heightY } = input;

    // Pulse Infinity Gauntlet stones subtly
    this.gauntletLight.intensity = 2.0 + Math.sin(time * 6) * 0.45;

    const shadowScale = Math.max(0.45, 1 - heightY * 0.14);
    this.contactShadow.scale.set(shadowScale, 1, shadowScale);
    (this.contactShadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0.18, 0.6 - heightY * 0.09);

    const slideTilt = THREE.MathUtils.clamp(-lateralVelocity * 0.03, -0.38, 0.38);
    const slideYaw = THREE.MathUtils.clamp(-lateralVelocity * 0.02, -0.25, 0.25);

    this.bodyPivot.position.y = heightY;
    this.bodyPivot.rotation.set(0, slideYaw, slideTilt);

    if (mode === 'idle') {
      const breath = Math.sin(time * 2.1);
      this.chestPivot.rotation.set(-0.04 - breath * 0.02, 0, 0);
      this.headGroup.rotation.set(0.05, Math.sin(time * 0.7) * 0.08, 0);

      // Menacing Infinity Gauntlet raised slightly at ready
      this.leftShoulder.rotation.set(0.25, 0, -0.22);
      this.leftElbow.rotation.set(0.65, 0, 0);
      this.rightShoulder.rotation.set(-0.08, 0, 0.18);
      this.rightElbow.rotation.set(0.4, 0, 0);

      this.leftHip.rotation.set(0.04, 0, -0.05);
      this.leftKnee.rotation.set(-0.08, 0, 0);
      this.rightHip.rotation.set(-0.04, 0, 0.05);
      this.rightKnee.rotation.set(-0.08, 0, 0);
      return;
    }

    if (mode === 'catch') {
      // Surges forward and raises glowing Infinity Gauntlet overhead!
      this.chestPivot.rotation.set(-0.12, -0.25, 0);
      this.headGroup.rotation.set(0.05, 0.2, 0);
      this.leftShoulder.rotation.set(2.55, 0, -0.32);
      this.leftElbow.rotation.set(0.35, 0, 0);
      this.rightShoulder.rotation.set(-0.4, 0, 0.3);
      this.rightElbow.rotation.set(0.7, 0, 0);
      this.leftHip.rotation.set(0.25, 0, -0.08);
      this.leftKnee.rotation.set(-0.35, 0, 0);
      this.rightHip.rotation.set(-0.25, 0, 0.08);
      this.rightKnee.rotation.set(-0.15, 0, 0);
      this.gauntletLight.intensity = 5.5;
      return;
    }

    if (mode === 'duck') {
      this.bodyPivot.position.y = heightY - 0.44;
      this.bodyPivot.rotation.set(-0.5, slideYaw, slideTilt);
      this.chestPivot.rotation.set(-0.4, 0, 0);
      this.headGroup.rotation.set(0.55, 0, 0);
      this.leftShoulder.rotation.set(-0.5, 0, -0.35);
      this.leftElbow.rotation.set(0.7, 0, 0);
      this.rightShoulder.rotation.set(-0.5, 0, 0.35);
      this.rightElbow.rotation.set(0.7, 0, 0);
      this.leftHip.rotation.set(1.1, 0, -0.08);
      this.leftKnee.rotation.set(-1.35, 0, 0);
      this.rightHip.rotation.set(0.9, 0, 0.08);
      this.rightKnee.rotation.set(-1.15, 0, 0);
      return;
    }

    if (mode === 'jump') {
      this.chestPivot.rotation.set(-0.2, 0, 0);
      this.headGroup.rotation.set(0.12, 0, 0);
      this.leftShoulder.rotation.set(1.85, 0, -0.3);
      this.leftElbow.rotation.set(0.55, 0, 0);
      this.rightShoulder.rotation.set(-0.7, 0, 0.3);
      this.rightElbow.rotation.set(0.7, 0, 0);
      this.leftHip.rotation.set(0.85, 0, -0.06);
      this.leftKnee.rotation.set(-1.15, 0, 0);
      this.rightHip.rotation.set(0.3, 0, 0.06);
      this.rightKnee.rotation.set(-0.75, 0, 0);
      return;
    }

    // Relentless Titan sprint pursuit (-Z)
    const swing = Math.sin(runCycle);
    const bob = Math.abs(Math.cos(runCycle)) * 0.12;
    this.bodyPivot.position.y = heightY + bob;

    this.chestPivot.rotation.set(-0.24, swing * 0.12, 0);
    this.headGroup.rotation.set(0.18, -swing * 0.06, 0);

    this.leftShoulder.rotation.set(-swing * 0.95 + 0.22, 0, -0.2);
    this.leftElbow.rotation.set(0.95 + Math.max(0, -swing) * 0.3, 0, 0);

    this.rightShoulder.rotation.set(swing * 0.95, 0, 0.18);
    this.rightElbow.rotation.set(0.95 + Math.max(0, swing) * 0.3, 0, 0);

    this.leftHip.rotation.set(swing * 0.88, 0, -0.04);
    this.leftKnee.rotation.set(-Math.max(0.1, -swing * 1.1), 0, 0);

    this.rightHip.rotation.set(-swing * 0.88, 0, 0.04);
    this.rightKnee.rotation.set(-Math.max(0.1, swing * 1.1), 0, 0);
  }

  public dispose(): void {
    this.root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).geometry.dispose();
      }
    });
    this.skinMat.dispose();
    this.skinShadowMat.dispose();
    this.vestNavyMat.dispose();
    this.goldArmorMat.dispose();
    this.darkArmorMat.dispose();
    this.pantsMat.dispose();
    this.eyeMat.dispose();
    this.stoneMats.forEach((m) => m.dispose());
    (this.contactShadow.material as THREE.Material).dispose();
  }
}
