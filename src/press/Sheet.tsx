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

// Use the browser's top layer, focus trap and return focus. Only the drag handle
// consumes touch input. Scrolling the text and selecting a passage stay native.
export function Sheet({ label, title, children, english, menu, onDismiss, onStep }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const closing = useRef(false);
  const down = useRef<{ y: number; time: number; id: number } | undefined>(undefined);
  const timeout = useRef<number | undefined>(undefined);
  const backdrop = useRef(false);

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
    if (!closing.current) return;
    closing.current = false;
    clearTimeout(timeout.current);
    onDismiss();
  }

  function dismiss() {
    if (closing.current) return;
    closing.current = true;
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
    ref.current?.style.setProperty("--pull", Math.min(320, distance) + "px");
  }

  function release(event: PointerEvent<HTMLElement>) {
    if (!down.current || down.current.id !== event.pointerId) return;
    const y = event.clientY - down.current.y;
    const fast = y > 30 && y / Math.max(event.timeStamp - down.current.time, 1) > 0.65;
    const node = ref.current!;
    down.current = undefined;
    delete node.dataset.drag;
    if (event.type === "pointerup" && (y > 98 || fast)) dismiss();
    else node.style.removeProperty("--pull");
  }

  return (
    <dialog
      className={"r-sheet" + (menu ? " r-menu-sheet" : "")}
      ref={ref}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
      onKeyDown={(event) => {
        if (!onStep || event.defaultPrevented || event.altKey || event.ctrlKey || event.shiftKey || event.metaKey) return;
        if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
          event.preventDefault();
          onStep(event.key === "ArrowRight" ? 1 : -1);
        }
      }}
      onPointerDown={(e) => {
        backdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (
          (backdrop.current && e.target === e.currentTarget) ||
          (e.target instanceof Element && e.target.closest("[data-sheet-dismiss]"))
        )
          dismiss();
      }}
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget && e.animationName === "press-leave") finish();
      }}
    >
      <div className="r-sheet-top">
        {!menu && (
          <div
            className="r-grip"
            aria-hidden="true"
            onPointerDown={(event) => {
              if (!event.isPrimary || event.button !== 0 || closing.current) return;
              down.current = { y: event.clientY, time: event.timeStamp, id: event.pointerId };
              event.currentTarget.setPointerCapture(event.pointerId);
              ref.current!.dataset.drag = "true";
            }}
            onPointerMove={drag}
            onPointerUp={release}
            onPointerCancel={release}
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
