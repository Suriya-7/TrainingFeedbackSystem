import express from "express";
import { protect, requireRole } from "../middleware/authMiddleware.js";
import {
  listTrainers,
  searchEmployees,
  addTrainer,
  addExternalTrainer,
  removeTrainer,
  importFlaggedTrainers,
} from "../controllers/trainerController.js";

const router = express.Router();

// One shared trainer list: HR (any plant) and the Master admin can both manage it.
router.use(protect, requireRole("ADMIN", "SYSTEM"));

router.get("/", listTrainers); // every trainer, all plants
router.get("/employees", searchEmployees); // employees of all plants (add-trainer picker)
router.post("/", addTrainer); // internal: an employee
router.post("/external", addExternalTrainer); // external: name + company
router.post("/import", importFlaggedTrainers);
router.delete("/:employeeNo", removeTrainer);

export default router;
