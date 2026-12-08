import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { Editor } from "@tiptap/core";
import { createBlogEditorExtensions } from "../components/admin/blog-editor-extensions.ts";

const dom = new JSDOM("<!doctype html><html><body></body></html>", { pretendToBeVisual: true });
for (const name of ["window", "document", "navigator", "Node", "HTMLElement", "HTMLImageElement", "DOMParser", "MutationObserver", "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame"]) {
  Object.defineProperty(globalThis, name, { value: typeof dom.window[name] === "function" && ["getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame"].includes(name) ? dom.window[name].bind(dom.window) : dom.window[name], configurable: true });
}
const createEditor = () => new Editor({ element: document.createElement("div"), extensions: createBlogEditorExtensions(), content: "<p>Hello windows</p>" });

test("blog editor applies text formatting, colors, font styles and alignment", () => {
  const editor = createEditor();
  try {
    editor.commands.setTextSelection({ from: 1, to: 6 });
    editor.chain().toggleBold().toggleItalic().toggleUnderline().setColor("#362a71").setFontSize("24px").setFontFamily("Georgia").toggleHighlight({ color: "#fff1a8" }).run();
    editor.commands.setTextAlign("center");
    const html = editor.getHTML();
    for (const pattern of [/<strong>/, /<em>/, /<u>/, /font-size: 24px/, /font-family: Georgia/, /text-align: center/, /<mark/]) assert.match(html, pattern);
    assert.equal(editor.getText(), "Hello windows");
  } finally { editor.destroy(); }
});
test("blog editor supports headings, lists, quotes and links", () => {
  const editor = createEditor();
  try {
    editor.commands.setTextSelection({ from: 1, to: 6 });
    editor.commands.setLink({ href: "https://example.com" });
    assert.match(editor.getHTML(), /href="https:\/\/example.com"/);
    editor.commands.unsetLink();
    editor.commands.setHeading({ level: 2 });
    assert.match(editor.getHTML(), /<h2/);
    editor.commands.setParagraph();
    editor.commands.toggleBulletList();
    assert.match(editor.getHTML(), /<ul>/);
    editor.commands.toggleBulletList();
    editor.commands.toggleOrderedList();
    assert.match(editor.getHTML(), /<ol>/);
    editor.commands.toggleOrderedList();
    editor.commands.toggleBlockquote();
    assert.match(editor.getHTML(), /<blockquote>/);
  } finally { editor.destroy(); }
});
test("blog editor inserts editable tables and uploaded images", () => {
  const editor = createEditor();
  try {
    editor.commands.insertTable({ rows: 3, cols: 3, withHeaderRow: true });
    assert.equal((editor.getHTML().match(/<tr>/g) || []).length, 3);
    assert.equal(editor.commands.addRowAfter(), true);
    assert.equal((editor.getHTML().match(/<tr>/g) || []).length, 4);
    assert.equal(editor.commands.deleteTable(), true);
    assert.doesNotMatch(editor.getHTML(), /<table/);
    editor.commands.setImage({ src: "/api/blogs/images/000000000000000000000001", alt: "Window detail" });
    assert.match(editor.getHTML(), /alt="Window detail"/);
  } finally { editor.destroy(); }
});
test("blog editor supports undo and redo without losing its initial content", () => {
  const editor = createEditor();
  try {
    editor.commands.insertContent("New ");
    assert.match(editor.getText(), /New/);
    assert.equal(editor.commands.undo(), true);
    assert.equal(editor.getText(), "Hello windows");
    assert.equal(editor.commands.redo(), true);
    assert.match(editor.getText(), /New/);
  } finally { editor.destroy(); }
});
