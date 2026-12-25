import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { checkURLForThreats } from "./lib/threat-detection";

checkURLForThreats();
createRoot(document.getElementById("root")!).render(<App />);
