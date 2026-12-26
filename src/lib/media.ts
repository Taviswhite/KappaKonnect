import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";
import { clearBackground, visibleBox } from "@/lib/logo";

const BUCKET = "chapter-media";
const MAX_SIDE = 1800;

/** Re-draws the picture, which shrinks it and drops hidden data such as where it was taken. A logo loses its plain background, to sit on any page. */
export async function prepareImage(file: File, logo = false, side = logo ? 800 : MAX_SIDE): Promise<Blob> {
  if (file.size > 25 * 1024 * 1024) throw new Error("Choose an image under 25 MB");
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => {
    throw new Error("That file is not a picture this device can read");
  });
  const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d")!;
  if (!logo) {
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  if (logo) {
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    clearBackground(pixels.data, canvas.width, canvas.height);
    // Without the empty space around it, so every logo fills the room it is given.
    const box = visibleBox(pixels.data, canvas.width, canvas.height);
    if (box) {
      canvas.width = box.width;
      canvas.height = box.height;
      context.putImageData(pixels, -box.left, -box.top);
    }
  }
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not read that picture"))), logo ? "image/png" : "image/jpeg", 0.85),
  );
}

export async function uploadImage(file: File, userId: string, logo = false): Promise<string> {
  const path = `${activeChapterId()}/${userId}/${crypto.randomUUID()}.${logo ? "png" : "jpg"}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, await prepareImage(file, logo), { contentType: logo ? "image/png" : "image/jpeg" });
  if (error) throw new Error("Could not upload the picture");
  return path;
}

/** A picture as an address the page may show. The site's security rules refuse blob: ones. */
export const toDataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result as string);
  reader.onerror = () => reject(new Error("Could not read that picture"));
  reader.readAsDataURL(blob);
});

/** The chapter's logo, ready to sit on the page. Those saved before backgrounds were removed are JPEGs. */
export async function loadLogo(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from(BUCKET).download(path);
  if (error) throw error;
  return toDataUrl(path.endsWith(".jpg") ? await prepareImage(new File([data], "logo"), true) : data);
}

export const removeImages = (paths: string[]) => supabase.storage.from(BUCKET).remove(paths);

export function useImageUrls(paths: (string | null)[]) {
  const wanted = [...new Set(paths.filter((p): p is string => !!p))].sort();
  const { data } = useQuery({
    queryKey: ["media-urls", wanted],
    enabled: wanted.length > 0,
    staleTime: 45 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(wanted, 3600);
      if (error) throw error;
      return new Map(data.map((d) => [d.path ?? "", d.signedUrl]));
    },
  });
  return (path: string | null) => (path && data?.get(path)) || undefined;
}
