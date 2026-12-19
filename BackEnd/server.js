// MUST be the first import: loads .env before any other module is evaluated,
// so modules that read process.env at load time see the real values.
import "dotenv/config";

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

import express from "express";
import cors from "cors";

import connectDB, { closeDB } from "./config/oracleDb.js";
import authRoutes from "./routes/authRoutes.js";
import trainingRoutes from "./routes/trainingRoutes.js";
import trainerRoutes from "./routes/trainerRoutes.js";
import feedbackRoutes from "./routes/feedbackRoutes.js";
import systemRoutes from "./routes/systemRoutes.js";
import credentialRoutes from "./routes/credentialRoutes.js";
import analysisRoutes from "./routes/analysisRoutes.js";
import { adminLogin } from "./controllers/authController.js";

const isProduction = process.env.NODE_ENV === "production";

// ---------------------------------------------------------------------------
// Fail early, with a clear message, if the .env is incomplete.
// ---------------------------------------------------------------------------
function checkEnv() {
  const missing = ["ORACLE_USER", "ORACLE_PASSWORD", "ORACLE_CLIENT_LIB_DIR", "JWT_SECRET"].filter(
    (k) => !process.env[k]
  );
  const hasConnect =
    process.env.ORACLE_CONNECT_STRING ||
    (process.env.ORACLE_HOST && (process.env.ORACLE_SID || process.env.ORACLE_SERVICE_NAME));
  if (!hasConnect) missing.push("ORACLE_HOST + ORACLE_SID (or ORACLE_CONNECT_STRING)");

  if (missing.length) {
    console.error(`❌ Missing in .env: ${missing.join(", ")}`);
    process.exit(1);
  }
  if (isProduction && String(process.env.JWT_SECRET).length < 24) {
    console.error("❌ JWT_SECRET is too short for production. Use a long random value (24+ characters).");
    process.exit(1);
  }
}
checkEnv();

const app = express();

// ---------------------------------------------------------------------------
// CORS. The website and the API are served from the SAME address in production,
// so same-origin requests are always allowed. Extra origins (for example the
// Vite dev server) can be listed in ALLOWED_ORIGINS in .env, comma separated.
// ---------------------------------------------------------------------------
const allowedOrigins = [
  "http://localhost:5173",
  ...(process.env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean),
];

app.use(
  cors((req, callback) => {
    const origin = req.header("Origin");
    const sameOrigin = origin && origin === `${req.protocol}://${req.get("host")}`;

    if (!origin || sameOrigin || allowedOrigins.includes(origin)) {
      return callback(null, { origin: true, credentials: true, exposedHeaders: ["Content-Disposition"] });
    }
    console.warn("CORS blocked origin:", origin); // shows exactly what was refused
    return callback(new Error("Not allowed by CORS"));
  })
);
app.use(express.json());

// ---------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------
app.use("/api/auth", authRoutes);
app.use("/api/trainings", trainingRoutes);
app.use("/api/trainers", trainerRoutes);
app.use("/api/feedback", feedbackRoutes);
app.use("/api/console", systemRoutes);
app.use("/api/credentials", credentialRoutes); // password reset (HR + Master)
app.use("/api/analysis", analysisRoutes); // rating analysis (HR + Master)

// The frontend (services/authService.js) posts admin login to /api/admin/login.
app.post("/api/admin/login", adminLogin);

app.get("/api/health", (req, res) => res.json({ success: true, message: "OK" }));

// Unknown /api paths answer with JSON, never with the website's HTML.
app.use("/api", (req, res) => res.status(404).json({ success: false, message: "API route not found." }));

// ---------------------------------------------------------------------------
// Website: the built React app (FrontEnd/dist), served by this same server.
// ---------------------------------------------------------------------------
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distPath = process.env.FRONTEND_DIST || path.join(__dirname, "../FrontEnd/dist");
const indexHtml = path.join(distPath, "index.html");

if (fs.existsSync(indexHtml)) {
  app.use(
    express.static(distPath, {
      setHeaders(res, filePath) {
        // index.html must never be cached, so a new build is picked up straight away.
        if (filePath.endsWith(".html")) res.setHeader("Cache-Control", "no-cache");
      },
    })
  );
  // Any other page (/admin/dashboard, /employee/feedback/5 ...) is handled by React Router.
  app.get(/^\/(?!api(\/|$)).*/, (req, res) => {
    res.setHeader("Cache-Control", "no-cache");
    res.sendFile(indexHtml);
  });
} else {
  console.warn(`⚠️  Website build not found at ${distPath}. Run "npm run build" in FrontEnd. (API still works.)`);
  app.get("/", (req, res) => res.send("Training Feedback API is running. Website build not found."));
}

// Last-resort error handler: always answer with JSON (Express's default is HTML)
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error("Unhandled error:", err.message);
  res.status(err.status || 500).json({
    success: false,
    message: err.message?.startsWith("ORA-")
      ? "Database error. Please try again."
      : err.message || "Server error.",
  });
});

const PORT = process.env.PORT || 5000;

connectDB().then(() => {
  const server = app.listen(PORT, () => console.log(`🚀 Server is running on port ${PORT}`));

  // Clean stop when the Windows service is stopped/restarted.
  const shutdown = async () => {
    console.log("Shutting down...");
    server.close();
    try {
      await closeDB();
    } finally {
      process.exit(0);
    }
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
});
