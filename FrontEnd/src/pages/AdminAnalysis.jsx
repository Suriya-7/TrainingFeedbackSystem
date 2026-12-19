import { useEffect, useMemo, useState } from "react";
import {
  Search,
  BarChart3,
  ChevronDown,
  TriangleAlert,
  GraduationCap,
  Users,
  ThumbsUp,
  UserRound,
  CalendarDays,
  Star,
  CheckCircle2,
  MessageSquare,
  Lightbulb,
  TrendingUp,
} from "lucide-react";
import { toast } from "react-toastify";

import AdminLayout from "../components/layout/AdminLayout";
import StatCard from "../components/ui/StatCard";
import EmptyState from "../components/ui/EmptyState";
import PlantTag from "../components/ui/PlantTag";
import ProgressBar from "../components/ui/ProgressBar";
import { Skeleton } from "../components/ui/Skeleton";
import { StackedBar, Legend } from "../components/analysis/RatingBar";
import TrendChart from "../components/analysis/TrendChart";
import authService from "../services/authService";
import { getAnalysis, getTrend, getDepartments, getSuggestions } from "../services/analysisApi";
import { formatDate, formatDateTime, plantLabel, PLANTS } from "../utils/format";
import {
  RATINGS,
  ATTENTION_PERCENT,
  totalOf,
  percent,
  lowShare,
  goodShare,
  avgScore,
  emptyCounts,
  mergeOverall,
  fyOptions,
  currentFy,
} from "../utils/analysis";

// Shared by HR (own plant) and the Master admin (all plants, plant-wise).

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "trainings", label: "Trainings" },
  { key: "trainers", label: "Trainers" },
  { key: "departments", label: "Departments" },
];

const METRICS = [
  { key: "trainings", label: "Trainings", unit: "trainings" },
  { key: "assigned", label: "Participants", unit: "participants" },
  { key: "completed", label: "Feedback received", unit: "feedback forms" },
];

const inputCls = "h-9 rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-700";
const searchCls =
  "h-12 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 text-base placeholder:text-slate-400 transition focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100 md:h-11 md:text-sm";

const score = (value) => (value === null ? "–" : value.toFixed(1));

function Segmented({ items, value, onChange }) {
  return (
    <div className="inline-flex max-w-full overflow-x-auto rounded-xl bg-slate-100 p-1">
      {items.map((i) => (
        <button
          key={i.key || "all"}
          type="button"
          onClick={() => onChange(i.key)}
          className={`h-9 shrink-0 rounded-lg px-3.5 text-sm font-medium transition ${
            value === i.key ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
          }`}
        >
          {i.label}
        </button>
      ))}
    </div>
  );
}

function Suggestions({ trainingId }) {
  const [state, setState] = useState({ open: false, loading: false, items: null });

  const toggle = async () => {
    if (state.open) return setState((s) => ({ ...s, open: false }));
    setState((s) => ({ ...s, open: true }));
    if (state.items) return;
    try {
      setState((s) => ({ ...s, loading: true }));
      const res = await getSuggestions(trainingId);
      setState({ open: true, loading: false, items: res.data });
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not load the suggestions.");
      setState({ open: false, loading: false, items: null });
    }
  };

  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={toggle}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:text-brand-900"
      >
        <MessageSquare size={15} />
        {state.open ? "Hide" : "Show"} employee suggestions
        <ChevronDown size={16} className={`transition ${state.open ? "rotate-180" : ""}`} />
      </button>
      {state.open && (
        <div className="mt-3 space-y-2.5">
          {state.loading ? (
            <Skeleton className="h-16 rounded-xl" />
          ) : state.items.length === 0 ? (
            <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-500">No written suggestions for this training.</p>
          ) : (
            state.items.map((s) => (
              <blockquote key={`${s.employeeNo}-${s.submittedAt}`} className="rounded-xl bg-slate-50 px-3.5 py-3 text-sm text-slate-700">
                <p className="whitespace-pre-line">{s.text}</p>
                <footer className="mt-1.5 text-xs text-slate-400">
                  {s.name} · {s.employeeNo}
                  {s.department ? ` · ${s.department}` : ""} · {formatDateTime(s.submittedAt)}
                </footer>
              </blockquote>
            ))
          )}
        </div>
      )}
    </div>
  );
}

function TrainingCard({ t, parameters, showPlant }) {
  const [open, setOpen] = useState(false);
  const total = totalOf(t.overall);
  const low = lowShare(t.overall);
  const flagged = total > 0 && low >= ATTENTION_PERCENT;

  return (
    <div className={`rounded-2xl border bg-white p-5 shadow-card ${flagged ? "border-orange-300" : "border-slate-200"}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold leading-snug text-slate-900">{t.trainingName}</h2>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <UserRound size={13} />
              {t.trainerName || t.trainerNo}
              {t.trainerIsExternal && t.trainerCompany ? ` · ${t.trainerCompany}` : ""}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays size={13} />
              {formatDate(t.createdAt)}
            </span>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          {showPlant && <PlantTag code={t.plantCode} />}
          {flagged && (
            <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-semibold text-orange-700 ring-1 ring-inset ring-orange-600/20">
              <TriangleAlert size={12} /> Needs attention
            </span>
          )}
        </div>
      </div>

      <p className="mt-4 text-sm text-slate-600">
        <b className="text-slate-900">{t.completed}</b> of {t.assigned} filled the form
      </p>

      {total === 0 ? (
        <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-500">No feedback submitted yet.</p>
      ) : (
        <div className="mt-3 space-y-3">
          <StackedBar counts={t.overall} />
          <Legend counts={t.overall} asPercent />
          <p className="text-xs text-slate-500">
            Average score <b className="text-slate-700">{score(avgScore(t.overall))}</b> / 5 · Expectations met:{" "}
            <b className="text-slate-700">{t.expectationYes}</b> of {t.completed} · Will use the skills:{" "}
            <b className="text-slate-700">{t.skillsYes}</b> of {t.completed}
          </p>
        </div>
      )}

      {total > 0 && (
        <>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:text-brand-900"
          >
            {open ? "Hide" : "Show"} breakdown by parameter
            <ChevronDown size={16} className={`transition ${open ? "rotate-180" : ""}`} />
          </button>

          {open && (
            <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[34rem] text-left text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th className="px-3 py-2 font-medium">Parameter</th>
                    {RATINGS.map((r) => (
                      <th key={r} className="px-3 py-2 text-center font-medium">
                        {r}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {parameters.map((p) => {
                    const counts = t.parameters[p.key];
                    return (
                      <tr key={p.key}>
                        <td className="px-3 py-2 font-medium text-slate-700">{p.label}</td>
                        {RATINGS.map((r) => (
                          <td
                            key={r}
                            className={`px-3 py-2 text-center ${
                              (r === "Acceptable" || r === "Poor") && counts[r] ? "font-semibold text-orange-700" : "text-slate-600"
                            }`}
                          >
                            {counts[r] || 0}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="border-t border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-500">
                Numbers are people. Orange means someone rated that parameter Acceptable or Poor.
              </p>
            </div>
          )}
        </>
      )}

      {t.completed > 0 && <Suggestions trainingId={t.trainingId} />}
    </div>
  );
}

function TrendCard({ fy, setFy, plant, isMaster }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [metric, setMetric] = useState("trainings");
  const years = useMemo(() => fyOptions(), []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getTrend({ fy, plant: isMaster ? plant : undefined })
      .then((res) => !cancelled && setData(res))
      .catch((err) => !cancelled && toast.error(err.response?.data?.message || "Could not load the monthly trend."))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [fy, plant, isMaster]);

  const m = METRICS.find((x) => x.key === metric);
  const points = (data?.months || []).map((mo) => ({
    key: mo.key,
    label: mo.label,
    fullLabel: `${mo.label} ${mo.year}`,
    value: mo[metric],
  }));
  const totals = (data?.months || []).reduce(
    (acc, mo) => ({
      trainings: acc.trainings + mo.trainings,
      assigned: acc.assigned + mo.assigned,
      completed: acc.completed + mo.completed,
    }),
    { trainings: 0, assigned: 0, completed: 0 }
  );

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <TrendingUp size={18} className="text-brand-700" /> Monthly trend
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">April to March, by the month the training was assigned.</p>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          Financial year
          <select
            value={fy}
            onChange={(e) => setFy(Number(e.target.value))}
            aria-label="Financial year"
            className={`${inputCls} font-semibold`}
          >
            {years.map((y) => (
              <option key={y.value} value={y.value}>
                {y.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-4">
        <Segmented items={METRICS} value={metric} onChange={setMetric} />
      </div>

      <div className="mt-5">
        {loading || !data ? <Skeleton className="h-64 rounded-xl" /> : <TrendChart points={points} unit={m.unit} />}
      </div>

      {data && !loading && (
        <p className="mt-3 text-sm text-slate-600">
          FY {data.label}: <b className="text-slate-900">{totals.trainings}</b> trainings ·{" "}
          <b className="text-slate-900">{totals.assigned}</b> participants ·{" "}
          <b className="text-slate-900">{totals.completed}</b> feedback forms received
        </p>
      )}
    </section>
  );
}

function AdminAnalysis() {
  const isMaster = authService.getRole() === "SYSTEM";
  const [tab, setTab] = useState("overview");
  const [rows, setRows] = useState([]);
  const [parameters, setParameters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [plant, setPlant] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [fy, setFy] = useState(() => currentFy());

  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("new");
  const [trainerSort, setTrainerSort] = useState("count");
  const [deptSort, setDeptSort] = useState("assigned");
  const [departments, setDepartments] = useState(null);
  const [deptLoading, setDeptLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getAnalysis({ plant: isMaster ? plant : undefined, from: from || undefined, to: to || undefined })
      .then((res) => {
        if (cancelled) return;
        setRows(res.data);
        setParameters(res.parameters);
      })
      .catch((err) => !cancelled && toast.error(err.response?.data?.message || "Could not load the analysis."))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [isMaster, plant, from, to]);

  // Departments are only fetched when that tab is open.
  useEffect(() => {
    if (tab !== "departments") return undefined;
    let cancelled = false;
    setDeptLoading(true);
    getDepartments({ plant: isMaster ? plant : undefined, from: from || undefined, to: to || undefined })
      .then((res) => !cancelled && setDepartments(res.data))
      .catch((err) => !cancelled && toast.error(err.response?.data?.message || "Could not load departments."))
      .finally(() => !cancelled && setDeptLoading(false));
    return () => {
      cancelled = true;
    };
  }, [tab, isMaster, plant, from, to]);

  // ---------- Overview numbers (all trainings in the date range) ----------
  const overview = useMemo(() => {
    const overall = mergeOverall(rows);
    const assigned = rows.reduce((s, r) => s + r.assigned, 0);
    const completed = rows.reduce((s, r) => s + r.completed, 0);
    const expectation = rows.reduce((s, r) => s + r.expectationYes, 0);
    const skills = rows.reduce((s, r) => s + r.skillsYes, 0);
    const flagged = rows.filter((r) => totalOf(r.overall) > 0 && lowShare(r.overall) >= ATTENTION_PERCENT);
    const hasRatings = totalOf(overall) > 0;

    const perParameter = parameters.map((p) => {
      const counts = emptyCounts();
      rows.forEach((r) => RATINGS.forEach((x) => (counts[x] += r.parameters[p.key]?.[x] || 0)));
      return { ...p, avg: avgScore(counts), counts };
    });
    const rated = perParameter.filter((p) => p.avg !== null);
    const weakest = rated.length ? rated.reduce((a, b) => (b.avg < a.avg ? b : a)) : null;

    return {
      trainings: rows.length,
      assigned,
      completed,
      completion: percent(completed, assigned),
      good: goodShare(overall),
      avg: avgScore(overall),
      expectation: percent(expectation, completed),
      skills: percent(skills, completed),
      flagged,
      hasRatings,
      perParameter,
      weakest,
    };
  }, [rows, parameters]);

  // Master "All plants" comparison cards.
  const byPlant = useMemo(
    () =>
      PLANTS.map((p) => {
        const mine = rows.filter((r) => r.plantCode === p);
        return { plant: p, trainings: mine.length, overall: mergeOverall(mine) };
      }),
    [rows]
  );

  // ---------- Trainings tab ----------
  const visibleTrainings = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = rows.filter(
      (r) =>
        !q ||
        String(r.trainingName).toLowerCase().includes(q) ||
        String(r.trainerName || "").toLowerCase().includes(q) ||
        String(r.trainerNo).toLowerCase().includes(q)
    );
    if (sort === "low") {
      return [...list].sort((a, b) => {
        const ta = totalOf(a.overall);
        const tb = totalOf(b.overall);
        if (!ta && !tb) return 0;
        if (!ta) return 1;
        if (!tb) return -1;
        return lowShare(b.overall) - lowShare(a.overall);
      });
    }
    return list;
  }, [rows, query, sort]);

  // ---------- Trainers tab ----------
  const trainers = useMemo(() => {
    const map = new Map();
    rows.forEach((r) => {
      const key = r.trainerNo;
      if (!map.has(key)) {
        map.set(key, {
          key,
          name: r.trainerName || r.trainerNo,
          company: r.trainerIsExternal ? r.trainerCompany : "",
          trainings: 0,
          assigned: 0,
          completed: 0,
          overall: emptyCounts(),
        });
      }
      const t = map.get(key);
      t.trainings += 1;
      t.assigned += r.assigned;
      t.completed += r.completed;
      RATINGS.forEach((x) => (t.overall[x] += r.overall[x] || 0));
    });
    const list = [...map.values()].map((t) => ({ ...t, avg: avgScore(t.overall) }));
    const rank = (a, b, dir) => {
      if (a.avg === null && b.avg === null) return 0;
      if (a.avg === null) return 1;
      if (b.avg === null) return -1;
      return dir * (a.avg - b.avg);
    };
    if (trainerSort === "high") return list.sort((a, b) => rank(a, b, -1));
    if (trainerSort === "low") return list.sort((a, b) => rank(a, b, 1));
    return list.sort((a, b) => b.trainings - a.trainings);
  }, [rows, trainerSort]);

  // ---------- Departments tab ----------
  const sortedDepartments = useMemo(() => {
    const list = [...(departments || [])];
    if (deptSort === "response") return list.sort((a, b) => percent(a.completed, a.assigned) - percent(b.completed, b.assigned));
    return list.sort((a, b) => b.assigned - a.assigned);
  }, [departments, deptSort]);

  return (
    <AdminLayout
      title="Analysis"
      subtitle={
        isMaster
          ? "How employees rated each training, plant by plant."
          : "How employees rated each training of your plant. Fix the ones that need attention."
      }
    >
      {/* Filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Segmented items={TABS} value={tab} onChange={setTab} />
        <div className="flex flex-wrap items-center gap-2.5">
          {isMaster && (
            <Segmented
              items={[{ key: "", label: "All plants" }, ...PLANTS.map((p) => ({ key: p, label: plantLabel(p) }))]}
              value={plant}
              onChange={setPlant}
            />
          )}
          <label className="flex items-center gap-1.5 text-xs text-slate-500">
            From
            <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className={inputCls} />
          </label>
          <label className="flex items-center gap-1.5 text-xs text-slate-500">
            To
            <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className={inputCls} />
          </label>
        </div>
      </div>

      <div className="mt-5">
        {/* ============================ OVERVIEW ============================ */}
        {tab === "overview" && (
          <div className="space-y-5">
            <TrendCard fy={fy} setFy={setFy} plant={plant} isMaster={isMaster} />

            <p className="text-xs text-slate-500">
              The numbers below follow the From / To dates above (all trainings when they are empty).
            </p>

            <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
              <StatCard icon={GraduationCap} label="Trainings" value={loading ? "–" : overview.trainings} />
              <StatCard
                icon={Users}
                label="Forms filled"
                value={loading ? "–" : `${overview.completed} / ${overview.assigned}`}
                tone="slate"
              />
              <StatCard
                icon={CheckCircle2}
                label="Feedback completion"
                value={loading ? "–" : overview.assigned ? `${overview.completion}%` : "–"}
                tone="green"
              />
              <StatCard icon={TriangleAlert} label="Need attention" value={loading ? "–" : overview.flagged.length} tone="amber" />
              <StatCard
                icon={Star}
                label="Average score (of 5)"
                value={loading ? "–" : overview.hasRatings ? score(overview.avg) : "–"}
              />
              <StatCard
                icon={ThumbsUp}
                label="Good or better"
                value={loading ? "–" : overview.hasRatings ? `${overview.good}%` : "–"}
                tone="green"
              />
              <StatCard
                icon={Lightbulb}
                label="Expectations met"
                value={loading ? "–" : overview.completed ? `${overview.expectation}%` : "–"}
                tone="slate"
              />
              <StatCard
                icon={BarChart3}
                label="Will use the skills"
                value={loading ? "–" : overview.completed ? `${overview.skills}%` : "–"}
                tone="slate"
              />
            </div>

            {isMaster && !plant && (
              <div className="grid gap-3 sm:gap-4 md:grid-cols-3">
                {byPlant.map((p) => (
                  <button
                    key={p.plant}
                    type="button"
                    onClick={() => setPlant(p.plant)}
                    className="rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-card transition hover:border-brand-300"
                  >
                    <div className="flex items-center justify-between">
                      <PlantTag code={p.plant} />
                      <span className="text-xs text-slate-500">{loading ? "" : `${p.trainings} trainings`}</span>
                    </div>
                    <div className="mt-3">{loading ? <Skeleton className="h-3" /> : <StackedBar counts={p.overall} />}</div>
                    {!loading && (
                      <p className="mt-2 text-xs text-slate-500">
                        {totalOf(p.overall) ? (
                          <>
                            Average <b className="text-slate-800">{score(avgScore(p.overall))}</b> / 5 · Acceptable + Poor:{" "}
                            <b className="text-slate-800">{lowShare(p.overall)}%</b>
                          </>
                        ) : (
                          "No feedback yet"
                        )}
                      </p>
                    )}
                  </button>
                ))}
              </div>
            )}

            <div className="grid gap-5 lg:grid-cols-2">
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
                <h2 className="text-base font-bold text-slate-900">Average score by parameter</h2>
                <p className="mt-0.5 text-xs text-slate-500">Out of 5. The lowest one is where to improve first.</p>
                {loading ? (
                  <Skeleton className="mt-4 h-40 rounded-xl" />
                ) : !overview.hasRatings ? (
                  <p className="mt-4 rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-500">No feedback submitted yet.</p>
                ) : (
                  <ul className="mt-4 space-y-3.5">
                    {overview.perParameter.map((p) => {
                      const weakest = overview.weakest?.key === p.key;
                      return (
                        <li key={p.key}>
                          <div className="mb-1.5 flex items-center justify-between text-sm">
                            <span className={`font-medium ${weakest ? "text-orange-700" : "text-slate-700"}`}>
                              {p.label}
                              {weakest && <span className="ml-2 text-xs font-semibold">· lowest</span>}
                            </span>
                            <span className="font-semibold text-slate-900">{score(p.avg)}</span>
                          </div>
                          <ProgressBar value={p.avg === null ? 0 : (p.avg / 5) * 100} />
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
                <h2 className="text-base font-bold text-slate-900">Trainings needing attention</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {ATTENTION_PERCENT}% or more of the ratings are Acceptable or Poor.
                </p>
                {loading ? (
                  <Skeleton className="mt-4 h-40 rounded-xl" />
                ) : overview.flagged.length === 0 ? (
                  <p className="mt-4 rounded-xl bg-emerald-50 px-3 py-2.5 text-sm text-emerald-700">
                    Nothing to fix right now.
                  </p>
                ) : (
                  <ul className="mt-4 divide-y divide-slate-100">
                    {[...overview.flagged]
                      .sort((a, b) => lowShare(b.overall) - lowShare(a.overall))
                      .slice(0, 6)
                      .map((t) => (
                        <li key={t.trainingId} className="flex items-center justify-between gap-3 py-2.5">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-slate-900">{t.trainingName}</p>
                            <p className="truncate text-xs text-slate-500">
                              {t.trainerName || t.trainerNo} · {formatDate(t.createdAt)}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-full bg-orange-50 px-2.5 py-1 text-xs font-semibold text-orange-700">
                            {lowShare(t.overall)}% low
                          </span>
                        </li>
                      ))}
                  </ul>
                )}
                {overview.flagged.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSort("low");
                      setTab("trainings");
                    }}
                    className="mt-3 text-sm font-medium text-brand-700 hover:text-brand-900"
                  >
                    See them in the Trainings tab →
                  </button>
                )}
              </section>
            </div>
          </div>
        )}

        {/* ============================ TRAININGS ============================ */}
        {tab === "trainings" && (
          <>
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="relative md:w-80">
                <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search training or trainer"
                  aria-label="Search trainings"
                  className={searchCls}
                />
              </div>
              <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort trainings" className={`${inputCls} self-start`}>
                <option value="new">Newest first</option>
                <option value="low">Lowest rated first</option>
              </select>
            </div>

            <div className="mt-5">
              {loading ? (
                <div className="grid gap-4 xl:grid-cols-2">
                  {[0, 1].map((i) => (
                    <Skeleton key={i} className="h-56 rounded-2xl" />
                  ))}
                </div>
              ) : visibleTrainings.length === 0 ? (
                <EmptyState
                  icon={BarChart3}
                  title={rows.length === 0 ? "No trainings yet" : "Nothing matches"}
                  text={rows.length === 0 ? "Once trainings are assigned and feedback comes in, the analysis shows here." : "Try a different search or date range."}
                />
              ) : (
                <div className="grid gap-4 xl:grid-cols-2">
                  {visibleTrainings.map((t) => (
                    <TrainingCard key={t.trainingId} t={t} parameters={parameters} showPlant={isMaster} />
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {/* ============================ TRAINERS ============================ */}
        {tab === "trainers" && (
          <>
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-slate-500">How each trainer's sessions were rated.</p>
              <select value={trainerSort} onChange={(e) => setTrainerSort(e.target.value)} aria-label="Sort trainers" className={inputCls}>
                <option value="count">Most trainings</option>
                <option value="high">Highest rated</option>
                <option value="low">Lowest rated</option>
              </select>
            </div>
            <div className="mt-4">
              {loading ? (
                <Skeleton className="h-56 rounded-2xl" />
              ) : trainers.length === 0 ? (
                <EmptyState icon={UserRound} title="No trainers to show" text="Trainers appear here once trainings are assigned." />
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-card">
                  <table className="w-full min-w-[44rem] text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-5 py-3">Trainer</th>
                        <th className="px-3 py-3 text-center">Trainings</th>
                        <th className="px-3 py-3 text-center">Participants</th>
                        <th className="px-3 py-3 text-center">Feedback</th>
                        <th className="px-3 py-3 text-center">Avg score</th>
                        <th className="w-48 px-5 py-3">Ratings</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {trainers.map((t) => {
                        const total = totalOf(t.overall);
                        const flagged = total > 0 && lowShare(t.overall) >= ATTENTION_PERCENT;
                        return (
                          <tr key={t.key}>
                            <td className="px-5 py-3.5">
                              <p className="font-medium text-slate-900">{t.name}</p>
                              <p className="text-xs text-slate-500">{t.company || t.key}</p>
                            </td>
                            <td className="px-3 py-3.5 text-center text-slate-700">{t.trainings}</td>
                            <td className="px-3 py-3.5 text-center text-slate-700">{t.assigned}</td>
                            <td className="px-3 py-3.5 text-center text-slate-700">{percent(t.completed, t.assigned)}%</td>
                            <td className={`px-3 py-3.5 text-center font-semibold ${flagged ? "text-orange-700" : "text-slate-900"}`}>
                              {score(t.avg)}
                            </td>
                            <td className="px-5 py-3.5">
                              <StackedBar counts={t.overall} height="h-2.5" />
                              {flagged && <p className="mt-1 text-[11px] font-semibold text-orange-700">{lowShare(t.overall)}% Acceptable / Poor</p>}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}

        {/* ============================ DEPARTMENTS ============================ */}
        {tab === "departments" && (
          <>
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-slate-500">Who gets trained, and who actually fills the feedback form.</p>
              <select value={deptSort} onChange={(e) => setDeptSort(e.target.value)} aria-label="Sort departments" className={inputCls}>
                <option value="assigned">Most assigned</option>
                <option value="response">Lowest response first</option>
              </select>
            </div>
            <div className="mt-4">
              {deptLoading && !departments ? (
                <Skeleton className="h-56 rounded-2xl" />
              ) : sortedDepartments.length === 0 ? (
                <EmptyState icon={Users} title="No data yet" text="Departments appear here once trainings are assigned." />
              ) : (
                <div className={`overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-card transition ${deptLoading ? "opacity-60" : ""}`}>
                  <table className="w-full min-w-[38rem] text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-5 py-3">Department</th>
                        <th className="px-3 py-3 text-center">Employees trained</th>
                        <th className="px-3 py-3 text-center">Assigned</th>
                        <th className="px-3 py-3 text-center">Filled</th>
                        <th className="w-48 px-5 py-3">Response</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sortedDepartments.map((d) => {
                        const pct = percent(d.completed, d.assigned);
                        return (
                          <tr key={d.department}>
                            <td className="px-5 py-3.5 font-medium text-slate-900">{d.department}</td>
                            <td className="px-3 py-3.5 text-center text-slate-700">{d.employees}</td>
                            <td className="px-3 py-3.5 text-center text-slate-700">{d.assigned}</td>
                            <td className="px-3 py-3.5 text-center text-slate-700">{d.completed}</td>
                            <td className="px-5 py-3.5">
                              <div className="flex items-center gap-3">
                                <div className="flex-1">
                                  <ProgressBar value={pct} />
                                </div>
                                <span className="w-10 text-right text-xs font-semibold text-slate-700">{pct}%</span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </AdminLayout>
  );
}

export default AdminAnalysis;
