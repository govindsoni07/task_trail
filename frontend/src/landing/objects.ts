import {
  CatmullRomCurve3,
  CircleGeometry,
  CylinderGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshPhysicalMaterial,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type BufferGeometry,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

// Every object is built from simple shapes here, so the page downloads no 3D files. Each is about 3 units tall.

const ORANGE = "#ff5a1f";
const WHITE = "#f4f4fb";
const INK = "#15161f";
const STEEL = "#c9cede";

const paint = (color: string, options = {}) =>
  new MeshPhysicalMaterial({ color, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.25, ...options });
const metal = () => paint(STEEL, { metalness: 1, roughness: 0.16 });

function add(group: Group, geometry: BufferGeometry, material: MeshPhysicalMaterial, x = 0, y = 0, z = 0) {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

/** Spins a side profile of [radius, height] points around the middle. */
function lathe(points: [number, number][]) {
  const upwards = points[0][1] > points[points.length - 1][1] ? [...points].reverse() : points; // or it's inside out
  return new LatheGeometry(
    upwards.map(([r, y]) => new Vector2(r, y)),
    64,
  );
}

const tube = (points: [number, number, number][], radius: number) =>
  new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, "catmullrom", 0.35), 80, radius, 24);

function tap() {
  const g = new Group();
  const steel = metal();
  add(g, lathe([[0, -1.5], [0.72, -1.5], [0.72, -1.36], [0.4, -1.26], [0.34, -1.1], [0.34, -0.1], [0, -0.1]]), steel, -0.6);
  const bend = Array.from({ length: 13 }, (_, i): [number, number, number] => {
    const a = Math.PI - (i / 12) * Math.PI;
    return [0.21 + Math.cos(a) * 0.81, 0.55 + Math.sin(a) * 0.81, 0];
  });
  add(g, tube([[-0.6, -0.9, 0], [-0.6, -0.2, 0], ...bend, [1.02, 0.1, 0]], 0.25), steel);
  add(g, lathe([[0, 0], [0.33, 0], [0.33, 0.34], [0.25, 0.42], [0, 0.42]]), steel, 1.02, -0.06);
  add(g, new CylinderGeometry(0.14, 0.14, 0.7, 32), steel, -1.05, -0.5).rotation.z = Math.PI / 2;
  const handle = new Group();
  handle.position.set(-1.45, -0.5, 0);
  for (const angle of [0, Math.PI / 2]) add(handle, new RoundedBoxGeometry(0.24, 1.25, 0.26, 6, 0.12), paint(ORANGE)).rotation.x = angle;
  add(handle, new SphereGeometry(0.26, 32, 32), paint(ORANGE));
  g.add(handle);
  const drop = add(g, lathe([[0, 0.34], [0.05, 0.2], [0.14, 0.02], [0.15, -0.08], [0.1, -0.18], [0, -0.22]]), paint("#4bb8ff", { roughness: 0.05 }), 1.02, -0.62);
  drop.name = "drop";
  return g;
}

function bulb() {
  const g = new Group();
  const glass = paint("#ffd23e", { emissive: "#ffb300", emissiveIntensity: 0.55, roughness: 0.12 });
  const profile: [number, number][] = [];
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 0.78;
    profile.push([Math.sin(a) * 1.08, 0.45 + Math.cos(a) * 1.08]);
  }
  profile.push([0.5, -0.62], [0.46, -0.78]);
  add(g, lathe(profile), glass);
  const steel = metal();
  add(g, new CylinderGeometry(0.43, 0.4, 0.66, 48), steel, 0, -1.08);
  for (let i = 0; i < 4; i++) add(g, new TorusGeometry(0.43, 0.06, 16, 48), steel, 0, -0.84 - i * 0.16).rotation.x = Math.PI / 2 + 0.08;
  add(g, lathe([[0, -0.2], [0.14, -0.16], [0.36, 0], [0, 0]]), paint(INK), 0, -1.4);
  return g;
}

function bucket() {
  const g = new Group();
  add(g, lathe([[0, -1.1], [0.82, -1.1], [0.88, -1.04], [1.16, 0.95], [1.27, 0.97], [1.27, 1.1], [1.1, 1.1], [1.04, 0.95], [0.78, -0.98], [0, -0.98]]), paint(ORANGE));
  add(g, lathe([[1.02, -0.16], [1.045, -0.16], [1.085, 0.16], [1.06, 0.16]]), paint(WHITE));
  const water = add(g, new CircleGeometry(1.03, 64), paint("#4bb8ff", { roughness: 0.04 }), 0, 0.78);
  water.rotation.x = -Math.PI / 2;
  const handle = add(g, new TorusGeometry(1.2, 0.05, 16, 64, Math.PI), metal(), 0, 0.98);
  handle.rotation.x = 0.5;
  add(g, new CylinderGeometry(0.12, 0.12, 0.7, 24), paint(WHITE), 0, 2.03, 0.57).rotation.z = Math.PI / 2;
  return g;
}

function cone() {
  const g = new Group();
  add(g, new RoundedBoxGeometry(2.3, 0.2, 2.3, 6, 0.09), paint(INK), 0, -1.4);
  const r = (y: number) => 0.16 + ((1.5 - y) / 2.8) * 0.72;
  add(g, lathe([[0.1, 1.5], [r(1.5), 1.48], [r(-1.3), -1.3]]), paint(ORANGE));
  for (const [top, bottom] of [[0.95, 0.4], [-0.05, -0.65]]) {
    add(g, lathe([[r(top), top], [r(top) + 0.025, top], [r(bottom) + 0.025, bottom], [r(bottom), bottom]]), paint(WHITE));
  }
  return g;
}

function roller() {
  const g = new Group();
  add(g, new CylinderGeometry(0.46, 0.46, 2.2, 64), paint(WHITE, { roughness: 0.95, clearcoat: 0 }), 0, 1.05).rotation.z = Math.PI / 2;
  add(g, new CylinderGeometry(0.475, 0.475, 1.2, 64), paint(ORANGE, { roughness: 0.3 }), -0.5, 1.05).rotation.z = Math.PI / 2;
  for (const x of [-1.13, 1.13]) add(g, new CylinderGeometry(0.34, 0.34, 0.08, 48), paint(INK), x, 1.05).rotation.z = Math.PI / 2;
  add(g, tube([[1.15, 1.05, 0], [1.45, 1.05, 0], [1.5, 0.7, 0], [1.42, 0.3, 0], [0.3, 0.1, 0], [0, -0.1, 0], [0, -0.5, 0]], 0.065), metal());
  add(g, lathe([[0, -1.7], [0.2, -1.68], [0.26, -1.5], [0.2, -1], [0.24, -0.6], [0.16, -0.42], [0, -0.42]]), paint(INK));
  return g;
}

function plant() {
  const g = new Group();
  add(g, lathe([[0, -1.5], [0.6, -1.5], [0.66, -1.44], [0.86, -0.45], [0.98, -0.45], [0.98, -0.18], [0.84, -0.18], [0.8, -0.34], [0, -0.34]]), paint(ORANGE, { roughness: 0.75, clearcoat: 0 }));
  add(g, new CylinderGeometry(0.8, 0.8, 0.05, 48), paint("#3a2418", { roughness: 1, clearcoat: 0 }), 0, -0.32);
  const green = paint("#14a06f");
  const light = paint("#37d68f");
  for (let i = 0; i < 9; i++) {
    const inner = i >= 5;
    const leaf = new Group();
    leaf.rotation.set(0, i * 2.4, 0);
    const length = inner ? 1.05 : 0.92;
    const blade = add(leaf, new SphereGeometry(1, 32, 24), i % 2 ? light : green);
    blade.scale.set(0.34, length, 0.07);
    const lean = inner ? 0.28 : 0.85;
    blade.rotation.x = lean;
    blade.position.set(0, -0.3 + Math.cos(lean) * length, Math.sin(lean) * length);
    g.add(leaf);
  }
  return g;
}

function plunger() {
  const g = new Group();
  add(g, lathe([[0, -0.5], [0.18, -0.5], [0.3, -0.62], [0.86, -0.82], [1.02, -1.12], [0.96, -1.34], [1.06, -1.5], [0.94, -1.5], [0.84, -1.3], [0, -0.9]]), paint(ORANGE, { roughness: 0.45 }));
  add(g, new CylinderGeometry(0.13, 0.13, 2.1, 32), paint(WHITE), 0, 0.55);
  add(g, new SphereGeometry(0.2, 32, 32), paint(INK), 0, 1.62);
  return g;
}

export const OBJECTS = { tap, bucket, bulb, plant, cone, plunger, roller };
export type ObjectName = keyof typeof OBJECTS;
