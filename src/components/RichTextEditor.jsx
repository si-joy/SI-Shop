
import { useState } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";

const escapeHtml = (text) =>
  String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

// Support older plain-text descriptions
export const descriptionToHtml = (value = "") => {
  const content = String(value || "");

  if (
    /^\s*<(p|h[1-6]|ul|ol|div|blockquote|img|pre)\b/i.test(
      content
    )
  ) {
    return content;
  }

  return content
    .split(/\r?\n/)
    .map((line) =>
      line.trim()
        ? `<p>${escapeHtml(line)}</p>`
        : "<p><br></p>"
    )
    .join("");
};

function compressImage(file) {
  return new Promise((resolve, reject) => {
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(
        file.type
      )
    ) {
      reject(new Error("Use JPG, PNG or WebP images."));
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      reject(new Error("Image must be under 10 MB."));
      return;
    }

    const image = new window.Image();
    const url = URL.createObjectURL(file);

    image.onload = () => {
      try {
        const ratio = Math.min(
          1,
          700 / Math.max(image.width, image.height)
        );

        const canvas = document.createElement("canvas");

        canvas.width = Math.max(
          1,
          Math.round(image.width * ratio)
        );
        canvas.height = Math.max(
          1,
          Math.round(image.height * ratio)
        );

        const ctx = canvas.getContext("2d");

        if (!ctx) {
          throw new Error("Image processing failed.");
        }

        ctx.fillStyle = "#ffffff";
        ctx.fillRect(
          0,
          0,
          canvas.width,
          canvas.height
        );

        ctx.drawImage(
          image,
          0,
          0,
          canvas.width,
          canvas.height
        );

        let result = "";

        for (
          let quality = 0.7;
          quality >= 0.3;
          quality -= 0.1
        ) {
          result = canvas.toDataURL(
            "image/jpeg",
            quality
          );

          if (result.length <= 180000) break;
        }

        if (result.length > 240000) {
          throw new Error(
            "Image is too large after compression."
          );
        }

        resolve(result);
      } catch (error) {
        reject(error);
      } finally {
        URL.revokeObjectURL(url);
      }
    };

    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Unable to open image."));
    };

    image.src = url;
  });
}

export default function RichTextEditor({
  value,
  onChange,
}) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const editor = useEditor({
    extensions: [
      StarterKit,
      Image.configure({
        inline: false,
        allowBase64: true,
      }),
    ],

    content: descriptionToHtml(value),

    editorProps: {
      attributes: {
        class: "si-shop-rich-editor",
      },
    },

    onUpdate: ({ editor }) => {
      onChange(editor.getHTML());
    },
  });

  if (!editor) return null;

  const toolbarButton = (label, action, active = false) => (
    <button
      type="button"
      key={label}
      onMouseDown={(event) => event.preventDefault()}
      onClick={action}
      className={`min-w-10 rounded-lg border px-3 py-2 text-xs font-bold transition ${
        active
          ? "border-indigo-600 bg-indigo-600 text-white"
          : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-indigo-50"
      }`}
    >
      {label}
    </button>
  );

  const handleImage = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setError("");

    try {
      const src = await compressImage(file);

      editor
        .chain()
        .focus()
        .setImage({
          src,
          alt: file.name,
        })
        .run();
    } catch (err) {
      setError(err.message || "Image upload failed.");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">

      {/* TOOLBAR */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 p-3">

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
          className={`inline-flex cursor-pointer items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 ${
            uploading
              ? "pointer-events-none opacity-50"
              : ""
          }`}
        >
          <span>
            {uploading ? "Uploading..." : "+ Image"}
          </span>

          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleImage}
            disabled={uploading}
            className="sr-only"
          />
        </label>

      </div>

      {/* EDITABLE CONTENT */}
      <div className="min-h-[300px] bg-white px-5 py-5">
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
      <div className="border-t border-slate-100 bg-slate-50 px-4 py-3 text-xs text-slate-500">
        Select text to format it. Place your cursor where
        you want to insert an image.
      </div>

    </div>
  );
}
