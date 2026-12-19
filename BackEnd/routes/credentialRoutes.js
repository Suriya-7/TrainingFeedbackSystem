import express from "express";
import { protect, requireRole } from "../middleware/authMiddleware.js";
import { searchForReset, resetPassword } from "../controllers/credentialController.js";

const router = express.Router();

// HR (own plant only, enforced in the controller) and Master (all plants).
router.use(protect, requireRole("ADMIN", "SYSTEM"));

router.get("/", searchForReset);
router.post("/:employeeNo/reset", resetPassword);

export default router;
