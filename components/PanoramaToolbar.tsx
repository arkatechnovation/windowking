"use client";
import { useEffect, useRef, useState, type RefObject } from "react";
import icons from "@/lib/generated/tour-icons.json";
import type { PanoramaRenderer } from "@/lib/panorama-renderer";

export default function PanoramaToolbar({ renderer, container, zoom }: { renderer: RefObject<PanoramaRenderer | null>; container: RefObject<HTMLDivElement | null>; zoom: number }) {
  const hold = useRef<number | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const stop = () => { if (hold.current) cancelAnimationFrame(hold.current); hold.current = null; };
  function start(action: (scale: number) => void) {
    stop(); action(1); let previous = performance.now();
    const tick = (time: number) => { action(Math.min(100, time - previous) / 50); previous = time; hold.current = requestAnimationFrame(tick); };
    hold.current = requestAnimationFrame(tick);
  }
  useEffect(() => {
    const change = () => setFullscreen(Boolean(document.fullscreenElement || container.current?.classList.contains("psv-fullscreen-emulation")));
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { container.current?.classList.remove("psv-fullscreen-emulation"); change(); } };
    document.addEventListener("fullscreenchange", change); document.addEventListener("keydown", escape); window.addEventListener("blur", stop);
    return () => { stop(); document.removeEventListener("fullscreenchange", change); document.removeEventListener("keydown", escape); window.removeEventListener("blur", stop); };
  }, [container]);
  async function toggleFullscreen() {
    const node = container.current; if (!node) return;
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (node.classList.contains("psv-fullscreen-emulation")) node.classList.remove("psv-fullscreen-emulation");
    else { try { if (!node.requestFullscreen) throw new Error(); await node.requestFullscreen(); } catch { node.classList.add("psv-fullscreen-emulation"); } }
    setFullscreen(Boolean(document.fullscreenElement || node.classList.contains("psv-fullscreen-emulation")));
  }
  const button = (label: string, svg: string, className: string, action: (scale: number) => void) => <button type="button" key={label} aria-label={label} title={label} className={`psv-button psv-button--hover-scale ${className}`} onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); start(action); }} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onKeyDown={(event) => { if (["Enter", " "].includes(event.key)) { event.preventDefault(); if (!event.repeat) start(action); } }} onKeyUp={stop} onClick={(event) => { if (!event.detail) action(1); }} dangerouslySetInnerHTML={{ __html: svg }} />;
  // Keep the existing viewer's control order, SVGs, CSS and dimensions.
  return <div className="psv-navbar psv-navbar--open">
    {button("Zoom out", icons.zoomOut, "psv-zoom-button", (scale) => renderer.current?.zoomBy(-scale))}
    <div className="psv-button psv-zoom-range tour-zoom-range"><div className="psv-zoom-range-line"><div className="psv-zoom-range-handle" style={{ left: `${zoom * 0.8 - 3.5}px` }} /></div><input type="range" min={0} max={100} value={zoom} aria-label="Zoom level" onChange={(event) => renderer.current?.zoom(Number(event.target.value))} className="absolute inset-0 m-0 h-full w-full cursor-pointer opacity-0" /></div>
    {button("Zoom in", icons.zoomIn, "psv-zoom-button", (scale) => renderer.current?.zoomBy(scale))}
    {[["Move left", 0, -0.025, 0], ["Move right", 180, 0.025, 0], ["Move up", 90, 0, 0.025], ["Move down", 270, 0, -0.025]].map(([label, angle, yaw, pitch]) => button(String(label), icons.arrow.replace("rotate(0,", `rotate(${angle},`), "psv-move-button tour-move-button", (scale) => renderer.current?.move(Number(yaw) * scale, Number(pitch) * scale)))}
    <button type="button" aria-label="Fullscreen" title="Fullscreen" onClick={toggleFullscreen} className={`psv-button psv-button--hover-scale psv-fullscreen-button ${fullscreen ? "psv-button--active" : ""}`} dangerouslySetInnerHTML={{ __html: fullscreen ? icons.fullscreenOut : icons.fullscreenIn }} />
    <style jsx>{`@media (max-width:600px){.tour-zoom-range{display:none}} @media (pointer:coarse){.tour-zoom-range,.tour-move-button{display:none}}`}</style>
  </div>;
}
