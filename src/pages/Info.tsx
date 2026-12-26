import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { SUPPORT_EMAIL } from "@/lib/site";

const UPDATED = "December 25, 2026";
const LINK = "font-medium text-brand underline underline-offset-4";

/** Open to everyone, signed in or not. */
function InfoPage({ title, updated, children }: { title: string; updated?: boolean; children: ReactNode }) {
  const navigate = useNavigate();
  return (
    <main className="min-h-screen bg-background px-4 pb-[calc(3rem+env(safe-area-inset-bottom))] pt-[calc(1rem+env(safe-area-inset-top))]">
      <article className="mx-auto max-w-2xl space-y-6">
        <Button variant="ghost" className="-ml-3" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate("/"))}><ArrowLeft />Back</Button>
        <header><h1 className="page-title">{title}</h1>{updated && <p className="mt-1 text-sm text-muted-foreground">Updated {UPDATED}</p>}</header>
        {children}
        <footer className="flex flex-wrap gap-x-5 border-t border-border pt-4 text-sm">
          {[["/privacy", "Privacy policy"], ["/rules", "Community rules"], ["/support", "Support"]].map(([to, label]) => <Link key={to} to={to} className="flex min-h-11 items-center text-muted-foreground hover:text-foreground">{label}</Link>)}
        </footer>
      </article>
    </main>
  );
}
const Section = ({ title, children }: { title: string; children: ReactNode }) => <section className="space-y-2"><h2 className="section-title">{title}</h2>{children}</section>;
const List = ({ items }: { items: ReactNode[] }) => <ul className="list-disc space-y-1.5 pl-5">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>;
const Contact = ({ about }: { about: string }) => (SUPPORT_EMAIL
  ? <p>Email <a className={LINK} href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> {about}.</p>
  : <p>Contact your chapter's leaders {about}.</p>);

export const Privacy = () => (
  <InfoPage title="Privacy policy" updated>
    <p>KappaKonnect helps a chapter organize its members, events and work. This explains what it keeps about you, who sees it, and how to have it deleted. It does not show ads, sell your information, or track you across other apps or websites.</p>
    <Section title="What we collect">
      <List items={[
        <><strong>Account:</strong> your name, email and password. Passwords are stored scrambled and nobody can read them.</>,
        <><strong>Profile, if you add it:</strong> photo, phone, bio, line and crossing details, graduation year, school and work details, location and LinkedIn.</>,
        <><strong>Chapter records:</strong> your role, committees, RSVPs, attendance, tasks, objectives, document signatures and any violations recorded by leaders.</>,
        <><strong>What you post:</strong> photos, videos, captions, comments, documents, jobs, mentorship requests and reports.</>,
        <><strong>Event guests:</strong> the name, email and organization a guest enters at check-in.</>,
        <><strong>Notifications:</strong> if you turn them on, an address that lets your device receive them.</>,
        <><strong>Activity log:</strong> changes to chapter records and sign-in attempts, kept for security.</>,
      ]} />
    </Section>
    <Section title="Camera, microphone, photos and location">
      <List items={[
        "The camera reads check-in codes, and takes photos or videos when you choose to. Pictures used for scanning are not saved.",
        "The microphone is used only while you record a video.",
        "Location is asked for only when an event requires you to be there. It is compared with the event's location and not kept. An organizer who turns this on saves the event's location.",
        "Location is removed from photos you upload. A video can still include where it was filmed.",
      ]} />
    </Section>
    <Section title="Who can see it">
      <List items={[
        "Members of your chapter see your name, photo, position, committees, line and career details. People in other chapters do not.",
        "Your phone and email are shown to members only if you turn that on in Settings. Chapter leaders can always see them.",
        "Chapter leaders see attendance, objectives, violations and reports.",
        "If you ask someone for mentorship, they get your message and your email.",
        "Profile photos can be opened by anyone who has the exact link.",
      ]} />
    </Section>
    <Section title="Companies that help run it">
      <p>Supabase stores accounts, records and files. Vercel serves the website. Google Fonts supplies the typeface. Apple, Google or Mozilla deliver notifications if you turn them on. They handle information only to provide those services.</p>
    </Section>
    <Section title="How long it is kept">
      <List items={[
        "Your information is kept while you have an account.",
        "Event guests' details are deleted automatically, after 180 days unless the chapter chose another period.",
        "When you delete your account, your sign-in, profile, photo, alumni details, posts, comments, jobs, private documents, RSVPs, attendance and violations are deleted.",
        "Events, tasks and announcements you made, documents and task files you shared, and the activity log stay with the chapter, without your name attached. Text that others wrote may still mention you.",
      ]} />
    </Section>
    <Section title="Your choices">
      <List items={[
        "Change your profile and what you share at any time in Profile and Settings.",
        "Delete anything you posted.",
        "Delete your account in Settings, or on the join page if you are not in a chapter.",
        "Turn off notifications, camera, microphone or location in your device's settings.",
      ]} />
    </Section>
    <Section title="Age"><p>KappaKonnect is for college students and alumni. It is not for children under 13.</p></Section>
    <Section title="Questions"><Contact about="with questions, or to ask for a copy or deletion of your information" /></Section>
  </InfoPage>
);

export const Rules = () => (
  <InfoPage title="Community rules" updated>
    <p>By using KappaKonnect you agree to these rules. Objectionable content and abusive behavior are not tolerated.</p>
    <Section title="Do not post or send">
      <List items={["Harassment, bullying, threats or hazing.", "Hate toward any person or group.", "Sexual or violent content.", "Someone's private information or photos without their permission.", "False information, scams or spam.", "Anything illegal, or that you have no right to share."]} />
    </Section>
    <Section title="What happens">
      <List items={["Leaders approve photos and videos before the chapter sees them.", "You can report posts, profiles, comments and jobs. Leaders are told right away and should act within 24 hours.", "You can block a person from their profile.", "Leaders can remove content and suspend or remove anyone who breaks these rules."]} />
    </Section>
    <Section title="Contact"><Contact about="if leaders have not dealt with a problem" /></Section>
  </InfoPage>
);

export const Support = () => (
  <InfoPage title="Support">
    <Section title="Get help"><Contact about="for help with KappaKonnect" /></Section>
    <Section title="Common questions">
      <List items={[
        <><strong>I can't sign in.</strong> Choose Forgot password on the sign-in page.</>,
        <><strong>How do I join my chapter?</strong> Ask a chapter leader for the join code, create an account, then enter it.</>,
        <><strong>How do I report something?</strong> Open the post, profile, comment or job and choose Report.</>,
        <><strong>How do I delete my account?</strong> Open Settings and choose Delete account. If you are not in a chapter, it is on the join page.</>,
      ]} />
    </Section>
  </InfoPage>
);
