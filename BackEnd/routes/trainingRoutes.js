import express from "express";
import { protect, requireRole } from "../middleware/authMiddleware.js";
import {
  listTrainingTypes,
  createTrainingType,
  renameTrainingType,
  deleteTrainingType,
} from "../controllers/trainingTypeController.js";
import {
  listAssignableEmployees,
  listTrainerOptions,
  listTrainings,
  getTrainingDetail,
  createTraining,
} from "../controllers/trainingController.js";
import { downloadTrainingPdfs, downloadFeedbackPdf } from "../controllers/pdfController.js";

const router = express.Router();

router.use(protect, requireRole("ADMIN", "SYSTEM")); // HR (own plant) + Master (everything)

router.get("/types", listTrainingTypes);
router.post("/types", createTrainingType);
router.put("/types/:id", renameTrainingType);
router.delete("/types/:id", deleteTrainingType);

router.get("/employees", listAssignableEmployees);
router.get("/trainer-options", listTrainerOptions);

router.get("/", listTrainings);
router.post("/", createTraining);
router.get("/:id", getTrainingDetail);
router.get("/:id/download", downloadTrainingPdfs);
router.get("/:id/feedback/:recordId/pdf", downloadFeedbackPdf);

export default router;
