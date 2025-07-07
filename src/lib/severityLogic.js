// src/lib/severityLogic.js (corrected to match decision flowchart)
// ----------------------------------------------------------------------
// getSeveritySummary(levelValues, symptomatic, recent)
//   ⇒ { overallLevel: 0–3, reportNum: 0–13, consult: true/false }
//
// This function evaluates the highest non-zero drug severity level in the input,
// along with the presence of symptoms and recent use, to determine the appropriate
// report number and whether clinical consultation is advised.
//
// - The "overallLevel" is the highest severity level from the selected drugs (excluding level 0).
// - "Singular" means only one drug with level > 0 is selected (e.g., [2, 0, 0]).
// - "Multiple" means more than one drug with level > 0, even if they are at different levels (e.g., [2, 1]).
// - Level 0 drugs are ignored when determining singularity and severity.
// - If the highest level is 3 → always report 13 and consult.
// - For levels 1 or 2:
//     - If singular: report depends on symptom/recent use.
//     - If multiple: different report numbers depending on symptom/recent use.
// - If all drugs are level 0: report 0, no consult.
//
// See decision matrix for exact mapping of (level, singular/multiple, symptoms, recent) to reportNum.


function summary(overallLevel, reportNum, consult) {
  return { overallLevel, reportNum, consult };
}

export function getSeveritySummary(
  levelValues = [],
  symptomatic = false,
  recent = false
) {
  // Count only level > 0 drugs
  const nonZeroLevels = levelValues.filter(l => l > 0);
  const counts = [0, 0, 0, 0]; // index: 0–3
  for (const val of levelValues) {
    if (val >= 0 && val <= 3) counts[val]++;
  }

  const highest = nonZeroLevels.length ? Math.max(...nonZeroLevels) : 0;

  const numNonZero = nonZeroLevels.length;
  const singular = numNonZero === 1;

  // ─────── Level 3 ───────────────────────────────
  if (highest === 3) return summary(3, 13, true);

  // ─────── Level 2 ───────────────────────────────
  if (highest === 2) {
    if (singular) {
      if (symptomatic) return summary(2, 7, true);
      if (recent)      return summary(2, 9, false);
      return               summary(2, 8, false);
    } else {
      if (symptomatic) return summary(2, 10, true);
      if (recent)      return summary(2, 12, false);
      return               summary(2, 11, false);
    }
  }

  // ─────── Level 1 ───────────────────────────────
  if (highest === 1) {
    if (singular) {
      if (symptomatic) return summary(1, 1, true);
      if (recent)      return summary(1, 3, false);
      return               summary(1, 2, false);
    } else {
      if (symptomatic) return summary(1, 4, true);
      if (recent)      return summary(1, 6, false);
      return               summary(1, 5, false);
    }
  }

  // ─────── Level 0 ───────────────────────────────
  return summary(0, 0, false);
}

// Simple wrapper to extract only the report number
export function pickReportTemplate(
  levels,
  symptomatic = false,
  recent = false
) {
  return getSeveritySummary(levels, symptomatic, recent).reportNum;
}

