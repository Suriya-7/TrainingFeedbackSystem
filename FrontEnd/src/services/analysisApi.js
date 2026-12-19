import api from "./api.js";

// { plant, from, to } — plant is honoured for Master only; dates are YYYY-MM-DD.
export const getAnalysis = (params = {}) => api.get("/analysis", { params }).then((r) => r.data);

// Month-by-month totals for one financial year: fy = the year it STARTS in (2026 => Apr 2026 - Mar 2027).
export const getTrend = ({ fy, plant } = {}) => api.get("/analysis/trend", { params: { fy, plant } }).then((r) => r.data);

// Employees trained / assigned / feedback given, per department.
export const getDepartments = (params = {}) => api.get("/analysis/departments", { params }).then((r) => r.data);

// Written suggestions of one training.
export const getSuggestions = (trainingId) => api.get(`/analysis/${trainingId}/suggestions`).then((r) => r.data);
