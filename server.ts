import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database("mediguard.db");

// Initialize Database
db.exec(`
  CREATE TABLE IF NOT EXISTS medications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    dosage TEXT,
    frequency TEXT,
    time TEXT, -- HH:mm
    instructions TEXT,
    caregiver_email TEXT
  );

  CREATE TABLE IF NOT EXISTS adherence_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    medication_id INTEGER,
    status TEXT, -- 'taken', 'missed'
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(medication_id) REFERENCES medications(id)
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT
  );
`);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Routes
  app.get("/api/medications", (req, res) => {
    const meds = db.prepare("SELECT * FROM medications").all();
    res.json(meds);
  });

  app.post("/api/medications", (req, res) => {
    const { name, dosage, frequency, time, instructions, caregiver_email } = req.body;
    const info = db.prepare(`
      INSERT INTO medications (name, dosage, frequency, time, instructions, caregiver_email)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(name, dosage, frequency, time, instructions, caregiver_email);
    res.json({ id: info.lastInsertRowid });
  });

  app.delete("/api/medications/:id", (req, res) => {
    db.prepare("DELETE FROM medications WHERE id = ?").run(req.params.id);
    db.prepare("DELETE FROM adherence_logs WHERE medication_id = ?").run(req.params.id);
    res.json({ success: true });
  });

  app.get("/api/logs", (req, res) => {
    const logs = db.prepare(`
      SELECT l.*, m.name as medication_name 
      FROM adherence_logs l 
      JOIN medications m ON l.medication_id = m.id 
      ORDER BY l.timestamp DESC
    `).all();
    res.json(logs);
  });

  app.post("/api/logs", (req, res) => {
    const { medication_id, status } = req.body;
    db.prepare("INSERT INTO adherence_logs (medication_id, status) VALUES (?, ?)").run(medication_id, status);
    res.json({ success: true });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
