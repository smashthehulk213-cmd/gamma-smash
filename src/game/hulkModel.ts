import * as THREE from 'three';
import { ProceduralTextureSet } from './textures';

export interface HulkAnimInput {
  mode: 'idle' | 'run' | 'jump' | 'duck' | 'stumble' | 'crash';
  time: number;
  runCycle: number;
  lateralVelocity: number; // negative = sliding left (-X), positive = sliding right (+X)
  heightY: number;
  gammaSurge: boolean;
  energyBoost: boolean;
  onFootstep?: () => void;
}

export class HulkCharacter {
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

  private readonly boostRing: THREE.Mesh;
  private boostRingTimer = 0;

  private readonly skinMat: THREE.MeshStandardMaterial;
  private readonly skinShadowMat: THREE.MeshStandardMaterial;
  private readonly shortsMat: THREE.MeshStandardMaterial;
  private readonly hairMat: THREE.MeshStandardMaterial;
  private readonly eyeMat: THREE.MeshStandardMaterial;
  private readonly nailMat: THREE.MeshStandardMaterial;
  private readonly gammaLight: THREE.PointLight;

  private prevStrideSign = 1;

  // Built directly facing -Z (forward down the avenue), so Hulk's muscular back faces +Z (the camera!)
  constructor(textures: ProceduralTextureSet) {
    this.skinMat = new THREE.MeshStandardMaterial({
      color: 0x4aad47,
      map: textures.hulkSkinDetail,
      bumpMap: textures.hulkSkinBump,
      bumpScale: 0.045,
      roughness: 0.42,
      metalness: 0.04,
      emissive: new THREE.Color(0x09240b),
      emissiveIntensity: 0.08,
    });

    this.skinShadowMat = new THREE.MeshStandardMaterial({
      color: 0x348234,
      map: textures.hulkSkinDetail,
      bumpMap: textures.hulkSkinBump,
      bumpScale: 0.045,
      roughness: 0.5,
      metalness: 0.04,
      emissive: new THREE.Color(0x061b08),
      emissiveIntensity: 0.06,
    });

    this.shortsMat = new THREE.MeshStandardMaterial({
      color: 0x5c367d,
      map: textures.denimTorn,
      bumpMap: textures.denimBump,
      bumpScale: 0.035,
      roughness: 0.88,
      metalness: 0.02,
    });

    this.hairMat = new THREE.MeshStandardMaterial({
      color: 0x131814,
      roughness: 0.9,
      metalness: 0.04,
    });

    this.eyeMat = new THREE.MeshStandardMaterial({
      color: 0xd9f99d,
      emissive: new THREE.Color(0x4ade80),
      emissiveIntensity: 0.8,
      roughness: 0.2,
    });

    this.nailMat = new THREE.MeshStandardMaterial({
      color: 0x99b88c,
      roughness: 0.45,
    });

    this.root.add(this.bodyPivot);

    // Contact shadow grounded at y = 0.025
    const shadowGeo = new THREE.PlaneGeometry(2.5, 2.5);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    this.contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.contactShadow.position.y = 0.025;
    this.root.add(this.contactShadow);

    // Energy boost shockwave ring
    const ringGeo = new THREE.RingGeometry(0.9, 1.35, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x4ade80,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.boostRing = new THREE.Mesh(ringGeo, ringMat);
    this.boostRing.position.y = 0.12;
    this.root.add(this.boostRing);

    // Dynamic green gamma aura point light
    this.gammaLight = new THREE.PointLight(0x22c55e, 0, 9.5, 1.7);
    this.gammaLight.position.set(0, 1.8, 0.2);
    this.bodyPivot.add(this.gammaLight);

    this.buildPelvisAndShorts();
    this.buildTorsoAndBack();
    this.buildHead();
    this.buildArms();
    this.buildLegs();

    this.root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh && obj !== this.contactShadow && obj !== this.boostRing) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
  }

  public triggerBoostShockwave(): void {
    this.boostRingTimer = 0.65;
  }

  private buildPelvisAndShorts(): void {
    // Organic sculpted pelvis / hips
    const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.52, 0.46, 16), this.shortsMat);
    pelvis.scale.set(1.06, 1, 0.68);
    pelvis.position.set(0, 1.12, 0);
    this.bodyPivot.add(pelvis);

    // Sculpted glute muscles visible under tight torn denim (faces +Z camera!)
    for (const side of [-1, 1]) {
      const glute = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), this.shortsMat);
      glute.scale.set(0.92, 1.0, 0.85);
      glute.position.set(side * 0.23, 1.05, 0.16);
      this.bodyPivot.add(glute);
    }

    // Frayed torn waistband
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.55, 0.11, 16), this.shortsMat);
    belt.scale.set(1.06, 1, 0.7);
    belt.position.set(0, 1.33, 0);
    this.bodyPivot.add(belt);

    // Jagged shredded denim strips around waist & upper thighs (matching comic reference!)
    const stripGeo = new THREE.ConeGeometry(0.11, 0.34, 5);
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const flap = new THREE.Mesh(stripGeo, this.shortsMat);
      flap.position.set(Math.cos(angle) * 0.54, 0.92 - (i % 2) * 0.06, Math.sin(angle) * 0.34);
      flap.rotation.z = Math.PI + Math.cos(angle) * 0.16;
      flap.rotation.x = Math.sin(angle) * 0.16;
      this.bodyPivot.add(flap);
    }
  }

  private buildTorsoAndBack(): void {
    this.chestPivot.position.set(0, 1.36, 0);
    this.bodyPivot.add(this.chestPivot);

    // Core oblique & waist column
    const waistCore = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.52, 0.58, 16), this.skinShadowMat);
    waistCore.scale.set(1.08, 1, 0.68);
    waistCore.position.set(0, 0.28, 0);
    this.chestPivot.add(waistCore);

    // Erector spinae (two thick lower-back muscle columns flanking the spine on +Z!)
    for (const side of [-1, 1]) {
      const erector = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.42, 6, 12), this.skinMat);
      erector.position.set(side * 0.17, 0.36, 0.24);
      erector.rotation.z = side * -0.08;
      this.chestPivot.add(erector);

      // Side obliques
      const oblique = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), this.skinMat);
      oblique.scale.set(0.85, 1.3, 0.75);
      oblique.position.set(side * 0.48, 0.24, 0.04);
      this.chestPivot.add(oblique);
    }

    // Front 6-pack abs (facing -Z)
    for (let row = 0; row < 3; row++) {
      for (const side of [-1, 1]) {
        const ab = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), this.skinMat);
        ab.scale.set(1.05, 0.72, 0.55);
        ab.position.set(side * 0.17, 0.14 + row * 0.17, -0.27);
        this.chestPivot.add(ab);
      }
    }

    // Broad sculpted upper ribcage
    const upperTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.62, 0.72, 18), this.skinShadowMat);
    upperTorso.scale.set(1.12, 1, 0.66);
    upperTorso.position.set(0, 0.78, 0);
    this.chestPivot.add(upperTorso);

    // Huge flaring Latissimus Dorsi (Lats) — defines Hulk's iconic V-taper back!
    for (const side of [-1, 1]) {
      const lat = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 14), this.skinMat);
      lat.scale.set(0.92, 1.38, 0.78);
      lat.position.set(side * 0.56, 0.72, 0.14);
      lat.rotation.z = side * -0.3;
      this.chestPivot.add(lat);

      // Rear scapula / infraspinatus shoulder-blade muscle mass
      const scapula = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 12), this.skinMat);
      scapula.scale.set(1.08, 0.96, 0.74);
      scapula.position.set(side * 0.44, 0.94, 0.26);
      scapula.rotation.y = side * -0.22;
      this.chestPivot.add(scapula);
    }

    // Massive Trapezius diamond rising from mid-back to neck
    for (const side of [-1, 1]) {
      const trap = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 12), this.skinMat);
      trap.scale.set(1.18, 0.85, 0.92);
      trap.position.set(side * 0.36, 1.16, 0.1);
      trap.rotation.z = side * -0.4;
      this.chestPivot.add(trap);
    }

    const trapBridge = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 12), this.skinShadowMat);
    trapBridge.scale.set(1.2, 0.95, 0.75);
    trapBridge.position.set(0, 1.14, 0.2);
    this.chestPivot.add(trapBridge);

    // Front Pectorals (facing -Z)
    for (const side of [-1, 1]) {
      const pec = new THREE.Mesh(new THREE.SphereGeometry(0.39, 14, 12), this.skinMat);
      pec.scale.set(1.12, 0.82, 0.72);
      pec.position.set(side * 0.36, 0.86, -0.34);
      this.chestPivot.add(pec);
    }
  }

  private buildHead(): void {
    this.headGroup.position.set(0, 1.28, -0.14);
    this.chestPivot.add(this.headGroup);

    // Thick bull neck + sternocleidomastoid
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.33, 0.28, 14), this.skinShadowMat);
    neck.position.set(0, 0.0, 0.05);
    this.headGroup.add(neck);

    // Sculpted cranium & jaw (no boxy primitive!)
    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 14), this.skinMat);
    cranium.scale.set(0.95, 1.08, 1.02);
    cranium.position.set(0, 0.27, 0);
    this.headGroup.add(cranium);

    const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), this.skinMat);
    jaw.scale.set(0.98, 0.78, 0.96);
    jaw.position.set(0, 0.11, -0.05);
    this.headGroup.add(jaw);

    // Ears (visible from rear 3/4 view)
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), this.skinShadowMat);
      ear.scale.set(0.55, 1.15, 0.85);
      ear.position.set(side * 0.26, 0.24, 0.02);
      this.headGroup.add(ear);
    }

    // Heavy scowling brow & glowing eyes (facing -Z)
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.14), this.skinShadowMat);
    brow.position.set(0, 0.3, -0.22);
    brow.rotation.x = -0.22;
    this.headGroup.add(brow);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.04), this.eyeMat);
      eye.position.set(side * 0.1, 0.24, -0.25);
      eye.rotation.z = side * 0.15;
      this.headGroup.add(eye);
    }

    // Tousled dark comic hair cap + layered back locks (clearly visible from behind!)
    const hairTop = new THREE.Mesh(new THREE.SphereGeometry(0.285, 16, 12), this.hairMat);
    hairTop.scale.set(1.02, 0.72, 1.05);
    hairTop.position.set(0, 0.41, 0.02);
    this.headGroup.add(hairTop);

    const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.265, 14, 12), this.hairMat);
    hairBack.scale.set(1.0, 0.92, 0.78);
    hairBack.position.set(0, 0.27, 0.12);
    this.headGroup.add(hairBack);

    // Shaggy nape locks at back of neck
    for (let i = -2; i <= 2; i++) {
      const lock = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.18, 5), this.hairMat);
      lock.position.set(i * 0.075, 0.1, 0.23);
      lock.rotation.x = Math.PI - 0.22;
      this.headGroup.add(lock);
    }
  }

  private buildArms(): void {
    this.buildSingleArm(-1, this.leftShoulder, this.leftElbow);
    this.buildSingleArm(1, this.rightShoulder, this.rightElbow);
  }

  private buildSingleArm(side: -1 | 1, shoulderPivot: THREE.Group, elbowPivot: THREE.Group): void {
    shoulderPivot.position.set(side * 0.92, 1.0, 0.0);
    this.chestPivot.add(shoulderPivot);

    // Huge 3-head sculpted deltoid cap (lateral + rear delt visible from behind!)
    const delt = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 12), this.skinMat);
    delt.scale.set(1.05, 1.08, 1.02);
    shoulderPivot.add(delt);

    const rearDelt = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 10), this.skinShadowMat);
    rearDelt.position.set(-side * 0.05, -0.04, 0.16);
    shoulderPivot.add(rearDelt);

    // Upper arm: bicep + triceps horseshoe bulge
    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.23, 0.42, 8, 14), this.skinMat);
    upperArm.position.set(side * 0.04, -0.34, 0);
    shoulderPivot.add(upperArm);

    const tricep = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), this.skinShadowMat);
    tricep.scale.set(0.92, 1.32, 0.95);
    tricep.position.set(side * 0.04, -0.32, 0.12);
    shoulderPivot.add(tricep);

    // Elbow pivot
    elbowPivot.position.set(side * 0.05, -0.66, 0);
    shoulderPivot.add(elbowPivot);

    // Vascular bulging forearm
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.19, 0.56, 14), this.skinMat);
    forearm.position.set(0, -0.28, -0.03);
    elbowPivot.add(forearm);

    const brachioradialis = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), this.skinShadowMat);
    brachioradialis.scale.set(1.0, 1.38, 0.95);
    brachioradialis.position.set(side * 0.05, -0.2, -0.02);
    elbowPivot.add(brachioradialis);

    // Sculpted giant clenched fist (palm + curled fingers + thumb)
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), this.skinMat);
    palm.scale.set(1.05, 1.0, 1.05);
    palm.position.set(0, -0.64, -0.05);
    elbowPivot.add(palm);

    const knuckles = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.2, 6, 10), this.skinShadowMat);
    knuckles.rotation.z = Math.PI / 2;
    knuckles.position.set(0, -0.76, -0.08);
    elbowPivot.add(knuckles);

    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.12, 6, 8), this.skinMat);
    thumb.position.set(-side * 0.17, -0.64, -0.14);
    thumb.rotation.x = 0.6;
    elbowPivot.add(thumb);
  }

  private buildLegs(): void {
    this.buildSingleLeg(-1, this.leftHip, this.leftKnee);
    this.buildSingleLeg(1, this.rightHip, this.rightKnee);
  }

  private buildSingleLeg(side: -1 | 1, hipPivot: THREE.Group, kneePivot: THREE.Group): void {
    hipPivot.position.set(side * 0.35, 1.04, 0);
    this.bodyPivot.add(hipPivot);

    // Ragged torn shorts leg sleeve
    const shortLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.36, 14), this.shortsMat);
    shortLeg.position.set(0, -0.16, 0);
    hipPivot.add(shortLeg);

    // Muscular thigh (quad + hamstring visible behind)
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 0.24, 8, 14), this.skinMat);
    thigh.position.set(0, -0.38, 0);
    hipPivot.add(thigh);

    const hamstring = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), this.skinShadowMat);
    hamstring.scale.set(0.95, 1.28, 0.92);
    hamstring.position.set(0, -0.36, 0.08);
    hipPivot.add(hamstring);

    // Knee pivot
    kneePivot.position.set(0, -0.54, 0);
    hipPivot.add(kneePivot);

    // Shin + 2-headed sculpted gastrocnemius calf (highly visible when running!)
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.16, 0.44, 14), this.skinShadowMat);
    shin.position.set(0, -0.22, 0);
    kneePivot.add(shin);

    for (const calfSide of [-1, 1]) {
      const calfHead = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 10), this.skinMat);
      calfHead.scale.set(0.88, 1.35, 0.95);
      calfHead.position.set(calfSide * 0.06, -0.17, 0.11);
      kneePivot.add(calfHead);
    }

    // Wide bare Hulk foot facing -Z, heel facing +Z
    const heel = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), this.skinShadowMat);
    heel.scale.set(1.0, 0.62, 1.15);
    heel.position.set(0, -0.45, 0.05);
    kneePivot.add(heel);

    const forefoot = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.14, 0.34), this.skinMat);
    forefoot.position.set(0, -0.45, -0.14);
    kneePivot.add(forefoot);

    // 4 sculpted toes facing -Z
    for (let t = 0; t < 4; t++) {
      const toe = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), this.skinMat);
      toe.scale.set(0.9, 0.8, 1.3);
      toe.position.set(-0.11 + t * 0.074, -0.47, -0.32);
      kneePivot.add(toe);

      const nail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.02, 0.03), this.nailMat);
      nail.position.set(-0.11 + t * 0.074, -0.44, -0.35);
      kneePivot.add(nail);
    }
  }

  public updateAnimation(input: HulkAnimInput): void {
    const { mode, time, runCycle, lateralVelocity, heightY, gammaSurge, energyBoost, onFootstep } = input;

    // Gamma surge & milestone energy boost emissive aura
    if (gammaSurge) {
      this.skinMat.emissiveIntensity = 0.52 + Math.sin(time * 14) * 0.14;
      this.skinShadowMat.emissiveIntensity = 0.42;
      this.eyeMat.emissiveIntensity = 1.7;
      this.gammaLight.intensity = 6.5;
    } else if (energyBoost) {
      this.skinMat.emissiveIntensity = 0.34 + Math.sin(time * 10) * 0.08;
      this.skinShadowMat.emissiveIntensity = 0.24;
      this.eyeMat.emissiveIntensity = 1.3;
      this.gammaLight.intensity = 3.8;
    } else {
      this.skinMat.emissiveIntensity = 0.08;
      this.skinShadowMat.emissiveIntensity = 0.06;
      this.eyeMat.emissiveIntensity = 0.8;
      this.gammaLight.intensity = 0;
    }

    // Update expanding boost shockwave ring
    if (this.boostRingTimer > 0) {
      this.boostRingTimer = Math.max(0, this.boostRingTimer - 0.016);
      const progress = 1 - this.boostRingTimer / 0.65;
      const scale = 1 + progress * 3.8;
      this.boostRing.scale.set(scale, scale, 1);
      (this.boostRing.material as THREE.MeshBasicMaterial).opacity = (1 - progress) * 0.78;
    } else {
      (this.boostRing.material as THREE.MeshBasicMaterial).opacity = 0;
    }

    // Contact shadow tracks Hulk ground height
    const shadowScale = Math.max(0.45, 1 - heightY * 0.14);
    this.contactShadow.scale.set(shadowScale, 1, shadowScale);
    (this.contactShadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0.18, 0.62 - heightY * 0.09);

    // Lateral slide lean & yaw in world space (left = -X, right = +X)
    const slideTilt = THREE.MathUtils.clamp(-lateralVelocity * 0.032, -0.42, 0.42);
    const slideYaw = THREE.MathUtils.clamp(-lateralVelocity * 0.022, -0.28, 0.28);

    this.bodyPivot.position.y = heightY;
    this.bodyPivot.rotation.set(0, slideYaw, slideTilt);

    if (mode === 'idle') {
      const breath = Math.sin(time * 2.4);
      this.chestPivot.rotation.set(-0.08 - breath * 0.025, 0, 0);
      this.headGroup.rotation.set(0.06, Math.sin(time * 0.9) * 0.08, 0);

      this.leftShoulder.rotation.set(-0.1, 0, -0.2 - breath * 0.03);
      this.leftElbow.rotation.set(0.55, 0, 0);
      this.rightShoulder.rotation.set(-0.1, 0, 0.2 + breath * 0.03);
      this.rightElbow.rotation.set(0.55, 0, 0);

      this.leftHip.rotation.set(0.04, 0, -0.05);
      this.leftKnee.rotation.set(-0.08, 0, 0);
      this.rightHip.rotation.set(-0.04, 0, 0.05);
      this.rightKnee.rotation.set(-0.08, 0, 0);
      return;
    }

    if (mode === 'crash') {
      this.bodyPivot.rotation.set(0.35, 0.25, 0.18);
      this.chestPivot.rotation.set(0.2, 0, 0);
      this.leftShoulder.rotation.set(1.1, 0, -0.4);
      this.rightShoulder.rotation.set(0.9, 0, 0.4);
      this.leftHip.rotation.set(-0.4, 0, -0.1);
      this.rightHip.rotation.set(0.3, 0, 0.1);
      return;
    }

    if (mode === 'stumble') {
      const wobble = Math.sin(time * 28);
      this.bodyPivot.position.y = heightY + Math.abs(wobble) * 0.1;
      this.bodyPivot.rotation.set(0.18, wobble * 0.16, wobble * 0.22);
      this.chestPivot.rotation.set(0.15, wobble * 0.18, 0);
      this.headGroup.rotation.set(-0.2, wobble * 0.15, 0);
      this.leftShoulder.rotation.set(0.8, 0, -0.5);
      this.leftElbow.rotation.set(0.7, 0, 0);
      this.rightShoulder.rotation.set(-0.6, 0, 0.5);
      this.rightElbow.rotation.set(0.7, 0, 0);
      this.leftHip.rotation.set(-0.35, 0, -0.08);
      this.leftKnee.rotation.set(-0.55, 0, 0);
      this.rightHip.rotation.set(0.45, 0, 0.08);
      this.rightKnee.rotation.set(-0.35, 0, 0);
      return;
    }

    if (mode === 'duck') {
      // Low power slide forward (-Z) under overhead beams
      this.bodyPivot.position.y = heightY - 0.48;
      this.bodyPivot.rotation.set(-0.55, slideYaw, slideTilt * 1.2);
      this.chestPivot.rotation.set(-0.42, 0, 0);
      this.headGroup.rotation.set(0.65, 0, 0);

      this.leftShoulder.rotation.set(-0.6, 0, -0.4);
      this.leftElbow.rotation.set(0.7, 0, 0);
      this.rightShoulder.rotation.set(-0.6, 0, 0.4);
      this.rightElbow.rotation.set(0.7, 0, 0);

      this.leftHip.rotation.set(1.15, 0, -0.1);
      this.leftKnee.rotation.set(-1.45, 0, 0);
      this.rightHip.rotation.set(0.95, 0, 0.1);
      this.rightKnee.rotation.set(-1.25, 0, 0);
      return;
    }

    if (mode === 'jump') {
      // Explosive airborne leap forward (-Z)
      this.chestPivot.rotation.set(-0.24, 0, 0);
      this.headGroup.rotation.set(0.14, 0, 0);

      this.leftShoulder.rotation.set(2.2, 0, -0.35);
      this.leftElbow.rotation.set(0.6, 0, 0);
      this.rightShoulder.rotation.set(2.0, 0, 0.35);
      this.rightElbow.rotation.set(0.7, 0, 0);

      this.leftHip.rotation.set(0.9, 0, -0.08);
      this.leftKnee.rotation.set(-1.25, 0, 0);
      this.rightHip.rotation.set(0.35, 0, 0.08);
      this.rightKnee.rotation.set(-0.8, 0, 0);
      return;
    }

    // Running stride forward toward -Z!
    const swing = Math.sin(runCycle);
    const strideSign = swing >= 0 ? 1 : -1;
    if (strideSign !== this.prevStrideSign) {
      this.prevStrideSign = strideSign;
      if (onFootstep) onFootstep();
    }

    const bob = Math.abs(Math.cos(runCycle)) * 0.14;
    this.bodyPivot.position.y = heightY + bob;

    // Aggressive forward sprint lean (-X rotation leans top toward -Z!)
    this.chestPivot.rotation.set(-0.3, swing * 0.14, 0);
    this.headGroup.rotation.set(0.22, -swing * 0.08, 0);

    // Arms & legs pump forward (+X rotation) and back (-X rotation)
    this.leftShoulder.rotation.set(-swing * 1.05, 0, -0.18);
    this.leftElbow.rotation.set(1.05 + Math.max(0, -swing) * 0.35, 0, 0);

    this.rightShoulder.rotation.set(swing * 1.05, 0, 0.18);
    this.rightElbow.rotation.set(1.05 + Math.max(0, swing) * 0.35, 0, 0);

    this.leftHip.rotation.set(swing * 0.92, 0, -0.04);
    this.leftKnee.rotation.set(-Math.max(0.1, -swing * 1.15), 0, 0);

    this.rightHip.rotation.set(-swing * 0.92, 0, 0.04);
    this.rightKnee.rotation.set(-Math.max(0.1, swing * 1.15), 0, 0);
  }

  public dispose(): void {
    this.root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).geometry.dispose();
      }
    });
    this.skinMat.dispose();
    this.skinShadowMat.dispose();
    this.shortsMat.dispose();
    this.hairMat.dispose();
    this.eyeMat.dispose();
    this.nailMat.dispose();
    (this.contactShadow.material as THREE.Material).dispose();
    (this.boostRing.material as THREE.Material).dispose();
  }
}
