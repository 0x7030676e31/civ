import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/jacquard-24/400.css";
import "@fontsource/nunito/600.css";
import "@fontsource/nunito/800.css";
import "./ui/styles.css";
import { injectTheme } from "./ui/theme";
import { StyleLab } from "./ui/lab/StyleLab";

injectTheme();

createRoot(document.getElementById("root")!).render(
    <StrictMode>
        <StyleLab />
    </StrictMode>,
);
