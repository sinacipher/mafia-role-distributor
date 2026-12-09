/** Only Blob uploads are allowed through Next's image optimizer. Keep other
 * existing HTTPS image URLs working without opening an unrestricted proxy. */
export function shouldSkipImageOptimization(src: string): boolean {
  if (src.startsWith("/")) return false;
  try {
    const url = new URL(src);
    return url.protocol !== "https:" || !url.hostname.endsWith(".public.blob.vercel-storage.com") || url.port !== "";
  } catch {
    return true;
  }
}
