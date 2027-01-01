import type { Bean, BeanBatch } from "../../../.decaid/rest.ts";
import type { VirtualClock } from "../server/clock.ts";
import type { Service } from "../server/service.ts";

type R =
  | "GET /api/v1/beans"
  | "POST /api/v1/beans"
  | "GET /api/v1/beans/{id}"
  | "PUT /api/v1/beans/{id}"
  | "GET /api/v1/bean-batches"
  | "GET /api/v1/bean-batches/{id}"
  | "PUT /api/v1/bean-batches/{id}"
  | "POST /api/v1/beans/{beanId}/batches";

const NOT_FOUND = { status: 404, body: undefined } as const;

/** The coffees that Decaid keeps, and their bags. It never counts what's left in one down by itself, but `MockPlugins` does. */
export class MockCoffees implements Service<R, never> {
  readonly state = { beans: new Map<string, Bean>(), batches: new Map<string, BeanBatch>() };
  readonly channels = {};
  readonly #clock: VirtualClock;
  #count = 0;

  constructor(clock: VirtualClock) {
    this.#clock = clock;
  }

  /** Adds one with its bags, as someone does in another skin. */
  add(bean: Pick<Bean, "roaster" | "name"> & Partial<Bean>, ...bags: Partial<BeanBatch>[]): Bean {
    const added: Bean = { decaf: false, archived: false, ...this.#new(), ...bean };
    this.state.beans.set(added.id, added);
    for (const bag of bags) this.#addBag(added.id, bag);
    return added;
  }

  readonly routes: Service<R, never>["routes"] = {
    "GET /api/v1/beans": ({ query }) => ({
      status: 200,
      body: newestFirst(this.state.beans).filter(({ archived }) => !archived || query?.includeArchived),
    }),
    "POST /api/v1/beans": ({ body }) => ({ status: 201, body: this.add(body) }),
    "GET /api/v1/beans/{id}": ({ params }) => {
      const found = this.state.beans.get(params.id);
      return found ? { status: 200, body: found } : NOT_FOUND;
    },
    "PUT /api/v1/beans/{id}": ({ params, body }) => {
      const before = this.state.beans.get(params.id);
      if (!before) return NOT_FOUND;
      const after: Bean = withoutNulls({ ...before, ...body, updatedAt: this.#clock.timestamp });
      this.state.beans.set(before.id, after);
      return { status: 200, body: after };
    },
    "GET /api/v1/bean-batches": ({ query }) => ({
      status: 200,
      body: newestFirst(this.state.batches).filter(({ archived }) => !archived || query?.includeArchived),
    }),
    "GET /api/v1/bean-batches/{id}": ({ params }) => {
      const found = this.state.batches.get(params.id);
      return found ? { status: 200, body: found } : NOT_FOUND;
    },
    "PUT /api/v1/bean-batches/{id}": ({ params, body }) => {
      const before = this.state.batches.get(params.id);
      if (!before) return NOT_FOUND;
      const after: BeanBatch = withoutNulls({ ...before, ...body, updatedAt: this.#clock.timestamp });
      this.state.batches.set(before.id, after);
      return { status: 200, body: after };
    },
    "POST /api/v1/beans/{beanId}/batches": ({ params, body }) => ({
      status: 201,
      body: this.#addBag(params.beanId, body),
    }),
  };

  #addBag(beanId: string, bag: Partial<BeanBatch>): BeanBatch {
    const { weight } = bag;
    const isWeighed = weight !== undefined && weight !== null;
    const added: BeanBatch = {
      frozen: false,
      archived: false,
      ...this.#new(),
      ...(isWeighed ? { weightRemaining: weight } : {}),
      ...bag,
      beanId,
    };
    this.state.batches.set(added.id, added);
    return added;
  }

  /** Each is a moment newer than the one before, also when time stands still. */
  #new() {
    const count = ++this.#count;
    const at = new Date(Date.parse(this.#clock.timestamp) + count).toISOString();
    return { id: `00000000-0000-4000-9000-${String(count).padStart(12, "0")}`, createdAt: at, updatedAt: at };
  }
}

const newestFirst = <T extends { updatedAt: string }>(all: ReadonlyMap<string, T>): T[] =>
  [...all.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

/** Sending `null` for something takes it away, and then Decaid leaves it out. */
const withoutNulls = <T extends object>(record: T): T =>
  Object.fromEntries(Object.entries(record).filter(([, value]) => value !== null)) as T;
