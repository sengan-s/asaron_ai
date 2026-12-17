import React from "react";
import type { ArtifactPayload } from "../shared/protocol";

/** Firefox has no manifest sandbox. Never give generated HTML extension privileges. */
export function StaticArtifactPreview({ artifact }: { artifact: ArtifactPayload }) {
  const policy = "default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:; form-action 'none'; base-uri 'none'";
  return (
    <iframe
      sandbox=""
      referrerPolicy="no-referrer"
      srcDoc={`<!doctype html><html><head><meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="${policy}"></head><body>${artifact.code}</body></html>`}
      className="flex-1 w-full border-none bg-white"
      title="Sandboxed Artifact Preview"
    />
  );
}
