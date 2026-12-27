import type { Burrs, BurrsId, GrinderRecord, GrinderRecordId } from "../src/station/grinder.ts";

export const aSetOfBurrs = (id: string, about: Partial<Burrs> = {}): Burrs => ({
  id: id as BurrsId,
  name: undefined,
  size: undefined,
  shape: undefined,
  ...about,
});

/** A record with one set of burrs, of which nobody said anything more. */
export const aGrinder = (id: string, model: string, about: Partial<GrinderRecord> = {}): GrinderRecord => ({
  id: id as GrinderRecordId,
  nickname: undefined,
  brand: undefined,
  model,
  burrs: [aSetOfBurrs(id)],
  burrsIn: id as BurrsId,
  step: 0.1,
  catchCup: undefined,
  changedElsewhere: undefined,
  ...about,
});
