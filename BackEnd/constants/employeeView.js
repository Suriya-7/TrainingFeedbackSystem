// BackEnd/constants/employeeView.js
// All the things you may want to change later live in this one file.

// Only these STATUS codes in ALL_EMPLOYEE count as "active"
export const ACTIVE_STATUSES = ['A'];

// COMPANY value in ALL_EMPLOYEE -> plant code.
// To add AMB / Consultant / others later, add one line here (and one in PLANTS).
export const PLANT_BY_COMPANY = {
  'DIETECH': 'PLANT1',
  'PLANT - II': 'PLANT2',
  'PLANT - III': 'PLANT3',
};

// What the plant filter dropdown shows (order = display order)
export const PLANTS = [
  { code: 'PLANT1', label: 'Plant I' },
  { code: 'PLANT2', label: 'Plant II' },
  { code: 'PLANT3', label: 'Plant III' },
];

// Normalise text: trim, collapse spaces, uppercase
export const norm = (s) => String(s ?? '').trim().replace(/\s+/g, ' ').toUpperCase();
