import type { ProgramTemplate } from "../lib/types";

export const programTemplates: ProgramTemplate[] = [
  {
    id: "healthy-push",
    title: "Push · Build the Rep Buffer",
    type: "push",
    summary:
      "Healthy-session reference focused on adding clean repetitions before the gym’s 10 lb loading jump.",
    useWhen: [
      "Readiness is normal",
      "Illness impact is low",
      "No movement-specific sharp pain",
    ],
    exercises: [
      {
        exerciseId: "smith-flat-bench",
        label: "Smith-Machine Flat Bench",
        sets: 3,
        repRange: [5, 7],
        weightLb: 105,
        rirRange: [1, 2],
        notes:
          "October 4: 105 lb × 6/6/5 plus an incomplete sixth attempt on the last set. September 28 remains the 6/6/6 best, with its final rep at 0 RIR. Keep 105 lb and target controlled sets around 5–6 reps with 1–2 RIR before adding reps or load.",
      },
      {
        exerciseId: "smith-incline-bench",
        label: "Smith-Machine Incline Bench",
        sets: 3,
        repRange: [6, 10],
        weightLb: 75,
        rirRange: [2, 3],
        notes:
          "October 4 completed 75 lb × 5/5/5 after flat bench, following 6/6/6 on September 28. Build controlled reps at 75 lb; adjust down if needed to maintain the rep range and reserve.",
      },
      {
        exerciseId: "shoulder-press",
        label: "Shoulder Press",
        sets: 3,
        repRange: [8, 12],
        notes: "Current reference: 30 lb × 10, 10, 12.",
      },
      {
        exerciseId: "triceps-pushdown",
        label: "Triceps Pushdown",
        sets: 3,
        repRange: [10, 12],
        weightLb: 30,
        rirRange: [0, 2],
        notes:
          "September 21 reached 30 lb × 10/10/10. Build toward 12/12/12 with consistent form.",
      },
      {
        exerciseId: "cable-lateral-raise",
        label: "Cable Lateral Raise",
        sets: 3,
        repRange: [12, 20],
        rirRange: [0, 2],
        notes: "Use controlled form.",
      },
      {
        exerciseId: "overhead-triceps-extension",
        label: "Overhead Triceps Extension",
        setRange: [2, 3],
        repRange: [10, 12],
        weightLb: 20,
        rirRange: [0, 2],
        notes:
          "September 28 recorded 20 lb × 10/10/10; the prior 30 lb × 9/10/8 used an unspecified setup. Match the equipment before comparing loads or increasing them.",
      },
    ],
    rules: [
      "Do not test a one-repetition maximum by default.",
      "Do not repeat failed attempts.",
      "The 105 lb × 6/6/6 repetition milestone is complete, but the last rep was at 0 RIR. Repeat the load with controlled reps and some reserve before pushing toward 8/8/8; do not force a rep target through a grind every session.",
      "September 28 completed 75 lb incline for 6/6/6; add reps gradually and avoid repeated failed attempts.",
    ],
  },
  {
    id: "low-readiness-push",
    title: "Push · Recovery Version",
    type: "push",
    summary:
      "A shorter, controlled push session for illness, poor sleep, significant soreness, or recent travel.",
    useWhen: [
      "Energy or sleep quality is low",
      "Illness, soreness, or travel impact is elevated but mild activity is still appropriate",
    ],
    avoidWhen: ["Severe illness", "Sharp pain", "Worsening symptoms"],
    exercises: [
      {
        exerciseId: "smith-flat-bench",
        label: "Smith-Machine Flat Bench",
        setRange: [2, 3],
        repRange: [6, 10],
        weightLb: 75,
        rirRange: [3, 4],
        notes: "Use approximately 75–85 lb, selected by feel. No heavy single testing.",
      },
      {
        exerciseId: "smith-incline-bench",
        label: "Smith-Machine Incline Bench",
        setRange: [1, 2],
        repRange: [8, 10],
        rirRange: [3, 4],
      },
      {
        exerciseId: "triceps-pushdown",
        label: "Triceps Pushdown",
        setRange: [1, 2],
        repRange: [10, 15],
        rirRange: [2, 4],
      },
      {
        exerciseId: "cable-lateral-raise",
        label: "Cable Lateral Raise",
        setRange: [1, 2],
        repRange: [12, 20],
        rirRange: [2, 4],
      },
    ],
    rules: [
      "Reduce volume.",
      "Keep approximately 3–4 reps in reserve.",
      "No failed repetitions.",
      "Stop if symptoms worsen.",
    ],
  },
  {
    id: "pull",
    title: "Pull · Submaximal Volume",
    type: "pull",
    summary:
      "Build pull-up capacity without early failure, then train the back, rear delts, and biceps.",
    exercises: [
      {
        exerciseId: "strict-pull-up",
        label: "Strict Overhand Pull-Up",
        sets: 5,
        reps: 3,
        notes:
          "October 6 recorded 6/4/3/3 across four sets for 16 total reps; strict form was unconfirmed. The extra set affects comparisons with three-set sessions. Build toward five submaximal sets while maintaining clean form.",
      },
      {
        exerciseId: "lat-pulldown",
        label: "Lat Pulldown",
        sets: 3,
        repRange: [8, 12],
        rirRange: [1, 2],
        notes:
          "Choose a true working weight. Current top set is 130 lb × 8; current 10-repetition reference is 115 lb × 10.",
      },
      {
        exerciseId: "chest-supported-row",
        label: "Supported Row",
        sets: 3,
        repRange: [8, 12],
        alternatives: ["standing-cable-row", "machine-row"],
        notes:
          "The gym does not have a seated cable-row station. Use a standing dual-cable row or chest-supported dumbbell row.",
      },
      {
        exerciseId: "face-pull",
        label: "Rear Delts",
        sets: 3,
        repRange: [12, 20],
        alternatives: ["reverse-cable-fly", "rear-delt-machine"],
      },
      {
        exerciseId: "spider-curl",
        label: "Biceps",
        setRange: [2, 3],
        repRange: [8, 15],
        alternatives: ["incline-curl", "hammer-curl", "cable-biceps-curl"],
        notes:
          "Choose one or two curl variations. October 6 repeated incline curl 15 lb × 10/10/10 and spider curl 20 lb × 10/10/10, per dumbbell. Cable curl reached 30/35/40 lb × 10 each with setup unconfirmed. The September 22 four-set dumbbell results remain the higher-volume comparison.",
      },
      {
        exerciseId: "farmers-carry",
        label: "Farmer’s Carry",
        sets: 3,
        durationRangeSeconds: [30, 60],
        optional: true,
      },
    ],
    rules: [
      "Use controlled strict pull-up form.",
      "Do not turn each set into a maximum test.",
      "Record cable machine identity and per-side loads where applicable.",
    ],
  },
  {
    id: "legs",
    title: "Legs · Back-Safe Foundation",
    type: "legs",
    summary:
      "Train legs through pain-free patterns while rebuilding consistent lower-body work.",
    useWhen: ["Back feels normal and chosen movements are pain-free"],
    avoidWhen: ["Sharp pain", "Radiating symptoms", "Numbness", "Weakness"],
    exercises: [
      {
        exerciseId: "goblet-squat",
        label: "Primary Squat Pattern",
        sets: 3,
        repRange: [6, 10],
        alternatives: ["leg-press", "smith-squat"],
        rirRange: [2, 4],
        notes:
          "September 30: 115 lb × 10, then 135 lb × 10, 10 after 25 lb × 10. Repeat controlled reps at 135 lb until effort and back-pain response are recorded before adding load.",
      },
      {
        exerciseId: "split-squat",
        label: "Single-Leg Work",
        setRange: [2, 3],
        repRange: [8, 12],
        alternatives: ["lunge"],
        notes: "Repetitions are per side.",
      },
      {
        exerciseId: "hamstring-curl",
        label: "Hamstring Curl",
        sets: 3,
        repRange: [8, 15],
      },
      {
        exerciseId: "leg-extension",
        label: "Leg Extension",
        setRange: [2, 3],
        repRange: [10, 15],
      },
      {
        exerciseId: "calf-raise",
        label: "Calf Raise",
        sets: 3,
        repRange: [10, 20],
      },
      {
        exerciseId: "plank",
        label: "Core Bracing",
        setRange: [2, 3],
        alternatives: ["pallof-press"],
      },
    ],
    rules: [
      "Do not automatically skip legs.",
      "Do not train through pain.",
      "Latest Smith-RDL working baseline is 75 lb × 10, 10, 10; do not increase it until the back-pain response is known.",
      "Use supported or machine movements when symptoms call for them.",
      "Reduce load, range, and volume if back discomfort rises.",
    ],
  },
  {
    id: "back-active-legs",
    title: "Legs · Active Back-Symptom Modification",
    type: "legs",
    summary:
      "A supported, reduced-load leg option when mild back symptoms are active and training remains appropriate.",
    useWhen: [
      "Back discomfort is present but not sharp, radiating, worsening, or neurological",
    ],
    avoidWhen: [
      "Sharp pain",
      "Radiating pain",
      "Numbness",
      "Weakness",
      "Worsening symptoms",
    ],
    exercises: [
      {
        exerciseId: "leg-press",
        label: "Supported Leg Press",
        setRange: [2, 3],
        repRange: [8, 12],
        rirRange: [3, 4],
        notes: "Only if pain-free with the back supported.",
      },
      {
        exerciseId: "hamstring-curl",
        label: "Hamstring Curl",
        setRange: [2, 3],
        repRange: [10, 15],
      },
      {
        exerciseId: "leg-extension",
        label: "Leg Extension",
        setRange: [2, 3],
        repRange: [10, 15],
      },
      {
        exerciseId: "calf-raise",
        label: "Calf Raise",
        setRange: [2, 3],
        repRange: [12, 20],
      },
      {
        exerciseId: "pallof-press",
        label: "Gentle Core Bracing",
        sets: 2,
        repRange: [8, 12],
        optional: true,
      },
    ],
    rules: [
      "Avoid heavy deadlifts and Romanian deadlifts.",
      "Avoid any exercise that reproduces symptoms.",
      "Reduce range, load, and volume.",
      "Show medical warning signs for severe or neurological symptoms.",
    ],
  },
  {
    id: "easy-full-body",
    title: "Easy Full Body · Return Session",
    type: "full-body",
    summary:
      "A short, low-fatigue session after travel, during mild fatigue or soreness, or when returning after time off.",
    useWhen: [
      "Returning from travel",
      "Mild fatigue",
      "Mild soreness",
      "Low readiness",
      "Short session",
    ],
    avoidWhen: ["Severe illness", "Sharp pain", "Worsening symptoms"],
    exercises: [
      {
        exerciseId: "lat-pulldown",
        label: "Lat Pulldown",
        setRange: [2, 3],
        reps: 10,
        rirRange: [3, 4],
      },
      {
        exerciseId: "smith-flat-bench",
        label: "Easy Press",
        setRange: [2, 3],
        reps: 8,
        alternatives: ["incline-bench-machine"],
        rirRange: [3, 4],
      },
      {
        exerciseId: "goblet-squat",
        label: "Easy Leg Pattern",
        setRange: [2, 3],
        reps: 10,
        alternatives: ["leg-press"],
        rirRange: [3, 4],
      },
      {
        exerciseId: "standing-cable-row",
        label: "Standing Cable Row",
        sets: 2,
        reps: 10,
        rirRange: [3, 4],
      },
      {
        exerciseId: "cable-lateral-raise",
        label: "Lateral Raise",
        sets: 2,
        repRange: [12, 15],
        rirRange: [3, 4],
      },
      {
        exerciseId: "incline-curl",
        label: "Optional Arms",
        sets: 2,
        repRange: [10, 15],
        alternatives: ["triceps-pushdown"],
        optional: true,
        rirRange: [3, 4],
      },
    ],
    rules: [
      "Keep approximately 3–4 reps in reserve.",
      "No failed repetitions.",
      "The goal is a smooth return, not a performance test.",
    ],
  },
];

export const programTemplateById = new Map(
  programTemplates.map((template) => [template.id, template] as const),
);
