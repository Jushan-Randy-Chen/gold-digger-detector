export const profiles = [
  {
    handle: 'Series A · Chloe',
    bio: 'Series A fiancée seeking a yacht 💎\nOur vesting cliff is the first date.\nBottle service for the cap table 🥂',
  },
  {
    handle: 'Bootstrapped · Dana',
    bio: 'Dutch treat at the farmer’s market.\nMeal prep before hiking.\nCoffee walk to the library.',
  },
  {
    handle: 'Side Project · Maya',
    bio: 'Pitch deck, brunch & espresso martini.\nSplits Uber for rooftop views.\nThrift queen in a pitch meeting.',
  },
];

const weights = {
  'series a fiancée': 10, 'vesting cliff': 8, 'equity split': 6, rsu: 5,
  'stock options': 6, prenup: 3, 'founder wife': 7, 'unicorn wedding': 9,
  'cap table': 6, 'liquidity event': 8, 'soft cliff': 4, 'board seat': 5,
  'split equity fairly': -8, 'ramen profitable dating': -9,
  'passenger princess': 12, 'treat me right': 5, yacht: 6, 'bottle service': 6,
  'soft life': 5, rolex: 7, designer: 5, venmo: 4, cashapp: 4, sugar: 5,
  'first class': 7, 'private jet': 10, spoiled: 6, brunch: 3, 'espresso martini': 4,
  'rooftop views': 2, 'splits uber': -3,
  'split the bill': -10, dutch: -6, 'meal prep': -4, 'coffee walk': -5,
  'book club': -3, hiking: -3, thrift: -4, potluck: -5, library: -3, "farmer's market": -7,
};

const cues = Object.entries(weights).map(([label, delta]) => {
  const pattern = label === 'rsu' ? 'rsus?' : label.replaceAll(' ', '[\\s_-]*').replace("'", "['’]?").replace('fiancée', 'fianc[ée]e');
  return {
    id: label.replaceAll(' ', '-'), label, delta, scienceTag: delta > 0 ? 'SCIENCE: MYTH' : 'SCIENCE: VIBES ONLY',
    re: new RegExp('\\b' + pattern + '\\b', 'gi'),
  };
});
cues.push(
  { id: 'emoji', label: 'Luxury emoji', delta: 1, scienceTag: 'SCIENCE: MEME', re: /[💎🥂🛥💸🛍✈🍾👜]\uFE0F?/gu },
  { id: 'density', label: 'Hashtag overload', delta: 4, scienceTag: 'SCIENCE: MEME', re: /#[\p{L}\p{N}_]+/gu },
);

export function scoreBio(text = '') {
  const baseline = 50;
  let total = baseline;
  const signals = new Map();
  const lines = [];
  for (const line of text.split(/\r\n?|\n/)) {
    const reasons = [];
    let change = 0;
    for (const { re, ...cue } of cues) {
      const matches = line.match(re);
      const density = cue.id === 'density';
      if (!matches || (density && matches.length < 3)) continue;
      const delta = cue.delta * (density ? 1 : matches.length);
      const signal = signals.get(cue.id) ?? { ...cue, delta: 0, matches: [] };
      signal.delta += delta;
      for (const match of matches) signal.matches.push(match);
      signals.set(cue.id, signal);
      change += delta;
      reasons.push(cue.label);
    }
    total += change;
    if (change) lines.push({ line, delta: change, reasons });
  }

  const score = Math.min(100, Math.max(0, total));
  const topLines = lines.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, 3);
  const [verdict, subtitle] = score > 50
    ? ['Champagne-Funded', 'The prenup just raised a Series B.']
    : score < 50
      ? ['Splits the Check', 'Two spoons. Equal equity in dessert.']
      : ['Dutch-Treat Neutral', 'The board has tabled the second date.'];
  return { score, baseline, verdict, subtitle, signals: [...signals.values()], topLines };
}
