// Forensic Toxicology Simulator — Case & Reference Data

window.TOX_REFERENCE_DB = [
  {
    id: 'ethylene-glycol',
    name: 'Ethylene Glycol',
    formula: 'C₂H₆O₂',
    mw: 62.07,
    lethalThreshold: 500,
    unit: 'µg/mL',
    preferredMethod: 'GC',
    notes: 'Sweet industrial antifreeze; volatile & thermally stable.'
  },
  {
    id: 'methanol',
    name: 'Methanol',
    formula: 'CH₃OH',
    mw: 32.04,
    lethalThreshold: 400,
    unit: 'µg/mL',
    preferredMethod: 'GC',
    notes: 'Volatile wood alcohol; metabolized to formic acid.'
  },
  {
    id: 'carbofuran',
    name: 'Carbofuran',
    formula: 'C₁₂H₁₅NO₃',
    mw: 221.25,
    lethalThreshold: 10.0,
    unit: 'µg/mL',
    preferredMethod: 'LC',
    notes: 'Carbamate pesticide; thermally labile (decomposes in GC).'
  },
  {
    id: 'strychnine',
    name: 'Strychnine',
    formula: 'C₂₁H₂₂N₂O₂',
    mw: 334.41,
    lethalThreshold: 2.0,
    unit: 'µg/mL',
    preferredMethod: 'LC',
    notes: 'Potent neurotoxic alkaloid; high MW, non-volatile.'
  },
  {
    id: 'diazepam',
    name: 'Diazepam',
    formula: 'C₁₆H₁₃ClN₂O',
    mw: 284.74,
    lethalThreshold: 5.0,
    unit: 'µg/mL',
    preferredMethod: 'GC',
    notes: 'Benzodiazepine sedative; therapeutic 0.2–2.0 µg/mL.'
  },
  {
    id: 'cocaine',
    name: 'Cocaine',
    formula: 'C₁₇H₂₁NO₄',
    mw: 303.35,
    lethalThreshold: 3.0,
    unit: 'µg/mL',
    preferredMethod: 'GC',
    notes: 'Tropane stimulant alkaloid; volatile at GC inlet temps.'
  },
  {
    id: 'caffeine',
    name: 'Caffeine',
    formula: 'C₈H₁₀N₄O₂',
    mw: 194.19,
    lethalThreshold: 80.0,
    unit: 'µg/mL',
    preferredMethod: 'GC',
    notes: 'Common xanthine stimulant; high threshold.'
  },
  {
    id: 'acetaminophen',
    name: 'Acetaminophen',
    formula: 'C₈H₉NO₂',
    mw: 151.16,
    lethalThreshold: 150.0,
    unit: 'µg/mL',
    preferredMethod: 'LC',
    notes: 'Polar analgesic; hepatotoxic in massive overdose.'
  }
];

window.FORENSIC_CASES = [
  {
    id: 'case1',
    caseNumber: 'CASE #01',
    title: 'The Sweetened Sports Drink',
    category: 'Tainted Beverage',
    difficulty: 'Introductory',
    sampleId: 'TOX-2601-A',
    sampleType: 'Blood Serum & Beverage Extract',
    backstory:
      'A collegiate rower collapsed 45 minutes after drinking an electrolyte bottle left unattended in the locker room. Paramedics reported a sweet odor and severe metabolic acidosis.',
    stockConc: 10000,
    wavelength: 570,
    trueSlope: 0.00022,
    trueIntercept: 0.020,
    unknownConc: 820,
    recommendedDilution: 2,
    properties: [
      { label: 'Molecular Weight', value: '62.07 g/mol (Low MW)' },
      { label: 'Boiling Point', value: '197.3 °C' },
      { label: 'Volatility & Thermal Stability', value: 'Volatile liquid; thermally stable up to 300 °C without decomposing.' }
    ],
    correctMethod: 'GC',
    methodRationale: {
      GC: 'Correct! Ethylene-class small alcohols are volatile and thermally stable at 250–300 °C, making Gas Chromatography ideal.',
      LC: 'Incorrect! While polar, this small volatile compound vaporizes cleanly and is much better resolved via Gas Chromatography (GC). Using LC here wastes column time (-$200).'
    },
    unknownRT: 4.20,
    standards: [
      { id: 'methanol', name: 'Methanol', rt: 2.10, color: '#a78bfa' },
      { id: 'ethylene-glycol', name: 'Ethylene Glycol', rt: 4.20, color: '#10b981' },
      { id: 'caffeine', name: 'Caffeine', rt: 7.45, color: '#f59e0b' },
      { id: 'cocaine', name: 'Cocaine', rt: 9.80, color: '#fb7185' }
    ],
    correctStandardId: 'ethylene-glycol',
    molIon: 62,
    basePeak: 31,
    massSpectrum: [
      { mz: 15, abundance: 14, label: 'CH₃⁺' },
      { mz: 29, abundance: 28, label: 'CHO⁺' },
      { mz: 31, abundance: 100, label: 'CH₂OH⁺ (Base Peak)' },
      { mz: 33, abundance: 46, label: 'CH₃OH₂⁺' },
      { mz: 43, abundance: 16, label: 'C₂H₃O⁺' },
      { mz: 62, abundance: 24, label: 'M⁺ (Molecular Ion)' }
    ],
    mzMax: 80,
    lethalThreshold: 500,
    isLethal: true,
    verdictExplanation:
      'Serum Ethylene Glycol measured ~820 µg/mL, exceeding the 500 µg/mL lethal threshold. Immediate antidote (fomepizole) and criminal tampering investigation initiated.'
  },
  {
    id: 'case2',
    caseNumber: 'CASE #02',
    title: 'The Greenhouse Incident',
    category: 'Workplace Exposure',
    difficulty: 'Intermediate',
    sampleId: 'TOX-2602-B',
    sampleType: 'Concentrated Serum / Urine Extract',
    backstory:
      'A commercial greenhouse technician suffered blurred vision, muscle fasciculations, and respiratory distress after cleaning a ruptured pesticide drum in an unventilated bay.',
    stockConc: 200,
    wavelength: 412,
    trueSlope: 0.0110,
    trueIntercept: 0.012,
    unknownConc: 14.5,
    recommendedDilution: 2,
    properties: [
      { label: 'Molecular Weight', value: '221.25 g/mol' },
      { label: 'Boiling Point', value: 'Decomposes before boiling (> 150 °C)' },
      { label: 'Volatility & Thermal Stability', value: 'Non-volatile, polar carbamate; thermally labile (breaks down in heated GC inlets).' }
    ],
    correctMethod: 'LC',
    methodRationale: {
      LC: 'Correct! Thermally labile, non-volatile carbamates require Liquid Chromatography (HPLC) at mild column temperatures to prevent degradation.',
      GC: 'Thermal Decomposition! The 280 °C GC injection port destroyed the heat-sensitive carbamate analyte before it reached the detector (-$200).'
    },
    unknownRT: 6.40,
    standards: [
      { id: 'acetaminophen', name: 'Acetaminophen', rt: 3.10, color: '#a78bfa' },
      { id: 'carbofuran', name: 'Carbofuran', rt: 6.40, color: '#10b981' },
      { id: 'strychnine', name: 'Strychnine', rt: 8.90, color: '#f59e0b' },
      { id: 'diazepam', name: 'Diazepam', rt: 11.20, color: '#fb7185' }
    ],
    correctStandardId: 'carbofuran',
    molIon: 221,
    basePeak: 164,
    massSpectrum: [
      { mz: 58, abundance: 19, label: 'CH₃NHCO⁺' },
      { mz: 122, abundance: 31, label: 'C₇H₆O₂⁺' },
      { mz: 131, abundance: 25, label: 'C₉H₇O⁺' },
      { mz: 149, abundance: 62, label: 'C₉H₉O₂⁺' },
      { mz: 164, abundance: 100, label: 'C₁₀H₁₂O₂⁺ (Base Peak)' },
      { mz: 221, abundance: 36, label: 'M⁺ (Molecular Ion)' }
    ],
    mzMax: 250,
    lethalThreshold: 10.0,
    isLethal: true,
    verdictExplanation:
      'Carbofuran was confirmed at ~14.5 µg/mL, above the 10.0 µg/mL lethal threshold for acute cholinesterase inhibition. OSHA workplace hazard escalation filed.'
  },
  {
    id: 'case3',
    caseNumber: 'CASE #03',
    title: 'The Quiet Suite',
    category: 'Suspicious Overdose',
    difficulty: 'Advanced',
    sampleId: 'TOX-2603-C',
    sampleType: 'Whole Blood Extract (ER Admission)',
    backstory:
      'A hotel guest was admitted to the ER in a deep stupor beside an unmarked pill bottle. Determine the substance, its blood concentration, and whether it reached a lethal dose.',
    stockConc: 20,
    wavelength: 254,
    trueSlope: 0.110,
    trueIntercept: 0.014,
    unknownConc: 1.60,
    recommendedDilution: 2,
    properties: [
      { label: 'Molecular Weight', value: '284.74 g/mol' },
      { label: 'Vaporization Behavior', value: 'Vaporizes cleanly at 280 °C GC inlet' },
      { label: 'Volatility & Thermal Stability', value: 'Moderately volatile at high injector temps; thermally stable in Gas Chromatography without breakdown.' }
    ],
    correctMethod: 'GC',
    methodRationale: {
      GC: 'Correct! This benzodiazepine is thermally stable and vaporizes cleanly in a 280 °C GC inlet for sharp capillary separation.',
      LC: 'Suboptimal Method! This thermally stable, GC-amenable analyte was poorly resolved on our fast screening gradient — switch to Gas Chromatography (-$200).'
    },
    unknownRT: 11.20,
    standards: [
      { id: 'methanol', name: 'Methanol', rt: 2.30, color: '#a78bfa' },
      { id: 'caffeine', name: 'Caffeine', rt: 7.10, color: '#f59e0b' },
      { id: 'cocaine', name: 'Cocaine', rt: 9.35, color: '#fb7185' },
      { id: 'diazepam', name: 'Diazepam', rt: 11.20, color: '#10b981' }
    ],
    correctStandardId: 'diazepam',
    molIon: 284,
    basePeak: 256,
    massSpectrum: [
      { mz: 77, abundance: 24, label: 'C₆H₅⁺' },
      { mz: 165, abundance: 21, label: 'Fragment' },
      { mz: 221, abundance: 44, label: 'C₁₅H₁₁N⁺' },
      { mz: 256, abundance: 100, label: '[M - CO]⁺ (Base Peak)' },
      { mz: 283, abundance: 82, label: '[M - H]⁺' },
      { mz: 284, abundance: 72, label: 'M⁺ (Molecular Ion)' }
    ],
    mzMax: 310,
    lethalThreshold: 5.0,
    isLethal: false,
    verdictExplanation:
      'Blood Diazepam was ~1.60 µg/mL—consistent with high therapeutic/sedative dosing, well below the 5.0 µg/mL lethal threshold. Patient stabilized with supportive care.'
  }
];
