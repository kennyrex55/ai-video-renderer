import { bundle } from "@remotion/bundler";
import { renderMedia } from "@remotion/renderer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_KEY;

console.log('🚀 Starting render job...');
console.log('Supabase URL:', SUPABASE_URL);
console.log('Has key:', !!SUPABASE_KEY);

async function run() {
  try {
    console.log('📥 Fetching pending jobs...');
    const jobsRes = await fetch(`${SUPABASE_URL}/rest/v1/video_jobs?status=eq.pending&limit=1`, {
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }
    });
    
    console.log('Response status:', jobsRes.status);
    const jobs = await jobsRes.json();
    console.log('Jobs found:', jobs.length);
    
    if (!jobs.length) { 
      console.log('No pending jobs, exiting');
      return; 
    }

    const job = jobs[0];
    console.log(`📥 Processing job ${job.id}`);
    console.log('Slides:', job.slides?.length);
    console.log('Audio URL:', job.audio_url);

    await fetch(`${SUPABASE_URL}/rest/v1/video_jobs?id=eq.${job.id}`, {
      method: "PATCH",
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ status: "rendering" })
    });

    const outPath = path.join(__dirname, `${job.id}.mp4`);
    console.log('📦 Output path:', outPath);
    
    console.log(' Bundling Remotion...');
    const serveUrl = await bundle(path.join(__dirname, "src/index.tsx"));
    console.log('Serve URL:', serveUrl);

    console.log('🎥 Rendering media...');
    await renderMedia({
      compositionId: "SlideVideo", 
      serveUrl, 
      outputPath: outPath,
      inputProps: { 
        slides: job.slides, 
        audioUrl: job.audio_url, 
        subtitles: job.subtitles 
      },
      codec: "h264",
      imageFormat: "jpeg",
      logLevel: "verbose"
    });
    
    console.log('✅ Render complete, file size:', fs.statSync(outPath).size, 'bytes');

    console.log('⬆️ Uploading to Supabase...');
    const uploadRes = await fetch(`${SUPABASE_URL}/storage/v1/object/videos/${job.id}.mp4`, {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, "Content-Type": "video/mp4" },
      body: fs.readFileSync(outPath)
    });
    
    console.log('Upload status:', uploadRes.status);
    if (!uploadRes.ok) {
      const errorText = await uploadRes.text();
      throw new Error(`Upload failed: ${uploadRes.status} - ${errorText}`);
    }

    const publicUrl = `${SUPABASE_URL}/storage/v1/object/public/videos/${job.id}.mp4`;
    console.log(' Public URL:', publicUrl);

    await fetch(`${SUPABASE_URL}/rest/v1/video_jobs?id=eq.${job.id}`, {
      method: "PATCH",
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ status: "completed", output_url: publicUrl })
    });

    fs.unlinkSync(outPath);
    console.log(`✅✅✅ SUCCESS: ${publicUrl}`);
  } catch (e) {
    console.error('💥💥 FATAL ERROR:', e);
    console.error('Stack:', e.stack);
    throw e;
  }
}

run().catch(() => process.exit(1));
