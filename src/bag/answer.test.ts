import { expect, test } from "vitest";
import { readAnswer, type Answered } from "./answer.ts";
import { questionFor } from "./question.ts";

const FULL = {
  ritual: 1,
  photo: true,
  roaster: "Harbor",
  name: "Kieni",
  country: "Kenya",
  region: null,
  variety: ["SL28", "SL34"],
  process: "Washed",
  roastLevel: "medium-light",
  roastDate: "2026-12-18",
  weightGrams: 250,
  tastingNotes: ["Lime", "Black tea"],
  fromWeb: ["process"],
} satisfies Answered;
const facts = (text: string) => {
  const answer = readAnswer(text);
  return answer.type === "bag" ? answer.bag.facts : answer.type;
};

test("everything that's asked for is read, whatever is around it", () => {
  expect(readAnswer(`Here you go:\n\`\`\`json\n${JSON.stringify(FULL, null, 2)}\n\`\`\`\nEnjoy!`)).toEqual({
    type: "bag",
    bag: {
      facts: {
        roaster: "Harbor",
        name: "Kieni",
        roastedOn: "2026-12-18",
        size: 250,
        country: "Kenya",
        processing: "Washed",
        roastLevel: "Medium-light",
        notes: "Lime, Black tea",
        region: undefined,
        variety: "SL28, SL34",
      },
      fromWeb: new Set(["processing"]),
    },
  });
});

test("curly quotes and a comma too many don't matter", () => {
  const spoiled = JSON.stringify(FULL).replace(/"/g, "“").replace("}", ",}");
  expect(facts(spoiled)).toMatchObject({ roaster: "Harbor", name: "Kieni" });
});

test.for([
  ["roastDate", "2026-02-31", "roastedOn"],
  ["roastDate", "last week", "roastedOn"],
  ["weightGrams", "a lot", "size"],
  ["weightGrams", -3, "size"],
  ["roastLevel", "nice", "roastLevel"],
  ["roaster", { a: 1 }, "roaster"],
  ["variety", [null, 7], "variety"],
] as const)("%s can't be %j", ([field, value, fact]) => {
  expect(facts(JSON.stringify({ ...FULL, [field]: value }))).toMatchObject({ name: "Kieni", [fact]: undefined });
});

test("why there's no bag in it", () => {
  expect(facts(questionFor("2026-12-31"))).toBe("isQuestion");
  expect(facts("Please send the photo of the bag")).toBe("noBag");
  expect(facts("")).toBe("noBag");
  expect(facts("} {")).toBe("noBag");
  expect(facts(JSON.stringify({ ...FULL, photo: false }))).toBe("noPhoto");
  expect(facts(JSON.stringify({ ritual: 1, photo: true, roaster: null, name: " " }))).toBe("nothingKnown");
});

test("the question has the day, and every field that's read", () => {
  const question = questionFor("2026-12-31");
  expect(question).toContain("Today is 2026-12-31.");
  expect(Object.keys(FULL).filter((field) => !question.includes(`"${field}": `))).toEqual([]);
});
