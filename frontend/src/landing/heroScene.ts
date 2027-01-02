import {
  Color,
  type Group,
  type Material,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  NeutralToneMapping,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

import { type ObjectName, OBJECTS } from "./objects";

const BLUE = "#3a36ff";
const DISTANCE = 20;
const FOV = 30;

/** Where each object floats, as a fraction of the screen from the middle, its size and its tilt. */
export type Place = { x: number; y: number; z: number; size: number; tilt: [number, number, number] };
type Places = Partial<Record<ObjectName, Place>>;
const WIDE: Places = {
  tap: { x: 0.06, y: 0.36, z: 1, size: 0.92, tilt: [0.15, 0.5, 0.12] },
  bucket: { x: -0.53, y: 0, z: 2, size: 0.84, tilt: [0.3, 0.4, -0.35] },
  bulb: { x: 0.74, y: 0.5, z: 0, size: 0.84, tilt: [0.2, 0, -0.45] },
  plant: { x: 0.5, y: -0.12, z: 2.4, size: 0.86, tilt: [0.25, 0.2, 0.2] },
  cone: { x: -0.95, y: 0.2, z: -1, size: 0.82, tilt: [0.2, 0.5, 0.4] },
  plunger: { x: 0.91, y: -0.3, z: 0, size: 0.86, tilt: [0.1, 0, -0.6] },
  roller: { x: -0.16, y: -0.34, z: 0.5, size: 0.9, tilt: [0.15, -0.5, 0.5] },
};
const TALL: Places = {
  tap: { x: 0.52, y: 0.6, z: 0, size: 0.72, tilt: [0.15, 0.5, 0.12] },
  bucket: { x: -0.5, y: 0.28, z: 1, size: 0.72, tilt: [0.3, 0.4, -0.35] },
  bulb: { x: 0.72, y: 0.24, z: 0, size: 0.62, tilt: [0.2, 0, -0.45] },
  plant: { x: 0.42, y: -0.1, z: 1, size: 0.72, tilt: [0.25, 0.2, 0.2] },
  cone: { x: -0.66, y: 0.74, z: -1, size: 0.56, tilt: [0.2, 0.5, 0.4] },
  plunger: { x: 0.8, y: -0.34, z: 0, size: 0.56, tilt: [0.1, 0, -0.6] },
  roller: { x: -0.5, y: -0.22, z: 0, size: 0.6, tilt: [0.15, -0.5, 0.5] },
};

type Item = { name: ObjectName; group: Group; meshes: { mesh: Mesh; real: Material }[]; proven: boolean; pop: number; x: number; y: number };
export type Target = { name: ObjectName; x: number; y: number; proven: boolean };

/**
 * The floating objects behind the headline. They are plain blue, as if they weren't real,
 * until someone photographs them. Through the phone's screen they already look real.
 */
export class HeroScene {
  private canvas: HTMLCanvasElement;
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(FOV, 1, 0.1, 100);
  private ghost = new MeshStandardMaterial({ color: BLUE, roughness: 0.55, metalness: 0.1 });
  private items: Item[];
  private width = 1;
  private height = 1;
  private paper = new Color("#e9ebff");
  private places?: Places;

  /** Throws if this browser can't do WebGL. Without `places` it uses the home page's own layout. */
  constructor(canvas: HTMLCanvasElement, places?: Places) {
    this.places = places;
    this.canvas = canvas;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.toneMapping = NeutralToneMapping;
    const pmrem = new PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.camera.position.z = DISTANCE;

    this.items = (Object.keys(places ?? OBJECTS) as ObjectName[]).map((name) => {
      const group = OBJECTS[name]();
      const meshes: Item["meshes"] = [];
      group.traverse((o) => {
        if (o instanceof Mesh) meshes.push({ mesh: o, real: o.material as Material });
      });
      this.scene.add(group);
      return { name, group, meshes, proven: false, pop: 0, x: 0, y: 0 };
    });
  }

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  /** `mouse` is -1 to 1 from the middle, `scroll` is 0 to 1 as the hero leaves the screen. */
  update(time: number, delta: number, mouse: { x: number; y: number }, scroll: number) {
    const places = this.places ?? (this.width > this.height ? WIDE : TALL);
    const halfHeight = Math.tan(MathUtils.degToRad(FOV / 2)) * DISTANCE;
    const halfWidth = halfHeight * (this.width / this.height);
    const scale = Math.min(1, halfWidth / 7 + 0.25);
    const at = new Vector3();

    this.items.forEach((item, i) => {
      const place = places[item.name]!;
      const depth = (place.z + 3) / 5; // nearer things move more
      const drift = Math.sin(time * 0.7 + i * 1.9) * 0.14;
      item.pop = MathUtils.damp(item.pop, 0, 4, delta);
      const spin = item.pop * Math.PI * 2;
      item.group.position.set(
        place.x * halfWidth - mouse.x * depth * 0.5,
        place.y * halfHeight + mouse.y * depth * 0.35 + drift + scroll * (3 + depth * 7),
        place.z,
      );
      item.group.rotation.set(
        place.tilt[0] + mouse.y * 0.25 + Math.sin(time * 0.5 + i) * 0.1,
        place.tilt[1] + mouse.x * 0.45 + time * (item.proven ? 0.35 : 0.12) + spin + scroll * 2,
        place.tilt[2] + Math.cos(time * 0.4 + i * 2) * 0.08 + scroll * (i % 2 ? 1 : -1),
      );
      item.group.scale.setScalar(place.size * scale * (1 + Math.sin(item.pop * Math.PI) * 0.35));
      at.copy(item.group.position).project(this.camera);
      item.x = ((at.x + 1) / 2) * this.width;
      item.y = ((1 - at.y) / 2) * this.height;
    });
  }

  render() {
    this.show((item) => item.proven);
    this.renderer.setClearAlpha(0);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
  }

  /** Draws what the phone sees: the part of the scene behind it, in real colours. */
  renderPhone(screen: CanvasRenderingContext2D, x: number, y: number, width: number, height: number) {
    const ratio = this.renderer.getPixelRatio();
    this.show(() => true);
    this.camera.setViewOffset(this.width, this.height, x - width / 2, y - height / 2, width, height);
    this.renderer.setScissorTest(true);
    this.renderer.setScissor(0, 0, width, height);
    this.renderer.setViewport(0, 0, width, height);
    this.scene.background = this.paper;
    this.renderer.render(this.scene, this.camera);
    // The picture is only there until this frame ends, so it's copied to the phone right away.
    const w = width * ratio;
    const h = height * ratio;
    screen.drawImage(this.canvas, 0, this.canvas.height - h, w, h, 0, 0, screen.canvas.width, screen.canvas.height);

    this.scene.background = null;
    this.camera.clearViewOffset();
    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, this.width, this.height);
  }

  /** The object nearest to a point, if one is close enough. */
  nearest(x: number, y: number, reach = Infinity): Target | null {
    let best: Item | null = null;
    let bestDistance = reach;
    for (const item of this.items) {
      const distance = Math.hypot(item.x - x, item.y - y);
      if (distance < bestDistance) [best, bestDistance] = [item, distance];
    }
    return best && { name: best.name, x: best.x, y: best.y, proven: best.proven };
  }

  unproven(): Target | undefined {
    return this.items.find((i) => !i.proven && i.y > 90 && i.y < this.height * 0.85 && i.x > 60 && i.x < this.width - 60);
  }

  prove(name: ObjectName) {
    const item = this.items.find((i) => i.name === name)!;
    item.proven = true;
    item.pop = 1;
  }

  /** Makes the first `count` objects real and the rest plain again. */
  proveFirst(count: number) {
    this.items.forEach((item, i) => {
      if (i < count && !item.proven) this.prove(item.name);
      else if (i >= count) item.proven = false;
    });
  }

  get provenCount() {
    return this.items.filter((i) => i.proven).length;
  }

  get total() {
    return this.items.length;
  }

  private show(isReal: (item: Item) => boolean) {
    for (const item of this.items) {
      for (const { mesh, real } of item.meshes) mesh.material = isReal(item) ? real : this.ghost;
    }
  }

  dispose() {
    for (const { meshes } of this.items) {
      for (const { mesh, real } of meshes) {
        mesh.geometry.dispose();
        real.dispose();
      }
    }
    this.ghost.dispose();
    this.scene.environment?.dispose();
    this.renderer.dispose();
  }
}
