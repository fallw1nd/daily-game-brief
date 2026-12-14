import { useLayoutEffect, useRef, type PointerEvent, type ReactNode } from "react";
import { X } from "@phosphor-icons/react";

type SheetProps = {
  label: string;
  title: ReactNode;
  children: ReactNode;
  english: boolean;
  menu?: boolean;
  onDismiss: () => void;
  onStep?: (direction: number) => void;
};

function onBackdrop(event: PointerEvent<HTMLDialogElement>) {
  if (event.target !== event.currentTarget) return false;
  // Touch can implicitly capture the pointer on the dialog. Check the
  // release coordinates too, so sliding back over the sheet cancels dismissal.
  const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
  return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
}

// Use the browser's top layer, focus trap and return focus. Only the drag handle
// consumes touch input. Scrolling the text and selecting a passage stay native.
export function Sheet({ label, title, children, english, menu, onDismiss, onStep }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const phase = useRef<"open" | "leaving" | "closed">("open");
  const down = useRef<{ x: number; y: number; time: number; id: number } | undefined>(undefined);
  const timeout = useRef<number | undefined>(undefined);
  const backdrop = useRef<number | undefined>(undefined);

  useLayoutEffect(() => {
    const node = ref.current!;
    if (node.showModal) node.showModal();
    else node.setAttribute("open", "");
    node.querySelector<HTMLButtonElement>(".r-sheet-close")?.focus({ preventScroll: true });
    return () => {
      clearTimeout(timeout.current);
      node.close?.();
    };
  }, []);

  function finish() {
    if (phase.current !== "leaving") return;
    phase.current = "closed";
    clearTimeout(timeout.current);
    onDismiss();
  }

  function dismiss() {
    if (phase.current !== "open") return;
    phase.current = "leaving";
    const node = ref.current;
    if (!node || !window.matchMedia?.("(prefers-reduced-motion: no-preference)").matches) {
      finish();
      return;
    }
    node.dataset.exit = "true";
    // Covers interrupted animations, including a change of motion preference.
    timeout.current = window.setTimeout(finish, 240);
  }

  function drag(event: PointerEvent<HTMLElement>) {
    if (!down.current || down.current.id !== event.pointerId) return;
    const distance = Math.max(0, event.clientY - down.current.y);
    // Leave slight involuntary movements still. Reject a sideways gesture
    // before it can become an accidental high-velocity dismissal.
    if (Math.abs(event.clientX - down.current.x) > Math.max(10, distance)) {
      release(event);
      return;
    }
    ref.current?.style.setProperty("--pull", Math.min(320, Math.max(0, distance - 3)) + "px");
  }

  function release(event: PointerEvent<HTMLElement>) {
    if (!down.current || down.current.id !== event.pointerId) return;
    const y = event.clientY - down.current.y;
    const vertical = y > Math.abs(event.clientX - down.current.x);
    const fast = y > 30 && y / Math.max(event.timeStamp - down.current.time, 1) > 0.65;
    const node = ref.current!;
    down.current = undefined;
    delete node.dataset.drag;
    if (event.type === "pointerup" && vertical && (y > 98 || fast)) dismiss();
    else node.style.removeProperty("--pull");
  }

  return (
    <dialog
      className={"r-sheet" + (menu ? " r-menu-sheet" : "")}
      ref={ref}
      aria-label={label}
      lang={english ? "en" : "zh-CN"}
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
      onKeyDown={(event) => {
        if (!onStep || phase.current !== "open" || (event.key !== "ArrowRight" && event.key !== "ArrowLeft")) return;
        if (
          event.defaultPrevented ||
          event.nativeEvent.isComposing ||
          event.altKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.metaKey
        )
          return;
        if (
          event.target instanceof HTMLElement &&
          (event.target.isContentEditable || event.target.closest("input,textarea,select"))
        )
          return;
        const selection = window.getSelection();
        if (selection && !selection.isCollapsed && event.currentTarget.contains(selection.anchorNode)) return;
        event.preventDefault();
        onStep(event.key === "ArrowRight" ? 1 : -1);
      }}
      onPointerDown={(e) => {
        backdrop.current = e.isPrimary && e.button === 0 && onBackdrop(e) ? e.pointerId : undefined;
      }}
      onPointerUp={(e) => {
        if (backdrop.current !== e.pointerId || !onBackdrop(e)) backdrop.current = undefined;
      }}
      onPointerCancel={() => {
        backdrop.current = undefined;
      }}
      onClick={(e) => {
        if (
          (backdrop.current !== undefined && e.target === e.currentTarget) ||
          (e.target instanceof Element && e.target.closest("[data-sheet-dismiss]"))
        )
          dismiss();
        backdrop.current = undefined;
      }}
      onAnimationEnd={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.animationName === "press-enter") e.currentTarget.dataset.entered = "";
        if (e.animationName === "press-leave") finish();
      }}
    >
      <div className="r-sheet-top">
        {!menu && (
          <div
            className="r-grip"
            aria-hidden="true"
            onPointerDown={(event) => {
              if (!event.isPrimary || event.button !== 0 || phase.current !== "open") return;
              down.current = { x: event.clientX, y: event.clientY, time: event.timeStamp, id: event.pointerId };
              event.currentTarget.setPointerCapture(event.pointerId);
              ref.current!.dataset.entered = "";
              ref.current!.dataset.drag = "true";
            }}
            onPointerMove={drag}
            onPointerUp={release}
            onPointerCancel={release}
            onLostPointerCapture={release}
          />
        )}
        {title}
        <button className="r-icon r-sheet-close" onClick={dismiss} aria-label={english ? "Close" : "关闭"}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
