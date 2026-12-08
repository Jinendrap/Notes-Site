"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ACCEPT, fileKind, unsupportedMessage } from "@/lib/convertFiles";
import { uploadFilesToNote } from "@/lib/uploadNoteFiles";

// "Add files" box on the note page. The conversion work lives in lib/uploadNoteFiles.js.
export default function NoteFileUploader({ noteId }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [doneMessage, setDoneMessage] = useState("");
  const [notice, setNotice] = useState("");

  async function handleChange(e) {
    const chosen = Array.from(e.target.files || []);
    e.target.value = "";
    if (chosen.length === 0) return;

    setError("");
    setDoneMessage("");
    setNotice("");

    const bad = chosen.find((f) => !fileKind(f.name));
    if (bad) {
      setError(unsupportedMessage(bad.name));
      return;
    }

    setBusy(true);
    setProgress("Starting...");

    const supabase = createClient();
    const result = await uploadFilesToNote(supabase, noteId, chosen, setProgress);

    if (result.error) {
      setError(
        result.error +
          (result.added > 0
            ? ` ${result.added} file${result.added === 1 ? " was" : "s were"} added before this.`
            : "")
      );
    }
    if (result.added > 0) {
      setDoneMessage(`Done. ${result.added} file${result.added === 1 ? "" : "s"} added.`);
      if (result.warnings.length > 0) {
        setNotice(result.warnings.join("\n"));
      }
      router.refresh();
    }

    setBusy(false);
    setProgress("");
  }

  return (
    <div>
      <input
        type="file"
        accept={ACCEPT}
        multiple
        onChange={handleChange}
        disabled={busy}
        style={{ fontSize: "15px" }}
      />
      {doneMessage ? (
        <p style={{ color: "#1b6b2e", background: "#dff5e3", padding: "8px 12px", borderRadius: "6px" }}>
          {doneMessage}
        </p>
      ) : null}
      {notice ? (
        <p
          style={{
            color: "#8a6100",
            background: "#fff4d6",
            padding: "8px 12px",
            borderRadius: "6px",
            whiteSpace: "pre-line",
          }}
        >
          Please check the preview. Some parts could not be shown exactly:{"\n"}
          {notice}
        </p>
      ) : null}
      {error ? (
        <p style={{ color: "#911510", background: "#fde2e2", padding: "8px 12px", borderRadius: "6px" }}>
          {error}
        </p>
      ) : null}

      {busy ? (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 100000,
            background: "#ffffff",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            textAlign: "center",
            padding: "20px",
          }}
        >
          <h2 style={{ margin: 0 }}>Processing your file</h2>
          <p style={{ color: "#666666" }}>{progress}</p>
          <p style={{ color: "#666666", fontSize: "14px" }}>
            Please keep this tab open and do not close it.
          </p>
        </div>
      ) : null}
    </div>
  );
}
