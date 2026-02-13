// index.js
const express = require("express");
const fetch = require("node-fetch");
const fs = require("fs");
const os = require("os");
const path = require("path");
const csv = require("csv-parse/lib/sync");
const cors = require("cors");
const bodyParser = require("body-parser");
const { promisify } = require("util");
const pLimit = require("p-limit");
const { log } = require("console");
const writeFile = promisify(fs.writeFile);


const app = express();
app.use(bodyParser.json());

app.use(cors({
  origin: "http://localhost:3000", // your React app
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"]
}));

const jobs = {};
const CONCURRENCY = 2;
// 🟢 NEW: Define base directory for local assets (logos and fonts)
// const ASSETS_BASE_DIR = path.join(__dirname, 'uploads');
const ASSETS_BASE_DIR = path.join(__dirname, 'downloader-app', 'resources', 'uploads');
const LOGOS_DIR = path.join(ASSETS_BASE_DIR, 'logos');
const FONTS_DIR = path.join(ASSETS_BASE_DIR, 'fonts');

console.log({ ASSETS_BASE_DIR, LOGOS_DIR })
// 🟢 NEW: Set a default font file path
// Assuming you have 'Montserrat-Regular.ttf' in the uploads/fonts directory based on your file structure.
// Adjust this name if your font file is different.

const DEFAULT_FONT_PATH = path.join(FONTS_DIR, "gilroy-medium.ttf");

function getLogoNameBySource(sourceUrl) {
  if (!sourceUrl) return null;

  if (sourceUrl.includes("tiktok.com"))
    return "tiktok.png";

  if (sourceUrl.includes("instagram.com"))
    return "instagram.png";

  if (sourceUrl.includes("facebook.com"))
    return "facebook.png";

  if (sourceUrl.includes("pinterest.com") || sourceUrl.includes("pin.it"))
    return "pinterest.png";

   if (sourceUrl.includes("youtube.com"))
    return "youtube.png";

  if (sourceUrl.includes("snapchat.com"))
    return "snapchat.png";
  if (sourceUrl.includes("twitter.com") || sourceUrl.includes("x.com"))
    return "X.png";

  return null;
}

function replaceLocalhostUrl(url) {
  if (typeof url !== "string") return url;
  // return url;
  return url.replace(/^http:\/\/localhost:8000/, "http://127.0.0.1:8000");
}

app.post("/start", async (req, res) => {
  const { csv_url, text_position = "center-bottom", overlay_height_pct = 0.05, font_path = DEFAULT_FONT_PATH } = req.body;
  if (!csv_url) return res.status(400).json({ error: "csv_url required" });

  const jobId = String(Date.now());
  jobs[jobId] = { items: [], done: false };
  console.log(`[JOB ${jobId}] Fetching CSV from ${csv_url}`);
  let csv_updated = csv_url;
  // let csv_updated = replaceLocalhostUrl(csv_url);

  // fetch csv
  const r = await fetch(csv_updated);
  const csvText = await r.text();
  const records = csv(csvText, { relax_column_count: true, trim: true });

  const limit = pLimit(CONCURRENCY);

  const tasks = records.map((row, idx) => {
    const [src, text] = row;
         
    console.log({ src, idx });
    if (!src.startsWith("http")) {
      const msg = `Row ${idx + 1}: SKIPPED invalid URL -> ${src}`;
      console.log(msg);
      jobs[jobId].items.push(msg);
      return;
    }
    return limit(async () => {
      try {
        jobs[jobId].items.push(`Row ${idx + 1}: queued`);
        console.log(`[JOB ${jobId}] Processing row ${idx + 1}: ${src}`);


        // call Go downloader
        const dlResp = await fetch("http://localhost:8081/download", {

          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: src })
        }).then(r => r.json());
        if (!dlResp.path) throw new Error(dlResp.err || "download failed");
        const input_path = dlResp.path;

        jobs[jobId].items.push(`Row ${idx + 1}: downloaded -> ${input_path}`);
        console.log(`Row ${idx + 1}: downloaded -> ${input_path}`);

        // 🟢 NEW LOGIC: Determine logo name and construct local path
        const logoName = getLogoNameBySource(src);
        let logo_url = null;
        if (logoName) {
          const fullLogoPath = path.join(LOGOS_DIR, logoName);
          // Check if the logo file actually exists
          if (fs.existsSync(fullLogoPath)) {
            logo_url = fullLogoPath;
          } else {
            logo_url = fullLogoPath;
            console.log(`[JOB ${jobId}] Logo file not found at: ${fullLogoPath}`);
          }
        }


        // 🟢 NEW LOGIC: Check if font file exists (using default or user-provided)
        let final_font_path = font_path;
        if (!final_font_path) {
          console.log(`[JOB ${jobId}] Font file not found at: ${font_path}. Text overlay may fail or use a default.`);
        }
        console.log({
          input_path, text: text || "",
          logo_url: logo_url, position: text_position,
          font_path: final_font_path, overlay_height_pct
        });


        // call Python processor
        const procResp = await fetch("http://127.0.0.1:5001/process", {

          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            input_path,
            text: text || "",
            logo_url: logo_url, // you can implement logic to pick a logo served by PHP
            position: text_position,
            font_path: final_font_path,
            overlay_height_pct
          })
        }).then(r => r.json());


        if (procResp.error) throw new Error(procResp.error);
        console.log(`Row ${idx + 1}: AFTER Python processor -> ${procResp.output_path}`);
        jobs[jobId].items.push(`Row ${idx + 1}: processed -> ${procResp.output_path}`);
      } catch (err) {
        console.log(`Row ${idx + 1}: AFTER Python processor -> ERROR ${err.message}`);
        jobs[jobId].items.push(`Row ${idx + 1}: ERROR ${err.message}`);
      }
    });
  });

  // run in background (don't block response)
  (async () => {
    await Promise.all(tasks);
    jobs[jobId].done = true;
    jobs[jobId].items.push("All done.");
  })();

  res.json({ jobId });
});

app.get("/progress/:jobId", (req, res) => {
  const j = jobs[req.params.jobId];
  if (!j) return res.status(404).json({ error: "no such job" });
  res.json({ items: j.items, done: j.done });
});

app.listen(3001, () => console.log("Orchestrator running on :3001"));
