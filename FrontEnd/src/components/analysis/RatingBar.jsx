import { COLORS, RATINGS, percent, totalOf } from "../../utils/analysis";

export function StackedBar({ counts, height = "h-3" }) {
  const total = totalOf(counts);
  if (!total) {
    return <div className={`${height} w-full rounded-full bg-slate-100`} title="No feedback submitted yet" />;
  }
  return (
    <div className={`flex ${height} w-full overflow-hidden rounded-full bg-slate-100`}>
      {RATINGS.map((r) =>
        counts[r] ? (
          <div
            key={r}
            className={COLORS[r]}
            style={{ width: `${(counts[r] / total) * 100}%` }}
            title={`${r}: ${percent(counts[r], total)}%`}
          />
        ) : null
      )}
    </div>
  );
}

export function Legend({ counts, asPercent = false }) {
  const total = totalOf(counts);
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-600">
      {RATINGS.map((r) => (
        <span key={r} className="inline-flex items-center gap-1.5">
          <span className={`h-2.5 w-2.5 rounded-full ${COLORS[r]}`} />
          {r}
          <b className="text-slate-900">{asPercent ? `${percent(counts[r] || 0, total)}%` : counts[r] || 0}</b>
        </span>
      ))}
    </div>
  );
}
