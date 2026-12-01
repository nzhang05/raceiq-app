import { useState } from "react";
import { useTranslation } from "react-i18next";
import { T, FONT_BODY, FONT_MONO } from "../constants.js";
import { FUEL_ITEMS, makeCustomItem } from "../utils/fuelKit.js";
import { inputStyle } from "./ui.jsx";

function stepperStyle(active, size) {
  return {
    width: size, height: size, borderRadius: 3, cursor: "pointer",
    border: `1px solid ${active ? T.brassDim : T.line}`,
    background: "transparent", color: active ? T.brass : T.inkDim,
    fontFamily: FONT_MONO, fontSize: size > 22 ? 15 : 13, lineHeight: 1, padding: 0,
  };
}

/*
  The +/− quantity list over FUEL_ITEMS, shared by the whole-race kit builder in
  RacePlanView, the per-station drop-bag editor in RacePlanForm and "What I
  ate" in AddRaceForm.

  `dense` drops the per-unit macro line and tightens the rows — a drop bag is
  edited inside an already-busy station row, where the macros are noise.

  The kit builder also passes `custom` (the athlete's own items, each with its
  qty) with `onBumpCustom`, `onRemoveCustom` and `onAddCustom`, which adds the
  "Add your own item" form at the foot of the list.
*/
export default function FuelItemPicker({ quantities, onBump, dense = false, custom = [], onBumpCustom, onRemoveCustom, onAddCustom }) {
  const { t } = useTranslation();
  const P = (key, opts) => t(key, { ns: "plan", ...opts });
  const size = dense ? 22 : 26;

  const rows = [
    ...FUEL_ITEMS.map((item) => ({ id: item.key, name: P(`fuelItem.${item.key}`), item, qty: quantities?.[item.key] || 0, bump: (d) => onBump(item.key, d) })),
    ...(custom ?? []).map((c) => ({ id: c.id, name: c.name, item: c, qty: c.qty || 0, bump: (d) => onBumpCustom?.(c.id, d), remove: () => onRemoveCustom?.(c.id) })),
  ];

  return (
    <div style={{ border: `1px solid ${T.line}`, borderRadius: 4, overflow: "hidden" }}>
      {rows.map(({ id, name, item, qty, bump, remove }, i) => {
        const macro = [
          item.carbs ? `${item.carbs}g` : null,
          item.sodiumMg ? `${item.sodiumMg}mg Na` : null,
          item.fluidMl ? `${item.fluidMl}ml` : null,
        ].filter(Boolean).join(" · ");
        return (
          <div
            key={id}
            style={{
              display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", alignItems: "center", gap: 10,
              padding: dense ? "6px 10px" : "10px 14px",
              borderBottom: i < rows.length - 1 || onAddCustom ? `1px solid ${T.line}33` : "none",
              background: qty > 0 ? "rgba(201,162,75,0.05)" : "transparent",
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ fontFamily: FONT_BODY, fontSize: dense ? 13 : 14, color: qty > 0 ? T.paper : T.ink, overflowWrap: "anywhere" }}>
                {name}
                {remove && (
                  <button type="button" onClick={remove} aria-label={P("view.kit.removeCustom", { item: name })} style={{ marginLeft: 8, padding: 0, border: "none", background: "none", cursor: "pointer", fontFamily: FONT_BODY, fontSize: 12.5, color: T.inkDim, textDecoration: "underline", textUnderlineOffset: 2 }}>
                    {P("view.kit.remove")}
                  </button>
                )}
              </div>
              {!dense && <div style={{ fontFamily: FONT_MONO, fontSize: 12.5, color: T.inkDim, marginTop: 2 }}>{macro || "—"}</div>}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <button type="button" onClick={() => bump(-1)} aria-label={P("view.kit.removeOne", { item: name })} style={stepperStyle(qty > 0, size)}>−</button>
              <span style={{ fontFamily: FONT_MONO, fontSize: dense ? 13 : 14, color: qty > 0 ? T.brass : T.inkDim, minWidth: 18, textAlign: "center" }}>{qty}</span>
              <button type="button" onClick={() => bump(1)} aria-label={P("view.kit.addOne", { item: name })} style={stepperStyle(true, size)}>+</button>
            </div>
          </div>
        );
      })}
      {onAddCustom && <AddCustomItem onAdd={onAddCustom} P={P} />}
    </div>
  );
}

// "Add your own item": a name and what one of it holds.
function AddCustomItem({ onAdd, P }) {
  const empty = { name: "", carbs: "", sodiumMg: "", fluidMl: "" };
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(empty);
  const [error, setError] = useState(false);
  const set = (k) => (e) => { setDraft((d) => ({ ...d, [k]: e.target.value })); setError(false); };

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} style={{ display: "block", width: "100%", textAlign: "left", padding: "11px 14px", border: "none", background: "transparent", cursor: "pointer", fontFamily: FONT_BODY, fontSize: 14, fontWeight: 600, color: T.brass }}>
        {P("view.kit.addCustom")}
      </button>
    );
  }
  const submit = (e) => {
    e.preventDefault();
    const item = makeCustomItem(draft, `custom-${Date.now().toString(36)}`);
    if (!item) { setError(true); return; }
    onAdd(item);
    setDraft(empty);
    setOpen(false);
  };
  const label = { fontFamily: FONT_BODY, fontSize: 12.5, fontWeight: 600, color: T.paper, display: "block", marginBottom: 4 };
  return (
    <form onSubmit={submit} style={{ padding: "12px 14px", background: T.bg2 }}>
      <label style={{ display: "block", marginBottom: 10 }}>
        <span style={label}>{P("view.kit.customName")}</span>
        <input value={draft.name} onChange={set("name")} maxLength={40} placeholder={P("view.kit.customNamePlaceholder")} style={{ ...inputStyle, padding: "7px 8px" }} autoFocus />
      </label>
      <div className="kit-custom-grid" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 10 }}>
        {[["carbs", "view.kit.customCarbs"], ["sodiumMg", "view.kit.customSodium"], ["fluidMl", "view.kit.customFluid"]].map(([k, key]) => (
          <label key={k} style={{ display: "block" }}>
            <span style={label}>{P(key)}</span>
            <input type="number" min="0" inputMode="numeric" value={draft[k]} onChange={set(k)} placeholder="0" style={{ ...inputStyle, padding: "7px 8px" }} />
          </label>
        ))}
      </div>
      {error && <div role="alert" style={{ marginTop: 8, fontFamily: FONT_BODY, fontSize: 12.5, color: T.ember }}>{P("view.kit.customError")}</div>}
      <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
        <button type="submit" style={{ fontFamily: FONT_BODY, fontSize: 13.5, fontWeight: 600, color: "#FFFFFF", background: T.brass, border: "none", borderRadius: 4, padding: "8px 14px", cursor: "pointer" }}>{P("view.kit.customAdd")}</button>
        <button type="button" onClick={() => { setOpen(false); setDraft(empty); setError(false); }} style={{ fontFamily: FONT_BODY, fontSize: 13.5, color: T.inkDim, background: "none", border: `1px solid ${T.line}`, borderRadius: 4, padding: "8px 14px", cursor: "pointer" }}>{P("form.cancel")}</button>
      </div>
    </form>
  );
}
