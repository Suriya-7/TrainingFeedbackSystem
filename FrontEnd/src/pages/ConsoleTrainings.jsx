import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Search, GraduationCap, Clock, CheckCircle2, Layers, UserRound, CalendarDays, Trash2, Plus, Users } from "lucide-react";
import { toast } from "react-toastify";
import Swal from "sweetalert2";

import AdminLayout from "../components/layout/AdminLayout";
import Button from "../components/ui/Button";
import StatCard from "../components/ui/StatCard";
import StatusBadge from "../components/ui/StatusBadge";
import ProgressBar from "../components/ui/ProgressBar";
import EmptyState from "../components/ui/EmptyState";
import PlantTag from "../components/ui/PlantTag";
import { Skeleton } from "../components/ui/Skeleton";
import { getAllTrainings, deleteTraining } from "../services/consoleApi";
import { formatDate, plantLabel, PLANTS } from "../utils/format";
import { adminPaths } from "../utils/adminPaths";

const FILTERS = [
  { key: "open", label: "Ongoing" },
  { key: "done", label: "Completed" },
  { key: "all", label: "All" },
];

function ConsoleTrainings() {
  const navigate = useNavigate();
  const paths = adminPaths();
  const [trainings, setTrainings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("open");
  const [plant, setPlant] = useState("");
  const [deleting, setDeleting] = useState(null);

  useEffect(() => {
    getAllTrainings()
      .then((res) => setTrainings(res.data))
      .catch((err) => toast.error(err.response?.data?.message || "Could not load trainings."))
      .finally(() => setLoading(false));
  }, []);

  const rows = useMemo(
    () =>
      trainings.map((t) => {
        const pending = Number(t.PENDING_COUNT || 0);
        const completed = Number(t.COMPLETED_COUNT || 0);
        const total = pending + completed;
        const ongoing = !(pending === 0 && total > 0);
        return { ...t, pending, completed, total, ongoing, pct: total ? (completed / total) * 100 : 0 };
      }),
    [trainings]
  );

  const totals = useMemo(
    () => ({
      ongoing: rows.filter((r) => r.ongoing).length,
      pending: rows.reduce((s, r) => s + r.pending, 0),
      completed: rows.reduce((s, r) => s + r.completed, 0),
    }),
    [rows]
  );

  // How many trainings each plant has run (all time) and how many are still ongoing.
  const byPlant = useMemo(
    () =>
      PLANTS.map((p) => {
        const mine = rows.filter((r) => r.PLANT_CODE === p);
        return { plant: p, total: mine.length, ongoing: mine.filter((r) => r.ongoing).length };
      }),
    [rows]
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (plant && r.PLANT_CODE !== plant) return false;
      if (filter === "open" && !r.ongoing) return false;
      if (filter === "done" && r.ongoing) return false;
      if (!q) return true;
      return (
        String(r.TRAINING_NAME).toLowerCase().includes(q) ||
        String(r.TRAINER_NAME || "").toLowerCase().includes(q) ||
        String(r.TRAINER_COMPANY || "").toLowerCase().includes(q) ||
        String(r.TRAINER_EMPLOYEE_NO).toLowerCase().includes(q)
      );
    });
  }, [rows, query, filter, plant]);

  const handleDelete = async (t) => {
    const confirm = await Swal.fire({
      title: `Delete “${t.TRAINING_NAME}”?`,
      html: `This removes the training and all ${t.total} assignment${t.total === 1 ? "" : "s"} for ${plantLabel(
        t.PLANT_CODE
      )}${t.completed ? `, including <b>${t.completed}</b> submitted feedback form${t.completed === 1 ? "" : "s"}` : ""}. This cannot be undone.<br/><br/>Type <b>DELETE</b> to confirm.`,
      icon: "warning",
      input: "text",
      inputPlaceholder: "DELETE",
      showCancelButton: true,
      confirmButtonText: "Delete training",
      confirmButtonColor: "#dc2626",
      cancelButtonColor: "#64748b",
      customClass: { popup: "!rounded-3xl" },
      preConfirm: (value) => {
        if (String(value).trim().toUpperCase() !== "DELETE") {
          Swal.showValidationMessage("Type DELETE to confirm");
          return false;
        }
        return true;
      },
    });
    if (!confirm.isConfirmed) return;

    try {
      setDeleting(t.TRAINING_ID);
      await deleteTraining(t.TRAINING_ID);
      setTrainings((prev) => prev.filter((x) => x.TRAINING_ID !== t.TRAINING_ID));
      toast.success("Training deleted.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not delete the training.");
    } finally {
      setDeleting(null);
    }
  };

  return (
    <AdminLayout
      title="Trainings"
      subtitle="Current trainings across all three plants. Open one to see who finished and who has not."
      actions={
        <Button icon={Plus} onClick={() => navigate(paths.newTraining)}>
          Assign training
        </Button>
      }
    >
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard icon={GraduationCap} label="Ongoing trainings" value={loading ? "–" : totals.ongoing} />
        <StatCard icon={Clock} label="Pending responses" value={loading ? "–" : totals.pending} tone="amber" />
        <StatCard icon={CheckCircle2} label="Completed responses" value={loading ? "–" : totals.completed} tone="green" />
        <StatCard icon={Layers} label="All trainings" value={loading ? "–" : rows.length} tone="slate" />
      </div>

      {/* Frequency by plant (tap to filter) */}
      <div className="mt-4 grid grid-cols-3 gap-3 sm:gap-4">
        {byPlant.map((p) => (
          <button
            key={p.plant}
            onClick={() => setPlant((cur) => (cur === p.plant ? "" : p.plant))}
            className={`rounded-2xl border p-3.5 text-left shadow-card transition sm:p-4 ${
              plant === p.plant ? "border-brand-500 bg-brand-50" : "border-slate-200 bg-white hover:border-brand-300"
            }`}
          >
            <PlantTag code={p.plant} />
            <p className="mt-2 text-xl font-bold tracking-tight text-slate-900">{loading ? "–" : p.total}</p>
            <p className="text-xs text-slate-500">{loading ? "" : `${p.ongoing} ongoing`}</p>
          </button>
        ))}
      </div>

      <div className="mt-7 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative md:w-80">
          <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search training or trainer"
            aria-label="Search trainings"
            className="h-12 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 text-base placeholder:text-slate-400 transition focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100 md:h-11 md:text-sm"
          />
        </div>
        <div className="inline-flex self-start rounded-xl bg-slate-100 p-1">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={`h-9 rounded-lg px-4 text-sm font-medium transition ${
                filter === f.key ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5">
        {loading ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-44 rounded-2xl" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <EmptyState
            icon={Search}
            title={rows.length === 0 ? "No trainings yet" : "Nothing matches"}
            text={rows.length === 0 ? "Trainings assigned by any plant will show up here." : "Try a different search, plant or filter."}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visible.map((t) => (
              <div key={t.TRAINING_ID} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="line-clamp-2 text-base font-semibold leading-snug text-slate-900">
                    <Link to={paths.detail(t.TRAINING_ID)} className="hover:text-brand-700">
                      {t.TRAINING_NAME}
                    </Link>
                  </h2>
                  <PlantTag code={t.PLANT_CODE} />
                </div>

                <div className="mt-3 space-y-1.5 text-sm text-slate-500">
                  <p className="flex items-center gap-2">
                    <UserRound size={14} className="shrink-0" />
                    <span className="truncate">
                      {t.TRAINER_NAME || t.TRAINER_EMPLOYEE_NO}
                      {t.TRAINER_NAME && (t.TRAINER_IS_EXTERNAL ? t.TRAINER_COMPANY : t.TRAINER_EMPLOYEE_NO) && (
                        <span className="text-slate-400"> · {t.TRAINER_IS_EXTERNAL ? t.TRAINER_COMPANY : t.TRAINER_EMPLOYEE_NO}</span>
                      )}
                    </span>
                  </p>
                  <p className="flex items-center gap-2">
                    <CalendarDays size={14} className="shrink-0" />
                    {formatDate(t.CREATED_AT)}
                  </p>
                </div>

                <div className="mt-5">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-600">
                      {t.completed} of {t.total} completed
                    </span>
                    <StatusBadge status={t.ongoing ? "progress" : "completed"} />
                  </div>
                  <ProgressBar value={t.pct} />
                  {t.pending > 0 && <p className="mt-2 text-xs text-amber-700">{t.pending} pending</p>}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                  <Button size="sm" variant="secondary" icon={Users} onClick={() => navigate(paths.detail(t.TRAINING_ID))}>
                    View members
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={Trash2}
                    loading={deleting === t.TRAINING_ID}
                    onClick={() => handleDelete(t)}
                    className="!text-red-600 hover:!bg-red-50"
                  >
                    Delete
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}

export default ConsoleTrainings;
