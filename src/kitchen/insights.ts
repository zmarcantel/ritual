// Facts from somebody's own shots, for the screensaver. One a day, and each is true and worth reading. The guide's page on sleep has the rules.

import type { Units } from "../components/units.ts";
import type { CountedShot } from "../station/saved-shot.ts";
import { daysBetween } from "./days.ts";
import { isParts, type Parts } from "./kept.ts";

export interface Insight {
  /** What it's about, and for a milestone which one. */
  readonly id: string;
  /** Large, such as "33" or "4.1kg". */
  readonly number: string;
  /** What that is: "days in a row". */
  readonly what: string;
  /** Since when, or on which day. */
  readonly more: string;
  /** It just happened, so it comes before all others. */
  readonly isNews?: true;
}

export interface InsightNotes {
  /** The day that `now` is for, and when each was last shown, as days since 1970. */
  readonly day: number;
  readonly now: string | undefined;
  readonly shown: Readonly<Record<string, number>>;
}
export const NO_INSIGHTS: InsightNotes = { day: 0, now: undefined, shown: {} };

export function readInsights(kept: Parts): InsightNotes {
  const shown = Object.entries(isParts(kept.shown) ? kept.shown : {});
  return {
    day: typeof kept.day === "number" ? kept.day : 0,
    now: typeof kept.now === "string" ? kept.now : undefined,
    shown: Object.fromEntries(shown.filter((one): one is [string, number] => typeof one[1] === "number")),
  };
}

/** By the tablet's clock. */
export const dayNumber = (now: number): number => daysBetween(new Date(1970, 0, 1).getTime(), now);

/** One for the whole day. News first, then what hasn't been there for the longest time. */
export function insightFor(all: readonly Insight[], notes: InsightNotes, day: number): Insight | undefined {
  const same = notes.day === day ? all.find(({ id }) => id === notes.now) : undefined;
  if (same) return same;
  const news = all.find(({ id, isNews }) => isNews && notes.shown[id] === undefined);
  if (news) return news;
  const lastShown = ({ id }: Insight) => notes.shown[id] ?? -1;
  return all
    .filter(({ isNews }) => !isNews)
    .reduce<Insight | undefined>((best, one) => (best && lastShown(best) <= lastShown(one) ? best : one), undefined);
}

export const withShown = (notes: InsightNotes, { id }: Insight, day: number): InsightNotes => ({
  day,
  now: id,
  shown: { ...notes.shown, [id]: day },
});

/** How long something is news, in days. */
const NEWS = 3;
/** Fewer shots than this say nothing about somebody's habits. */
const ENOUGH = 20;
const HOUR = 60;

const date = (at: number, options: Intl.DateTimeFormatOptions = { month: "long", day: "numeric" }) =>
  new Date(at).toLocaleDateString("en-US", options);
const weekday = (at: number) => date(at, { weekday: "long" });
const monthOf = (at: number) => date(at, { month: "long", year: "numeric" });
const minuteOf = (at: number) => new Date(at).getHours() * HOUR + new Date(at).getMinutes();
const isWeekend = (at: number) => [0, 6].includes(new Date(at).getDay());
/** A shot after midnight is a late one, and not an early one. */
const DAWN = 4 * HOUR;
const sinceDawn = (at: number) => (minuteOf(at) - DAWN + 24 * HOUR) % (24 * HOUR);
const sum = (numbers: readonly number[]) => numbers.reduce((all, one) => all + one, 0);
const middle = (numbers: readonly number[]) => [...numbers].sort((a, b) => a - b)[Math.floor(numbers.length / 2)]!;
const lastOf = <T>(all: readonly T[]): T | undefined => all[all.length - 1];
const isThere = <T>(value: T | undefined): value is T => value !== undefined;

function grouped<T>(all: readonly T[], keyOf: (one: T) => string | number | undefined): [string, readonly T[]][] {
  const groups = new Map<string, T[]>();
  for (const one of all) {
    const key = keyOf(one);
    if (key === undefined || key === "") continue;
    const group = groups.get(String(key));
    if (group) group.push(one);
    else groups.set(String(key), [one]);
  }
  return [...groups];
}
/** The largest, but not if another is just as large. */
function mostOf<T>(groups: readonly [string, readonly T[]][]): [string, readonly T[]] | undefined {
  const [first, second] = [...groups].sort((a, b) => b[1].length - a[1].length);
  return first && first[1].length !== second?.[1].length ? first : undefined;
}

interface Streak {
  readonly from: number;
  readonly to: number;
  readonly length: number;
}
/** Days with a shot, one after another. */
function streaksOf(days: readonly number[]): readonly Streak[] {
  const found: Streak[] = [];
  for (const day of days) {
    const last = lastOf(found);
    if (last && daysBetween(last.to, day) === 1)
      found[found.length - 1] = { ...last, to: day, length: last.length + 1 };
    else found.push({ from: day, to: day, length: 1 });
  }
  return found;
}

const ordinal = (number: number) => {
  const teens = number % 100 > 10 && number % 100 < 14;
  return `${number}${teens ? "th" : (["th", "st", "nd", "rd"][number % 10] ?? "th")}`;
};
const heavy = (units: Units, grams: number) =>
  grams >= 1000 && units.now.weight === "g" ? `${(grams / 1000).toFixed(1)}kg` : units.written("heap", grams);

interface Tools {
  readonly units: Units;
  /** Of the day, from minutes since midnight. */
  readonly clock: (minutes: number) => string;
  /** In ms. */
  readonly now: number;
}

/** Everything that's true of these shots and worth reading. The order is the one that they're shown in at first, so like ones are apart. */
export function insightsOf(shots: readonly CountedShot[], { units, clock, now }: Tools): readonly Insight[] {
  const all = [...shots].sort((a, b) => a.madeAt - b.madeAt);
  const [first] = all;
  if (!first) return [];
  const facts: Insight[] = [];
  const add = (isWorthIt: boolean, id: string, number: string, what: string, more: string) => {
    if (isWorthIt) facts.push({ id, number, what, more });
  };
  const news = (at: number, id: string, number: string, what: string) => {
    if (daysBetween(at, now) < NEWS) facts.push({ id, number, what, more: `on ${date(at)}`, isNews: true });
  };
  const isLong = daysBetween(first.madeAt, now) >= 14;
  const thisYear = new Date(first.madeAt).getFullYear() === new Date(now).getFullYear();
  const since = `since ${thisYear ? date(first.madeAt) : monthOf(first.madeAt)}`;
  const count = all.length;

  const doses = all.map(({ recipe }) => recipe.dose).filter(isThere);
  const cups = all.map(({ weight }) => weight).filter(isThere);
  const byDay = grouped(all, ({ madeAt }) => new Date(madeAt).setHours(0, 0, 0, 0)).map(
    ([day, made]) => [Number(day), made] as const,
  );
  const streaks = streaksOf(byDay.map(([day]) => day));
  const longest = streaks.reduce((best, one) => (one.length > best.length ? one : best));
  const current = lastOf(streaks)!;
  const isGoing = daysBetween(current.to, now) <= 1;

  const coffeeOf = ({ coffee }: CountedShot) => coffee?.name;
  const roasterOf = ({ coffee }: CountedShot) => coffee?.roaster;
  const byCoffee = grouped(all, (shot) => (coffeeOf(shot) ? `${coffeeOf(shot)}\n${roasterOf(shot)}` : undefined));
  const byRoaster = grouped(all, roasterOf);
  const noted = all.filter(({ drink }) => drink !== undefined);
  const byDrink = grouped(noted, ({ drink }) => drink?.name);
  const milks = noted.map(({ drink }) => drink?.milk).filter(isThere);
  const firsts = byDay.map(([, made]) => made[0]!);
  const usualFirst = (among: readonly CountedShot[]) => clock(middle(among.map(({ madeAt }) => minuteOf(madeAt))));

  // --- What just happened
  for (const each of [100, 50]) {
    const last = Math.floor(count / each) * each;
    if (last > 0 && last % 100 === (each === 100 ? 0 : 50))
      news(all[last - 1]!.madeAt, `shot ${last}`, ordinal(last), "shot");
  }
  let ground = 0;
  for (const shot of all) {
    const before = Math.floor(ground / 1000);
    ground += shot.recipe.dose ?? 0;
    const kilos = Math.floor(ground / 1000);
    if (kilos > before) news(shot.madeAt, `ground ${kilos}`, `${kilos}kg`, "of coffee ground");
  }
  if (isGoing && current === longest && current.length >= 7 && current.length % 7 === 0) {
    news(current.to, `streak ${current.from} ${current.length}`, String(current.length), "days in a row, a record");
  }
  if (byCoffee.length >= 10 && byCoffee.length % 5 === 0) {
    news(lastOf(byCoffee)![1][0]!.madeAt, `coffee ${byCoffee.length}`, ordinal(byCoffee.length), "coffee");
  }
  const years = new Date(now).getFullYear() - new Date(first.madeAt).getFullYear();
  if (years > 0 && date(first.madeAt) === date(now)) {
    news(now, `year ${years}`, years === 1 ? "1 year" : `${years} years`, "since the first shot");
  }

  // --- Totals and habits, mixed
  add(isLong, "ground", heavy(units, sum(doses)), "of coffee ground", since);
  add(
    longest.length >= 5,
    "longest streak",
    String(longest.length),
    "days in a row",
    `the longest, until ${date(longest.to)}`,
  );
  const weekdays = firsts.filter(({ madeAt }) => !isWeekend(madeAt));
  add(weekdays.length >= 10, "first on weekdays", usualFirst(weekdays), "the first coffee", "on a usual weekday");
  const favorite = mostOf(byCoffee);
  if (favorite && byCoffee.length >= 3 && favorite[1].length >= 5) {
    add(
      true,
      "most coffee",
      String(favorite[1].length),
      `shots of ${coffeeOf(favorite[1][0]!)}`,
      "the most of any coffee",
    );
  }
  add(
    byCoffee.length >= 3,
    "coffees",
    String(byCoffee.length),
    "coffees",
    byRoaster.length > 1 ? `from ${byRoaster.length} roasters` : since,
  );
  const busiest = [...byDay].sort((a, b) => b[1].length - a[1].length)[0]!;
  add(busiest[1].length >= 4, "busiest day", String(busiest[1].length), "drinks in one day", `on ${date(busiest[0])}`);
  if (count >= ENOUGH) {
    const inHours = (from: number) =>
      all.filter(({ madeAt }) => Math.floor(minuteOf(madeAt) / HOUR / 2) === from).length;
    const [from, most] = Array.from({ length: 12 }, (_, index) => [index, inHours(index)] as const).reduce((a, b) =>
      b[1] > a[1] ? b : a,
    );
    const share = Math.round((most / count) * 100);
    add(
      share >= 30,
      "busiest hours",
      `${share}%`,
      "of all shots",
      `from ${clock(from * 2 * HOUR)} to ${clock(((from + 1) % 12) * 2 * HOUR)}`,
    );
  }
  add(isLong, "in cups", heavy(units, sum(cups)), "of espresso", since);
  const drink = mostOf(byDrink);
  if (drink)
    add(
      drink[1].length >= 5 && byDrink.length > 1,
      "most drink",
      String(drink[1].length),
      `times ${drink[0]}`,
      "the most of any drink",
    );
  const milk = sum(milks.map(({ inDrink, density }) => inDrink / density));
  add(
    milk >= 1000,
    "milk",
    units.now.water === "ml" ? `${(milk / 1000).toFixed(1)}l` : units.written("water", milk),
    "of milk steamed",
    `in ${milks.length} drinks`,
  );
  const ratios = all.flatMap(({ recipe: { dose }, weight }) => (dose && weight ? [weight / dose] : []));
  add(
    ratios.length >= ENOUGH,
    "ratio",
    `1:${middle(ratios.length ? ratios : [0]).toFixed(1)}`,
    "the usual ratio",
    `over ${ratios.length} shots`,
  );

  const months = grouped(all, ({ madeAt }) => monthOf(madeAt)).filter(([month]) => month !== monthOf(now));
  // The first one may not have been a whole month.
  const [before, last] = [
    months.length > 2 ? months[months.length - 2] : undefined,
    months.length > 1 ? lastOf(months) : undefined,
  ];
  if (last) {
    const name = date(last[1][0]!.madeAt, { month: "long" });
    const than = before && date(before[1][0]!.madeAt, { month: "long" });
    const more = before ? last[1].length - before[1].length : 0;
    const compared =
      than &&
      (more === 0 ? `as many as in ${than}` : `${Math.abs(more)} ${more > 0 ? "more" : "fewer"} than in ${than}`);
    add(
      true,
      `month ${last[0]}`,
      String(last[1].length),
      `shots in ${name}`,
      compared ?? `on ${grouped(last[1], ({ madeAt }) => date(madeAt)).length} days`,
    );
  }
  const earliest = all.reduce((a, b) => (sinceDawn(b.madeAt) < sinceDawn(a.madeAt) ? b : a));
  add(
    count >= ENOUGH,
    "earliest",
    clock(minuteOf(earliest.madeAt)),
    "the earliest shot",
    `on ${date(earliest.madeAt)}`,
  );
  const byWeekday = grouped(all, ({ madeAt }) => weekday(madeAt));
  const best = mostOf(byWeekday);
  if (best) add(count >= 2 * ENOUGH, "best weekday", best[0], "the busiest day", `${best[1].length} of ${count} shots`);
  const roaster = mostOf(byRoaster);
  if (roaster) {
    const kinds = grouped(roaster[1], coffeeOf).length;
    add(
      byRoaster.length >= 3 && kinds >= 2,
      "most roaster",
      String(roaster[1].length),
      `shots of ${roaster[0]}`,
      `from ${kinds} coffees`,
    );
  }
  const times = all.map(({ seconds }) => seconds).filter(isThere);
  add(
    times.length >= ENOUGH,
    "seconds",
    `${Math.round(middle(times.length ? times : [0]))}s`,
    "for a usual shot",
    `over ${times.length} shots`,
  );
  add(
    isGoing && current.length >= 3,
    "current streak",
    String(current.length),
    "days in a row",
    `since ${date(current.from)}`,
  );
  const latest = all.reduce((a, b) => (sinceDawn(b.madeAt) > sinceDawn(a.madeAt) ? b : a));
  add(count >= ENOUGH, "latest", clock(minuteOf(latest.madeAt)), "the latest shot", `on ${date(latest.madeAt)}`);
  const profile = mostOf(grouped(all, (shot) => shot.profileTitle));
  if (profile) {
    const share = Math.round((profile[1].length / count) * 100);
    add(
      count >= ENOUGH && share < 100,
      "most profile",
      `${share}%`,
      "of all shots",
      `with ${lastOf(profile[0].split("/"))}`,
    );
  }
  const weekends = firsts.filter(({ madeAt }) => isWeekend(madeAt));
  add(
    weekends.length >= 6,
    "first on weekends",
    usualFirst(weekends.length ? weekends : [first]),
    "the first coffee",
    "on a usual weekend",
  );
  const grinds = grouped(all, ({ recipe, grinder }) => (recipe.grind ? `${grinder?.name} ${recipe.grind}` : undefined));
  add(grinds.length >= 5, "grinds", String(grinds.length), "grind settings", since);
  const breaks = streaks
    .slice(1)
    .map((one, index) => ({ days: daysBetween(streaks[index]!.to, one.from) - 1, from: streaks[index]!.to }));
  const gap = breaks.reduce<(typeof breaks)[number] | undefined>((a, b) => (a && a.days >= b.days ? a : b), undefined);
  if (gap) add(gap.days >= 4, "longest gap", `${gap.days} days`, "without a shot", `after ${date(gap.from)}`);
  const span = daysBetween(first.madeAt, now) + 1;
  add(
    isLong && byDay.length < span,
    "days with coffee",
    String(byDay.length),
    "days with coffee",
    `of the last ${span}`,
  );
  const lately = grouped(
    all.filter(({ madeAt }) => daysBetween(madeAt, now) < 30),
    coffeeOf,
  ).length;
  add(lately >= 3, "coffees lately", String(lately), "coffees", "in the last 30 days");
  add(
    times.length >= ENOUGH && sum(times) >= 3600,
    "hours",
    `${(sum(times) / 3600).toFixed(1)}h`,
    "of pulling shots",
    since,
  );
  const waters = noted.map(({ drink }) => drink?.water?.amount).filter(isThere);
  add(
    sum(waters) >= 1000,
    "water",
    units.now.water === "ml" ? `${(sum(waters) / 1000).toFixed(1)}l` : units.written("water", sum(waters)),
    "of hot water",
    `in ${waters.length} drinks`,
  );
  const mornings = all.filter(({ madeAt }) => minuteOf(madeAt) < 12 * HOUR).length;
  add(
    count >= ENOUGH && mornings / count >= 0.5 && mornings < count,
    "mornings",
    `${Math.round((mornings / count) * 100)}%`,
    "of all shots",
    "before noon",
  );
  const starred = all.filter(({ rating }) => rating.stars === 5).length;
  add(starred >= 3, "five stars", String(starred), "shots with five stars", since);
  const quick = byCoffee
    .filter(([, made]) => made.length >= 10)
    .map(([, made]) => ({ made, days: daysBetween(made[0]!.madeAt, lastOf(made)!.madeAt) + 1 }))
    .sort((a, b) => a.days / a.made.length - b.days / b.made.length)[0];
  if (quick)
    add(
      byCoffee.length >= 3,
      "quickest coffee",
      `${quick.days} days`,
      `for ${quick.made.length} shots`,
      `of ${coffeeOf(quick.made[0]!)}, the quickest`,
    );
  add(byDrink.length >= 3, "drinks", String(byDrink.length), "kinds of drinks", `in ${noted.length} drinks`);
  add(isLong, "shots", String(count), "shots", since);
  return facts;
}
