const SAFE_IMAGE_DATA_URI =
  /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

export function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function isSafeReceiptUrl(url: string): boolean {
  if (SAFE_IMAGE_DATA_URI.test(url)) return true;
  return isSafeHttpUrl(url);
}
