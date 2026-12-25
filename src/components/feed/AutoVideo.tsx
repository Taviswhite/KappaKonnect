import { useEffect, useRef, type VideoHTMLAttributes } from "react";

interface Props extends Omit<VideoHTMLAttributes<HTMLVideoElement>, "autoPlay" | "muted"> {
  /** Plays while true, stops and stays put while false. */
  active: boolean;
  muted?: boolean;
  videoRef?: React.MutableRefObject<HTMLVideoElement | null>;
}

/** A video that starts by itself. Phones allow that only without sound, and only when the element says so before it loads. */
export function AutoVideo({ active, muted = true, videoRef, ...props }: Props) {
  const own = useRef<HTMLVideoElement | null>(null);
  const attach = (el: HTMLVideoElement | null) => {
    own.current = el;
    if (videoRef) videoRef.current = el;
    if (el) { el.defaultMuted = true; el.muted = muted; }
  };
  const play = () => { if (active && own.current?.paused) own.current.play()?.catch(() => undefined); };
  useEffect(() => {
    const video = own.current;
    if (!active) return video?.pause();
    video?.play()?.catch(() => undefined);
    // Phones stop videos when the app goes to the background.
    const back = () => { if (!document.hidden) video?.play()?.catch(() => undefined); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [active, props.src]);
  return <video {...props} ref={attach} autoPlay={active} muted={muted} playsInline preload={active ? "auto" : "metadata"} onLoadedData={play} />;
}
