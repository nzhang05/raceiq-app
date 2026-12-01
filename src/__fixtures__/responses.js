/*
  Model answers for the fixture races, written in the shape the API returns.

  GOOD answers cite only numbers in their data block. BAD answers are the same
  text with specific numbers planted — the grounding test asserts that the
  checker flags exactly those, which is what keeps it from passing vacuously.
*/

export const rideDebrief = {
  good: {
    headline: "Valle Verde came apart between km 40 and km 80, where your carbs fell to 38g/hr as the course heated past 28°C.",
    findings: [
      { kind: "limiter", title: "Fuel dropped where the pace did", body: "Over km 40–80 you took 38g/hr, 22g/hr under the 60–90g/hr range, and pace slipped to 2:06/km.", evidence: ["km 40–80: 38g/hr carbs", "1:52/km → 2:06/km"] },
      { kind: "limiter", title: "Fluids fell as the heat rose", body: "Fluid intake dropped from 700ml/hr to 450ml/hr while the course averaged 30°C, up from 24°C.", evidence: ["km 40–80: 450ml/hr fluid", "30°C vs 24°C"] },
      { kind: "limiter", title: "The same pattern as your ultra", body: "Crête des Aiguilles 80K faded +25.7% at 65g/hr, inside its range; this ride's middle section ran under its own.", evidence: ["Crête des Aiguilles 80K fade +25.7%", "65g/hr carbs (target 30–90g/hr)"] },
    ],
    recommendations: [
      { action: "Hold 80g/hr or more through the middle of long, hot rides.", why: "Your middle section ran at 38g/hr against a 60–90g/hr range for a 253-minute effort.", evidence: ["km 40–80: 38g/hr carbs", "Duration: 253 min"] },
      { action: "Raise fluids as the temperature climbs, not after.", why: "You were at 450ml/hr over km 40–80 as the course reached 31°C.", evidence: ["km 80: 31°C", "km 40–80: 450ml/hr fluid"] },
    ],
  },
};
rideDebrief.bad = structuredClone(rideDebrief.good);
rideDebrief.bad.findings[0].body = "Over km 40–80 you took 38g/hr, 21g/hr under the 60–90g/hr range, and pace slipped to 2:30/km.";
// 27%: not in the data, nor in the EVIDENCE block (which has a real 17%).
rideDebrief.bad.recommendations[1].why = "Raising fluids by 27% would have offset most of the heat.";
rideDebrief.planted = ["21g/hr", "2:30", "27%"];

export const ultraCoachFr = {
  question: "Pourquoi ai-je ralenti en fin de course ?",
  good: "Sur la Crête des Aiguilles 80K (30 août 2026), votre allure ajustée à la pente est passée de 6:54/km sur le premier intervalle à 8:28/km sur le dernier, soit +23 % de dérive, avec la plus forte baisse au km 50. La nutrition ne l'explique pas : 65 g de glucides/h, dans la cible de 30–90 g/h pour un effort de 665 minutes. Les conditions n'expliquent pas grand-chose ici, à 19 °C. Vos montées, en revanche, étaient bien gérées : le débriefing les classait parmi vos points forts.",
};
ultraCoachFr.bad = ultraCoachFr.good.replace("+23 %", "+39 %").replace("665 minutes", "675 minutes");
ultraCoachFr.planted = ["39", "675"];

// A debrief of mountainUltra with its linked plan (#23): every number comes
// from the plan-vs-race lines of the data block.
export const ultraPlanDebrief = {
  good: {
    headline: "Crête des Aiguilles 80K finished +1:05:00 against your 10:00:00 plan, and almost all of it went between Col du Loup and the finish.",
    findings: [
      { kind: "limiter", title: "The climbs cost the most", body: "Over 40 km of climbing you were +34:00 against the plan, more than any other terrain.", evidence: ["climbs, 40 km: +34:00"] },
      { kind: "limiter", title: "The steep descent was slow too", body: "The 10 km of steep descent added +13:24, and the flat finish another +12:30.", evidence: ["steep descents, 10 km: +13:24", "flat and rolling, 10 km: +12:30"] },
      { kind: "strength", title: "The first leg went to plan", body: "From the start to Col du Loup (km 0-30) you were -0:27, right on the plan.", evidence: ["start to Col du Loup: -0:27"] },
    ],
    recommendations: [
      { action: "Plan the second half of the course on its own terms.", why: "Col du Loup to Refuge Vallon ran +39:33 and the last leg +25:54 after a first leg on target.", evidence: ["km 30-60: +39:33", "km 60-80: +25:54"] },
    ],
  },
};
ultraPlanDebrief.bad = structuredClone(ultraPlanDebrief.good);
ultraPlanDebrief.bad.findings[0].body = "Over 40 km of climbing you were +38:00 against the plan, more than any other terrain.";
ultraPlanDebrief.planted = ["38:00"];
