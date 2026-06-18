"use client";
import { useState, useRef } from "react";

const API = process.env.NEXT_PUBLIC_API_URL;

// ── Natural language summary using Claude API ─────────────────────────────
async function generateSummary(data: any): Promise<string> {
  const labelNames = data.labels?.slice(0, 6).map((l: any) => `${l.Name} (${Math.round(l.Confidence)}%)`).join(", ");
  const faceCount = data.faces?.length || 0;
  const topEmotion = faceCount > 0
    ? [...(data.faces[0].Emotions || [])].sort((a: any, b: any) => b.Confidence - a.Confidence)[0]
    : null;
  const textLines = data.textDetections?.filter((t: any) => t.Type === "LINE").map((t: any) => t.DetectedText) || [];
  const moderation = data.moderationLabels?.map((m: any) => m.Name) || [];

  const prompt = `You are an expert image analyst. Based on the following AWS Rekognition results, write a professional, detailed natural language report describing what is in the image. Be specific and insightful. Write 3-4 sentences maximum.

Labels detected: ${labelNames || "none"}
Faces detected: ${faceCount}${topEmotion ? `, dominant emotion: ${topEmotion.Type.toLowerCase()} (${Math.round(topEmotion.Confidence)}% confidence)` : ""}
Text found in image: ${textLines.length > 0 ? textLines.join(", ") : "none"}
Content moderation flags: ${moderation.length > 0 ? moderation.join(", ") : "none — image is clean"}
${data.textract?.lineItems?.length > 0 ? `Receipt line items detected: ${data.textract.lineItems.length} items` : ""}

Write a professional image analysis report:`;

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-6",
      max_tokens: 1000,
      messages: [{ role: "user", content: prompt }],
    }),
  });

  const json = await res.json();
  return json.content?.[0]?.text || "Analysis complete.";
}

// ── Components ────────────────────────────────────────────────────────────

function Divider() {
  return <div className="border-t border-white/8 my-1" />;
}

function StatRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between items-center py-2.5">
      <span className="text-sm text-zinc-400">{label}</span>
      <span className="text-sm text-zinc-100 font-medium text-right max-w-[60%]">{value}</span>
    </div>
  );
}

function Tag({ text, color }: { text: string; color: string }) {
  const colors: Record<string, string> = {
    blue:   "bg-blue-500/10 text-blue-300 border-blue-500/20",
    green:  "bg-emerald-500/10 text-emerald-300 border-emerald-500/20",
    purple: "bg-purple-500/10 text-purple-300 border-purple-500/20",
    red:    "bg-red-500/10 text-red-300 border-red-500/20",
    amber:  "bg-amber-500/10 text-amber-300 border-amber-500/20",
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium border ${colors[color]}`}>
      {text}
    </span>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-zinc-900 border border-white/8 rounded-2xl overflow-hidden">
      <div className="px-5 py-3 border-b border-white/8">
        <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">{title}</h3>
      </div>
      <div className="px-5 py-1">{children}</div>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────

export default function Home() {
  const [status, setStatus]     = useState("idle");
  const [error, setError]       = useState<string | null>(null);
  const [result, setResult]     = useState<any>(null);
  const [preview, setPreview]   = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function processFile(file: File) {
    setPreview(URL.createObjectURL(file));
    setResult(null);
    setError(null);
    setStatus("Uploading...");

    try {
      // 1. Presign
      const res = await fetch(`${API}/presign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: file.name, contentType: file.type }),
      });
      if (!res.ok) throw new Error(`Presign failed: ${res.status}`);
      const { url, imageId } = await res.json();

      // 2. Upload to S3
      setStatus("Transferring to S3...");
      const s3res = await fetch(url, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });
      if (!s3res.ok) throw new Error(`S3 upload failed: ${s3res.status}`);

      // 3. Poll DynamoDB
      setStatus("Running AI analysis...");
      let attempts = 0;
      while (attempts < 15) {
        await new Promise(r => setTimeout(r, 2000));
        const encodedId = imageId.replace("uploads/", "uploads%2F");
        const r = await fetch(`${API}/analysis/${encodedId}`);
        if (r.ok) {
          const data = await r.json();
          if (data.status === "complete") {
            setResult(data);
            
            setStatus("complete");
            return;
          }
        }
        attempts++;
      }
      throw new Error("Analysis timed out — please try again");
    } catch (e: any) {
      setError(e.message);
      setStatus("idle");
    }
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  }

  const textLines = result?.textDetections
    ?.filter((t: any) => t.Type === "LINE")
    .map((t: any) => t.DetectedText) || [];

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 p-6 font-sans">
      <style>{`
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(12px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .fade-up { animation: fadeUp 0.4s ease-out both; }
        @keyframes shimmer {
          0%   { background-position: -200% 0; }
          100% { background-position: 200% 0; }
        }
        .shimmer {
          background: linear-gradient(90deg, #27272a 25%, #3f3f46 50%, #27272a 75%);
          background-size: 200% 100%;
          animation: shimmer 1.5s infinite;
        }
      `}</style>

      {/* Header */}
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center gap-3 mb-8 fade-up">
          <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center text-base">🧠</div>
          <div>
            <h1 className="text-base font-semibold text-zinc-100">Image Intelligence</h1>
            <p className="text-xs text-zinc-500">Powered by AWS Rekognition </p>
          </div>
        </div>

        {/* Upload zone */}
        <div
          onClick={() => status === "idle" || status === "complete" ? inputRef.current?.click() : null}
          onDragOver={e => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={`relative rounded-2xl border overflow-hidden transition-all duration-200 fade-up
            ${dragging ? "border-blue-500 bg-blue-500/5" : "border-white/10 bg-zinc-900"}
            ${status === "idle" || status === "complete" ? "cursor-pointer hover:border-white/20" : "cursor-default"}`}
          style={{ animationDelay: "0.05s" }}
        >
          <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={handleChange} />

          {/* Image preview */}
          {preview ? (
            <div className="relative">
              <img src={preview} alt="Uploaded" className="w-full max-h-80 object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/80 to-transparent" />
              {(status !== "idle" && status !== "complete") && (
                <div className="absolute inset-0 bg-zinc-950/60 flex flex-col items-center justify-center gap-3">
                  <div className="flex gap-1.5">
                    {[0, 1, 2].map(i => (
                      <div key={i} className="w-2 h-2 rounded-full bg-blue-400"
                        style={{ animation: `fadeUp 0.6s ease-in-out ${i * 0.15}s infinite alternate` }} />
                    ))}
                  </div>
                  <p className="text-sm text-zinc-300 font-medium">{status}</p>
                </div>
              )}
              {status === "complete" && (
                <div className="absolute bottom-3 right-3">
                  <span className="text-xs bg-zinc-900/90 border border-white/10 text-zinc-300 px-2.5 py-1 rounded-full">
                    Click to analyse another
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="p-16 flex flex-col items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-2xl">
                📂
              </div>
              <div className="text-center">
                <p className="text-sm font-medium text-zinc-300">Drop an image or click to browse</p>
                <p className="text-xs text-zinc-500 mt-1">JPG, PNG, WEBP · Photos, receipts, logos, documents</p>
              </div>
            </div>
          )}
        </div>

        {error && (
          <div className="mt-3 px-4 py-3 bg-red-500/10 border border-red-500/20 rounded-xl fade-up">
            <p className="text-sm text-red-400">{error}</p>
          </div>
        )}

        {/* Results */}
        {result && (
          <div className="mt-6 space-y-3">

            
            

            {/* Labels */}
            {result.labels?.length > 0 && (
              <div className="fade-up" style={{ animationDelay: "0.08s" }}>
                <Section title="Detected Objects & Scenes">
                  <div className="py-3 flex flex-wrap gap-1.5">
                    {result.labels.slice(0, 10).map((l: any, i: number) => (
                      <div key={l.Name} className="flex items-center gap-1.5 bg-white/5 border border-white/8 rounded-lg px-2.5 py-1.5">
                        <span className="text-xs font-medium text-zinc-200">{l.Name}</span>
                        <span className="text-xs text-zinc-500">{Math.round(l.Confidence)}%</span>
                      </div>
                    ))}
                  </div>
                </Section>
              </div>
            )}

            {/* Faces */}
            {result.faces?.length > 0 && (
              <div className="fade-up" style={{ animationDelay: "0.12s" }}>
                <Section title={`Face Analysis · ${result.faces.length} detected`}>
                  {result.faces.map((f: any, i: number) => {
                    const emotions = [...(f.Emotions || [])].sort((a: any, b: any) => b.Confidence - a.Confidence);
                    const top = emotions[0];
                    return (
                      <div key={i}>
                        {i > 0 && <Divider />}
                        <StatRow label="Age range" value={`${f.AgeRange?.Low}–${f.AgeRange?.High} years`} />
                        <Divider />
                        <StatRow label="Dominant emotion" value={`${top?.TYPE?.toLowerCase() || top?.Type?.toLowerCase()} · ${Math.round(top?.Confidence)}% confidence`} />
                        <Divider />
                        <StatRow label="Gender" value={`${f.Gender?.Value} · ${Math.round(f.Gender?.Confidence)}%`} />
                        {f.Smile?.Value !== undefined && (
                          <>
                            <Divider />
                            <StatRow label="Smiling" value={f.Smile.Value ? `Yes · ${Math.round(f.Smile.Confidence)}%` : "No"} />
                          </>
                        )}
                      </div>
                    );
                  })}
                </Section>
              </div>
            )}

            {/* Text */}
            {textLines.length > 0 && (
              <div className="fade-up" style={{ animationDelay: "0.16s" }}>
                <Section title="Text Detected">
                  <div className="py-3 space-y-1.5">
                    {textLines.map((t: string, i: number) => (
                      <div key={i} className="flex items-center gap-2">
                        <span className="text-zinc-500 text-xs font-mono w-4">{i + 1}</span>
                        <span className="text-sm text-zinc-200 font-mono bg-white/5 px-2 py-0.5 rounded">{t}</span>
                      </div>
                    ))}
                  </div>
                </Section>
              </div>
            )}

            {/* Textract */}
            {result.textract?.lineItems?.length > 0 && (
              <div className="fade-up" style={{ animationDelay: "0.2s" }}>
                <Section title="Receipt · Extracted Line Items">
                  {result.textract.lineItems.map((item: any, i: number) => (
                    <div key={i}>
                      {i > 0 && <Divider />}
                      <StatRow label={item.description} value={item.amount} />
                    </div>
                  ))}
                </Section>
              </div>
            )}

            {/* Moderation */}
            {result.moderationLabels?.length > 0 && (
              <div className="fade-up" style={{ animationDelay: "0.24s" }}>
                <Section title="Content Moderation Flags">
                  <div className="py-3 flex flex-wrap gap-1.5">
                    {result.moderationLabels.map((m: any) => (
                      <Tag key={m.Name} text={m.Name} color="red" />
                    ))}
                  </div>
                </Section>
              </div>
            )}

            {/* Footer */}
            <div className="fade-up text-center pt-2 pb-6" style={{ animationDelay: "0.28s" }}>
              <p className="text-xs text-zinc-600">
                Analysed {new Date(result.createdAt).toLocaleString()} ·
                AWS Rekognition + Claude AI
              </p>
            </div>

          </div>
        )}
      </div>
    </main>
  );
}