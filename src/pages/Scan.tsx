import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { codeFromScan } from "@/lib/checkin";

const Scan = () => {
  const navigate = useNavigate();
  const video = useRef<HTMLVideoElement>(null);
  const [problem, setProblem] = useState<"blocked" | "other_code" | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let stopped = false;
    let timer: number | undefined;
    let stream: MediaStream | undefined;
    (async () => {
      try {
        const [{ default: jsQR }, media] = await Promise.all([
          import("jsqr"),
          navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false }),
        ]);
        stream = media;
        if (stopped) return media.getTracks().forEach((t) => t.stop());
        const el = video.current!;
        el.srcObject = media;
        await el.play();
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d", { willReadFrequently: true })!;
        const read = () => {
          if (stopped) return;
          if (el.videoWidth) {
            const scale = Math.min(1, 720 / Math.max(el.videoWidth, el.videoHeight));
            canvas.width = el.videoWidth * scale;
            canvas.height = el.videoHeight * scale;
            context.drawImage(el, 0, 0, canvas.width, canvas.height);
            const found = jsQR(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
            if (found?.data) {
              const code = codeFromScan(found.data);
              if (code) return navigate(`/c/${code}`, { replace: true });
              setProblem("other_code");
            }
          }
          timer = window.setTimeout(read, 180);
        };
        read();
      } catch {
        if (!stopped) setProblem("blocked");
      }
    })();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [navigate, attempt]);

  return (
    <main className="fixed inset-0 bg-black text-white">
      <h1 className="sr-only">Scan to check in</h1>
      {problem !== "blocked" && (
        <>
          <video ref={video} playsInline muted className="h-full w-full object-cover" aria-label="Camera" />
          <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 h-64 w-64 -translate-x-1/2 -translate-y-1/2 rounded-lg border-2 border-white shadow-[0_0_0_100vmax_rgba(0,0,0,0.5)]" />
          <p role="status" className="absolute inset-x-6 bottom-[calc(3rem+env(safe-area-inset-bottom))] text-center font-medium">
            {problem === "other_code" ? "That is not a check-in code" : "Point at the organizer's code"}
          </p>
        </>
      )}
      {problem === "blocked" && (
        <div role="alert" className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
          <p className="text-lg font-semibold">The camera is not available</p>
          <p>Allow camera access in your settings, or scan the code with your phone's own camera.</p>
          <Button variant="secondary" className="h-11" onClick={() => { setProblem(null); setAttempt((n) => n + 1); }}>Try again</Button>
        </div>
      )}
      <Button variant="ghost" size="icon" aria-label="Close" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate("/"))}
        className="absolute right-3 top-[calc(0.75rem+env(safe-area-inset-top))] h-11 w-11 bg-black/50 text-white hover:bg-black/70 hover:text-white">
        <X className="h-6 w-6" />
      </Button>
    </main>
  );
};

export default Scan;
