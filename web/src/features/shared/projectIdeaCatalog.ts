export const PREDEFINED_DOMAINS = [
  "AI & ML",
  "Data Science & Analytics",
  "Web Development",
  "Mobile Application Development",
  "IoT",
  "Cybersecurity",
  "Cloud Computing & DevOps",
  "Computer Vision",
  "Robotics & Automation",
  "Blockchain",
  "Embedded Systems",
  "Software Engineering",
  "Healthcare Technology",
  "Smart Agriculture",
  "Renewable Energy & Sustainability",
  "Smart City & Infrastructure",
  "Education Technology",
  "Finance & FinTech",
  "Networking & Communication",
  "Other / Interdisciplinary",
] as const;

export interface SdgGoalOption {
  number: number;
  code: string;
  name: string;
  label: string;
}

export const UN_SDG_GOALS: SdgGoalOption[] = [
  { number: 1, code: "SDG-1", name: "No Poverty", label: "SDG 1 — No Poverty" },
  { number: 2, code: "SDG-2", name: "Zero Hunger", label: "SDG 2 — Zero Hunger" },
  { number: 3, code: "SDG-3", name: "Good Health and Well-being", label: "SDG 3 — Good Health and Well-being" },
  { number: 4, code: "SDG-4", name: "Quality Education", label: "SDG 4 — Quality Education" },
  { number: 5, code: "SDG-5", name: "Gender Equality", label: "SDG 5 — Gender Equality" },
  { number: 6, code: "SDG-6", name: "Clean Water and Sanitation", label: "SDG 6 — Clean Water and Sanitation" },
  { number: 7, code: "SDG-7", name: "Affordable and Clean Energy", label: "SDG 7 — Affordable and Clean Energy" },
  { number: 8, code: "SDG-8", name: "Decent Work and Economic Growth", label: "SDG 8 — Decent Work and Economic Growth" },
  { number: 9, code: "SDG-9", name: "Industry, Innovation and Infrastructure", label: "SDG 9 — Industry, Innovation and Infrastructure" },
  { number: 10, code: "SDG-10", name: "Reduced Inequalities", label: "SDG 10 — Reduced Inequalities" },
  { number: 11, code: "SDG-11", name: "Sustainable Cities and Communities", label: "SDG 11 — Sustainable Cities and Communities" },
  { number: 12, code: "SDG-12", name: "Responsible Consumption and Production", label: "SDG 12 — Responsible Consumption and Production" },
  { number: 13, code: "SDG-13", name: "Climate Action", label: "SDG 13 — Climate Action" },
  { number: 14, code: "SDG-14", name: "Life Below Water", label: "SDG 14 — Life Below Water" },
  { number: 15, code: "SDG-15", name: "Life on Land", label: "SDG 15 — Life on Land" },
  { number: 16, code: "SDG-16", name: "Peace, Justice and Strong Institutions", label: "SDG 16 — Peace, Justice and Strong Institutions" },
  { number: 17, code: "SDG-17", name: "Partnerships for the Goals", label: "SDG 17 — Partnerships for the Goals" },
];

export function formatSdgLabel(code?: string | null): string {
  if (!code) return "";
  const found = UN_SDG_GOALS.find((g) => g.code.toLowerCase() === code.trim().toLowerCase());
  return found ? found.label : code;
}
