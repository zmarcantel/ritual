// Chosen for a wide screen in a dark kitchen. The museum has put them in the public domain, and lets any page read their pictures.

declare const isPaintingId: unique symbol;
/** The museum's own number for it. */
export type PaintingId = number & { readonly [isPaintingId]: true };

export interface Painting {
  readonly id: PaintingId;
  readonly title: string;
  readonly artist: string;
  readonly year: string;
  /** What the museum calls its picture. */
  readonly file: string;
}

const painting = (id: number, title: string, artist: string, year: string, file: string): Painting => ({
  id: id as PaintingId,
  title,
  artist,
  year,
  file,
});

/** They come ten at a time, in this order, so each ten has some of everything. */
export const PAINTINGS: readonly Painting[] = [
  painting(10481, "Heart of the Andes", "Frederic Edwin Church", "1859", "DT78"),
  painting(11050, "Approaching Thunder Storm", "Martin Johnson Heade", "1859", "DP248013"),
  painting(10945, "Isola Bella in Lago Maggiore", "Sanford Robinson Gifford", "1871", "DT1550"),
  painting(10150, "Merced River, Yosemite Valley", "Albert Bierstadt", "1866", "DT2961"),
  painting(11112, "Camp Fire", "Winslow Homer", "1880", "DT2829"),
  painting(10497, "View from Mount Holyoke (The Oxbow)", "Thomas Cole", "1836", "DP-12550-001"),
  painting(11053, "Newburyport Meadows", "Martin Johnson Heade", "ca. 1876–81", "DT2050"),
  painting(10151, "Mountain Scene", "Albert Bierstadt", "1880–90", "DT9506"),
  painting(10480, "The Aegean Sea", "Frederic Edwin Church", "ca. 1877", "ap02.23"),
  painting(10584, "Pompton Plains, New Jersey", "Jasper Francis Cropsey", "1867", "DT214222"),
  painting(10154, "The Rocky Mountains, Lander's Peak", "Albert Bierstadt", "1863", "DT82"),
  painting(10947, "Tivoli", "Sanford Robinson Gifford", "1870", "DT1549"),
  painting(10496, "The Mountain Ford", "Thomas Cole", "1846", "DT216681"),
  painting(11121, "Flower Garden and Bungalow, Bermuda", "Winslow Homer", "1899", "DP-21451-001"),
  painting(10482, "The Parthenon", "Frederic Edwin Church", "1871", "DT1540"),
  painting(10149, "Canadian Rockies (Lake Louise)", "Albert Bierstadt", "ca. 1889", "DT7282"),
  painting(10501, "View on the Catskill, Early Autumn", "Thomas Cole", "1836–37", "DT2639"),
  painting(11051, "Hummingbird and Apple Blossoms", "Martin Johnson Heade", "1875", "DT9511"),
  painting(10155, "Sea Cove", "Albert Bierstadt", "ca. 1880–90", "DT9508"),
  painting(10500, "A View near Tivoli (Morning)", "Thomas Cole", "1832", "DT208249"),
];

/** Its older address leads here too, but in a way that a browser doesn't follow for a page. */
export const addressOf = ({ file }: Painting): string =>
  `https://images2.metmuseum.org/CRDImages/ad/original/${file}.jpg`;

export const paintingWith = (id: PaintingId): Painting | undefined => PAINTINGS.find((each) => each.id === id);

/** The next ones after `last`, and from the beginning once they're over. */
export function paintingsAfter(
  last: PaintingId | undefined,
  hidden: readonly PaintingId[],
  count: number,
): readonly Painting[] {
  const start = PAINTINGS.findIndex(({ id }) => id === last) + 1;
  return [...PAINTINGS.slice(start), ...PAINTINGS.slice(0, start)]
    .filter(({ id }) => !hidden.includes(id))
    .slice(0, count);
}
