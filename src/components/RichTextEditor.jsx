
import { useRef, useState } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";

import { descriptionToHtml } from "../lib/descriptionToHtml";

export default function RichTextEditor({
  value,
  onChange,
  onUploadImage,
  onUploadingChange,
  disabled = false,
}) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const [progress, setProgress] = useState(0);
  const lock = useRef(false);
  const editorRef = useRef(null);
  const latest = useRef({});
  latest.current = { onUploadImage, onUploadingChange, disabled };
  const uploadImages = async (files, targetEditor, position) => {
    if (lock.current || latest.current.disabled || !files.length) return;
    lock.current = true;
    latest.current.onUploadingChange?.(true);
    setUploading(true);
    setProgress(0);
    setError("");
    try {
      if (position != null) targetEditor.commands.setTextSelection(position);
      targetEditor.setEditable(false);
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const src = await latest.current.onUploadImage(file, percent =>
          setProgress(Math.round((i + percent / 100) / files.length * 100)));
        if (!/^https:\/\//i.test(src)) throw new Error("Invalid image URL.");
        if (targetEditor.isDestroyed) return;
        if (!targetEditor.chain().setImage({ src, alt: file.name }).run()) {
          throw new Error("Could not insert uploaded image.");
        }
      }
    } catch (err) {
      setError(err.message || "Image upload failed.");
    } finally {
      if (!targetEditor.isDestroyed) targetEditor.setEditable(true);
      lock.current = false;
      setUploading(false);
      latest.current.onUploadingChange?.(false);
    }
  };
  const editor = useEditor({
    extensions: [
      StarterKit,
      Image.configure({
        inline: false,
        allowBase64: /<img\b[^>]*\bsrc=["']data:image\//i.test(value || ""),
      }),
    ],

    content: descriptionToHtml(value),

    editorProps: {
      handlePaste: (_view, event) => {
        const files = Array.from(event.clipboardData?.files || []).filter(file => file.type.startsWith("image/"));
        if (!files.length) return false;
        event.preventDefault();
        if (editorRef.current) void uploadImages(files, editorRef.current);
        return true;
      },
      handleDrop: (view, event, _slice, moved) => {
        if (moved) return false;
        const files = Array.from(event.dataTransfer?.files || []).filter(file => file.type.startsWith("image/"));
        if (!files.length) return false;
        event.preventDefault();
        const position = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
        if (editorRef.current) void uploadImages(files, editorRef.current, position);
        return true;
      },
      attributes: {
        class: "si-shop-rich-editor",
      },
    },

    onUpdate: ({ editor }) => {
      onChange(editor.getHTML());
    },
  });

  editorRef.current = editor;
  if (!editor) return null;

  const toolbarButton = (label, action, active = false) => (
    <button
      type="button"
      key={label}
      aria-pressed={active}
      onMouseDown={(event) => event.preventDefault()}
      onClick={action}
      disabled={uploading || disabled}
      className={`min-w-10 rounded-lg border px-3 py-2 text-xs font-bold transition ${
        active
          ? "border-indigo-600 bg-action text-white"
          : "border-line bg-surface text-secondary hover:border-indigo-300 hover:bg-indigo-50"
      }`}
    >
      {label}
    </button>
  );

  const handleImage = async (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    await uploadImages(files, editor);
  };

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface">

      {/* TOOLBAR */}
      <div className="flex flex-wrap items-center gap-2 border-b border-line bg-background p-3">

        {toolbarButton(
          "B",
          () => editor.chain().focus().toggleBold().run(),
          editor.isActive("bold")
        )}

        {toolbarButton(
          "I",
          () => editor.chain().focus().toggleItalic().run(),
          editor.isActive("italic")
        )}

        {toolbarButton(
          "H1",
          () =>
            editor
              .chain()
              .focus()
              .toggleHeading({ level: 1 })
              .run(),
          editor.isActive("heading", { level: 1 })
        )}

        {toolbarButton(
          "H2",
          () =>
            editor
              .chain()
              .focus()
              .toggleHeading({ level: 2 })
              .run(),
          editor.isActive("heading", { level: 2 })
        )}

        {toolbarButton(
          "H3",
          () =>
            editor
              .chain()
              .focus()
              .toggleHeading({ level: 3 })
              .run(),
          editor.isActive("heading", { level: 3 })
        )}

        {toolbarButton(
          "Paragraph",
          () =>
            editor.chain().focus().setParagraph().run(),
          editor.isActive("paragraph")
        )}

        {toolbarButton(
          "• List",
          () =>
            editor.chain().focus().toggleBulletList().run(),
          editor.isActive("bulletList")
        )}

        {toolbarButton(
          "1. List",
          () =>
            editor.chain().focus().toggleOrderedList().run(),
          editor.isActive("orderedList")
        )}

        {toolbarButton(
          "Undo",
          () => editor.chain().focus().undo().run()
        )}

        {toolbarButton(
          "Redo",
          () => editor.chain().focus().redo().run()
        )}

        {/* INSERT IMAGE */}
        <label
          className={`inline-flex cursor-pointer items-center gap-2 rounded-lg bg-action px-4 py-2 text-xs font-bold text-white hover:bg-action-hover ${
            uploading
              ? "pointer-events-none opacity-50"
              : ""
          }`}
        >
          <span>
            {uploading ? `Uploading ${progress}%...` : "+ Image"}
          </span>

          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={handleImage}
            disabled={uploading || disabled}
            className="sr-only"
          />
        </label>

      </div>

      {/* EDITABLE CONTENT */}
      <div className="min-h-[300px] bg-surface px-5 py-5">
        <EditorContent editor={editor} />
      </div>

      {/* ERROR */}
      {error && (
        <p
          role="alert"
          className="mx-4 mb-4 rounded-lg bg-red-50 p-3 text-xs font-semibold text-red-600"
        >
          {error}
        </p>
      )}

      {/* FOOTER */}
      <div className="border-t border-slate-100 bg-background px-4 py-3 text-xs text-muted">
        Select text to format it. Place your cursor where
        you want to insert an image.
      </div>

    </div>
  );
}
