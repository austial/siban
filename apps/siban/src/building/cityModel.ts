import * as THREE from 'three';
import { textures as T, type CityModelContext } from '@austial/city3d';
import { MASSES, SITE, GROUND_H, PODIUM_H, ROOF_Y, REFUGE_FLOORS, floorBase } from '../data/layout';

/**
 * Siban on the GIFT City map: a low-detail model (glazed retail base, club level with lawn and
 * pool, facade towers, copper crown, refuge bands, roof gardens and the wordmark). The city map
 * places it on the plot.
 */
export function createSibanCityModel({ renderer, track, night }: CityModelContext) {
  const siban = new THREE.Group();
  const sibanPick: THREE.Object3D[] = [];
  {
    const L2 = GROUND_H + PODIUM_H;
    const CROWN = floorBase(34);
    const PARAPET = ROOF_Y + 2.6;
    const CX = SITE.center.x, CZ = SITE.center.y; // plan point at the plot centre
    const f = T.facadeTextures();
    const facadeMat = track(new THREE.MeshStandardMaterial({ map: f.map, roughnessMap: f.roughnessMap, roughness: 0.85, emissive: 0xffffff, emissiveMap: f.emissiveMap, emissiveIntensity: 0.05 }));
    night(facadeMat, 0.05, 1.1);
    const cr = T.crownTextures();
    const crownMat = track(new THREE.MeshStandardMaterial({ map: cr.map, roughness: 0.6, emissive: 0xffffff, emissiveMap: cr.emissiveMap, emissiveIntensity: 0.05 }));
    night(crownMat, 0.05, 1);
    const cream = track(new THREE.MeshStandardMaterial({ color: 0xd9ccb0, roughness: 0.8 }));
    const terracotta = track(new THREE.MeshStandardMaterial({ color: 0x9c4a2b, roughness: 0.7 }));
    const charcoal = track(new THREE.MeshStandardMaterial({ color: 0x2b2f34, roughness: 0.6 }));
    const glassBand = track(new THREE.MeshStandardMaterial({ color: 0x3b4a57, roughness: 0.2, metalness: 0.4, emissive: 0xffc98a, emissiveIntensity: 0.05 }));
    night(glassBand, 0.05, 1.2);

    const uvBox = (w: number, h: number, d: number, tw: number, th: number) => {
      const g = new THREE.BoxGeometry(w, h, d);
      const uv = g.attributes.uv as THREE.BufferAttribute;
      const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
      for (let fi = 0; fi < 6; fi++) for (let k = 0; k < 4; k++) {
        const idx = fi * 4 + k;
        uv.setXY(idx, (uv.getX(idx) * dims[fi][0]) / tw, (uv.getY(idx) * dims[fi][1]) / th);
      }
      return track(g);
    };
    const box = (x: number[], z: number[], y0: number, y1: number, mat: THREE.Material | THREE.Material[], geo?: THREE.BufferGeometry) => {
      const w = x[1] - x[0], d = z[1] - z[0], h = y1 - y0;
      const m = new THREE.Mesh(geo || track(new THREE.BoxGeometry(w, h, d)), mat);
      m.position.set((x[0] + x[1]) / 2 - CX, (y0 + y1) / 2, (z[0] + z[1]) / 2 - CZ);
      m.castShadow = true; m.receiveShadow = true;
      siban.add(m); sibanPick.push(m);
      return m;
    };
    // podium: glazed retail ground floor + club level
    box([1.3, 52.8], [1.8, 142.3], 0, GROUND_H, glassBand);
    box([1.3, 52.8], [1.8, 142.3], GROUND_H, L2, cream);
    // podium deck: lawn + pool
    const lawn = track(new THREE.MeshStandardMaterial({ color: 0x6fa046, roughness: 1 }));
    const pool = track(new THREE.MeshStandardMaterial({ color: 0x3fb7c9, roughness: 0.1, emissive: 0x0c4f63, emissiveIntensity: 0.3 }));
    box([3, 33], [22, 61], L2, L2 + 0.15, lawn);
    box([8, 30], [86, 95], L2, L2 + 0.2, pool);
    box([3, 33], [100, 123], L2, L2 + 0.15, lawn);
    for (const ms of MASSES) {
      const w = ms.x[1] - ms.x[0], d = ms.y[1] - ms.y[0];
      box(ms.x, ms.y, L2, CROWN, [facadeMat, facadeMat, charcoal, charcoal, facadeMat, facadeMat], uvBox(w, CROWN - L2, d, T.FACADE_TILE.w, T.FACADE_TILE.h));
      box(ms.x, ms.y, CROWN, ROOF_Y, [crownMat, crownMat, charcoal, charcoal, crownMat, crownMat], uvBox(w, ROOF_Y - CROWN, d, 6, 6.3));
      box([ms.x[0] - 0.6, ms.x[1] + 0.6], [ms.y[0] - 0.6, ms.y[1] + 0.6], ROOF_Y, PARAPET, terracotta).scale.set(1, 1, 1);
      for (const rf of REFUGE_FLOORS) {
        const y = floorBase(rf);
        box([ms.x[0] - 0.35, ms.x[1] + 0.35], [ms.y[0] - 0.35, ms.y[1] + 0.35], y - 0.1, y + 0.7, cream);
      }
      box([ms.x[0] - 0.4, ms.x[1] + 0.4], [ms.y[0] - 0.4, ms.y[1] + 0.4], CROWN - 0.3, CROWN + 0.4, cream);
    }
    // rooftop gardens so the roof reads from the air
    for (const ms of MASSES) {
      const cx = (ms.x[0] + ms.x[1]) / 2, cz = (ms.y[0] + ms.y[1]) / 2;
      box([cx - 6, cx + 6], [cz - 4, cz + 4], PARAPET - 2.4, PARAPET - 2.2, lawn);
    }
    // the real Siban wordmark on the crown
    const logo = new THREE.TextureLoader().load('/img/logo-sign-white.png');
    logo.colorSpace = THREE.SRGBColorSpace;
    logo.anisotropy = renderer.capabilities.getMaxAnisotropy();
    track(logo);
    const logoMat = track(new THREE.MeshStandardMaterial({ map: logo, transparent: true, alphaTest: 0.25, emissive: 0xffffff, emissiveMap: logo, emissiveIntensity: 0.25, side: THREE.DoubleSide }));
    night(logoMat, 0.25, 1.8);
    const SW = 15, SH = SW * (502 / 1780);
    const sign = (px: number, pz: number, ry: number) => {
      const p = new THREE.Mesh(track(new THREE.PlaneGeometry(SW, SH)), logoMat);
      p.position.set(px - CX, ROOF_Y - 1.2, pz - CZ); p.rotation.y = ry; siban.add(p);
    };
    sign(27, 143.2, 0);
    sign(27, 0.9, Math.PI);
    sign(53.4, 72, Math.PI / 2);
    sign(0.2, 72, -Math.PI / 2);

  }
  return { group: siban, pickables: sibanPick };
}
