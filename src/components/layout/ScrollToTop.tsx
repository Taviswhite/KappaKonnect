import { useEffect } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

/** A new page starts at its top. Going back returns to where one was, and an event opens over its list without moving it. */
export function ScrollToTop() {
  const type = useNavigationType();
  const page = useLocation().pathname.replace(/^\/events\/.*/, "/events");
  useEffect(() => {
    if (type !== "POP") window.scrollTo(0, 0);
    // Only a change of page counts, not the way it was reached.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);
  return null;
}
