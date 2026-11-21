import api from "./api.js";

// Every training of every plant (with pending / completed counts).
export const getAllTrainings = () => api.get("/console/trainings").then((r) => r.data);

export const deleteTraining = (id) => api.delete(`/console/trainings/${id}`).then((r) => r.data);

// Audit log: { page, pageSize, actorType, action, q }
export const getAuditLogs = (params = {}) => api.get("/console/audit", { params }).then((r) => r.data);
