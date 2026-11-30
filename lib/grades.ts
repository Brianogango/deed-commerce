/** Published grade definitions (A1.19). Only Deed's bench test gives a grade (§3). */
// TODO(content): add the Grade C definition once Deed has published it.
export const GRADE_ROWS = [
  { label: "Battery health", a: "80% or more", b: "70% or more" },
  { label: "Screen", a: "No marks or dead pixels", b: "Light marks, no dead pixels" },
  { label: "Casing", a: "Light wear only", b: "Visible scuffs or small dents" },
  { label: "Keyboard", a: "All keys like new", b: "All keys work; light shine" },
  { label: "Warranty", a: "6 months", b: "6 months" },
];

export const BENCH_TEST =
  "battery and storage health, every port, key and hinge, the screen, camera, speakers and microphone, and a clean, licensed install";

export const GRADE_ROWS_SW = [
  { label: "Afya ya betri", a: "80% au zaidi", b: "70% au zaidi" },
  { label: "Skrini", a: "Haina alama wala pikseli zilizokufa", b: "Alama ndogo, hakuna pikseli zilizokufa" },
  { label: "Kasha", a: "Uchakavu kidogo tu", b: "Mikwaruzo inayoonekana au mibonyeo midogo" },
  { label: "Kibodi", a: "Vitufe vyote kama vipya", b: "Vitufe vyote vinafanya kazi; ung'avu kidogo" },
  { label: "Dhamana", a: "Miezi 6", b: "Miezi 6" },
];
