"use client";
import useSWR from "swr";

const API = process.env.NEXT_PUBLIC_API_URL;
const fetcher = (url: string) => fetch(url).then(r => r.json());

export function AnalysisCard({ imageId }: { imageId: string }) {
  const { data, isLoading } = useSWR(
    `${API}/analysis/${encodeURIComponent(imageId)}`,
    fetcher,
    { refreshInterval: (data) => data?.status === "complete" ? 0 : 2000 }
  );

  if (isLoading || !data?.status) {
    return (
      <div className="mt-8 p-6 rounded-2xl border border-gray-200 animate-pulse">
        <div className="h-4 bg-gray-200 rounded w-1/3 mb-3"/>
        <div className="h-4 bg-gray-200 rounded w-2/3 mb-3"/>
        <div className="h-4 bg-gray-200 rounded w-1/2"/>
        <p className="text-sm text-gray-400 mt-4">Analysing image…</p>
      </div>
    );
  }

  return (
    <div className="mt-8 space-y-6">

      {/* Labels */}
      {data.labels?.length > 0 && (
        <Section title="🏷️ Labels">
          <div className="flex flex-wrap gap-2">
            {data.labels.map((l: any) => (
              <span key={l.Name}
                className="px-3 py-1 bg-blue-50 text-blue-700 rounded-full text-sm font-medium">
                {l.Name} <span className="opacity-60">{Math.round(l.Confidence)}%</span>
              </span>
            ))}
          </div>
        </Section>
      )}

      {/* Faces */}
      {data.faces?.length > 0 && (
        <Section title={`👤 Faces (${data.faces.length})`}>
          {data.faces.map((f: any, i: number) => {
            const topEmotion = [...(f.Emotions || [])]
              .sort((a: any, b: any) => b.Confidence - a.Confidence)[0];
            return (
              <div key={i} className="text-sm text-gray-700">
                Age {f.AgeRange?.Low}–{f.AgeRange?.High}
                {topEmotion && ` · ${topEmotion.Type.toLowerCase()} (${Math.round(topEmotion.Confidence)}%)`}
              </div>
            );
          })}
        </Section>
      )}

      {/* Moderation */}
      {data.moderationLabels?.length > 0 && (
        <Section title="🚨 Moderation flags">
          <div className="flex flex-wrap gap-2">
            {data.moderationLabels.map((m: any) => (
              <span key={m.Name}
                className="px-3 py-1 bg-red-50 text-red-700 rounded-full text-sm">
                {m.Name}
              </span>
            ))}
          </div>
        </Section>
      )}

      {/* Text detections */}
      {data.textDetections?.length > 0 && (
        <Section title="🔤 Text detected">
          <p className="text-sm text-gray-700">
            {[...new Set(
              data.textDetections
                .filter((t: any) => t.Type === "LINE")
                .map((t: any) => t.DetectedText)
            )].join(" · ")}
          </p>
        </Section>
      )}

      {/* Textract line items */}
      {data.textract?.lineItems?.length > 0 && (
        <Section title="🧾 Receipt line items">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-gray-400 border-b">
                <th className="pb-2">Item</th>
                <th className="pb-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {data.textract.lineItems.map((item: any, i: number) => (
                <tr key={i} className="border-b last:border-0">
                  <td className="py-2 text-gray-700">{item.description}</td>
                  <td className="py-2 text-right font-mono text-gray-900">{item.amount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}

    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="p-5 rounded-2xl border border-gray-100 shadow-sm bg-white">
      <h3 className="font-semibold text-gray-800 mb-3">{title}</h3>
      {children}
    </div>
  );
}