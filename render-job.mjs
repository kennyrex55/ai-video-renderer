import { bundle } from "@remotion/bundler";
import { renderMedia } from "@remotion/renderer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_KEY;

async function run() {
  const jobsRes = await fetch(`${SUPABASE_URL}/rest/v1/video_jobs?status=eq.pending&limit=1`, {
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }
  });
  const jobs = await jobsRes.json();
  if (!jobs.length) { console.log("No pending jobs"); return; }

  const job = jobs[0];
  console.log(`📥 Processing ${job.id}`);

  await fetch(`${SUPABASE_URL}/rest/v1/video_jobs?id=eq.${job.id}`, {
    method: "PATCH",
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ status: "rendering" })
  });

  try {
    const outPath = path.join(__dirname, `${job.id}.mp4`);
    const serveUrl = await bundle(path.join(__dirname, "src/index.tsx"));

    await renderMedia({
      compositionId: "SlideVideo", serveUrl, outputPath: outPath,
      inputProps: { slides: job.slides, audioUrl: job.audio_url, subtitles: job.subtitles },
      codec: "h264", imageFormat: "jpeg"
    });

    // Upload to Supabase Storage
    const uploadRes = await fetch(`${SUPABASE_URL}/storage/v1/object/videos/${job.id}.mp4`, {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, "Content-Type": "video/mp4" },
      body: fs.readFileSync(outPath)
    });
    if (!uploadRes.ok) throw new Error("Upload failed");

    const publicUrl = `${SUPABASE_URL}/storage/v1/object/public/videos/${job.id}.mp4`;

    await fetch(`${SUPABASE_URL}/rest/v1/video_jobs?id=eq.${job.id}`, {
      method: "PATCH",
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ status: "completed", output_url: publicUrl })
    });

    fs.unlinkSync(outPath);
    console.log(`✅ Done: ${publicUrl}`);
  } catch (e) {
    console.error(`❌ Failed: ${job.id}`, e);
    await fetch(`${SUPABASE_URL}/rest/v1/video_jobs?id=eq.${job.id}`, {
      method: "PATCH",
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ status: "failed" })
    });
  }
}

run();
