// Fictional "how much do students like this dish" scores (1–5) used ONLY to generate simulated data.
export const DISH_POP: Record<string, number> = {
  lauki: 1.6,
  karela: 1.5,
  tinda: 1.7,
  'mix veg': 2.6,
  'kadhi pakoda': 2.4,
  'aloo gobhi': 2.8,
  'soya chaap': 3.6,
  chole: 3.9,
  rajma: 3.8,
  'paneer bhurji': 4.0,
  'paneer butter masala': 4.4,
  'veg biryani': 4.6,
  'veg pulao': 3.5,
  'egg curry': 4.0,
  'chicken curry': 4.5,
  'pav bhaji': 4.3,
  'veg fried rice': 3.9,
  manchurian: 4.1,
  dal: 3.0,
  'dal tadka': 3.4,
  rice: 3.3,
  'jeera rice': 3.5,
  pulao: 3.5,
  roti: 3.2,
  naan: 3.8,
  salad: 3.0,
  papad: 3.2,
  curd: 3.4,
  raita: 3.4,
  kheer: 4.4,
  'gulab jamun': 4.6,
  'ice cream': 4.7,
};

export function dishPop(name: string): number {
  return DISH_POP[name.toLowerCase().trim()] ?? 3.2;
}

/** First dish is treated as the main sabzi and carries half the weight. */
export function menuScore(dishes: string[]): number {
  if (!dishes.length) return 3;
  const main = dishPop(dishes[0]);
  const rest = dishes.slice(1);
  const restAvg = rest.length ? rest.reduce((s, d) => s + dishPop(d), 0) / rest.length : main;
  return 0.5 * main + 0.5 * restAvg;
}

export const HOSTEL_SCORE_BIAS: Record<string, number> = { bh1: 0.1, bh2: -0.1, gh1: 0 };
