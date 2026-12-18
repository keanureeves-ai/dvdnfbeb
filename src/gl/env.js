import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const WHITE = new THREE.Color('#ffffff');
const tmp = new THREE.Color();

// What the glass frames, the emblem and the stage reflect: a small studio
// room whose light panels take the colours of the film in focus. The room is
// re-baked (one PMREM pass) only when the view settles on a different film.
export class FilmEnvironment {
  constructor(renderer) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.room = new RoomEnvironment();
    this.panels = [];
    this.room.traverse((o) => {
      if (!o.isMesh) return;
      if (o.material.isMeshBasicMaterial) {
        // RoomEnvironment's panels are emissive boxes; remember how bright each is
        this.panels.push({ mat: o.material, power: o.material.color.r, pos: o.position.clone() });
      } else if (o.material.side === THREE.BackSide) this.walls = o.material;
    });
    // Panels by what they light: +z sits behind the viewer, so it is what a
    // card facing the camera mirrors most; +y is the soft ceiling light.
    const byPos = (f) => this.panels.find((p) => f(p.pos));
    this.roles = [
      [byPos((p) => p.z > 14), 0],
      [byPos((p) => p.x < -16 && p.z > 0), 1],
      [byPos((p) => p.x < -16 && p.z < 0), 2],
      [byPos((p) => p.x > 14), 1],
      [byPos((p) => p.z < -12), 2],
      [byPos((p) => p.y > 19), -1],
    ].filter(([p]) => p);
    this.materials = new Set();
    this.rt = null;
    this.key = null;
    this.texture = this.bake(['#ffffff'], 'neutral');
  }

  // Materials that should follow the film's reflections.
  track(root) {
    root.traverse((o) => {
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of mats) if ('envMap' in m && m.envMap === this.texture) this.materials.add(m);
    });
  }

  bake(palette, key) {
    if (key === this.key) return this.texture;
    for (const [panel, slot] of this.roles) {
      if (slot < 0) { panel.mat.color.setScalar(panel.power); continue; }
      tmp.set(palette[slot % palette.length] || palette[0]).lerp(WHITE, 0.3);
      // Keep each panel's brightness whatever the hue, so dark palettes still shine.
      const lum = 0.2126 * tmp.r + 0.7152 * tmp.g + 0.0722 * tmp.b;
      panel.mat.color.copy(tmp).multiplyScalar(panel.power / Math.max(lum, 0.08));
    }
    if (this.walls) this.walls.color.set(palette[0]).lerp(WHITE, 0.72);
    const rt = this.pmrem.fromScene(this.room, 0.04);
    const old = this.rt;
    this.rt = rt;
    this.texture = rt.texture;
    for (const m of this.materials) m.envMap = rt.texture;
    if (old) old.dispose();
    this.key = key;
    return this.texture;
  }
}
