// Shared by the Analysis page and its chart components.

export const RATINGS = ["Excellent", "Very Good", "Good", "Acceptable", "Poor"];

export const COLORS = {
  Excellent: "bg-emerald-500",
  "Very Good": "bg-lime-400",
  Good: "bg-amber-300",
  Acceptable: "bg-orange-400",
  Poor: "bg-red-500",
};

// Average score is out of 5 (Excellent = 5 ... Poor = 1).
export const SCORE = { Excellent: 5, "Very Good": 4, Good: 3, Acceptable: 2, Poor: 1 };

// A training is flagged when this share (or more) of its ratings are Acceptable or Poor.
export const ATTENTION_PERCENT = 25;

const sum = (a, b) => a + b;
export const totalOf = (counts) => RATINGS.map((r) => counts[r] || 0).reduce(sum, 0);
export const percent = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);
export const lowShare = (counts) => percent((counts.Acceptable || 0) + (counts.Poor || 0), totalOf(counts));
export const goodShare = (counts) =>
  percent((counts.Excellent || 0) + (counts["Very Good"] || 0) + (counts.Good || 0), totalOf(counts));

// Average score out of 5, or null when nobody has rated yet.
export const avgScore = (counts) => {
  const total = totalOf(counts);
  if (!total) return null;
  return RATINGS.reduce((s, r) => s + (counts[r] || 0) * SCORE[r], 0) / total;
};

export const emptyCounts = () => Object.fromEntries(RATINGS.map((r) => [r, 0]));

export function mergeOverall(rows) {
  const out = emptyCounts();
  rows.forEach((row) => RATINGS.forEach((r) => (out[r] += row.overall[r] || 0)));
  return out;
}

// Financial year runs April -> March. The first one the company tracks is 2026-27.
export const FIRST_FY = 2026;
export const fyLabel = (startYear) => `${startYear}-${String(startYear + 1).slice(2)}`;
export const currentFy = (now = new Date()) => Math.max(FIRST_FY, now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1);
export const fyOptions = (now = new Date()) => {
  const list = [];
  for (let y = currentFy(now); y >= FIRST_FY; y--) list.push({ value: y, label: fyLabel(y) });
  return list;
};
