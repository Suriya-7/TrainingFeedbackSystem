// FrontEnd/src/pages/EmployeePreview.jsx
// Temporary page: plant filter + search + real employee list from ALL_EMPLOYEE.

import { useEffect, useMemo, useState } from 'react';

// Change this if your backend runs on a different address/port
const API = import.meta.env.VITE_API_URL ?? 'http://localhost:5000';

export default function EmployeePreview() {
  const [plants, setPlants] = useState([]);
  const [plant, setPlant] = useState('');      // '' = all plants
  const [search, setSearch] = useState('');
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch(`${API}/api/employees-preview/plants`)
      .then((r) => r.json())
      .then(setPlants)
      .catch(() => setError('Could not load plants'));
  }, []);

  const load = (refresh = false) => {
    setLoading(true);
    setError('');
    const qs = new URLSearchParams();
    if (plant) qs.set('plant', plant);
    if (refresh) qs.set('refresh', '1');
    fetch(`${API}/api/employees-preview?${qs}`)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.detail || data.message);
        setEmployees(data.employees);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [plant]);

  const plantLabel = (code) => plants.find((p) => p.code === code)?.label ?? code;

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) =>
        e.employeeNo.toLowerCase().includes(q) ||
        e.name.toLowerCase().includes(q) ||
        e.department.toLowerCase().includes(q)
    );
  }, [employees, search]);

  return (
    <div className="mx-auto max-w-6xl p-4 sm:p-6">
      <h1 className="text-xl font-semibold text-gray-900">Employee list (live from ERP view)</h1>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <select
          value={plant}
          onChange={(e) => setPlant(e.target.value)}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
        >
          <option value="">All plants</option>
          {plants.map((p) => (
            <option key={p.code} value={p.code}>{p.label}</option>
          ))}
        </select>

        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search emp no, name, department"
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm sm:max-w-xs"
        />

        <button
          onClick={() => load(true)}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm hover:bg-gray-50"
        >
          Refresh from DB
        </button>

        <span className="text-sm text-gray-500 sm:ml-auto">
          {loading ? 'Loading...' : `${visible.length} employees`}
        </span>
      </div>

      {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="mt-4 overflow-x-auto rounded-lg border border-gray-200">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-gray-50 text-gray-600">
            <tr>
              {['Emp No', 'Name', 'Department', 'Designation', 'Plant', 'Works at'].map((h) => (
                <th key={h} className="px-3 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {visible.map((e) => (
              <tr key={e.employeeNo}>
                <td className="px-3 py-2">{e.employeeNo}</td>
                <td className="px-3 py-2">{e.name}</td>
                <td className="px-3 py-2">{e.department}</td>
                <td className="px-3 py-2">{e.designation}</td>
                <td className="px-3 py-2">{plantLabel(e.plantCode)}</td>
                <td className="px-3 py-2 text-gray-500">{e.placeWorking}</td>
              </tr>
            ))}
            {!loading && !visible.length && (
              <tr><td colSpan={6} className="px-3 py-6 text-center text-gray-500">No employees found</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
