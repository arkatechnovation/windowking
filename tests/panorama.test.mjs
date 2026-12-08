import { test } from "node:test";
import assert from "node:assert/strict";
import { clampPitch, clampZoom, verticalFov, panoramaCoordinates } from "../lib/panorama-math.mjs";
import { createPanorama } from "../lib/panorama-renderer.ts";

test("panorama camera keeps the original default view and zoom limits", () => {
  assert.equal(verticalFov(5), 87);
  assert.equal(verticalFov(-100), 90); assert.equal(verticalFov(200), 30);
  assert.equal(clampZoom(-1), 0); assert.equal(clampZoom(101), 100);
  assert.deepEqual(panoramaCoordinates(0, 0), { u: 0.5, v: 0.5 });
  assert.deepEqual(panoramaCoordinates(Math.PI, 0), { u: 0, v: 0.5 });
  assert.ok(Math.abs(panoramaCoordinates(-Math.PI / 2, 0).u - 0.25) < 0.0001);
  assert.ok(panoramaCoordinates(0, Math.PI / 4).v < 0.5);
  assert.ok(clampPitch(10) < Math.PI / 2);
});

function environment(t, { shaderFailure = false, missingImage = false } = {}) {
  const saved = new Map();
  const override = (key, value) => { saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key)); Object.defineProperty(globalThis, key, { configurable: true, writable: true, value }); };
  t.after(() => { for (const [key, value] of saved) { if (value) Object.defineProperty(globalThis, key, value); else delete globalThis[key]; } });
  const frames = new Map(), uniforms = {}, deleted = [], events = new Map(), keys = new Map();
  let nextFrame = 0, closed = 0, draws = 0;
  const gl = { VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, COMPILE_STATUS: 3, LINK_STATUS: 4, ARRAY_BUFFER: 5, STATIC_DRAW: 6, FLOAT: 7, TEXTURE_2D: 8, TEXTURE_WRAP_S: 9, TEXTURE_WRAP_T: 10, REPEAT: 11, CLAMP_TO_EDGE: 12, TEXTURE_MIN_FILTER: 13, TEXTURE_MAG_FILTER: 14, LINEAR: 15, RGBA: 16, UNSIGNED_BYTE: 17, TRIANGLES: 18,
    createProgram: () => ({}), createBuffer: () => ({}), createTexture: () => ({}), createShader: () => ({}),
    shaderSource() {}, compileShader() {}, getShaderParameter: () => !shaderFailure, attachShader() {}, linkProgram() {}, getProgramParameter: () => true,
    useProgram() {}, bindBuffer() {}, bufferData() {}, getAttribLocation: () => 0, enableVertexAttribArray() {}, vertexAttribPointer() {}, bindTexture() {}, texParameteri() {}, texImage2D() {},
    getUniformLocation: (_program, key) => key, uniform1f: (key, value) => { uniforms[key] = value; }, viewport() {}, drawArrays: () => { draws++; },
    deleteTexture: () => deleted.push("texture"), deleteBuffer: () => deleted.push("buffer"), deleteProgram: () => deleted.push("program"), deleteShader: () => deleted.push("shader"),
  };
  const canvas = { width: 0, height: 0, clientWidth: 1000, clientHeight: 500, getContext: () => gl, getBoundingClientRect: () => ({ width: 1000, height: 500 }), setPointerCapture() {}, closest: () => false,
    addEventListener: (key, fn) => events.set(key, fn), removeEventListener: (key) => events.delete(key) };
  override("window", { devicePixelRatio: 2 });
  override("document", { fullscreenElement: null, addEventListener: (key, fn) => keys.set(key, fn), removeEventListener: (key) => keys.delete(key) });
  override("fetch", async () => new Response(missingImage ? null : "image", { status: missingImage ? 404 : 200 }));
  override("createImageBitmap", async () => ({ width: 4096, height: 2048, close: () => { closed++; } }));
  override("requestAnimationFrame", (fn) => { frames.set(++nextFrame, fn); return nextFrame; });
  override("cancelAnimationFrame", (id) => frames.delete(id));
  override("ResizeObserver", class { observe() {} disconnect() {} });
  const flush = () => { const pending = [...frames.values()]; frames.clear(); pending.forEach((fn) => fn(performance.now())); };
  return { canvas, uniforms, frames, deleted, events, keys, flush, global: override, closed: () => closed, draws: () => draws };
}

test("panorama renders on demand, clamps zoom and pitch, and cleans up GPU resources", async (t) => {
  const env = environment(t);
  let zoom;
  const renderer = await createPanorama(env.canvas, "/panorama.webp", { signal: new AbortController().signal, onZoom: (value) => { zoom = value; }, onError() {} });
  assert.equal(env.canvas.width, 2000); assert.equal(env.canvas.height, 1000);
  assert.equal(env.closed(), 1); assert.equal(env.draws(), 1); assert.equal(env.frames.size, 0, "An idle panorama must not keep rendering");
  renderer.zoomBy(5); assert.equal(zoom, 10);
  renderer.zoom(1000); assert.equal(zoom, 100);
  renderer.move(1, 100); env.flush(); assert.equal(env.uniforms.yaw, 1); assert.ok(env.uniforms.pitch < Math.PI / 2);
  renderer.destroy(); assert.equal(env.frames.size, 0); assert.equal(env.events.size, 0); assert.equal(env.keys.size, 0);
  assert.ok(env.deleted.includes("texture") && env.deleted.includes("program") && env.deleted.includes("buffer"));
});

test("drag, wheel and two-finger gestures update the panorama camera", async (t) => {
  const env = environment(t); let zoom = 5;
  const renderer = await createPanorama(env.canvas, "/panorama.webp", { signal: new AbortController().signal, onZoom: (value) => { zoom = value; }, onError() {} });
  env.events.get("pointerdown")({ pointerId: 1, clientX: 300, clientY: 200 });
  env.events.get("pointermove")({ pointerId: 1, clientX: 400, clientY: 230 }); env.flush();
  assert.ok(env.uniforms.yaw < 0); assert.ok(env.uniforms.pitch > 0);
  let prevented = false;
  env.events.get("wheel")({ deltaY: -100, preventDefault() { prevented = true; } }); assert.equal(prevented, true); assert.ok(zoom > 5);
  env.events.get("pointerdown")({ pointerId: 2, clientX: 500, clientY: 230 });
  const beforePinch = zoom;
  env.events.get("pointermove")({ pointerId: 2, clientX: 600, clientY: 230 }); assert.ok(zoom > beforePinch);
  renderer.destroy();
});

test("fullscreen keyboard controls preserve arrow movement and zoom", async (t) => {
  const env = environment(t); let zoom = 5;
  const renderer = await createPanorama(env.canvas, "/panorama.webp", { signal: new AbortController().signal, onZoom: (value) => { zoom = value; }, onError() {} });
  const event = { key: "ArrowRight", target: { tagName: "BODY" }, preventDefault() {} };
  env.keys.get("keydown")(event); env.flush(); assert.equal(env.uniforms.yaw, 0);
  document.fullscreenElement = {};
  env.keys.get("keydown")(event); env.flush(); assert.ok(env.uniforms.yaw > 0);
  env.keys.get("keydown")({ ...event, key: "+" }); assert.ok(zoom > 5);
  renderer.destroy();
});

test("missing images and failed shaders fail without retaining GPU resources", async (t) => {
  await t.test("missing image", async (t) => {
    const env = environment(t, { missingImage: true });
    await assert.rejects(createPanorama(env.canvas, "/missing.webp", { signal: new AbortController().signal, onZoom() {}, onError() {} }), /unavailable/);
  });
  await t.test("shader failure", async (t) => {
    const env = environment(t, { shaderFailure: true });
    await assert.rejects(createPanorama(env.canvas, "/panorama.webp", { signal: new AbortController().signal, onZoom() {}, onError() {} }), /shader/);
    assert.ok(env.closed() > 0); assert.ok(env.deleted.includes("texture") && env.deleted.includes("program"));
  });
});

test("supported browsers render in a worker and send camera changes without main-thread GPU setup", async (t) => {
  const env = environment(t); let worker, errors = 0;
  env.canvas.transferControlToOffscreen = () => ({ offscreen: true });
  env.canvas.getContext = () => { throw new Error("GPU work must stay in the worker"); };
  env.global("Worker", class {
    messages = []; terminated = false;
    constructor() { worker = this; }
    postMessage(message) { this.messages.push(message); if (message.type === "init") queueMicrotask(() => this.onmessage({ data: { type: "ready" } })); }
    terminate() { this.terminated = true; }
  });
  const renderer = await createPanorama(env.canvas, "/panorama.webp", { signal: new AbortController().signal, onZoom() {}, onError() { errors++; } });
  assert.equal(worker.messages[0].type, "init"); assert.equal(worker.messages[0].view.width, 2000);
  renderer.move(0.2, 0.1); env.flush();
  assert.equal(worker.messages.at(-1).view.yaw, 0.2); assert.equal(worker.messages.at(-1).view.pitch, 0.1);
  worker.onmessage({ data: { type: "error" } }); assert.equal(errors, 1);
  renderer.destroy(); assert.equal(worker.terminated, true); assert.equal(env.events.size, 0);
});

test("worker initialization errors allow the UI to retry with a fresh normal canvas", async (t) => {
  const env = environment(t); let terminated = false;
  env.canvas.transferControlToOffscreen = () => ({});
  env.global("Worker", class {
    postMessage() { queueMicrotask(() => this.onmessage({ data: { type: "error" } })); }
    terminate() { terminated = true; }
  });
  await assert.rejects(createPanorama(env.canvas, "/panorama.webp", { signal: new AbortController().signal, onZoom() {}, onError() {} }), { name: "WorkerPanoramaUnavailable" });
  assert.equal(terminated, true);
  const fallback = await createPanorama(env.canvas, "/panorama.webp", { signal: new AbortController().signal, preferWorker: false, onZoom() {}, onError() {} });
  assert.equal(env.draws(), 1); fallback.destroy();
});
