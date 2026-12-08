// Compress before the network request; the server independently validates and
// re-encodes the uploaded bytes before saving them.
export async function prepareImageUpload(file: Blob, signal?: AbortSignal): Promise<Blob> {
  signal?.throwIfAborted();
  if (file.type === "image/webp" && file.size <= 100_000) return file;
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    if (bitmap.width * bitmap.height > 24_000_000) throw new Error("Choose an image up to 24 megapixels.");
    const scale = Math.min(1, 2560 / bitmap.width, 1920 / bitmap.height);
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Your browser could not process this image.");
    let width = Math.max(1, Math.round(bitmap.width * scale));
    let height = Math.max(1, Math.round(bitmap.height * scale));
    for (let attempt = 0; attempt < 12; attempt++) {
      canvas.width = width; canvas.height = height;
      context.drawImage(bitmap, 0, 0, width, height);
      let smallest: Blob | null = null;
      for (const quality of [0.85, 0.72, 0.58]) {
        signal?.throwIfAborted();
        const encoded = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality));
        if (!encoded || encoded.type !== "image/webp") throw new Error("Your browser does not support WebP uploads. Please use an updated browser.");
        if (encoded.size <= 100_000) return encoded;
        smallest = encoded;
      }
      const resize = Math.min(0.8, Math.sqrt(100_000 / smallest!.size) * 0.92);
      width = Math.max(1, Math.floor(width * resize)); height = Math.max(1, Math.floor(height * resize));
    }
    throw new Error("Unable to compress this image below 100 KB. Choose another image.");
  } finally { bitmap.close(); }
}
