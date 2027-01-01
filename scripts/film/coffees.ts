// Two coffees from Austin, and how Ritual draws their bags. An AI would describe a bag like this from a photo.

const words = (text: string, color: string, left: number, top: number, width: number, height: number) =>
  ({ text, color, lettering: "heavy", direction: "across", left, top, width, height }) as const;
const ellipse = (color: string, left: number, top: number, width: number, height: number) =>
  ({ color, shape: "ellipse", left, top, width, height }) as const;
const polygon = (color: string, points: readonly (readonly [number, number])[]) =>
  ({ color, shape: "polygon", points }) as const;

export const FRIEND_BLEND = {
  shape: "bag",
  color: "#1747CC",
  areas: [],
  label: null,
  art: [
    ellipse("#FFFFFF", 14, 37, 30, 22),
    polygon("#FFFFFF", [
      [14, 47],
      [44, 47],
      [46, 64],
      [37, 60],
      [29, 64],
      [21, 60],
      [12, 64],
    ]),
    polygon("#FFFFFF", [
      [56, 64],
      [58, 46],
      [55, 36],
      [64, 42],
      [80, 42],
      [89, 36],
      [86, 46],
      [90, 64],
    ]),
    ellipse("#14161C", 20, 44, 6, 5),
    ellipse("#14161C", 31, 44, 6, 5),
    ellipse("#14161C", 64, 48, 6, 5),
    ellipse("#14161C", 77, 48, 6, 5),
    ellipse("#F59AC0", 25, 52, 8, 9),
    ellipse("#F7D23E", 18, 66, 22, 5),
    ellipse("#F7D23E", 62, 66, 22, 5),
  ],
  brand: words("creature", "#F7D23E", 12, 15, 76, 16),
  name: words("FRIEND BLEND", "#FFFFFF", 14, 79, 72, 10),
} as const;

export const GOOD_VIBES = {
  shape: "bag",
  color: "#E3E4E6",
  areas: [
    {
      color: "#2A1B3D",
      points: [
        [0, 46],
        [50, 56],
        [100, 46],
        [100, 100],
        [0, 100],
      ],
    },
  ],
  label: { color: "#F4EBDD", shape: "rectangle", left: 14, top: 72, width: 72, height: 19 },
  art: [
    ellipse("#9C98DC", 39, 46, 22, 17),
    polygon("#2A1B3D", [
      [43, 54],
      [57, 54],
      [54, 59],
      [46, 59],
    ]),
  ],
  brand: words("GREATER GOODS", "#2A1B3D", 8, 17, 84, 20),
  name: { ...words("GOOD VIBES", "#2A1B3D", 18, 76, 64, 11), lettering: "narrow" },
} as const;

/** A bag as a picture, such as for the photo in a chat. */
export function bagSvg({ color, art, brand, name }: typeof FRIEND_BLEND): string {
  const shapes = art.map((piece) =>
    piece.shape === "polygon"
      ? `<polygon points="${piece.points.join(" ")}" fill="${piece.color}"/>`
      : `<ellipse cx="${piece.left + piece.width / 2}" cy="${piece.top + piece.height / 2}" rx="${piece.width / 2}" ry="${piece.height / 2}" fill="${piece.color}"/>`,
  );
  const words = [brand, name].map(
    ({ text, color: ink, left, top, width, height }) =>
      `<text x="${left + width / 2}" y="${top + height * 0.85}" font-size="${height * 1.05}" font-weight="900" font-family="Geist, sans-serif" text-anchor="middle" textLength="${width}" lengthAdjust="spacingAndGlyphs" fill="${ink}">${text}</text>`,
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none"><rect width="100" height="100" fill="${color}"/>${shapes.join("")}${words.join("")}</svg>`;
}
