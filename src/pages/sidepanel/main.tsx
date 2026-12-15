import React from "react";
import { createRoot } from "react-dom/client";
import { ChatWorkspace } from "../../components/ChatWorkspace";
import "../../styles/app.css";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ChatWorkspace variant="sidepanel" />
  </React.StrictMode>
);
