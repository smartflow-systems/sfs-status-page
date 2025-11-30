import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

// Load SFS Theme
const link = document.createElement('link');
link.rel = 'stylesheet';
link.href = '/sfs-complete-theme.css';
document.head.appendChild(link);

// Initialize Circuit Flow
const script = document.createElement('script');
script.src = '/sfs-circuit-flow.js';
script.async = true;
document.head.appendChild(script);

createRoot(document.getElementById("root")!).render(<App />);
