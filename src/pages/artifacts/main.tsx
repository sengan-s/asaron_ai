import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Code2, Eye } from "lucide-react";
import type { ArtifactPayload } from "../../shared/protocol";
import { IS_FIREFOX } from "../../shared/platform";
import { StaticArtifactPreview } from "../../components/ArtifactPreview";
import "../../styles/app.css";

const ACTIVE_ARTIFACT_KEY = "asaron_active_artifact_v1";

function ArtifactsPage() {
  const [artifact, setArtifact] = useState<ArtifactPayload | null>(null);
  const [tab, setTab] = useState<"preview" | "code">("preview");
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    chrome.storage.local.get(ACTIVE_ARTIFACT_KEY).then((data) => {
      const item = data[ACTIVE_ARTIFACT_KEY] as ArtifactPayload | undefined;
      if (item) setArtifact(item);
    });
  }, []);

  const postArtifact = () => {
    if (IS_FIREFOX || !artifact || !iframeRef.current?.contentWindow) return;
    iframeRef.current.contentWindow.postMessage(
      {
        type: "render-artifact",
        language: artifact.language,
        code: artifact.code
      },
      "*"
    );
  };

  useEffect(() => {
    if (tab === "preview") {
      postArtifact();
    }
  });

  if (!artifact) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-950 text-sm text-slate-400">
        No artifact loaded. Click "Preview Artifact" on any HTML or SVG block in chat.
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-slate-950 text-slate-100">
      <header className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5">
        <div>
          <h1 className="text-sm font-semibold">{artifact.title}</h1>
          <p className="text-[11px] text-slate-400">
            Sandboxed {artifact.language.toUpperCase()} preview
            {IS_FIREFOX ? " (static preview; scripts and external resources are disabled)" : " (isolated MV3 sandbox)"}
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 p-1">
          <button
            type="button"
            onClick={() => setTab("preview")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium ${
              tab === "preview" ? "bg-violet-600 text-white" : "text-slate-400 hover:text-white"
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            Preview
          </button>
          <button
            type="button"
            onClick={() => setTab("code")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium ${
              tab === "code" ? "bg-violet-600 text-white" : "text-slate-400 hover:text-white"
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            Source
          </button>
        </div>
      </header>

      {tab === "preview" ? (
        IS_FIREFOX ? <StaticArtifactPreview artifact={artifact} /> :
        <iframe
          ref={iframeRef}
          onLoad={postArtifact}
          src={chrome.runtime.getURL("artifact-sandbox.html")}
          className="flex-1 w-full border-none bg-white"
          title="Sandboxed Artifact Preview"
        />
      ) : (
        <pre className="flex-1 overflow-auto bg-slate-950 p-4 font-mono text-xs text-slate-200">
          <code>{artifact.code}</code>
        </pre>
      )}
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ArtifactsPage />
  </React.StrictMode>
);
