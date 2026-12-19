import authService from "../services/authService";

// Pages shared by HR and the Master admin live under different URLs
// (the Master admin's pages are all under /admin/console).
export const isMaster = () => authService.getRole() === "SYSTEM";

export const adminPaths = () =>
  isMaster()
    ? {
        home: "/admin/console",
        newTraining: "/admin/console/trainings/new",
        trainers: "/admin/console/trainers",
        detail: (id) => `/admin/console/trainings/${id}`,
      }
    : {
        home: "/admin/dashboard",
        newTraining: "/admin/trainings/new",
        trainers: "/admin/trainers",
        detail: (id) => `/admin/trainings/${id}`,
      };
