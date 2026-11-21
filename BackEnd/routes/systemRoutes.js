import express from "express";
import { protect, requireRole } from "../middleware/authMiddleware.js";
import { listAllTrainings, deleteTraining, listAudit } from "../controllers/systemController.js";

const router = express.Router();

router.use(protect, requireRole("SYSTEM"));

router.get("/trainings", listAllTrainings);
router.delete("/trainings/:id", deleteTraining);
router.get("/audit", listAudit);

export default router;
