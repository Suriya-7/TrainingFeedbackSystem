import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Plus, Check, Search, Send, X } from "lucide-react";
import { toast } from "react-toastify";

import AdminLayout from "../components/layout/AdminLayout";
import Button from "../components/ui/Button";
import Select from "../components/ui/Select";
import { PageLoader } from "../components/ui/Skeleton";
import {
  getTrainingTypes,
  createTrainingType,
  getAssignableEmployees,
  getTrainerOptions,
  createTraining,
} from "../services/trainingApi";
import { initials, plantLabel, PLANTS } from "../utils/format";
import { adminPaths, isMaster } from "../utils/adminPaths";

function AdminCreateTraining() {
  const navigate = useNavigate();
  const master = isMaster();
  const paths = adminPaths();

  const [types, setTypes] = useState([]);
  const [trainers, setTrainers] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [plantCode, setPlantCode] = useState(""); // Master only: which plant this training belongs to
  const [trainingTypeId, setTrainingTypeId] = useState("");
  const [newTypeName, setNewTypeName] = useState("");
  const [showNewType, setShowNewType] = useState(false);
  const [addingType, setAddingType] = useState(false);
  const [trainerEmployeeNo, setTrainerEmployeeNo] = useState("");
  const [selectedEmployees, setSelectedEmployees] = useState(new Set());

  const [search, setSearch] = useState("");
  const [dept, setDept] = useState("all");

  useEffect(() => {
    Promise.all([getTrainingTypes(), getAssignableEmployees(), getTrainerOptions()])
      .then(([typesRes, empRes, trainerRes]) => {
        setTypes(typesRes.data);
        setEmployees(empRes.data);
        setTrainers(trainerRes.data);
      })
      .catch(() => toast.error("Could not load setup data."))
      .finally(() => setLoading(false));
  }, []);

  const handleAddType = async () => {
    if (!newTypeName.trim()) return;
    try {
      setAddingType(true);
      const res = await createTrainingType(newTypeName.trim());
      const newId = res.data;
      setTypes((prev) => [...prev, { TRAINING_TYPE_ID: newId, TRAINING_NAME: newTypeName.trim() }]);
      setTrainingTypeId(String(newId));
      setNewTypeName("");
      setShowNewType(false);
      toast.success("Training added.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not add training type.");
    } finally {
      setAddingType(false);
    }
  };

  const toggleEmployee = (employeeNo) => {
    setSelectedEmployees((prev) => {
      const next = new Set(prev);
      if (next.has(employeeNo)) next.delete(employeeNo);
      else next.add(employeeNo);
      return next;
    });
  };

  // Everyone of every plant, except the chosen trainer.
  const pool = useMemo(
    () => employees.filter((e) => e.employeeNo !== trainerEmployeeNo),
    [employees, trainerEmployeeNo]
  );
  const departments = useMemo(
    () => [...new Set(pool.map((e) => e.department).filter(Boolean))].sort(),
    [pool]
  );
  const shown = useMemo(() => {
    // Ignore case and dots; every typed word must appear in the name or number ("A.SURIYA" = "suriya a").
    const clean = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const words = clean(search).split(" ").filter(Boolean);
    return pool.filter((e) => {
      if (dept !== "all" && e.department !== dept) return false;
      if (!words.length) return true;
      const haystack = `${clean(e.fullName)} ${clean(e.employeeNo)}`;
      return words.every((w) => haystack.includes(w));
    });
  }, [pool, search, dept]);

  // If the chosen trainer was ticked as a participant, drop them.
  useEffect(() => {
    if (!trainerEmployeeNo) return;
    setSelectedEmployees((prev) => {
      if (!prev.has(trainerEmployeeNo)) return prev;
      const next = new Set(prev);
      next.delete(trainerEmployeeNo);
      return next;
    });
  }, [trainerEmployeeNo]);

  const allShownSelected = shown.length > 0 && shown.every((e) => selectedEmployees.has(e.employeeNo));
  const toggleAllShown = () => {
    setSelectedEmployees((prev) => {
      const next = new Set(prev);
      if (allShownSelected) shown.forEach((e) => next.delete(e.employeeNo));
      else shown.forEach((e) => next.add(e.employeeNo));
      return next;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (master && !plantCode) {
      toast.error("Choose the plant this training belongs to.");
      return;
    }
    if (!trainingTypeId || !trainerEmployeeNo || selectedEmployees.size === 0) {
      toast.error("Pick a training, a trainer, and at least one employee.");
      return;
    }

    try {
      setSubmitting(true);
      await createTraining({
        trainingTypeId: Number(trainingTypeId),
        trainerEmployeeNo,
        employeeNos: Array.from(selectedEmployees),
        ...(master ? { plantCode } : {}),
      });
      toast.success("Training assigned.");
      navigate(paths.home);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not assign training.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <AdminLayout title="Assign training">
        <PageLoader />
      </AdminLayout>
    );
  }

  const ready = (!master || plantCode) && trainingTypeId && trainerEmployeeNo && selectedEmployees.size > 0;

  return (
    <AdminLayout
      back={{ to: paths.home, label: "All trainings" }}
      title="Assign training"
      subtitle="Choose the training and trainer, then pick who should give feedback."
    >
      <form onSubmit={handleSubmit} className="pb-24 lg:pb-0">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start">
          {/* Step 1: details */}
          <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
            <div className="flex items-center gap-3">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-700 text-xs font-bold text-white">1</span>
              <h2 className="text-base font-bold text-slate-900">Training details</h2>
            </div>

            {master && (
              <div>
                <Select label="Plant" value={plantCode} onChange={(e) => setPlantCode(e.target.value)}>
                  <option value="">Select plant…</option>
                  {PLANTS.map((p) => (
                    <option key={p} value={p}>
                      {plantLabel(p)}
                    </option>
                  ))}
                </Select>
                <p className="mt-2 text-xs text-slate-500">The training is recorded under this plant. Participants can be from any plant.</p>
              </div>
            )}

            <div>
              <Select label="Training" value={trainingTypeId} onChange={(e) => setTrainingTypeId(e.target.value)}>
                <option value="">Select training…</option>
                {types.map((t) => (
                  <option key={t.TRAINING_TYPE_ID} value={t.TRAINING_TYPE_ID}>
                    {t.TRAINING_NAME}
                  </option>
                ))}
              </Select>

              {showNewType ? (
                <div className="mt-2.5 flex gap-2">
                  <input
                    type="text"
                    value={newTypeName}
                    onChange={(e) => setNewTypeName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddType();
                      }
                    }}
                    placeholder="New training name"
                    autoFocus
                    className="h-11 min-w-0 flex-1 rounded-xl border border-slate-300 px-3.5 text-base transition focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100 md:text-sm"
                  />
                  <Button onClick={handleAddType} loading={addingType}>
                    Add
                  </Button>
                  <Button variant="ghost" onClick={() => setShowNewType(false)} aria-label="Cancel" className="!px-3">
                    <X size={18} />
                  </Button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowNewType(true)}
                  className="mt-2.5 inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:text-brand-900"
                >
                  <Plus size={15} /> Add a new training
                </button>
              )}
            </div>

            <div>
              <Select label="Trainer" value={trainerEmployeeNo} onChange={(e) => setTrainerEmployeeNo(e.target.value)}>
                <option value="">{trainers.length ? "Select trainer…" : "No trainers yet"}</option>
                {trainers.map((t) => (
                  <option key={t.employeeNo} value={t.employeeNo}>
                    {t.trainerType === "EXTERNAL"
                      ? `${t.fullName}${t.company ? ` · ${t.company}` : ""} (External)`
                      : `${t.fullName} (${t.employeeNo})`}
                  </option>
                ))}
              </Select>
              <p className="mt-2 text-xs text-slate-500">
                Everyone on the shared trainer list is shown.{" "}
                <Link to={paths.trainers} className="font-medium text-brand-700 hover:text-brand-900">
                  Add or remove trainers
                </Link>
              </p>
            </div>
          </section>

          {/* Step 2: participants */}
          <section className="rounded-2xl border border-slate-200 bg-white shadow-card">
            <div className="p-5 pb-4 sm:p-6 sm:pb-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-700 text-xs font-bold text-white">2</span>
                  <h2 className="text-base font-bold text-slate-900">Participants</h2>
                </div>
                <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-800">
                  {selectedEmployees.size} selected
                </span>
              </div>

              <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
                <div className="relative flex-1">
                  <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search name or number"
                    aria-label="Search employees"
                    className="h-11 w-full rounded-xl border border-slate-300 pl-10 pr-4 text-base placeholder:text-slate-400 transition focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100 md:text-sm"
                  />
                </div>
                <Select value={dept} onChange={(e) => setDept(e.target.value)} aria-label="Department" className="sm:w-48">
                  <option value="all">All departments</option>
                  {departments.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </Select>
              </div>

              <button
                type="button"
                onClick={toggleAllShown}
                disabled={shown.length === 0}
                className="mt-3 text-sm font-medium text-brand-700 hover:text-brand-900 disabled:text-slate-300"
              >
                {allShownSelected ? "Clear these" : `Select all ${shown.length}`}
              </button>
            </div>

            <ul className="max-h-[26rem] divide-y divide-slate-100 overflow-y-auto border-t border-slate-100">
              {shown.length === 0 && (
                <li className="px-6 py-10 text-center text-sm text-slate-500">No employees match.</li>
              )}
              {shown.map((emp) => {
                const on = selectedEmployees.has(emp.employeeNo);
                return (
                  <li key={emp.employeeNo}>
                    <label
                      className={`flex min-h-[3.5rem] items-center gap-3.5 px-5 py-2.5 transition sm:px-6 ${
                        on ? "bg-brand-50/60" : "hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="peer sr-only"
                        checked={on}
                        onChange={() => toggleEmployee(emp.employeeNo)}
                      />
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-500 ${
                          on ? "border-brand-700 bg-brand-700" : "border-slate-300 bg-white"
                        }`}
                      >
                        {on && <Check size={13} className="text-white" strokeWidth={3} />}
                      </span>
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-600">
                        {initials(emp.fullName)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-slate-900">{emp.fullName}</span>
                        <span className="block truncate text-xs text-slate-500">
                          {emp.employeeNo} · {emp.department}
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        {/* Action bar: sticks to the bottom on phones/tablets */}
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur lg:static lg:mt-5 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 lg:justify-end">
            <p className="text-sm text-slate-500 lg:hidden">
              {selectedEmployees.size} participant{selectedEmployees.size === 1 ? "" : "s"}
            </p>
            <Button type="submit" size="lg" icon={Send} loading={submitting} disabled={!ready}>
              {submitting ? "Assigning…" : "Assign training"}
            </Button>
          </div>
        </div>
      </form>
    </AdminLayout>
  );
}

export default AdminCreateTraining;
