"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import { createBlogEditorExtensions } from "./blog-editor-extensions";
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, Code, Eraser, Highlighter, ImagePlus, Italic, Link2, List, ListOrdered, Maximize2, Minus, Minimize2, Quote, Redo2, Strikethrough, Table2, Underline, Undo2, Unlink } from "lucide-react";
import styles from "../BlogRichContent.module.css";

function Tool({ label, onClick, active, disabled, children }: { label: string; onClick: () => void; active?: boolean; disabled?: boolean; children: ReactNode }) {
  return <button type="button" title={label} aria-label={label} aria-pressed={active} disabled={disabled} onMouseDown={(event) => event.preventDefault()} onClick={onClick} className={`rounded-md p-2 transition disabled:cursor-not-allowed disabled:opacity-30 ${active ? "bg-[#362A71] text-white" : "text-slate-600 hover:bg-violet-100"}`}>{children}</button>;
}

export default function BlogTextEditor({ initialHtml, disabled, onChange, onUpload, label = "Blog description", showImageUpload = false }: { initialHtml: string; disabled: boolean; onChange: (html: string, text: string) => void; onUpload?: (file: File) => Promise<string>; label?: string; showImageUpload?: boolean }) {
  const blockId = useId();
  const [fullscreen, setFullscreen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [error, setError] = useState("");
  const [imageAlt, setImageAlt] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    extensions: createBlogEditorExtensions(label === "Page content" ? "Write the content for this page..." : label === "Long description" || label === "Short description" ? "Write the " + label.toLowerCase() + "..." : undefined),
    content: initialHtml,
    editorProps: { attributes: { role: "textbox", "aria-label": label, "aria-multiline": "true" } },
    onUpdate: ({ editor }) => onChange(editor.getHTML(), editor.getText()),
  });

  useEffect(() => { editor?.setEditable(!disabled, false); }, [editor, disabled]);
  useEffect(() => {
    if (!fullscreen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setFullscreen(false); };
    window.addEventListener("keydown", escape);
    return () => { document.body.style.overflow = previous; window.removeEventListener("keydown", escape); };
  }, [fullscreen]);

  if (!editor) return <div role="status" className="rounded-xl border border-slate-200 p-6 text-sm text-slate-500">Loading description editor...</div>;

  function applyLink() {
    const href = linkUrl.trim();
    if (href && !/^(https?:\/\/|mailto:|tel:|\/(?!\/))/i.test(href)) { setError("Use an HTTPS, HTTP, email, phone, or website page link."); return; }
    if (href) editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
    else editor.chain().focus().unsetLink().run();
    setLinkOpen(false); setError("");
  }
  const count = editor.getText().trim().split(/\s+/).filter(Boolean).length;
  const block = editor.isActive("heading") ? String(editor.getAttributes("heading").level) : editor.isActive("codeBlock") ? "code" : "p";
  return <div className={fullscreen ? "fixed inset-3 z-[80] flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl sm:inset-6" : "overflow-hidden rounded-xl border border-slate-300 bg-white"}>
    <fieldset disabled={disabled} className="min-w-0 border-b border-slate-200 bg-slate-50 p-2">
      <legend className="sr-only">Description formatting</legend>
      {onUpload && showImageUpload && <div className="mb-3 rounded-lg border border-slate-200 bg-white p-4">
        <p className="text-sm font-semibold text-[#362A71]">Page images</p>
        <p className="mt-1 text-xs leading-5 text-slate-500">Place the cursor in the content where you want the image, then upload a PNG, JPG or WebP up to 5 MB.</p>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="min-w-0 flex-1 text-xs font-medium text-slate-700">Image description (alt text)<input maxLength={300} value={imageAlt} onChange={(event) => setImageAlt(event.target.value)} placeholder="Describe the image for accessibility and SEO" className="mt-2 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#F85A21]" /></label>
          <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => fileInput.current?.click()} className="inline-flex items-center gap-2 rounded-lg bg-[#362A71] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#F85A21]"><ImagePlus size={17} aria-hidden="true" />Add image</button>
        </div>
        <p className="mt-2 text-xs leading-5 text-slate-500">The first image appears on the right of the page and behind its title banner. Additional images stay in the content. Save the page to keep your images.</p>
      </div>}
      <div role="toolbar" aria-label="Text formatting" className="flex flex-wrap items-center gap-1">
        <label className="sr-only" htmlFor={blockId}>Paragraph style</label><select id={blockId} value={block} onChange={(event) => { const value = event.target.value; if (value === "p") editor.chain().focus().setParagraph().run(); else if (value === "code") editor.chain().focus().toggleCodeBlock().run(); else editor.chain().focus().setHeading({ level: Number(value) as 2 | 3 | 4 }).run(); }} className="max-w-36 rounded-md border border-slate-200 bg-white p-2 text-xs"><option value="p">Paragraph</option><option value="2">Heading 2</option><option value="3">Heading 3</option><option value="4">Heading 4</option><option value="code">Code block</option></select>
        <select aria-label="Font family" value={editor.getAttributes("textStyle").fontFamily || ""} onChange={(event) => { if (event.target.value) editor.chain().focus().setFontFamily(event.target.value).run(); else editor.chain().focus().unsetFontFamily().run(); }} className="max-w-28 rounded-md border border-slate-200 bg-white p-2 text-xs"><option value="">Default font</option><option value="Arial">Arial</option><option value="Georgia">Georgia</option><option value="Courier New">Courier New</option></select>
        <select aria-label="Font size" value={editor.getAttributes("textStyle").fontSize || ""} onChange={(event) => { if (event.target.value) editor.chain().focus().setFontSize(event.target.value).run(); else editor.chain().focus().unsetFontSize().run(); }} className="rounded-md border border-slate-200 bg-white p-2 text-xs"><option value="">Size</option>{[14, 16, 18, 20, 24, 32].map((size) => <option key={size} value={`${size}px`}>{size}px</option>)}</select>
        <Tool label="Bold" active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()}><Bold size={17} /></Tool>
        <Tool label="Italic" active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()}><Italic size={17} /></Tool>
        <Tool label="Underline" active={editor.isActive("underline")} onClick={() => editor.chain().focus().toggleUnderline().run()}><Underline size={17} /></Tool>
        <Tool label="Strikethrough" active={editor.isActive("strike")} onClick={() => editor.chain().focus().toggleStrike().run()}><Strikethrough size={17} /></Tool>
        <label title="Text color" className="flex items-center gap-1 rounded-md px-2 text-xs">Color<input aria-label="Text color" type="color" defaultValue="#362a71" onChange={(event) => editor.chain().focus().setColor(event.target.value).run()} className="h-6 w-6 cursor-pointer border-0 bg-transparent" /></label>
        <Tool label="Highlight" active={editor.isActive("highlight")} onClick={() => editor.chain().focus().toggleHighlight({ color: "#fff1a8" }).run()}><Highlighter size={17} /></Tool>
        <Tool label="Clear formatting" onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}><Eraser size={17} /></Tool>
        <Tool label="Undo" disabled={!editor.can().undo()} onClick={() => editor.chain().focus().undo().run()}><Undo2 size={17} /></Tool>
        <Tool label="Redo" disabled={!editor.can().redo()} onClick={() => editor.chain().focus().redo().run()}><Redo2 size={17} /></Tool>
        <Tool label={fullscreen ? "Exit full screen" : "Full screen editor"} onClick={() => setFullscreen(!fullscreen)}>{fullscreen ? <Minimize2 size={17} /> : <Maximize2 size={17} />}</Tool>
      </div>
      <div role="toolbar" aria-label="Paragraphs, links and media" className="mt-1 flex flex-wrap items-center gap-1 border-t border-slate-200 pt-1">
        <Tool label="Bullet list" active={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()}><List size={17} /></Tool>
        <Tool label="Numbered list" active={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()}><ListOrdered size={17} /></Tool>
        <Tool label="Quote" active={editor.isActive("blockquote")} onClick={() => editor.chain().focus().toggleBlockquote().run()}><Quote size={17} /></Tool>
        <Tool label="Inline code" active={editor.isActive("code")} onClick={() => editor.chain().focus().toggleCode().run()}><Code size={17} /></Tool>
        {([{ value: "left", icon: AlignLeft }, { value: "center", icon: AlignCenter }, { value: "right", icon: AlignRight }, { value: "justify", icon: AlignJustify }]).map(({ value, icon: Icon }) => <Tool key={value} label={`Align ${value}`} active={editor.isActive({ textAlign: value })} onClick={() => editor.chain().focus().setTextAlign(value).run()}><Icon size={17} /></Tool>)}
        <Tool label="Insert or edit link" active={editor.isActive("link")} onClick={() => { setLinkUrl(editor.getAttributes("link").href || ""); setLinkOpen(!linkOpen); }}><Link2 size={17} /></Tool>
        <Tool label="Remove link" disabled={!editor.isActive("link")} onClick={() => editor.chain().focus().unsetLink().run()}><Unlink size={17} /></Tool>
        {onUpload && <Tool label={showImageUpload ? "Upload image into page content" : "Upload image into description"} onClick={() => fileInput.current?.click()}><ImagePlus size={17} /></Tool>}
        <Tool label="Horizontal line" onClick={() => editor.chain().focus().setHorizontalRule().run()}><Minus size={17} /></Tool>
        <Tool label="Insert table" onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}><Table2 size={17} /></Tool>
        {editor.isActive("table") && <div className="flex flex-wrap gap-1 text-[11px]">{[
          { label: "+ Row", run: () => editor.chain().focus().addRowAfter().run() }, { label: "+ Column", run: () => editor.chain().focus().addColumnAfter().run() },
          { label: "Delete row", run: () => editor.chain().focus().deleteRow().run() }, { label: "Delete column", run: () => editor.chain().focus().deleteColumn().run() },
          { label: "Merge cells", run: () => editor.chain().focus().mergeCells().run() }, { label: "Split cell", run: () => editor.chain().focus().splitCell().run() }, { label: "Delete table", run: () => editor.chain().focus().deleteTable().run() },
        ].map((action) => <button key={action.label} type="button" onMouseDown={(event) => event.preventDefault()} onClick={action.run} className="rounded border border-slate-200 bg-white px-2 py-1.5 text-[#362A71]">{action.label}</button>)}</div>}
      </div>
      {linkOpen && <div className="mt-2 flex flex-wrap items-end gap-2 border-t border-slate-200 pt-2"><label className="min-w-0 flex-1 text-xs font-medium">Link URL<input value={linkUrl} onChange={(event) => setLinkUrl(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); applyLink(); } }} placeholder="https://example.com or /contact" className="mt-1 block w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm" /></label><button type="button" onClick={applyLink} className="rounded bg-[#362A71] px-4 py-2 text-xs text-white">Apply link</button><button type="button" onClick={() => setLinkOpen(false)} className="px-3 py-2 text-xs">Cancel</button></div>}
      <input disabled={!onUpload} ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" aria-label={showImageUpload ? "Upload page content image" : "Upload description image"} className="sr-only" onChange={async (event) => {
        const input = event.currentTarget; const file = input.files?.[0]; if (!file || !onUpload) return; setError("");
        try { const src = await onUpload(file); editor.chain().focus().setImage({ src, alt: showImageUpload ? imageAlt.trim() : "Blog illustration" }).run(); setImageAlt(""); }
        catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to upload this image."); }
        finally { input.value = ""; }
      }} />
    </fieldset>
    {error && <p role="alert" className="border-b border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
    <div className={`min-h-0 overflow-auto ${fullscreen ? "flex-1" : "max-h-[650px]"} ${styles.content}`}><EditorContent editor={editor} /></div>
    <div className="flex justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-500"><span>{count} words · {editor.getText().length} characters</span><span>{disabled ? "Please wait..." : "Formatting shortcuts supported"}</span></div>
  </div>;
}
