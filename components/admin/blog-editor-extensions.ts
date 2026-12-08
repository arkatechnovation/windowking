import StarterKit from "@tiptap/starter-kit";
import { TextStyleKit } from "@tiptap/extension-text-style";
import TextAlign from "@tiptap/extension-text-align";
import Highlight from "@tiptap/extension-highlight";
import TiptapImage from "@tiptap/extension-image";
import { TableKit } from "@tiptap/extension-table";
import Placeholder from "@tiptap/extension-placeholder";

export function createBlogEditorExtensions(placeholder = "Write your blog description here...") {
  return [
    StarterKit.configure({ heading: { levels: [2, 3, 4] }, link: { openOnClick: false, HTMLAttributes: { rel: "noopener noreferrer", target: "_blank" } } }),
    TextStyleKit, TextAlign.configure({ types: ["heading", "paragraph"] }), Highlight.configure({ multicolor: true }),
    TiptapImage.configure({ allowBase64: false }), TableKit.configure({ table: { resizable: true } }),
    Placeholder.configure({ placeholder }),
  ];
}
