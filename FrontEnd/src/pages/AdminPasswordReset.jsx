import { useEffect, useState } from "react";
import { Search, KeyRound, ShieldCheck, ShieldOff } from "lucide-react";
import { toast } from "react-toastify";
import Swal from "sweetalert2";

import AdminLayout from "../components/layout/AdminLayout";
import Button from "../components/ui/Button";
import EmptyState from "../components/ui/EmptyState";
import { Skeleton } from "../components/ui/Skeleton";
import { searchEmployeesForReset, resetEmployeePassword } from "../services/credentialApi";
import { formatDateTime, initials } from "../utils/format";

// Shared by HR and the Master admin. Employees of every plant are listed together.
function AdminPasswordReset() {
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [busyNo, setBusyNo] = useState(null);

  const term = query.trim();

  // Search as the person types (after a short pause, minimum 2 characters).
  useEffect(() => {
    if (term.length < 2) return undefined;
    let cancelled = false;
    const timer = setTimeout(() => {
      setLoading(true);
      setError("");
      searchEmployeesForReset({ q: term })
        .then((res) => {
          if (cancelled) return;
          setRows(res.data);
          setTotal(res.total);
        })
        .catch((err) => {
          if (cancelled) return;
          setRows([]);
          setError(err.response?.data?.message || err.message || "Could not search employees.");
        })
        .finally(() => !cancelled && setLoading(false));
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [term]);

  const visibleRows = term.length < 2 ? [] : rows;

  const handleReset = async (emp) => {
    const confirm = await Swal.fire({
      title: `Reset password for ${emp.fullName}?`,
      html: `Employee <b>${emp.employeeNo}</b> will have their password removed and must set a new one the next time they log in.<br/><br/>Their previous training feedback is <b>not</b> affected.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Yes, reset password",
      confirmButtonColor: "#dc2626",
      cancelButtonColor: "#64748b",
      customClass: { popup: "!rounded-3xl" },
    });
    if (!confirm.isConfirmed) return;

    try {
      setBusyNo(emp.employeeNo);
      await resetEmployeePassword(emp.employeeNo);
      setRows((prev) =>
        prev.map((r) => (r.employeeNo === emp.employeeNo ? { ...r, hasPassword: false, lastLoginAt: null } : r))
      );
      toast.success(`Password reset for ${emp.fullName}.`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not reset the password.");
    } finally {
      setBusyNo(null);
    }
  };

  return (
    <AdminLayout
      title="Reset password"
      subtitle="Help an employee who forgot their password (employees of all plants)."
      width="max-w-4xl"
    >
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative md:flex-1">
          <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by employee name or number"
            aria-label="Search employees"
            autoFocus
            className="h-12 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 text-base placeholder:text-slate-400 transition focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100 md:h-11 md:text-sm"
          />
        </div>

      </div>

      <div className="mt-5">
        {term.length < 2 ? (
          <EmptyState
            icon={KeyRound}
            title="Find the employee"
            text="Type at least 2 letters of their name, or their employee number."
          />
        ) : error ? (
          <EmptyState icon={Search} title="Search failed" text={error} />
        ) : loading && visibleRows.length === 0 ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-20 rounded-2xl" />
            ))}
          </div>
        ) : visibleRows.length === 0 ? (
          <EmptyState icon={Search} title="No employee found" text="Check the spelling or try the employee number." />
        ) : (
          <div className="space-y-3">
            {visibleRows.map((emp) => (
              <div
                key={emp.employeeNo}
                className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-bold text-brand-800">
                    {initials(emp.fullName)}
                  </div>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                      <span className="truncate">{emp.fullName}</span>
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {emp.employeeNo} · {emp.department || "—"}
                    </p>
                    <p
                      className={`mt-1 inline-flex items-center gap-1 text-xs font-medium ${
                        emp.hasPassword ? "text-emerald-700" : "text-amber-700"
                      }`}
                    >
                      {emp.hasPassword ? <ShieldCheck size={13} /> : <ShieldOff size={13} />}
                      {emp.hasPassword
                        ? `Password set · last login ${emp.lastLoginAt ? formatDateTime(emp.lastLoginAt) : "never"}`
                        : "No password yet — they will set one at next login"}
                    </p>
                  </div>
                </div>

                <Button
                  size="sm"
                  variant="secondary"
                  icon={KeyRound}
                  disabled={!emp.hasPassword}
                  loading={busyNo === emp.employeeNo}
                  onClick={() => handleReset(emp)}
                  className="self-start sm:self-center"
                >
                  Reset password
                </Button>
              </div>
            ))}
            {total > visibleRows.length && (
              <p className="pt-1 text-center text-xs text-slate-500">
                Showing {visibleRows.length} of {total}. Type more of the name to narrow it down.
              </p>
            )}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}

export default AdminPasswordReset;
