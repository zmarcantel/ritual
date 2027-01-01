// What an AI could say about the bags of roasters that don't exist. Like real answers, they're a little off: "Harbor" isn't quite in the
// middle, and the words on the gingerbread box are on top of each other.

export const LOOKS = {
  /** Lettering up the side, and a label in the shape of an arch. */
  sideways: {
    shape: "bag",
    color: "#F48FC9",
    areas: [
      {
        color: "#8A1E3F",
        points: [
          [13.5, 22],
          [31.5, 22],
          [37, 36],
          [19, 100],
          [0, 100],
          [0, 48],
        ],
      },
    ],
    label: { color: "#4C9CEB", shape: "arch", left: 32.4, top: 30.6, width: 58.2, height: 61.1 },
    art: [
      { color: "#4B2A7B", shape: "ellipse", left: 46, top: 38, width: 13, height: 13 },
      { color: "#B77BE0", shape: "ellipse", left: 58, top: 36, width: 15, height: 15 },
    ],
    brand: {
      text: "LANTERM",
      color: "#F6EEE4",
      lettering: "heavy",
      direction: "up",
      left: 9,
      top: 22,
      width: 21,
      height: 75,
    },
    name: { text: "LAS FLORES", color: "#FFFFFF", lettering: "heavy", left: 38.7, top: 56, width: 46, height: 14 },
  },
  /** A round sticker in front of a boat. */
  sticker: {
    shape: "bag",
    color: "#1A9DB0",
    areas: [
      {
        color: "#157F90",
        points: [
          [0, 70],
          [100, 64],
          [100, 100],
          [0, 100],
        ],
      },
    ],
    label: { color: "#F5F3EC", shape: "circle", left: 5, top: 50, width: 36, height: 33 },
    art: [
      {
        color: "#F2E2C0",
        shape: "polygon",
        points: [
          [52, 26],
          [52, 52],
          [78, 52],
        ],
      },
      {
        color: "#E8692B",
        shape: "polygon",
        points: [
          [28, 56],
          [88, 56],
          [76, 70],
          [38, 70],
        ],
      },
    ],
    brand: {
      text: "HARBOR",
      color: "#F5C016",
      lettering: "heavy",
      direction: "across",
      left: 31,
      top: 10,
      width: 48,
      height: 9,
    },
    name: { text: "KIENI", color: "#157F90", lettering: "heavy", left: 8, top: 61, width: 30, height: 9 },
  },
  /** Dark, and straight on the bag. */
  script: {
    shape: "bag",
    color: "#3B3443",
    areas: [],
    label: null,
    art: [],
    brand: {
      text: "Nightfall",
      color: "#FFFFFF",
      lettering: "script",
      direction: "across",
      left: 12,
      top: 26,
      width: 75,
      height: 26,
    },
    name: { text: "DECAF", color: "#C9A46A", lettering: "plain", left: 30, top: 69, width: 40, height: 6 },
  },
  serif: {
    shape: "box",
    color: "#A39B7E",
    areas: [],
    label: null,
    art: [],
    brand: {
      text: "NORTHSIDE",
      color: "#EAE5D0",
      lettering: "serif",
      direction: "across",
      left: 11,
      top: 41,
      width: 74,
      height: 17,
    },
    name: { text: "huila", color: "#EAE5D0", lettering: "blackletter", left: 33, top: 17, width: 32, height: 8 },
  },
  /** Its words are on top of each other. */
  overlapping: {
    shape: "tin",
    color: "#37A8E4",
    areas: [
      {
        color: "#F5D3A0",
        points: [
          [0, 92],
          [100, 92],
          [100, 100],
          [0, 100],
        ],
      },
    ],
    label: null,
    art: [{ color: "#9B6FD4", shape: "ellipse", left: 41, top: 25, width: 20, height: 18 }],
    brand: {
      text: "Old Mill",
      color: "#E8532B",
      lettering: "narrow",
      direction: "across",
      left: 20,
      top: 50,
      width: 60,
      height: 20,
    },
    name: { text: "Tarrazu", color: "#4B2010", lettering: "heavy", left: 27, top: 56, width: 50, height: 32 },
  },
} as const;
