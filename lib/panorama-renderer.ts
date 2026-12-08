import { createPanoramaGraphics } from "./panorama-gl.mjs";
import { clampZoom, clampPitch, verticalFov } from "./panorama-math.mjs";

export type PanoramaRenderer = { zoom: (value: number) => void; zoomBy: (delta: number) => void; move: (yaw: number, pitch: number) => void; destroy: () => void };
type Options = { signal: AbortSignal; onZoom: (zoom: number) => void; onError: () => void; preferWorker?: boolean };
type View = { width: number; height: number; yaw: number; pitch: number; zoom: number };

// A single full-screen triangle pair projects the same equirectangular photo.
// Camera defaults match the previous viewer: yaw/pitch 0, zoom 5, FOV 30–90.
export async function createPanorama(canvas: HTMLCanvasElement, url: string, options: Options): Promise<PanoramaRenderer> {
  const graphics = await graphicsBackend(canvas, url, options);
  let yaw = 0, pitch = 0, zoom = 5, frame = 0, destroyed = false;
  let velocityX = 0, velocityY = 0, lastMove = 0, inertia = false;
  const pointers = new Map<number, { x: number; y: number }>();
  const draw = () => {
    frame = 0; if (destroyed) return;
    if (inertia) {
      yaw += velocityX; pitch = clampPitch(pitch + velocityY);
      velocityX *= 0.92; velocityY *= 0.92;
      inertia = Math.abs(velocityX) + Math.abs(velocityY) > 0.00002;
    }
    const bounds = canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 4096 / Math.max(bounds.width, bounds.height));
    const width = Math.max(1, Math.round(bounds.width * ratio)), height = Math.max(1, Math.round(bounds.height * ratio));
    graphics.render({ width, height, yaw, pitch, zoom });
    if (inertia) requestDraw();
  };
  function requestDraw() { if (!frame && !destroyed) frame = requestAnimationFrame(draw); }
  const setZoom = (value: number) => { zoom = clampZoom(value); options.onZoom(zoom); requestDraw(); };
  const move = (dx: number, dy: number) => { inertia = false; yaw += dx; pitch = clampPitch(pitch + dy); requestDraw(); };
  const down = (event: PointerEvent) => { inertia = false; velocityX = velocityY = 0; pointers.set(event.pointerId, { x: event.clientX, y: event.clientY }); canvas.setPointerCapture(event.pointerId); };
  const pointerMove = (event: PointerEvent) => {
    const previous = pointers.get(event.pointerId); if (!previous) return;
    if (pointers.size === 2) {
      const other = [...pointers.entries()].find(([id]) => id !== event.pointerId)![1];
      const before = Math.hypot(previous.x - other.x, previous.y - other.y);
      const after = Math.hypot(event.clientX - other.x, event.clientY - other.y);
      if (before > 0 && after > 0) setZoom(zoom + Math.log(after / before) * 60);
    } else {
      const fov = verticalFov(zoom) * Math.PI / 180;
      const horizontal = 2 * Math.atan(Math.tan(fov / 2) * canvas.clientWidth / canvas.clientHeight);
      velocityX = -(event.clientX - previous.x) * horizontal / canvas.clientWidth;
      velocityY = (event.clientY - previous.y) * fov / canvas.clientHeight;
      move(velocityX, velocityY); lastMove = performance.now();
    }
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  };
  const up = (event: PointerEvent) => { pointers.delete(event.pointerId); if (!pointers.size && performance.now() - lastMove < 100) { inertia = true; requestDraw(); } };
  const wheel = (event: WheelEvent) => { event.preventDefault(); setZoom(zoom - Math.sign(event.deltaY) * Math.min(10, Math.abs(event.deltaY) / 10)); };
  const key = (event: KeyboardEvent) => {
    if (!document.fullscreenElement && !canvas.closest(".psv-fullscreen-emulation")) return;
    if ((event.target as HTMLElement)?.tagName === "INPUT") return;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-0.05,0], ArrowRight: [0.05,0], ArrowUp: [0,0.05], ArrowDown: [0,-0.05] };
    if (moves[event.key]) { event.preventDefault(); move(...moves[event.key]); }
    else if (["+", "=", "PageUp"].includes(event.key)) { event.preventDefault(); setZoom(zoom + 5); }
    else if (["-", "PageDown"].includes(event.key)) { event.preventDefault(); setZoom(zoom - 5); }
  };
  const contextLost = (event: Event) => { event.preventDefault(); options.onError(); };
  canvas.addEventListener("pointerdown", down); canvas.addEventListener("pointermove", pointerMove);
  canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("wheel", wheel, { passive: false }); canvas.addEventListener("webglcontextlost", contextLost);
  document.addEventListener("keydown", key);
  const observer = new ResizeObserver(requestDraw); observer.observe(canvas);
  draw();
  return { zoom: setZoom, zoomBy: (delta) => setZoom(zoom + delta), move, destroy() {
    destroyed = true; cancelAnimationFrame(frame); observer.disconnect();
    canvas.removeEventListener("pointerdown", down); canvas.removeEventListener("pointermove", pointerMove);
    canvas.removeEventListener("pointerup", up); canvas.removeEventListener("pointercancel", up); canvas.removeEventListener("wheel", wheel);
    canvas.removeEventListener("webglcontextlost", contextLost); document.removeEventListener("keydown", key); graphics.destroy();
  } };
}

async function graphicsBackend(canvas: HTMLCanvasElement, url: string, options: Options): Promise<{ render: (view: View) => void; destroy: () => void }> {
  if (options.preferWorker === false || typeof Worker === "undefined" || !canvas.transferControlToOffscreen) return createPanoramaGraphics(canvas, url, options.signal);
  let worker: Worker | undefined;
  try {
    worker = new Worker(new URL("./panorama-worker.ts", import.meta.url), { type: "module" });
    const offscreen = canvas.transferControlToOffscreen();
    const bounds = canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 4096 / Math.max(bounds.width, bounds.height));
    const view = { width: Math.max(1, Math.round(bounds.width * ratio)), height: Math.max(1, Math.round(bounds.height * ratio)), yaw: 0, pitch: 0, zoom: 5 };
    await new Promise<void>((resolve, reject) => {
      let ready = false;
      const fail = () => { const error = new Error("Background panorama unavailable"); error.name = "WorkerPanoramaUnavailable"; reject(error); };
      worker!.onerror = (event) => { event.preventDefault(); if (ready) options.onError(); else fail(); };
      worker!.onmessage = (event) => { if (event.data.type === "ready") { ready = true; resolve(); } else if (event.data.type === "error") { if (ready) options.onError(); else fail(); } };
      options.signal.addEventListener("abort", () => { worker?.terminate(); reject(new DOMException("Aborted", "AbortError")); }, { once: true });
      options.signal.throwIfAborted();
      worker!.postMessage({ type: "init", canvas: offscreen, url, view }, [offscreen]);
    });
    return { render: (view) => worker!.postMessage({ type: "view", view }), destroy: () => worker!.terminate() };
  } catch (cause) {
    worker?.terminate();
    if (options.signal.aborted) throw cause;
    const error = new Error("Background panorama unavailable"); error.name = "WorkerPanoramaUnavailable"; throw error;
  }
}
