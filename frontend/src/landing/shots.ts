import {
  Color,
  DirectionalLight,
  Mesh,
  MeshStandardMaterial,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

import { type ObjectName, OBJECTS } from "./objects";

type Shot = { object: ObjectName; wall: string; turn: number; close?: boolean };

const SHOTS = {
  tap: { object: "tap", wall: "#8b93ff", turn: 0.5 },
  tapClose: { object: "tap", wall: "#8b93ff", turn: 0.9, close: true },
  bucket: { object: "bucket", wall: "#ffc9b0", turn: 0.4 },
  bulb: { object: "bulb", wall: "#4a46ff", turn: 0.2 },
  roller: { object: "roller", wall: "#ffae8f", turn: -0.5 },
  plant: { object: "plant", wall: "#dfe2ff", turn: 0.3 },
  cone: { object: "cone", wall: "#aab2ff", turn: 0.6 },
} satisfies Record<string, Shot>;

export type Shots = Partial<Record<keyof typeof SHOTS, string>>;

/** Photographs the 3D objects for the sections further down the page. Without WebGL it returns nothing. */
export function takeShots(): Shots {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  } catch {
    return {};
  }
  renderer.setSize(540, 720, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 0.92;
  const pmrem = new PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const shots: Shots = {};
  for (const [name, { object, wall, turn, close }] of Object.entries(SHOTS) as [keyof typeof SHOTS, Shot][]) {
    const scene = new Scene();
    scene.environment = environment;
    scene.environmentIntensity = 0.55;
    scene.background = new Color(wall);

    const surface = new MeshStandardMaterial({ color: wall, roughness: 0.9 });
    const floor = new Mesh(new PlaneGeometry(60, 60), surface);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.5;
    const back = new Mesh(new PlaneGeometry(60, 60), surface);
    back.position.z = -3.4;
    floor.receiveShadow = back.receiveShadow = true;

    const sun = new DirectionalLight("#fff1dd", 3.2);
    sun.position.set(-5, 7, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 5;
    sun.shadow.normalBias = 0.03;
    Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 });

    const model = OBJECTS[object]();
    model.rotation.y = turn;
    scene.add(floor, back, sun, model);

    const camera = new PerspectiveCamera(30, 540 / 720, 0.1, 100);
    camera.position.set(0, close ? 0.4 : 1.6, close ? 3.6 : 10.5);
    camera.lookAt(close ? 0.5 : 0, close ? 0.3 : 0.1, 0);
    if (close) camera.rotateZ(0.35);
    renderer.render(scene, camera);
    shots[name] = renderer.domElement.toDataURL("image/jpeg", 0.86);
  }
  environment.dispose();
  pmrem.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  return shots;
}
