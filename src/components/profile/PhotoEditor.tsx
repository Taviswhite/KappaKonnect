import { useEffect, useRef, useState } from "react";
import { ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CENTERED, MAX_ZOOM, cropOf, fit, shownSize, type Placement, type Size } from "@/lib/crop";
import { toDataUrl } from "@/lib/media";

/** Shape of a profile photo wherever it is shown large. */
const OUT = { width: 1000, height: 1250 };

/** Drag to move, and pinch or use the slider to zoom. Saves only what is inside the frame. */
export function PhotoEditor({ picture, busy, onSave, onClose }: { picture: Blob; busy: boolean; onSave: (photo: Blob) => void; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [src, setSrc] = useState<string>();
  const [size, setSize] = useState<Size | null>(null);
  const [frame, setFrame] = useState<Size | null>(null);
  const [at, setAt] = useState<Placement>(CENTERED);
  const fingers = useRef(new Map<number, { x: number; y: number }>());

  useEffect(() => { let gone = false; void toDataUrl(picture).then((u) => { if (!gone) setSrc(u); }); return () => { gone = true; }; }, [picture]);
  const place = (next: (p: Placement) => Placement) => { if (size && frame) setAt((p) => fit(size, frame, next(p))); };
  const spread = () => { const [a, b] = [...fingers.current.values()]; return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };

  const move = (e: React.PointerEvent) => {
    const from = fingers.current.get(e.pointerId);
    if (!from) return;
    const before = spread(), many = fingers.current.size;
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const after = spread();
    // Two fingers share the movement between them.
    place((p) => ({ zoom: before && after ? p.zoom * (after / before) : p.zoom, x: p.x + (e.clientX - from.x) / many, y: p.y + (e.clientY - from.y) / many }));
  };
  const lift = (e: React.PointerEvent) => { fingers.current.delete(e.pointerId); };

  const save = async () => {
    if (!size || !frame) return;
    const part = cropOf(size, frame, at);
    const bitmap = await createImageBitmap(picture);
    const canvas = document.createElement("canvas");
    // Never larger than what was there, which would only blur it.
    const scale = Math.min(1, part.width / OUT.width);
    canvas.width = Math.round(OUT.width * scale);
    canvas.height = Math.round(OUT.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, part.left, part.top, part.width, part.height, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    canvas.toBlob((b) => b && onSave(b), "image/jpeg", 0.88);
  };

  const shown = size && frame ? shownSize(size, frame, at.zoom) : null;
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Adjust photo</DialogTitle><DialogDescription>Drag to move it. Pinch or use the slider to zoom.</DialogDescription></DialogHeader>
        <div ref={box} onPointerDown={(e) => { fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); e.currentTarget.setPointerCapture?.(e.pointerId); }}
          onPointerMove={move} onPointerUp={lift} onPointerCancel={lift}
          className="relative mx-auto aspect-[4/5] w-full max-w-[min(20rem,44dvh)] cursor-grab touch-none select-none overflow-hidden rounded-3xl bg-muted active:cursor-grabbing">
          {src && <img src={src} alt="Your photo" draggable={false}
            onLoad={(e) => { setSize({ width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight }); setFrame({ width: box.current!.clientWidth, height: box.current!.clientHeight }); }}
            className="pointer-events-none absolute left-1/2 top-1/2 max-w-none"
            style={shown ? { width: shown.width, height: shown.height, transform: `translate(calc(-50% + ${at.x}px), calc(-50% + ${at.y}px))` } : { opacity: 0 }} />}
          <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-3xl ring-1 ring-inset ring-white/25" />
        </div>
        <div className="flex items-center gap-3 text-muted-foreground">
          <ZoomOut className="h-5 w-5 shrink-0" aria-hidden="true" />
          <input type="range" aria-label="Zoom" min={1} max={MAX_ZOOM} step={0.01} value={at.zoom} onChange={(e) => { const zoom = Number(e.target.value); place((p) => ({ ...p, zoom })); }} className="h-11 min-w-0 flex-1 accent-[hsl(var(--accent))]" />
          <ZoomIn className="h-5 w-5 shrink-0" aria-hidden="true" />
        </div>
        <div className="sheet-footer grid grid-cols-2 gap-3">
          <Button type="button" variant="outline" size="lg" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="button" size="lg" disabled={busy || !shown} onClick={() => void save()}>{busy ? "Saving…" : "Save"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
