/** What the top bar calls each page. `back` is where its arrow leads when there is no page to return to. */
interface Page { title: string; back?: string; /** The page names itself, for example with a task's title. */ detail?: boolean }

const PAGES: [RegExp, Page][] = [
  [/^\/$/, { title: "Home" }],
  [/^\/events(\/|$)/, { title: "Events" }],
  [/^\/members$/, { title: "Members" }],
  [/^\/alumni\//, { title: "Members", back: "/members", detail: true }],
  [/^\/tasks$/, { title: "Tasks" }],
  [/^\/tasks\//, { title: "Task", back: "/tasks", detail: true }],
  [/^\/admin$/, { title: "Admin" }],
  [/^\/admin\/chapter$/, { title: "Chapter settings", back: "/admin" }],
  [/^\/admin\/members$/, { title: "Members and roles", back: "/admin" }],
  [/^\/admin\/posts$/, { title: "Posts", back: "/admin" }],
  [/^\/admin\/reports$/, { title: "Reports", back: "/admin" }],
  [/^\/admin\/announcements$/, { title: "Announcements", back: "/admin" }],
  [/^\/admin\/objectives$/, { title: "Objectives", back: "/admin" }],
  [/^\/admin\/objectives\//, { title: "Objective", back: "/admin/objectives", detail: true }],
  [/^\/admin\/violations$/, { title: "Violations", back: "/admin" }],
  [/^\/admin\/log$/, { title: "Activity log", back: "/admin" }],
  [/^\/analytics$/, { title: "Analytics", back: "/admin" }],
  [/^\/careers$/, { title: "Careers", back: "/" }],
  [/^\/documents$/, { title: "Documents", back: "/" }],
  [/^\/notifications$/, { title: "Notifications", back: "/" }],
  [/^\/settings$/, { title: "Settings", back: "/" }],
  [/^\/profile$/, { title: "Profile", back: "/" }],
];

export const pageFor = (pathname: string): Page => PAGES.find(([path]) => path.test(pathname))?.[1] ?? { title: "KappaKonnect", back: "/" };
