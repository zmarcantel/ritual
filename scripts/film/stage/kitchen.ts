// The kitchen around the recorded screens. `stage.show(index)` puts everything where it is in that picture of the film, and nothing moves by
// itself, so it always comes out the same.

import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import font from "../../../src/theme/geist.woff2?url";
import type { Part } from "../part.ts";
import { FPS, pictureOf, type Captions, type Chapters, type Film, type Frame } from "../story.ts";
import { Bar } from "./bar.ts";
import { machine, TOP } from "./machine.ts";
import { Screen, TABLET } from "./screen.ts";
import { material, putFlat, type At } from "./shapes.ts";
import { between, Timing } from "./timing.ts";

/** Where the camera is, and what it looks at. */
export interface Shot {
  readonly from: At;
  readonly at: At;
  /** In degrees, from top to bottom. */
  readonly view: number;
}
export const WHOLE: Shot = { from: [12, 52, 122], at: [-1.5, 21.5, 2], view: 27.6 };
export const CLOSE: Shot = { from: [-2, 50, 112], at: [-6, 40.7, 3], view: 13.6 };

const mixed = (from: At, to: At, part: number): At => [
  between(from[0], to[0], part),
  between(from[1], to[1], part),
  between(from[2], to[2], part),
];
/** On the way from one to the other. */
export const mixedShot = (from: Shot, to: Shot, part: number): Shot => ({
  from: mixed(from.from, to.from, part),
  at: mixed(from.at, to.at, part),
  view: between(from.view, to.view, part),
});

export interface Size {
  readonly width: number;
  readonly height: number;
}
const FILM_SIZE: Size = { width: 1200, height: 1180 };
/** What's in every film. */
export interface Props<S extends string> {
  readonly frames: readonly Frame<S>[];
  readonly parts: readonly Part[];
  readonly size?: Size;
}

export abstract class Kitchen<S extends string> {
  readonly frames: readonly Frame<S>[];
  protected readonly timing: Timing<S>;
  protected readonly renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  protected readonly scene = new THREE.Scene();
  protected readonly tablet: Screen;
  readonly #camera = new THREE.PerspectiveCamera(WHOLE.view, 1, 25, 320);
  readonly #caption = document.createElement("p");
  readonly #title = document.createElement("p");
  readonly #bar: Bar;
  readonly #film: Film;
  readonly #captions: Captions<S>;

  constructor(film: Film, captions: Captions<S>, chapters: Chapters<S>, { frames, parts, size = FILM_SIZE }: Props<S>) {
    this.#film = film;
    this.#captions = captions;
    this.frames = frames;
    this.timing = new Timing(frames);
    this.#camera.aspect = size.width / size.height;
    this.renderer.setSize(size.width, size.height);
    // Twice as large as in the film, for smooth edges.
    this.renderer.setPixelRatio(2 * devicePixelRatio);
    this.renderer.shadowMap.enabled = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.#caption.id = "caption";
    this.#title.id = "title";
    this.#title.style.margin = "0";
    document.body.append(this.renderer.domElement, this.#caption, this.#title);
    const starts = chapters.map((scene) => this.timing.of(scene).start);
    this.#bar = new Bar(document.body, starts, frames.length / FPS);
    this.#light();
    machine(this.scene, parts);
    this.tablet = new Screen(this.scene, TABLET);
    this.tablet.group.position.set(TOP.x, TOP.y, TOP.z);
    this.tablet.group.rotation.x = -0.3;
  }

  /** Moves what this film is about, and says where the camera is. */
  protected abstract act(time: number, frame: Frame<S>, index: number): Promise<Shot> | Shot;

  async show(index: number): Promise<void> {
    const frame = this.frames[index];
    if (!frame) throw new Error(`The film only has ${this.frames.length} pictures.`);
    // A hair later, so that a scene has begun with its first picture.
    const time = index / FPS + 0.0001;
    await this.tablet.show(this.picture("tablet", index), frame.tablet);
    this.#caption.textContent = this.#captionAt(frame.scene);
    // Full in the last picture.
    this.#bar.show((index + 1) / FPS);
    this.#aim(await this.act(time, frame, index));
    this.renderer.render(this.scene, this.#camera);
  }

  /** Words on the whole picture, between two parts of a film. `there` goes from 0 to 1. */
  protected showTitle(text: string, there: number): void {
    this.#title.textContent = text;
    this.#title.style.opacity = `${there}`;
  }

  protected picture(screen: "tablet" | "phone", index: number): string {
    return `${this.#film}/${pictureOf(screen, index)}`;
  }

  #captionAt(scene: S): string {
    let caption = "";
    for (const name of Object.keys(this.#captions) as S[]) {
      caption = this.#captions[name] ?? caption;
      if (name === scene) break;
    }
    return caption;
  }

  #aim({ from, at, view }: Shot): void {
    this.#camera.fov = view;
    this.#camera.position.set(...from);
    this.#camera.lookAt(...at);
    this.#camera.updateProjectionMatrix();
  }

  #light(): void {
    const kitchen = this.scene;
    kitchen.background = new THREE.Color("#65747a");
    kitchen.environment = new THREE.PMREMGenerator(this.renderer).fromScene(new RoomEnvironment(), 0.04).texture;
    kitchen.environmentIntensity = 0.5;
    const sun = new THREE.DirectionalLight("#fff4e4", 2.4);
    sun.position.set(-32, 70, 55);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -50, right: 50, top: 60, bottom: -40, far: 180 });
    sun.shadow.mapSize.set(4096, 4096);
    sun.shadow.radius = 7;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.06;
    kitchen.add(sun);
    const counter = putFlat(kitchen, new THREE.PlaneGeometry(400, 300), material("#9a6b43", 0.62), [0, 0, 60]);
    counter.receiveShadow = true;
    counter.rotation.x = -Math.PI / 2;
    const back = putFlat(kitchen, new THREE.PlaneGeometry(400, 200), material("#65747a", 1), [0, 60, -62]);
    back.receiveShadow = true;
  }
}

const read = async <T>(file: string): Promise<T> => (await (await fetch(file)).json()) as T;

/** The last recording of a film, with Ritual's own font ready to be drawn. */
export async function propsFor<S extends string>(film: Film): Promise<Props<S>> {
  const face = new FontFace("Geist", `url(${font})`, { weight: "100 900" });
  document.fonts.add(await face.load());
  return { frames: await read<Frame<S>[]>(`${film}/frames.json`), parts: await read<Part[]>("de1xl.json") };
}
