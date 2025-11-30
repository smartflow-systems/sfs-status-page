import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

// Load SFS Theme CSS
const themeLink = document.createElement('link');
themeLink.rel = 'stylesheet';
themeLink.href = '/sfs-complete-theme.css';
document.head.appendChild(themeLink);

// Load Circuit Flow Script (sync, not async)
const script = document.createElement('script');
script.src = '/sfs-circuit-flow.js';
script.async = false;
document.head.appendChild(script);

// Render app
createRoot(document.getElementById("root")!).render(<App />);
