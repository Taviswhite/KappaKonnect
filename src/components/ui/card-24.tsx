import { useRef, type ReactNode } from "react";
import { motion, useInView, useReducedMotion } from "framer-motion";
import { Clock, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import { AlumniAvatar } from "@/components/AlumniAvatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

// Animated card, adapted from @shadcnspace/card-24 on 21st.dev. It shows only
// what it is given: there are no sample people, pictures or numbers.
export interface EventCardProps {
  title: string;
  /** Where the whole card leads: a page, or something opened in place. */
  to?: string;
  onOpen?: () => void;
  category?: string;
  description?: string | null;
  image?: string;
  /** Shown in place of `image`, for example a video. */
  media?: ReactNode;
  /** The date badge, left out when there is no date to show. */
  month?: string;
  day?: string;
  time?: string;
  location?: string | null;
  attendees?: { name: string; avatar?: string | null }[];
  attendeeLabel?: string;
  /** Sits above the card's own link, so it can be pressed separately. */
  action?: ReactNode;
  muted?: boolean;
  /** Half the screen, edge to edge, with the text over the picture. */
  hero?: boolean;
  /** Under the text of a hero card. */
  footer?: ReactNode;
  className?: string;
}

const content = { hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0, transition: { staggerChildren: 0.05, delayChildren: 0.1 } } };
const item = { hidden: { opacity: 0, y: 8 }, visible: { opacity: 1, y: 0, transition: { duration: 0.25, ease: "easeOut" as const } } };
const MotionSeparator = motion.create(Separator);

export function EventCard({
  title, to, onOpen, category, description, image, media, month, day, time, location, attendees = [], attendeeLabel, action, muted, hero, footer, className,
}: EventCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.15 });
  const still = useReducedMotion();
  const shown = inView || !!still;
  const hasImage = !!image || !!media;
  // Stretches over the card, so there is one large target and one link to read out.
  const cover = "text-left after:absolute after:inset-0 after:rounded-[inherit] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring";

  const badge = month && day && (
    <motion.div initial={still ? false : { opacity: 0, scale: 0.6 }} animate={shown ? { opacity: 1, scale: 1 } : {}} transition={{ type: "spring", stiffness: 260, damping: 18, delay: 0.1 }}
      className="absolute left-3 top-3 flex w-[3.25rem] flex-col items-center overflow-hidden rounded-lg bg-card">
      <span className="w-full bg-accent py-0.5 text-center text-[11px] font-semibold uppercase tracking-wide text-accent-foreground">{month}</span>
      <span className="py-1 text-lg font-bold leading-none tabular-nums text-foreground">{day}</span>
    </motion.div>
  );

  if (hero) {
    const face = "absolute inset-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";
    return (
      <motion.div ref={ref} initial={still ? false : { opacity: 0 }} animate={shown ? { opacity: 1 } : {}} transition={{ duration: 0.25 }}
        className={cn("group relative h-[50svh] min-h-[18rem] w-full overflow-hidden", className)}>
        {media ?? (image && <img src={image} alt="" className="h-full w-full object-cover" />)}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/60 to-transparent" />
        {/* Covers the whole picture; the text below lets taps through to it. */}
        {to ? <Link to={to} aria-label={title} className={face} /> : <button type="button" onClick={onOpen} aria-label={title} className={face} />}
        {/* Fades into the page, in its own color, so the picture has no edge. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 -bottom-px h-3/5 bg-[linear-gradient(to_top,hsl(var(--background))_5%,hsl(var(--background)/0.92)_20%,hsl(var(--background)/0.7)_40%,hsl(var(--background)/0.3)_68%,transparent_100%)]" />
        <div className={cn("pointer-events-none absolute inset-x-0 bottom-0 px-4 text-foreground lg:px-6", footer ? "pb-1" : "pb-4")}>
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <h2 className="line-clamp-2 font-body text-lg font-semibold">{title}</h2>
            {attendeeLabel && <p className="mt-1 truncate text-sm text-foreground/80">{attendeeLabel}</p>}
          </div>
          {action && <div className="pointer-events-auto shrink-0">{action}</div>}
        </div>
        {footer && <div className="pointer-events-auto">{footer}</div>}
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div ref={ref} initial={still ? false : { opacity: 0, y: 16 }} animate={shown ? { opacity: 1, y: 0 } : {}} transition={{ duration: 0.25, ease: "easeOut" }} className={cn("h-full w-full", className)}>
      <Card className="group relative flex h-full flex-col gap-0 overflow-hidden rounded-2xl border-border p-0 shadow-none">
        <div className={cn("relative w-full shrink-0 overflow-hidden bg-crimson", hasImage ? "h-44" : "h-20", muted && "opacity-60")}>
          {media ?? (image && <img src={image} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 ease-out motion-safe:group-hover:scale-105" />)}
          {badge}
        </div>
        <CardContent className="flex flex-1 flex-col p-5">
          <motion.div variants={content} initial={still ? false : "hidden"} animate={shown ? "visible" : "hidden"} className="flex flex-1 flex-col gap-4">
            <motion.div variants={item} className="flex flex-col items-start gap-2">
              {category && <Badge variant="outline" className="rounded-full border-border text-foreground">{category}</Badge>}
              <h3 className={cn("font-body text-base font-semibold text-foreground", muted && "text-muted-foreground line-through")}>
                {to ? <Link to={to} className={cover}>{title}</Link> : onOpen ? <button type="button" onClick={onOpen} className={cover}>{title}</button> : title}
              </h3>
              {description && <p className="line-clamp-2 text-sm text-muted-foreground [overflow-wrap:anywhere]">{description}</p>}
            </motion.div>
            {(time || location) && (
              <motion.div variants={item} className="flex flex-col gap-1.5 text-sm text-muted-foreground">
                {time && <span className="flex items-center gap-2"><Clock className="h-4 w-4 shrink-0" aria-hidden="true" />{time}</span>}
                {location && <span className="flex items-center gap-2"><MapPin className="h-4 w-4 shrink-0" aria-hidden="true" /><span className="line-clamp-1">{location}</span></span>}
              </motion.div>
            )}
            {(attendeeLabel || action) && (
              <>
                <MotionSeparator variants={item} className="mt-auto" />
                <motion.div variants={item} className="flex min-h-11 items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    {attendees.length > 0 && (
                      <div className="flex shrink-0 -space-x-2">
                        {attendees.slice(0, 3).map((person, i) => (
                          <motion.div key={i} initial={still ? false : { opacity: 0, scale: 0.5 }} animate={shown ? { opacity: 1, scale: 1 } : {}} transition={{ type: "spring", stiffness: 300, damping: 20, delay: 0.2 + i * 0.05 }}>
                            <AlumniAvatar alum={{ full_name: person.name, avatar_url: person.avatar }} className="h-7 w-7 border-2 border-card text-[10px]" />
                          </motion.div>
                        ))}
                      </div>
                    )}
                    {attendeeLabel && <span className="truncate text-sm text-muted-foreground">{attendeeLabel}</span>}
                  </div>
                  {action && <div className="relative z-10 shrink-0">{action}</div>}
                </motion.div>
              </>
            )}
          </motion.div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
