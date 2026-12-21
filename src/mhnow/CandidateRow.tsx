"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * 一列候選卡片。欄數跟著這一列的寬度走（CSS container query），卡片剛好排滿；
 * 放不下時這列可以左右捲：滑鼠停在上面滾輪上下會變左右（捲到頭就放行給外層上下捲）、
 * 按住拖曳、或點兩側箭頭。手機版（CSS）改成兩欄往下排，這些都不會觸發。
 */
export function CandidateRow({ label, children }: { label: string; children: ReactNode }) {
  const track = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  useEffect(() => {
    const element = track.current;
    if (!element) return;
    const maxScroll = () => element.scrollWidth - element.clientWidth;
    const update = () => {
      const max = maxScroll();
      const next = { left: max > 1 && element.scrollLeft > 1, right: max > 1 && element.scrollLeft < max - 1 };
      setEdges((current) => (current.left === next.left && current.right === next.right ? current : next));
    };
    update();
    const resize = new ResizeObserver(update);
    resize.observe(element);
    // 候選換了（改技能或洞數）就回到最左邊，從第一件看起。
    const mutation = new MutationObserver(() => { element.scrollLeft = 0; update(); });
    mutation.observe(element, { childList: true });
    element.addEventListener("scroll", update, { passive: true });

    const onWheel = (event: WheelEvent) => {
      // 觸控板本來就能左右滑；按 Ctrl 是縮放，都不攔。
      if (event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
      const max = maxScroll();
      if (max <= 1) return;
      const delta = event.deltaMode === 1 ? event.deltaY * 32 : event.deltaMode === 2 ? event.deltaY * element.clientWidth : event.deltaY;
      if ((delta > 0 && element.scrollLeft >= max - 1) || (delta < 0 && element.scrollLeft <= 1)) return;
      event.preventDefault();
      element.scrollLeft += delta;
    };
    element.addEventListener("wheel", onWheel, { passive: false });

    // 拖曳：移動超過 6px 才算拖，之後放開的那次點擊不當成選裝備。
    let start: { x: number; left: number; id: number } | null = null;
    let dragged = false;
    const onDown = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || event.button !== 0 || maxScroll() <= 1) return;
      start = { x: event.clientX, left: element.scrollLeft, id: event.pointerId };
      dragged = false;
    };
    const onMove = (event: PointerEvent) => {
      if (!start || event.pointerId !== start.id) return;
      const dx = event.clientX - start.x;
      if (!dragged) {
        if (Math.abs(dx) < 6) return;
        dragged = true;
        element.setPointerCapture(event.pointerId);
        element.dataset.dragging = "";
      }
      element.scrollLeft = start.left - dx;
    };
    const onUp = (event: PointerEvent) => {
      if (!start || event.pointerId !== start.id) return;
      start = null;
      delete element.dataset.dragging;
      if (element.hasPointerCapture(event.pointerId)) element.releasePointerCapture(event.pointerId);
    };
    const onClick = (event: MouseEvent) => {
      if (!dragged) return;
      dragged = false;
      event.preventDefault();
      event.stopPropagation();
    };
    const onDragStart = (event: DragEvent) => event.preventDefault();
    element.addEventListener("pointerdown", onDown);
    element.addEventListener("pointermove", onMove);
    element.addEventListener("pointerup", onUp);
    element.addEventListener("pointercancel", onUp);
    element.addEventListener("click", onClick, true);
    element.addEventListener("dragstart", onDragStart);
    return () => {
      resize.disconnect();
      mutation.disconnect();
      element.removeEventListener("scroll", update);
      element.removeEventListener("wheel", onWheel);
      element.removeEventListener("pointerdown", onDown);
      element.removeEventListener("pointermove", onMove);
      element.removeEventListener("pointerup", onUp);
      element.removeEventListener("pointercancel", onUp);
      element.removeEventListener("click", onClick, true);
      element.removeEventListener("dragstart", onDragStart);
    };
  }, []);

  const page = (direction: 1 | -1) => {
    const element = track.current;
    if (element) element.scrollBy({ left: direction * element.clientWidth * 0.9, behavior: "smooth" });
  };

  return <div className="candidate-row" data-left={edges.left || undefined} data-right={edges.right || undefined}>
    <div ref={track} className="candidate-row-track" data-scrollable={edges.left || edges.right || undefined}>{children}</div>
    {edges.left ? <button type="button" className="candidate-row-arrow" data-side="left" aria-label={`${label}往左`} onClick={() => page(-1)}>‹</button> : null}
    {edges.right ? <button type="button" className="candidate-row-arrow" data-side="right" aria-label={`${label}往右`} onClick={() => page(1)}>›</button> : null}
  </div>;
}
