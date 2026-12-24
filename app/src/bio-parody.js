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

export const surpriseBios = [
  'Term sheet before texting back.\nTasting menu, then a private jet 🥂\nMy exit strategy has a dress code.\nSoft life, hard launch, one yacht 💎',
  'GPU rich, emotionally rate-limited.\nSeeking an angel investor with a yacht 🛥️\nYour liquidity event or mine?',
  'Founder mode at brunch.\nFirst class or I take the meeting remotely ✈️\nLove language: uncapped notes.',
  'Looking for a bridge round and someone who owns a corkscrew.\nWill bring vibes. Vibes are pre-revenue.',
  'Acquihire me from this group chat.\nEspresso martini in hand, due diligence done.\nSwipe right to join the waitlist.',
  'Open source heart, closed source fries.\nI fork recipes and never merge upstream.',
  'GPU poor, soup rich.\nLeftovers are just caching.\nPublic transit is my chauffeur.',
  'I will go halves on the parking meter.\nShared spreadsheet by date two.\nPotluck and leftovers by date three.',
  'On the free tier of everything, including therapy podcasts.\nLet’s touch grass. It has no paywall.\nThen a coffee walk, bring your own coffee.',
  'Board seat available: it is a kayak.\nHiking, then a tasting menu of trail mix.',
  'My standup is at 9. So is my bedtime.\nI debug lamps.\nAsk me about my second-best spoon.',
  'Split the bill, split the dessert, split the atom.\nThrift tuxedo, library card, exact change.\nDutch treat at the potluck.\nLeftovers and meal prep are my nightlife.',
];

const weights = {
  'series a fiancé(e)': 10, 'vesting cliff': 8, 'equity split': 6, rsu: 5,
  'stock options': 6, prenup: 3, 'founder spouse': 7, 'unicorn wedding': 9,
  'cap table': 6, 'liquidity event': 8, 'soft cliff': 4, 'board seat': 5,
  'split equity fairly': -8, 'ramen profitable dating': -9,
  'passenger royalty': 12, 'treat me right': 5, yacht: 6, 'bottle service': 6,
  'soft life': 5, rolex: 7, 'designer goods': 5, venmo: 4, 'cash app': 4, sugar: 5,
  'first class': 7, 'private jet': 10, spoiled: 6, brunch: 3, 'espresso martini': 4,
  'rooftop views': 2, 'splits uber': -3,
  'split the bill': -10, 'dutch treat': -6, 'meal prep': -4, 'coffee walk': -5,
  'book club': -3, hiking: -3, thrift: -4, potluck: -5, library: -3, "farmer's market": -7,
  'term sheet': 6, 'exit strategy': 7, 'angel investor': 6, 'gpu rich': 8,
  'founder mode': 4, 'tasting menu': 5, 'bridge round': 5, acquihire: 7,
  'gpu poor': -6, 'free tier': -7, 'open source': -5, 'touch grass': -4,
  'go halves': -8, 'shared spreadsheet': -4, 'public transit': -5, leftovers: -4,
};

// [lowest score, title, punchline, first-person line for sharing]
const tiers = [
  [90, 'Post-Money Soulmate', 'Love is patient. The lead investor is not.', 'My love language is a wire transfer.'],
  [75, 'Champagne-Funded', 'The prenup just raised a Series B.', 'My bio just raised a Series B.'],
  [56, 'Seed-Stage Soft Life', 'Pre-revenue. Post-brunch.', 'I am pre-revenue and post-brunch.'],
  [45, 'Dutch-Treat Neutral', 'The board has tabled the second date.', 'The board has tabled my second date.'],
  [30, 'Ramen Profitable', 'Will upgrade to guacamole after the pilot.', 'I add guacamole after a successful pilot.'],
  [15, 'Splits the Check', 'Two spoons. Equal equity in dessert.', 'Two spoons, equal equity in dessert.'],
  [0, 'Brought Exact Change', 'Itemized the tap water.', 'I itemized the tap water.'],
];
export const verdictFor = score => {
  const [, verdict, subtitle, brag] = tiers.find(([min]) => score >= min);
  return { verdict, subtitle, brag };
};

// Patterns for labels that need more than an optional plural s. A space matches any gap or none.
// Gendered pairs share one cue, and nationality alone never counts.
const forms = {
  'series a fiancé(e)': 'series a fianc[ée]e?s?',
  'founder spouse': "founder(?:'?s)? (?:wife|wives|husbands?|spouses?)",
  'passenger royalty': 'passenger prince(?:ss)?(?:e?s)?',
  'dutch treat': '(?:dutch treat|(?:go|goes|going|gone|went) dutch)',
  'designer goods': 'designer (?:(?:hand)?bags?|purses?|shoes?|heels?|sneakers?|clothes|clothing|jeans|sunglasses|perfume|luggage|wardrobe|labels?|everything)',
  "farmer's market": "farmer(?:'?s|s')? markets?",
  'split the bill': 'split(?:s|ting)? (?:the |every )?(?:bills?|checks?)',
  'splits uber': 'split(?:s|ting)? (?:the |an |our )?ubers?',
  'split equity fairly': 'split(?:s|ting)? equity fairly',
  'go halves': '(?:go|goes|going|gone|went) halves',
  'touch grass': 'touch(?:es|ing|ed)? grass',
  'treat me right': 'treats? me right',
  'exit strategy': 'exit strateg(?:y|ies)',
  'stock options': 'stock options?', 'rooftop views': 'rooftop views?', leftovers: 'leftovers?',
  'meal prep': 'meal prep(?:s|ped|ping)?', prenup: 'pre nups?', rolex: 'rolex(?:es)?', brunch: 'brunch(?:es)?',
  thrift: 'thrift(?:s|ed|ing)?', acquihire: 'acqui hire[sd]?', 'open source': 'open sourced?',
  // Plurals here mean something else: food labels, coursework, code.
  sugar: 'sugar', 'first class': 'first class', library: 'library',
};
const letter = '[\\p{L}\\p{N}\\p{M}]';
const before = '(?:my|the|love|team|daily|sunday|weekend)', after = '(?:life|lifestyle|vibes?|lovers?|goals|season|szn|time|days?|nights?|dates?)';

const cues = Object.entries(weights).map(([label, delta]) => {
  const words = (forms[label] ?? label + 's?').replaceAll(' ', '[\\s_\\p{Pd}]*').replaceAll("'", "['’‘ʼ]");
  return {
    id: label.replaceAll(' ', '-'), label, delta,
    re: new RegExp(`(?<!${letter})${words}(?!${letter})|(?<=#${before}*)${words}(?=${after}*(?!${letter}))`, 'giu'),
  };
});
cues.push(
  { id: 'emoji', label: 'Luxury emoji', delta: 1, re: /[💎🥂🛥💸🛍✈🍾👜]\uFE0F?/gu },
  { id: 'density', label: 'Hashtag overload', delta: 4, re: /#[\p{L}\p{N}_]+/gu },
);

export function scoreBio(text = '') {
  const baseline = 50;
  let total = baseline;
  const signals = new Map();
  const lines = [];
  for (const line of text.split(/\r\n?|\n/)) {
    const reasons = [];
    const plain = line.normalize('NFC');
    let change = 0;
    for (const { re, ...cue } of cues) {
      const matches = plain.match(re);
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
  return { score, baseline, ...verdictFor(score), signals: [...signals.values()], topLines };
}

export const bioShareText = ({ score, verdict, brag }) => `${score}/100. ${verdict}. ${brag} (Parody)`;
