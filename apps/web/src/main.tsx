import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "@tanstack/react-router";
import { installDeepLinkHandler } from "./platform/deepLink";
import { Toasts } from "./platform/index";
import { router } from "./router";
import "katex/dist/katex.min.css";
import "./styles.css";
import "./ui/controls.css";

const rootElement = document.getElementById("root");
if (rootElement === null) throw new Error("missing #root element");

void installDeepLinkHandler();

createRoot(rootElement).render(
  <StrictMode>
    <RouterProvider router={router} />
    <Toasts />
  </StrictMode>,
);
