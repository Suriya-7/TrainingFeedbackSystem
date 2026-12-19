import express from "express";
import { protect, requireRole } from "../middleware/authMiddleware.js";
import { getAnalysis, getTrend, getDepartments, getSuggestions } from "../controllers/analysisController.js";

const router = express.Router();

router.use(protect, requireRole("ADMIN", "SYSTEM"));

router.get("/", getAnalysis);
router.get("/trend", getTrend);
router.get("/departments", getDepartments);
router.get("/:trainingId/suggestions", getSuggestions);

export default router;
