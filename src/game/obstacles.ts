import * as THREE from 'three';
import { ProceduralTextureSet } from './textures';
import { LaneIndex } from './types';

export type ObstacleKind =
  | 'concrete_barrier'
  | 'taxi_cab'
  | 'armored_truck'
  | 'overhead_gantry'
  | 'destructible_crate';

export interface ActiveObstacle {
  id: number;
  kind: ObstacleKind;
  lane: LaneIndex;
  mesh: THREE.Group;
  halfWidth: number;
  minY: number;
  maxY: number;
  halfDepth: number;
  smashable: boolean;
  smashed: boolean;
}

export interface ActiveCollectible {
  id: number;
  lane: LaneIndex;
  mesh: THREE.Group;
  ringA: THREE.Mesh;
  ringB: THREE.Mesh;
  core: THREE.Mesh;
  baseY: number;
  collected: boolean;
}

export interface DebrisParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  life: number;
  maxLife: number;
}

export class ObstacleFactory {
  private readonly concreteMat: THREE.MeshStandardMaterial;
  private readonly hazardMat: THREE.MeshStandardMaterial;
  private readonly taxiYellowMat: THREE.MeshStandardMaterial;
  private readonly darkMetalMat: THREE.MeshStandardMaterial;
  private readonly glassMat: THREE.MeshStandardMaterial;
  private readonly tireMat: THREE.MeshStandardMaterial;
  private readonly armyMat: THREE.MeshStandardMaterial;
  private readonly warningRedMat: THREE.MeshStandardMaterial;
  private readonly crateMat: THREE.MeshStandardMaterial;
  private readonly gammaCoreMat: THREE.MeshStandardMaterial;
  private readonly gammaRingMat: THREE.MeshStandardMaterial;
  private readonly purpleLaserMat: THREE.MeshStandardMaterial;
  private readonly barrierRedMat: THREE.MeshStandardMaterial;

  private nextId = 1;

  constructor(textures: ProceduralTextureSet) {
    this.concreteMat = new THREE.MeshStandardMaterial({
      color: 0x7b8287,
      roughness: 0.9,
      metalness: 0.05,
    });
    this.hazardMat = new THREE.MeshStandardMaterial({
      map: textures.hazardStripe,
      roughness: 0.55,
      metalness: 0.15,
    });
    this.taxiYellowMat = new THREE.MeshStandardMaterial({
      color: 0xf5b301,
      roughness: 0.28,
      metalness: 0.35,
    });
    this.darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x24292e,
      roughness: 0.45,
      metalness: 0.78,
    });
    this.glassMat = new THREE.MeshStandardMaterial({
      color: 0x7ab8d9,
      roughness: 0.12,
      metalness: 0.7,
    });
    this.tireMat = new THREE.MeshStandardMaterial({
      color: 0x16181a,
      roughness: 0.92,
      metalness: 0.05,
    });
    this.armyMat = new THREE.MeshStandardMaterial({
      color: 0x4b5a3c,
      roughness: 0.72,
      metalness: 0.22,
    });
    this.warningRedMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: new THREE.Color(0xdc2626),
      emissiveIntensity: 1.4,
      roughness: 0.3,
    });
    this.crateMat = new THREE.MeshStandardMaterial({
      color: 0x9a6b3b,
      roughness: 0.85,
      metalness: 0.05,
    });
    this.gammaCoreMat = new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: new THREE.Color(0x22c55e),
      emissiveIntensity: 1.6,
      roughness: 0.15,
      metalness: 0.2,
    });
    this.gammaRingMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.25,
      metalness: 0.85,
    });
    this.purpleLaserMat = new THREE.MeshStandardMaterial({
      color: 0xc084fc,
      emissive: new THREE.Color(0x9333ea),
      emissiveIntensity: 1.9,
      roughness: 0.2,
    });
    this.barrierRedMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.48,
      metalness: 0.2,
    });
  }

  public createObstacle(kind: ObstacleKind, lane: LaneIndex, laneWidth: number, zPos: number): ActiveObstacle {
    const group = new THREE.Group();
    group.position.set(lane * laneWidth, 0, zPos);

    let halfWidth = 0.95;
    let minY = 0;
    let maxY = 1.1;
    let halfDepth = 0.6;
    let smashable = false;

    if (kind === 'concrete_barrier') {
      // Jumpable Jersey concrete barrier with hazard stripe + rebar
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.45, 0.75), this.concreteMat);
      base.position.y = 0.225;
      group.add(base);

      const upper = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.55, 0.44), this.concreteMat);
      upper.position.y = 0.72;
      group.add(upper);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.07, 0.2, 0.46), this.hazardMat);
      stripe.position.y = 0.88;
      group.add(stripe);

      const redTrim = new THREE.Mesh(new THREE.BoxGeometry(2.09, 0.14, 0.48), this.barrierRedMat);
      redTrim.position.y = 0.56;
      group.add(redTrim);

      // Steel bollards on ends
      for (const s of [-0.88, 0.88]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.26, 8), this.darkMetalMat);
        post.position.set(s, 1.1, 0);
        group.add(post);
      }

      halfWidth = 0.98;
      minY = 0;
      maxY = 1.1;
      halfDepth = 0.42;
      smashable = true;
    } else if (kind === 'taxi_cab') {
      // Composite Yellow Taxi Cab (jumpable with full jump, or slide left/right)
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.65, 3.6), this.taxiYellowMat);
      chassis.position.y = 0.55;
      group.add(chassis);

      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.58, 1.85), this.taxiYellowMat);
      cabin.position.set(0, 1.12, 0.1);
      group.add(cabin);

      const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.42, 1.92), this.glassMat);
      windshield.position.set(0, 1.12, 0.1);
      group.add(windshield);

      const roofSign = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.2, 0.34), this.hazardMat);
      roofSign.position.set(0, 1.5, 0.1);
      group.add(roofSign);

      for (const sx of [-0.96, 0.96]) {
        for (const sz of [-1.1, 1.1]) {
          const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.24, 12), this.tireMat);
          wheel.rotation.z = Math.PI / 2;
          wheel.position.set(sx, 0.32, sz);
          group.add(wheel);
        }
      }

      const bumperF = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.22, 0.22), this.darkMetalMat);
      bumperF.position.set(0, 0.34, 1.82);
      group.add(bumperF);

      halfWidth = 0.96;
      minY = 0;
      maxY = 1.48;
      halfDepth = 1.75;
      smashable = false;
    } else if (kind === 'armored_truck') {
      // Tall military armored blockade (must slide left/right, or smash in Gamma Surge!)
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.12, 1.55, 4.1), this.armyMat);
      hull.position.y = 1.12;
      group.add(hull);

      const cab = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.72, 1.35), this.armyMat);
      cab.position.set(0, 2.22, 0.4);
      group.add(cab);

      const visor = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.22, 0.14), this.glassMat);
      visor.position.set(0, 2.24, 1.06);
      group.add(visor);

      const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 0.36, 10), this.darkMetalMat);
      turret.position.set(0, 2.74, 0.2);
      group.add(turret);

      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), this.warningRedMat);
      beacon.position.set(0, 2.98, 0.2);
      group.add(beacon);

      const ram = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.4, 0.26), this.hazardMat);
      ram.position.set(0, 0.55, 2.1);
      group.add(ram);

      for (const sx of [-1.05, 1.05]) {
        for (const sz of [-1.35, 0, 1.35]) {
          const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.3, 12), this.tireMat);
          wheel.rotation.z = Math.PI / 2;
          wheel.position.set(sx, 0.44, sz);
          group.add(wheel);
        }
      }

      halfWidth = 1.04;
      minY = 0;
      maxY = 2.85;
      halfDepth = 1.98;
      smashable = false;
    } else if (kind === 'overhead_gantry') {
      // High barricade beam: duck-slide under (minY = 1.42) or slide left/right!
      for (const sx of [-1.06, 1.06]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.8, 0.28), this.darkMetalMat);
        pillar.position.set(sx, 1.4, 0);
        group.add(pillar);
      }

      const beam = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.72, 0.52), this.darkMetalMat);
      beam.position.set(0, 2.22, 0);
      group.add(beam);

      // Glowing purple laser grid bars (visual cue: SLIDE UNDER!)
      for (let ly = 0; ly < 2; ly++) {
        const laser = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.1, 8), this.purpleLaserMat);
        laser.rotation.z = Math.PI / 2;
        laser.position.set(0, 1.54 + ly * 0.22, 0);
        group.add(laser);
      }

      const sign = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.22, 0.58), this.hazardMat);
      sign.position.set(0, 2.65, 0);
      group.add(sign);

      for (const sx of [-0.65, 0.65]) {
        const light = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), this.purpleLaserMat);
        light.position.set(sx, 1.82, 0.28);
        group.add(light);
      }

      halfWidth = 0.98;
      minY = 1.45;
      maxY = 2.85;
      halfDepth = 0.34;
      smashable = false;
    } else {
      // destructible_crate: reinforced supply crate (jumpable OR smashable with slam/surge)
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.56, 1.25, 1.56), this.crateMat);
      box.position.y = 0.625;
      group.add(box);

      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.18, 1.62), this.darkMetalMat);
      frame.position.y = 1.18;
      group.add(frame);

      const band = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.22, 1.6), this.hazardMat);
      band.position.y = 0.62;
      group.add(band);

      halfWidth = 0.82;
      minY = 0;
      maxY = 1.26;
      halfDepth = 0.8;
      smashable = true;
    }

    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });

    return {
      id: this.nextId++,
      kind,
      lane,
      mesh: group,
      halfWidth,
      minY,
      maxY,
      halfDepth,
      smashable,
      smashed: false,
    };
  }

  public createGammaCore(lane: LaneIndex, laneWidth: number, zPos: number, baseY = 1.15): ActiveCollectible {
    const group = new THREE.Group();
    group.position.set(lane * laneWidth, baseY, zPos);

    // Glowing hexagonal Gamma Capsule
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.54, 6), this.gammaCoreMat);
    group.add(core);

    const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.1, 6), this.gammaRingMat);
    capTop.position.y = 0.29;
    core.add(capTop);

    const capBot = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.1, 6), this.gammaRingMat);
    capBot.position.y = -0.29;
    core.add(capBot);

    const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.04, 8, 18), this.gammaRingMat);
    group.add(ringA);

    const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.032, 8, 18), this.gammaCoreMat);
    ringB.rotation.x = Math.PI / 2;
    group.add(ringB);

    return {
      id: this.nextId++,
      lane,
      mesh: group,
      ringA,
      ringB,
      core,
      baseY,
      collected: false,
    };
  }

  public dispose(): void {
    this.concreteMat.dispose();
    this.hazardMat.dispose();
    this.taxiYellowMat.dispose();
    this.darkMetalMat.dispose();
    this.glassMat.dispose();
    this.tireMat.dispose();
    this.armyMat.dispose();
    this.warningRedMat.dispose();
    this.crateMat.dispose();
    this.gammaCoreMat.dispose();
    this.gammaRingMat.dispose();
    this.purpleLaserMat.dispose();
    this.barrierRedMat.dispose();
  }
}

export class DebrisSystem {
  private readonly group = new THREE.Group();
  private readonly particles: DebrisParticle[] = [];
  private readonly boxGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
  private readonly matCache: Record<string, THREE.MeshStandardMaterial> = {};

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    this.matCache.green = new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: new THREE.Color(0x16a34a),
      emissiveIntensity: 0.7,
      roughness: 0.35,
    });
    this.matCache.dust = new THREE.MeshStandardMaterial({
      color: 0x9ca3af,
      roughness: 0.9,
    });
    this.matCache.debris = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.65,
      metalness: 0.2,
    });
  }

  public burst(x: number, y: number, z: number, kind: 'green' | 'dust' | 'debris', count = 12): void {
    const mat = this.matCache[kind];
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.boxGeo, mat);
      mesh.position.set(x + (Math.random() - 0.5) * 0.6, y + Math.random() * 0.4, z + (Math.random() - 0.5) * 0.4);
      const scale = kind === 'dust' ? 0.6 + Math.random() * 0.6 : 0.7 + Math.random() * 1.1;
      mesh.scale.setScalar(scale);
      this.group.add(mesh);

      this.particles.push({
        mesh,
        vx: (Math.random() - 0.5) * 9,
        vy: 3.5 + Math.random() * 7.5,
        vz: (Math.random() - 0.5) * 7,
        rx: (Math.random() - 0.5) * 12,
        ry: (Math.random() - 0.5) * 12,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.35,
      });
    }
  }

  public update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.group.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 22 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.08, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += p.rx * dt;
      p.mesh.rotation.y += p.ry * dt;
      const fade = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(Math.max(0.05, fade));
    }
  }

  public clear(): void {
    for (const p of this.particles) {
      this.group.remove(p.mesh);
    }
    this.particles.length = 0;
  }

  public dispose(): void {
    this.clear();
    this.boxGeo.dispose();
    Object.values(this.matCache).forEach((m) => m.dispose());
  }
}
