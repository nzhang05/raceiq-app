import { useTranslation } from "react-i18next";
import { T, FONT_BODY, FONT_MONO } from "../constants.js";
import { REGISTRY } from "../evidence/registry.js";
import Popover from "./Popover.jsx";

/*
  "Why?" (docs/spec-evidence-based-coaching.md, section 5): a small link after
  a suggestion that opens its sources: an optional one-line reason for this
  athlete, then each source's plain-language summary, citation and link.
  Renders nothing when the suggestion has no sources, so callers can always
  pass `sources`. Opening and placement are Popover's.
*/
export default function WhyLink({ sources, reason }) {
  const { t } = useTranslation();
  const entries = (sources ?? []).filter((id) => REGISTRY[id]);
  if (!entries.length) return null;
  return (
    <Popover
      label={t("evidence.why")}
      ariaLabel={t("evidence.whyAria")}
      buttonStyle={{ fontFamily: FONT_BODY, fontSize: 13, fontWeight: 500, color: T.inkDim, textDecoration: "underline", textDecorationStyle: "dotted", textUnderlineOffset: 3 }}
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
    </Popover>
  );
}
