// BackEnd/routes/employeePreviewRoutes.js
// TEMPORARY route to see the real employee list. It has NO login check, so add
// your admin auth middleware (e.g. verifyJWT) before using it for real, or
// delete it once the real admin screens use listEmployees().

import { Router } from 'express';
import { PLANTS } from '../constants/employeeView.js';
import { listEmployees } from '../services/employeeApiService.js';

const router = Router();

// GET /api/employees-preview/plants
router.get('/plants', (_req, res) => {
  res.json(PLANTS);
});

// GET /api/employees-preview?plant=PLANT1&refresh=1
router.get('/', async (req, res) => {
  try {
    const { plant, refresh } = req.query;
    if (plant && !PLANTS.some((p) => p.code === plant)) {
      return res.status(400).json({ message: 'Unknown plant' });
    }
    const employees = await listEmployees({
      plantCode: plant || undefined,
      forceRefresh: refresh === '1',
    });
    res.json({ count: employees.length, employees });
  } catch (err) {
    console.error('employee list failed:', err);
    res.status(500).json({ message: 'Could not load employees', detail: err.message });
  }
});

export default router;
