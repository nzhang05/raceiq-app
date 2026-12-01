import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { T, R, FONT_BODY, FONT_MONO } from "../constants.js";
import { REGISTRY } from "../evidence/registry.js";

/*
  "Why?" (docs/spec-evidence-based-coaching.md, section 5): a small link after
  a suggestion that opens its sources: an optional one-line reason for this
  athlete, then each source's plain-language summary, citation and link.

  Opens on mouse hover, on tap and on keyboard focus (the button is a normal
  button, so Enter and Space toggle it too); closes on Escape, on a tap
  outside and when the pointer or focus leaves. Renders nothing when the
  suggestion has no sources, so callers can always pass `sources`.

  The popover is portalled to <body> with fixed positioning: inside a card,
  the cards' entrance animations create stacking contexts it couldn't rise
  above, so the next section painted over it.
*/

const POPOVER_W = 320;
const EDGE = 12;

export default function WhyLink({ sources, reason }) {
  const { t } = useTranslation();
  const entries = (sources ?? []).filter((id) => REGISTRY[id]);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const popRef = useRef(null);
  const wrapRef = useRef(null);
  const buttonRef = useRef(null);
  const closeTimer = useRef(null);
  // Escape returns focus to the button; that focus mustn't reopen it.
  const skipFocusOpen = useRef(false);
  // How it was opened: a click on a popover that hover or focus opened pins it
  // open rather than toggling it shut (a click focuses the button first).
  const openedBy = useRef(null);
  const show = (via) => { if (!open) openedBy.current = via; setOpen(true); };
  const popId = useId();

  // Place the popover under the link (above it when there's more room there),
  // inside the viewport on every side, and keep it there on scroll or resize.
  useLayoutEffect(() => {
    if (!open || !buttonRef.current) return undefined;
    const place = () => {
      const r = buttonRef.current.getBoundingClientRect();
      const vw = window.innerWidth || 0, vh = window.innerHeight || 0;
      const width = Math.min(POPOVER_W, vw - EDGE * 2);
      const left = Math.max(EDGE, Math.min(r.left, vw - EDGE - width));
      const below = vh - r.bottom - 6 - EDGE, above = r.top - 6 - EDGE;
      setPos(below < 220 && above > below
        ? { left, width, bottom: vh - r.top + 6, maxHeight: above }
        : { left, width, top: r.bottom + 6, maxHeight: below });
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") { setOpen(false); skipFocusOpen.current = true; buttonRef.current?.focus(); }
    };
    const onDown = (e) => {
      if (!wrapRef.current?.contains(e.target) && !popRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  if (!entries.length) return null;

  // Hover only for a mouse: a tap also fires pointerenter, and would open and
  // then immediately toggle closed on click.
  const onEnter = (e) => {
    if (e.pointerType !== "mouse") return;
    clearTimeout(closeTimer.current);
    show("hover");
  };
  const onLeave = (e) => {
    if (e.pointerType !== "mouse") return;
    if (openedBy.current === "click") return; // pinned by a click
    closeTimer.current = setTimeout(() => setOpen(false), 150);
  };
  const onBlur = (e) => {
    if (!wrapRef.current?.contains(e.relatedTarget) && !popRef.current?.contains(e.relatedTarget)) setOpen(false);
  };

  return (
    <span
      ref={wrapRef}
      onPointerEnter={onEnter}
      onPointerLeave={onLeave}
      onBlur={onBlur}
      style={{ position: "relative", display: "inline-block" }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={popId}
        aria-label={t("evidence.whyAria")}
        onClick={() => {
          if (open && openedBy.current !== "click") { openedBy.current = "click"; return; }
          if (open) { setOpen(false); return; }
          openedBy.current = "click";
          setOpen(true);
        }}
        onFocus={() => { if (skipFocusOpen.current) skipFocusOpen.current = false; else show("focus"); }}
        style={{ all: "unset", cursor: "pointer", fontFamily: FONT_BODY, fontSize: 13, fontWeight: 500, color: T.inkDim, textDecoration: "underline", textDecorationStyle: "dotted", textUnderlineOffset: 3 }}
      >
        {t("evidence.why")}
      </button>
      {open && createPortal(
        <span
          ref={popRef}
          id={popId}
          role="dialog"
          aria-label={t("evidence.whyAria")}
          onPointerEnter={onEnter}
          onPointerLeave={onLeave}
          onBlur={onBlur}
          style={{
            position: "fixed",
            ...(pos ?? { left: EDGE, top: 0, width: POPOVER_W }),
            visibility: pos ? "visible" : "hidden",
            overflowY: "auto",
            zIndex: 1000,
            display: "block",
            background: T.surface,
            border: `1px solid ${T.line}`,
            borderRadius: R.md,
            boxShadow: "0 8px 24px rgba(16,24,40,0.12)",
            padding: "12px 14px",
            textAlign: "left",
            whiteSpace: "normal",
          }}
        >
          {reason && (
            <span style={{ display: "block", fontFamily: FONT_BODY, fontSize: 14, lineHeight: 1.5, color: T.paper, marginBottom: 10 }}>{reason}</span>
          )}
          {entries.map((id, i) => {
            const e = REGISTRY[id];
            return (
              <span key={id} style={{ display: "block", paddingTop: i ? 10 : 0, marginTop: i ? 10 : 0, borderTop: i ? `1px solid ${T.line}` : "none" }}>
                {e.kind === "heuristic" && (
                  <span style={{ display: "inline-block", fontFamily: FONT_BODY, fontSize: 12, fontWeight: 600, color: T.ember, marginBottom: 4 }}>{t("evidence.heuristic")}</span>
                )}
                <span style={{ display: "block", fontFamily: FONT_BODY, fontSize: 13.5, lineHeight: 1.5, color: T.ink }}>{t(`evidence.summary.${id}`)}</span>
                {e.kind !== "heuristic" && (
                  <span style={{ display: "block", fontFamily: FONT_MONO, fontSize: 11.5, lineHeight: 1.45, color: T.inkDim, marginTop: 4 }}>
                    {e.citation}
                    {e.url && (
                      <>
                        {" "}
                        <a href={e.url} target="_blank" rel="noopener noreferrer" style={{ color: T.brass, fontFamily: FONT_BODY, whiteSpace: "nowrap" }}>
                          {t("evidence.readSource")} ↗
                        </a>
                      </>
                    )}
                  </span>
                )}
              </span>
            );
          })}
        </span>,
        document.body
      )}
    </span>
  );
}
