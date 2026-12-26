import type { ReactNode } from "react";
import logo from "@/assets/app-mark.png";

/** The screen before signing in: always black, like the app's launch screen, so opening the app is one continuous step. */
export function AuthFrame({ title, children, footer }: { title: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="dark min-h-screen bg-black text-foreground">
      <div className="flex min-h-screen flex-col bg-[radial-gradient(90%_45%_at_50%_0%,hsl(357_60%_28%/0.55),transparent)] px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-[calc(1.5rem+env(safe-area-inset-top))]">
        <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-6">
          <div className="mb-10 text-center animate-in fade-in-0 zoom-in-95 duration-500">
            <img src={logo} alt="" className="mx-auto h-20 object-contain" />
            <p className="mt-4 text-lg font-bold tracking-tight">KappaKonnect</p>
          </div>
          {/* Keyed, so changing between signing in and signing up eases in. */}
          <div key={title} className="animate-in fade-in-0 slide-in-from-bottom-3 duration-300">
            <h1 className="mb-6 text-3xl font-bold tracking-tight">{title}</h1>
            {children}
          </div>
        </main>
        {footer && <footer className="mx-auto max-w-sm text-center text-sm text-muted-foreground">{footer}</footer>}
      </div>
    </div>
  );
}
