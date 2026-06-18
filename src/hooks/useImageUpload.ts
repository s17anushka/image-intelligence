import { useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL;

export function useImageUpload() {
  const [imageId, setImageId]     = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError]         = useState<string | null>(null);

  async function upload(file: File) {
    setUploading(true);
    setError(null);

    console.log("API URL:", API);
    console.log("Starting upload for:"+ file.name);

    try {
      // 1. Get presigned URL
      console.log("Fetching presign URL...");
      const res = await fetch(`${API}/presign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: file.name, contentType: file.type }),
      });

      console.log("Presign response status:", res.status);
      const data = await res.json();
      console.log("Presign response data:", data);

      const { url, imageId } = data;

      // 2. Upload directly to S3
      console.log("Uploading to S3...");
      const s3res = await fetch(url, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });
      console.log("S3 upload status:", s3res.status);

      setImageId(imageId);
    } catch (e: any) {
      console.error("Upload error:", e);
      setError(e.message);
    } finally {
      setUploading(false);
    }
  }

  return { upload, imageId, uploading, error };
}