import { createPanoramaGraphics } from "./panorama-gl.mjs";

type View = { width: number; height: number; yaw: number; pitch: number; zoom: number };
type Message = { type: "init"; canvas: OffscreenCanvas; url: string; view: View } | { type: "view"; view: View };
let graphics: Awaited<ReturnType<typeof createPanoramaGraphics>> | null = null;
let view: View;
self.onmessage = async (event: MessageEvent<Message>) => {
  try {
    const message = event.data;
    view = message.view;
    if (message.type === "init") {
      graphics = await createPanoramaGraphics(message.canvas, message.url, new AbortController().signal);
      message.canvas.addEventListener("webglcontextlost", (event) => { event.preventDefault(); self.postMessage({ type: "error" }); });
      graphics.render(view);
      self.postMessage({ type: "ready" });
    } else graphics?.render(view);
  } catch { self.postMessage({ type: "error" }); }
};
