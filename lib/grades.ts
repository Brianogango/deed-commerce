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
