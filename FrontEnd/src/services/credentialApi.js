import api from "./api.js";

// Search employees of every plant (min 2 characters) and see whether each has a password.
export const searchEmployeesForReset = ({ q }) =>
  api.get("/credentials", { params: { q } }).then((r) => r.data);

// Removes the employee's password so they set a new one at next login.
export const resetEmployeePassword = (employeeNo) =>
  api.post(`/credentials/${encodeURIComponent(employeeNo)}/reset`).then((r) => r.data);
