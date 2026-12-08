"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ACCEPT, ACCEPT_HELP, fileKind, unsupportedMessage } from "@/lib/convertFiles";
import { uploadFilesToNote } from "@/lib/uploadNoteFiles";
import SubjectSelect from "@/app/components/SubjectSelect";

const field = {
  display: "block",
  width: "100%",
  boxSizing: "border-box",
  padding: "10px",
  fontSize: "16px",
  margin: "8px 0 12px",
  border: "1px solid transparent",
  background: "#ffffff",
  borderRadius: "12px",
  fontFamily: "inherit",
};

const blackButton = {
  background: "#0c0407",
  color: "#ffffff",
  border: "none",
  borderRadius: "99px",
  padding: "12px 22px",
  fontSize: "16px",
  cursor: "pointer",
  fontWeight: 600,
};

// "my_notes-chapter_1.pdf" -> "my notes chapter 1"
function titleFromName(name) {
  const base = (name || "").replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  return base || "Untitled note";
}

// One box that does everything for a new note: choose or drop files, pick a subject,
// press one button. The note is created, the files are converted and uploaded.
export default function QuickUpload({ subjects }) {
  const router = useRouter();
  const [files, setFiles] = useState([]);
  const [mode, setMode] = useState("separate"); // "separate" = one note per file, "one" = all files in one note
  const [title, setTitle] = useState("");
  const [titleTouched, setTitleTouched] = useState(false);
  const [subjectId, setSubjectId] = useState("");
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [summary, setSummary] = useState(null);

  function addFiles(list) {
    const chosen = Array.from(list || []);
    if (chosen.length === 0) return;
    const bad = chosen.find((f) => !fileKind(f.name));
    if (bad) {
      setError(unsupportedMessage(bad.name));
      return;
    }
    setError("");
    setSummary(null);
    const next = [...files, ...chosen];
    setFiles(next);
    if (!titleTouched) setTitle(titleFromName(next[0].name));
  }

  function removeAt(i) {
    const next = files.filter((_, idx) => idx !== i);
    setFiles(next);
    if (!titleTouched) setTitle(next.length ? titleFromName(next[0].name) : "");
  }

  const oneNote = files.length === 1 || mode === "one";

  async function start() {
    if (busy || files.length === 0) return;
    setBusy(true);
    setError("");
    setSummary(null);

    const supabase = createClient();
    const groups = oneNote
      ? [{ title: (title || "").trim() || titleFromName(files[0].name), files }]
      : files.map((f) => ({ title: titleFromName(f.name), files: [f] }));

    const created = [];
    const problems = [];
    const warnings = [];

    for (let g = 0; g < groups.length; g++) {
      const group = groups[g];
      const prefix = groups.length > 1 ? `Note ${g + 1} of ${groups.length}: ` : "";
      setProgress(`${prefix}creating "${group.title}"...`);

      const { data: note, error: noteError } = await supabase
        .from("notes")
        .insert({ title: group.title, content: "", subject_id: subjectId || null })
        .select("id")
        .single();

      if (noteError || !note) {
        problems.push(`"${group.title}": could not create the note.`);
        continue;
      }

      const result = await uploadFilesToNote(supabase, note.id, group.files, (text) =>
        setProgress(prefix + text)
      );
      result.warnings.forEach((w) => warnings.push(w));

      if (result.added === 0) {
        // Nothing usable was uploaded: do not leave an empty note behind
        await supabase.from("notes").delete().eq("id", note.id);
        problems.push(result.error || `"${group.title}": no pages were found.`);
      } else {
        created.push({ id: note.id, title: group.title });
        if (result.error) problems.push(result.error);
      }
    }

    setBusy(false);
    setProgress("");

    // One clean note: go straight to it so access can be set
    if (created.length === 1 && problems.length === 0 && warnings.length === 0) {
      router.push(`/admin/notes/${created[0].id}`);
      return;
    }

    setFiles([]);
    setTitle("");
    setTitleTouched(false);
    setSummary({ created, problems, warnings });
    router.refresh();
  }

  return (
    <div
      style={{
        background: "#f2f2f2",
        borderRadius: "16px",
        padding: "16px",
        margin: "20px 0",
      }}
    >
      <h2 style={{ margin: "0 0 4px", fontSize: "18px" }}>Add notes</h2>
      <p style={{ color: "#666666", margin: "0 0 12px", fontSize: "14px" }}>
        Drop files here or tap to choose them. {ACCEPT_HELP}.
      </p>

      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          addFiles(e.dataTransfer.files);
        }}
        style={{
          display: "block",
          textAlign: "center",
          padding: "28px 12px",
          borderRadius: "14px",
          border: `2px dashed ${dragging ? "#0c0407" : "#c9c9c9"}`,
          background: dragging ? "#ececec" : "#ffffff",
          cursor: "pointer",
          fontWeight: 600,
        }}
      >
        {files.length === 0 ? "Drop files here, or tap to choose" : "+ Add more files"}
        <input
          type="file"
          accept={ACCEPT}
          multiple
          disabled={busy}
          style={{ display: "none" }}
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </label>

      {files.length > 0 ? (
        <div style={{ margin: "12px 0" }}>
          {files.map((f, i) => (
            <div
              key={f.name + i}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "10px",
                padding: "6px 0",
                borderBottom: "1px solid #e3e3e3",
              }}
            >
              <span style={{ wordBreak: "break-all" }}>{f.name}</span>
              <button
                type="button"
                onClick={() => removeAt(i)}
                disabled={busy}
                style={{ background: "none", border: "none", color: "#666666", cursor: "pointer", fontSize: "15px" }}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      ) : null}

      {files.length > 1 ? (
        <div style={{ margin: "8px 0 12px" }}>
          <label style={{ display: "flex", gap: "8px", alignItems: "center", padding: "4px 0" }}>
            <input
              type="radio"
              checked={mode === "separate"}
              onChange={() => setMode("separate")}
              style={{ width: "18px", height: "18px" }}
            />
            <span>Make {files.length} separate notes (one per file)</span>
          </label>
          <label style={{ display: "flex", gap: "8px", alignItems: "center", padding: "4px 0" }}>
            <input
              type="radio"
              checked={mode === "one"}
              onChange={() => setMode("one")}
              style={{ width: "18px", height: "18px" }}
            />
            <span>Put all files in one note</span>
          </label>
        </div>
      ) : null}

      {files.length > 0 && oneNote ? (
        <div>
          <label style={{ fontWeight: 600 }}>Note title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setTitleTouched(true);
            }}
            style={field}
          />
        </div>
      ) : null}

      {files.length > 0 ? (
        <div>
          <SubjectSelect subjects={subjects} onValueChange={setSubjectId} />
          <p style={{ color: "#666666", fontSize: "13px", margin: "-6px 0 12px" }}>
            Students who already have access to the subject will see the new
            note automatically. Otherwise choose who can see it on the next screen.
          </p>
          <button type="button" onClick={start} disabled={busy} style={{ ...blackButton, opacity: busy ? 0.6 : 1 }}>
            {oneNote ? "Create note" : `Create ${files.length} notes`}
          </button>
        </div>
      ) : null}

      {error ? (
        <p style={{ color: "#911510", background: "#fde2e2", padding: "8px 12px", borderRadius: "6px" }}>
          {error}
        </p>
      ) : null}

      {summary ? (
        <div style={{ marginTop: "12px" }}>
          {summary.created.length > 0 ? (
            <p style={{ color: "#1b6b2e", background: "#dff5e3", padding: "8px 12px", borderRadius: "6px" }}>
              {summary.created.length} note{summary.created.length === 1 ? "" : "s"} created. They are listed below.
            </p>
          ) : null}
          {summary.warnings.length > 0 ? (
            <p style={{ color: "#8a6100", background: "#fff4d6", padding: "8px 12px", borderRadius: "6px", whiteSpace: "pre-line" }}>
              Please check the preview. Some parts could not be shown exactly:{"\n"}
              {summary.warnings.join("\n")}
            </p>
          ) : null}
          {summary.problems.length > 0 ? (
            <p style={{ color: "#911510", background: "#fde2e2", padding: "8px 12px", borderRadius: "6px", whiteSpace: "pre-line" }}>
              {summary.problems.join("\n")}
            </p>
          ) : null}
        </div>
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
          <h2 style={{ margin: 0 }}>Creating your notes</h2>
          <p style={{ color: "#666666" }}>{progress}</p>
          <p style={{ color: "#666666", fontSize: "14px" }}>
            Please keep this tab open and do not close it.
          </p>
        </div>
      ) : null}
    </div>
  );
}
