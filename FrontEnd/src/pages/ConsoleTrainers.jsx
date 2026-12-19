import { useEffect, useMemo, useState } from "react";
import { Search, UserCog, Building } from "lucide-react";
import { toast } from "react-toastify";

import AdminLayout from "../components/layout/AdminLayout";
import EmptyState from "../components/ui/EmptyState";
import PlantTag from "../components/ui/PlantTag";
import { Skeleton } from "../components/ui/Skeleton";
import { getTrainers } from "../services/trainerApi";
import { formatDate, initials, plantLabel, PLANTS } from "../utils/format";

// Master admin: read-only view of the shared trainer list (HR manages it).
function ConsoleTrainers() {
  const [trainers, setTrainers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");

  useEffect(() => {
    getTrainers()
      .then((res) => setTrainers(res.data))
      .catch((err) => toast.error(err.response?.data?.message || "Could not load trainers."))
      .finally(() => setLoading(false));
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return trainers.filter((t) => {
      if (filter === "EXTERNAL" && t.trainerType !== "EXTERNAL") return false;
      if (filter && filter !== "EXTERNAL" && t.plantCode !== filter) return false;
      if (!q) return true;
      return (
        String(t.fullName || "").toLowerCase().includes(q) ||
        String(t.employeeNo || "").toLowerCase().includes(q) ||
        String(t.company || "").toLowerCase().includes(q) ||
        String(t.department || "").toLowerCase().includes(q)
      );
    });
  }, [trainers, query, filter]);

  const chips = [
    { key: "", label: "All" },
    ...PLANTS.map((p) => ({ key: p, label: plantLabel(p) })),
    { key: "EXTERNAL", label: "External" },
  ];

  return (
    <AdminLayout title="Trainers" subtitle={`${loading ? "…" : trainers.length} active trainers across all plants. HR manages this list.`}>
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative md:w-80">
          <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, number or company"
            aria-label="Search trainers"
            className="h-12 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 text-base placeholder:text-slate-400 transition focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100 md:h-11 md:text-sm"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <button
              key={c.key || "all"}
              type="button"
              onClick={() => setFilter(c.key)}
              className={`h-9 rounded-full px-3.5 text-xs font-semibold transition ${
                filter === c.key ? "bg-brand-700 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5">
        {loading ? (
          <div className="grid gap-3 md:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-20 rounded-2xl" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <EmptyState
            icon={UserCog}
            title={trainers.length === 0 ? "No trainers yet" : "Nothing matches"}
            text={trainers.length === 0 ? "Trainers added by HR will show up here." : "Try a different search or filter."}
          />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {visible.map((t) => {
              const external = t.trainerType === "EXTERNAL";
              return (
                <div key={t.employeeNo} className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-bold text-brand-800">
                    {external ? <Building size={18} /> : initials(t.fullName || t.employeeNo)}
                  </div>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                      <span className="truncate">{t.fullName || t.employeeNo}</span>
                      {external ? (
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-inset ring-amber-600/15">
                          External
                        </span>
                      ) : (
                        <PlantTag code={t.plantCode} />
                      )}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {external ? t.company || "—" : `${t.employeeNo} · ${t.department || "—"}`}
                    </p>
                    <p className="text-xs text-slate-400">
                      Added {formatDate(t.createdAt)}
                      {t.addedByPlant ? ` by ${plantLabel(t.addedByPlant)}` : ""}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}

export default ConsoleTrainers;
