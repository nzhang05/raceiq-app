import { T, FONT_BODY } from "../constants.js";
import Popover from "./Popover.jsx";

/*
  Field help behind a "?": for hints too long to sit under a field without
  crowding the form. Short hints stay visible under the field (Field's
  `hint`); a tip hidden behind a tap gets read less, so this is for the
  explanation, not for anything the athlete needs to fill the field in.
*/
export default function InfoTip({ text, label }) {
  return (
    <Popover
      label={
        <span aria-hidden="true" style={{
          display: "inline-flex", alignItems: "center", justifyContent: "center",
          width: 16, height: 16, borderRadius: 999, border: `1px solid ${T.inkDim}`,
          fontFamily: FONT_BODY, fontSize: 11, fontWeight: 700, color: T.inkDim, lineHeight: 1,
        }}>?</span>
      }
      ariaLabel={label}
      role="tooltip"
      width={260}
      // A 16 px circle inside a 28 px target, pulled back so it doesn't push
      // the label's line taller.
      buttonStyle={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 28, height: 28, margin: "-6px -6px -6px 0", verticalAlign: "middle" }}
    >
      <span style={{ display: "block", fontFamily: FONT_BODY, fontSize: 13.5, lineHeight: 1.5, color: T.ink }}>{text}</span>
    </Popover>
  );
}
