export const LIMITS = {
  maxPlayers: 6,
  nicknameLength: 24,
  idLength: 40,
  nameLength: 40,
  cardTitleLength: 60,
  cardTextLength: 300,
  descriptionLength: 800,
  cardBackLength: 30,
  /** An uploaded picture as a data URL; the client shrinks uploads well below this. */
  imageLength: 200_000,
  imagesPerTable: 300,
  tagsPerCard: 10,
  copiesPerCard: 60,
  cardsPerDeck: 500,
  decksPerTable: 20,
  zonesPerBoard: 60,
  boardGridSize: 12,
  cardsPerZone: 100,
  attributesPerCard: 10,
  triggersPerBoard: 20,
  rulesPerTrigger: 6,
  combinationsPerBoard: 20,
  cardsPerPlay: 13,
  /** Largest single score change the host can make. */
  scoreStep: 1000,
  /** Smallest and largest card edge, in centimetres. */
  cardSideCm: { min: 2, max: 30 },
} as const;
