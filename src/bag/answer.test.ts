import { expect, test } from "vitest";
import { readLookAnswer, readAnswer, readPhotosAnswer, readPlacesAnswer, type Answered } from "./answer.ts";
import { LOOKS } from "../../test/bag-looks.ts";
import { readLook } from "../station/bag-look.ts";
import { isQuestion, lookQuestionFor, questionFor, questionForApp } from "./question.ts";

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

test("photos on the web come from public sites only", () => {
  const photos = (images: unknown, page: unknown = "https://www.harbor.example/products/kieni?x=1") =>
    readPhotosAnswer(JSON.stringify({ page, images }));
  const [front, back] = ["https://cdn.example/front.png?v=1", "https://cdn.example/back.jpg"];
  expect(photos([front, back, front])).toEqual({ site: "harbor.example", addresses: [front, back] });
  // As in the pages of most shops.
  expect(photos(["//cdn.example/front.png?v=1", "http://cdn.example/back.jpg"]).addresses).toEqual([front, back]);
  const others = [
    "ftp://cdn.example/a.png",
    "//10.0.0.1/a",
    "https://10.0.0.1/a",
    "https://[::1]/a",
    "https://decaid.local/a",
  ];
  const wrong = ["https://localhost/a", "https://cdn.example:8080/a", "https://me:x@cdn.example/a", "a.png", 3, null];
  expect(photos([...others, ...wrong], "javascript:alert(1)")).toEqual({ site: undefined, addresses: [] });
  expect(photos([1, 2, 3, 4, 5].map((each) => `https://cdn.example/${each}`)).addresses).toHaveLength(4);
  for (const text of ["", "No page found.", '{"images": "none"}'])
    expect(readPhotosAnswer(text)).toEqual({ site: undefined, addresses: [] });
});

test("the pages of shops, each once", () => {
  const [own, other] = ["https://harbor.example/products/kieni", "https://shop.example/products/harbor-kieni"];
  const text = JSON.stringify({ pages: [own, other, own, "https://decaid.local/a"] });
  expect(readPlacesAnswer(text, "pages")).toEqual([own, other]);
  expect(readPlacesAnswer(text, "shops")).toEqual([]);
  for (const text of ["", "None.", '{"pages": null}']) expect(readPlacesAnswer(text, "pages")).toEqual([]);
});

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
  expect(facts(questionFor("2026-12-31", { withLook: false }))).toBe("isQuestion");
  expect(facts("Please send the photo of the bag")).toBe("noBag");
  expect(facts("")).toBe("noBag");
  expect(facts("} {")).toBe("noBag");
  expect(facts(JSON.stringify({ ...FULL, photo: false }))).toBe("noPhoto");
  expect(facts(JSON.stringify({ ritual: 1, photo: true, roaster: null, name: " " }))).toBe("nothingKnown");
});

test("the question has the day, and every field that's read", () => {
  const question = questionFor("2026-12-31", { withLook: false });
  expect(question).toContain("Today is 2026-12-31.");
  expect(Object.keys(FULL).filter((field) => !question.includes(`"${field}": `))).toEqual([]);
});

test("a picture of the bag comes with the answer if it's asked for, and a bad one doesn't spoil the rest", () => {
  const look = (given: unknown) => {
    const answer = readAnswer(JSON.stringify({ ...FULL, look: given }));
    return answer.type === "bag" ? answer.bag.look : undefined;
  };
  expect(look(LOOKS.sticker)).toEqual(readLook(LOOKS.sticker));
  expect(look("a teal bag")).toBeUndefined();
  expect(facts(JSON.stringify({ ...FULL, look: 7 }))).toMatchObject({ name: "Kieni" });
  expect(readLookAnswer(`Here:\n\`\`\`json\n${JSON.stringify(LOOKS.sticker)}\n\`\`\``)).toEqual(
    readLook(LOOKS.sticker),
  );
  expect(readLookAnswer("I can't see a bag")).toBeUndefined();
});

test("each part of the picture is in both questions", () => {
  const withLook = questionFor("2026-12-31", { withLook: true });
  const alone = lookQuestionFor({ roaster: 'The "Harbor"', name: "Kieni" });
  for (const question of [withLook, alone])
    expect(Object.keys(LOOKS.sticker).filter((field) => !question.includes(`"${field}": `))).toEqual([]);
  expect(facts(withLook)).toBe("isQuestion");
  expect(alone).toContain('The coffee is "Kieni". Its roaster is "The \\"Harbor\\"".');
  expect(lookQuestionFor({ roaster: "", name: "" })).toContain("coffee. Describe");
  // It's in a link, and a server can refuse one that's longer than 8 KB.
  expect(encodeURIComponent(withLook).length).toBeLessThan(7_500);
});

test("the picture alone is asked of somebody's own app too, which waits for the photo", () => {
  const alone = questionForApp("picture", "2026-12-31");
  expect(alone).toContain("Please send the photo of the bag");
  expect(alone).toContain('"lettering"');
  expect(alone).not.toContain("roastDate");
  expect(isQuestion(alone)).toBe(true);
  expect(isQuestion(JSON.stringify(LOOKS.sticker))).toBe(false);
  expect(questionForApp("details", "2026-12-31")).toBe(questionFor("2026-12-31", { withLook: false }));
  expect(questionForApp("both", "2026-12-31")).toBe(questionFor("2026-12-31", { withLook: true }));
});
