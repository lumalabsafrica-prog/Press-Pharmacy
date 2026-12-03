import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./onboarding-scroll.css";

createRoot(document.getElementById("app")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Register the PWA service worker only in production builds.
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((error) => {
      console.error("Press Care service worker registration failed:", error);
    });
  });
}
