import { useEffect, useState } from "react";
import { Search, ScrollText, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "react-toastify";

import AdminLayout from "../components/layout/AdminLayout";
import Button from "../components/ui/Button";
import EmptyState from "../components/ui/EmptyState";
import Select from "../components/ui/Select";
import { Skeleton } from "../components/ui/Skeleton";
import { getAuditLogs } from "../services/consoleApi";
import { formatDateTime, plantLabel } from "../utils/format";

const PAGE_SIZE = 25;

const ACTOR_FILTERS = [
  { key: "", label: "Everyone" },
  { key: "ADMIN", label: "Admins" },
  { key: "EMPLOYEE", label: "Employees" },
];

// TRAINER_ADDED -> "Trainer added"
const prettyAction = (a = "") => {
  const s = String(a).toLowerCase().replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
};

// camelCase -> "camel case"
const prettyKey = (k) => String(k).replace(/([A-Z])/g, " $1").toLowerCase();

// DETAILS holds JSON text; show it as small "key: value" pairs. Anything else is shown as-is.
const parseDetails = (raw) => {
  if (!raw) return [];
  try {
    const obj = JSON.parse(raw);
    if (obj && typeof obj === "object" && !Array.isArray(obj)) {
      return Object.entries(obj)
        .filter(([, v]) => v !== null && v !== "" && v !== undefined)
        .map(([k, v]) => [prettyKey(k), typeof v === "boolean" ? (v ? "yes" : "no") : String(v)]);
    }
  } catch {
    /* not JSON: fall through */
  }
  return [["", String(raw)]];
};

const actorLabel = (log) => {
  if (log.ACTOR_REF === "MASTER") return "Master";
  if (log.ACTOR_TYPE === "ADMIN") return plantLabel(log.ACTOR_REF) || "Admin";
  return log.ACTOR_REF || "Employee";
};

function ConsoleActivity() {
  const [logs, setLogs] = useState([]);
  const [actions, setActions] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [query, setQuery] = useState("");
  const [search, setSearch] = useState(""); // debounced copy of `query`
  const [actorType, setActorType] = useState("");
  const [action, setAction] = useState("");

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(query.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getAuditLogs({ page, pageSize: PAGE_SIZE, actorType, action, q: search })
      .then((res) => {
        if (cancelled) return;
        setLogs(res.data);
        setTotal(res.total);
        setActions(res.actions);
      })
      .catch((err) => !cancelled && toast.error(err.response?.data?.message || "Could not load the activity log."))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [page, actorType, action, search]);

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <AdminLayout title="Activity log" subtitle="Everything done in the application, newest first." width="max-w-6xl">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative lg:w-80">
          <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search who, what or details"
            aria-label="Search activity"
            className="h-12 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 text-base placeholder:text-slate-400 transition focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100 md:h-11 md:text-sm"
          />
        </div>

        <div className="inline-flex self-start rounded-xl bg-slate-100 p-1">
          {ACTOR_FILTERS.map((f) => (
            <button
              key={f.key || "all"}
              onClick={() => {
                setActorType(f.key);
                setPage(1);
              }}
              className={`h-9 rounded-lg px-4 text-sm font-medium transition ${
                actorType === f.key ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <Select
          aria-label="Filter by action"
          value={action}
          onChange={(e) => {
            setAction(e.target.value);
            setPage(1);
          }}
          className="lg:w-64"
        >
          <option value="">All actions</option>
          {actions.map((a) => (
            <option key={a} value={a}>
              {prettyAction(a)}
            </option>
          ))}
        </Select>
      </div>

      <div className="mt-5 rounded-2xl border border-slate-200 bg-white shadow-card">
        {loading ? (
          <div className="space-y-3 p-5">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        ) : logs.length === 0 ? (
          <div className="p-5 sm:p-6">
            <EmptyState icon={ScrollText} title="No activity found" text="Nothing matches these filters yet." />
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {logs.map((log) => {
              const details = parseDetails(log.DETAILS);
              return (
                <li key={log.LOG_ID} className="flex flex-col gap-2 px-5 py-4 sm:px-6 md:flex-row md:gap-6">
                  <div className="shrink-0 md:w-44">
                    <p className="text-sm font-medium text-slate-900">{formatDateTime(log.CREATED_AT)}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      <span
                        className={`mr-1.5 inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          log.ACTOR_TYPE === "ADMIN" ? "bg-brand-50 text-brand-700" : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {log.ACTOR_TYPE === "ADMIN" ? "Admin" : "Employee"}
                      </span>
                      {actorLabel(log)}
                    </p>
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900">
                      {prettyAction(log.ACTION)}
                      {log.TARGET_TABLE && (
                        <span className="ml-2 text-xs font-normal text-slate-400">
                          {log.TARGET_TABLE}
                          {log.TARGET_ID != null && ` #${log.TARGET_ID}`}
                        </span>
                      )}
                    </p>
                    {details.length > 0 && (
                      <p className="mt-1 break-words text-xs leading-relaxed text-slate-500">
                        {details.map(([k, v], i) => (
                          <span key={i} className="mr-3 inline-block">
                            {k && <span className="text-slate-400">{k}: </span>}
                            {v}
                          </span>
                        ))}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-5 py-3 sm:px-6">
          <p className="text-xs text-slate-500">{total} record{total === 1 ? "" : "s"}</p>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" icon={ChevronLeft} disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>
              Prev
            </Button>
            <span className="text-xs font-medium text-slate-600">
              {page} / {pages}
            </span>
            <Button size="sm" variant="secondary" disabled={page >= pages || loading} onClick={() => setPage((p) => p + 1)}>
              Next <ChevronRight size={15} />
            </Button>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}

export default ConsoleActivity;
