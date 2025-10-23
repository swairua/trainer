import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { ThemeProvider } from "next-themes";

createRoot(document.getElementById("root")!).render(
  <ThemeProvider attribute="class" defaultTheme="system">
    <App />
  </ThemeProvider>
);

// Register a basic service worker for PWA/offline support
if (typeof window !== "undefined" && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/sw.js")
      .then((reg) => {
        // registration successful
        console.log("ServiceWorker registration successful with scope: ", reg.scope);
      })
      .catch((err) => {
        console.warn("ServiceWorker registration failed: ", err);
      });
  });
}
