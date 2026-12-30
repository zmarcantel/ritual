// The edge of something liquid, as numbers. `Band` draws it. The guide's page on the band says why there are two kinds.

/** The edge of a band, as waves that move it to the left and right. */
export interface Waves {
  /** Goes on by this many seconds. `pace` is how fast it's filling, from 0 to 1. */
  step(seconds: number, pace: number): void;
  /** How far the edge is from where it would be without waves, in px. `y` is in px from the top. */
  at(y: number): number;
  /** Whether nobody would see it move anymore. */
  readonly isCalm: boolean;
}

/** No wave goes further than this, in px. */
export const HIGHEST = 24;
const WAVES = 6;

/** Numbers that look random and are the same each time, so that a test and a picture are too. */
function dice(seed: number): (from: number, to: number) => number {
  let now = seed;
  return (from, to) => {
    now = (now * 16_807) % 2_147_483_647;
    return from + ((to - from) * now) / 2_147_483_647;
  };
}

/** Whatever the waves add up to, it gets close to the highest and never past it. */
const limited = (x: number) => HIGHEST * Math.tanh(x / HIGHEST);

interface Swell {
  readonly way: 1 | -1;
  /** From 0 to 1. It swells up, dies away, and another one takes its place. */
  age: number;
  phase: number;
  readonly lifetime: number;
  readonly turning: number;
  readonly frequency: number;
  readonly height: number;
}

/**
 * Open water, for milk: a few plain waves on top of each other, that no reading of the scale pushes. Long ones are higher and
 * faster. As many run up as down, or it would look like something that turns.
 */
export function createOpenWater(height: number, seed = 29): Waves {
  const random = dice(seed);
  const born = (way: 1 | -1, age = 0): Swell => {
    const length = 95 * 3.6 ** random(0, 1);
    return {
      way,
      age,
      phase: random(0, 2 * Math.PI),
      lifetime: random(1.5, 2.9),
      turning: Math.sqrt((850 * 2 * Math.PI) / length),
      frequency: (2 * Math.PI) / length,
      height: 0.042 * length,
    };
  };
  let waves = Array.from({ length: WAVES }, (_, index) => born(index % 2 ? 1 : -1, random(0.1, 0.9)));
  let level = 0;
  const together = (y: number) => {
    const x = waves.reduce(
      (sum, wave) =>
        sum + wave.height * Math.sin(Math.PI * wave.age) ** 2 * Math.sin(wave.way * wave.frequency * y - wave.phase),
      0,
    );
    // Crests are a little sharper than troughs.
    return x + 0.012 * x * x;
  };
  const samples = Array.from({ length: 13 }, (_, index) => (index * height) / 12);
  /** Taken off again, so that the band never shows more or less than there is. */
  let middle = 0;
  const findMiddle = () => (middle = samples.reduce((sum, y) => sum + together(y), 0) / samples.length);
  findMiddle();
  return {
    step(seconds, pace) {
      level += (pace - level) * (1 - Math.exp(-seconds / 0.22));
      for (const wave of waves) {
        wave.age += seconds / wave.lifetime;
        wave.phase += wave.turning * seconds;
      }
      waves = waves.map((wave) => (wave.age < 1 ? wave : born(wave.way)));
      findMiddle();
    },
    at: (y) => limited(level * (together(y) - middle)),
    get isCalm() {
      return level < 0.01;
    },
  };
}

interface Splash {
  readonly y: number;
  readonly speed: number;
  readonly from: number;
  readonly seconds: number;
  readonly power: number;
  readonly width: number;
}

/** In px/s², from how it looked best. */
const FORCE = 1_150;

/**
 * Sloshing, for steam: a box of liquid that's hit in one place after another. The crest wanders, splits, and bounces off the top
 * and bottom.
 */
export function createSloshing(height: number, seed = 77): Waves {
  const random = dice(seed);
  const swings = Array.from({ length: WAVES }, (_, index) => ({ count: index + 1, by: 0, speed: 0 }));
  let splashes: readonly Splash[] = [];
  let now = 0;
  let nextAt = 0;
  let lastY = 0.5;
  const splash = (): Splash => {
    // Never twice in one place.
    let y = random(0.06, 0.94);
    while (Math.abs(y - lastY) < 0.25) y = random(0.06, 0.94);
    lastY = y;
    return {
      y,
      speed: random(0.5, 1.1) * (random(0, 1) < 0.5 ? -1 : 1),
      from: now,
      seconds: random(0.16, 0.34),
      power: random(0.55, 1.15),
      width: random(0.065, 0.11),
    };
  };
  return {
    step(seconds, pace) {
      now += seconds;
      if (pace > 0.12 && now >= nextAt) {
        splashes = [...splashes, splash()];
        nextAt = now + random(0.2, 0.5);
      }
      splashes = splashes.filter((one) => now < one.from + one.seconds);
      for (const swing of swings) {
        const { count } = swing;
        const rate = Math.PI * count ** 0.85;
        const damping = 0.09 + 0.012 * count + 0.1 * (1 - pace);
        const push = splashes.reduce((sum, one) => {
          const age = now - one.from;
          const y = one.y + one.speed * age;
          const spread = Math.exp(-((count * Math.PI * one.width) ** 2) / 2);
          return sum + one.power * Math.sin((age / one.seconds) * Math.PI) * Math.cos(count * Math.PI * y) * spread;
        }, 0);
        // The whole edge leaning over looks like a door.
        const share = count === 1 ? 0.35 : 1;
        swing.speed +=
          (FORCE * pace * share * push - rate * rate * swing.by - 2 * damping * rate * swing.speed) * seconds;
        swing.by += swing.speed * seconds;
      }
    },
    at: (y) => limited(swings.reduce((sum, { count, by }) => sum + by * Math.cos((count * Math.PI * y) / height), 0)),
    get isCalm() {
      return swings.every(({ by, speed }) => Math.abs(by) < 0.3 && Math.abs(speed) < 1.5);
    },
  };
}
