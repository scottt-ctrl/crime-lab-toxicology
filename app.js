// Forensic Toxicology Simulator — Main Application Logic

(function () {
  const MAX_BUDGET = 1500;
  const MAX_TIME_MIN = 120;
  const STORAGE_KEY = 'crimelab_tox_progress_v1';

  const state = {
    currentCase: null,
    stage: 'briefing',
    unlockedStage: 'briefing',
    budget: MAX_BUDGET,
    manualOpen: false,
    studentName: '',
    studentSection: '',
    solvedCases: {}, // caseId -> { grade, budgetLeft, conc, r2, ratio, method, completedAt }
    bench1: null,
    bench2: null,
    bench3: { selectedMz: null }
  };

  // DOM Shortcuts
  const $ = id => document.getElementById(id);

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, ch => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch]));
  }

  function loadSavedProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        state.studentName = typeof parsed.studentName === 'string' ? parsed.studentName : '';
        state.studentSection = typeof parsed.studentSection === 'string' ? parsed.studentSection : '';
        state.solvedCases = parsed.solvedCases && typeof parsed.solvedCases === 'object' ? parsed.solvedCases : {};
      }
    } catch {
      // Ignore storage errors in restricted environments
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          studentName: state.studentName,
          studentSection: state.studentSection,
          solvedCases: state.solvedCases
        })
      );
    } catch {
      // Ignore storage errors
    }
  }

  function clearSavedProgress() {
    state.solvedCases = {};
    state.studentName = '';
    state.studentSection = '';
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
    renderCaseBriefing();
    showToast('Saved progress cleared for a fresh lab session.', 'info');
  }

  function init() {
    loadSavedProgress();
    renderManualToxinTable();
    renderCaseBriefing();
    bindGlobalEvents();
    updateBudgetUI();
    updateStepperUI();
  }

  function formatNumber(n, decimals = 2) {
    if (Math.abs(n) >= 1000) return n.toLocaleString('en-US', { maximumFractionDigits: 1 });
    if (Math.abs(n) >= 10) return n.toFixed(1);
    if (Math.abs(n) >= 0.1) return n.toFixed(decimals);
    return n.toPrecision(3);
  }

  function formatSlope(m) {
    if (Math.abs(m) >= 0.01) return m.toFixed(4);
    return Number(m.toPrecision(4)).toString();
  }

  function showToast(msg, type = 'info') {
    const banner = $('toastBanner');
    banner.textContent = msg;
    banner.className = `toast-banner ${type}`;
    banner.classList.remove('hidden');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      banner.classList.add('hidden');
    }, 5500);
  }

  function deductBudget(amount, reason) {
    state.budget = Math.max(0, state.budget - amount);
    updateBudgetUI();
    if (state.budget <= 0) {
      showLossOutcome(reason || 'Lab budget & time allocation exhausted.');
      return true;
    }
    return false;
  }

  function updateBudgetUI() {
    const pct = Math.max(0, Math.min(100, (state.budget / MAX_BUDGET) * 100));
    const mins = Math.round((state.budget / MAX_BUDGET) * MAX_TIME_MIN);
    const valEl = $('budgetValue');
    const barEl = $('budgetBarFill');
    valEl.textContent = `$${state.budget.toLocaleString()} · ${mins}m`;
    barEl.style.width = `${pct}%`;

    valEl.classList.remove('warn', 'crit');
    if (pct <= 30) {
      valEl.classList.add('crit');
      barEl.style.background = 'linear-gradient(90deg, #f43f5e, #fb7185)';
    } else if (pct <= 60) {
      valEl.classList.add('warn');
      barEl.style.background = 'linear-gradient(90deg, #f59e0b, #fbbf24)';
    } else {
      barEl.style.background = 'linear-gradient(90deg, #10b981, #22d3ee)';
    }
  }

  function setStage(stage) {
    state.stage = stage;
    document.querySelectorAll('.stage-panel').forEach(p => p.classList.remove('active'));
    const target = $(`panel-${stage}`);
    if (target) target.classList.add('active');
    updateStepperUI();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function updateStepperUI() {
    const order = ['briefing', 'bench1', 'bench2', 'bench3'];
    const unlockedIdx = order.indexOf(state.unlockedStage);
    order.forEach((stg, idx) => {
      const btn = $(`step-${stg}`);
      if (!btn) return;
      btn.classList.remove('active', 'completed');
      btn.disabled = idx > unlockedIdx || (stg !== 'briefing' && !state.currentCase);
      if (state.stage === stg) btn.classList.add('active');
      else if (idx < unlockedIdx && state.currentCase) btn.classList.add('completed');
    });
  }

  function renderManualToxinTable() {
    const tbody = $('manualToxinTable').querySelector('tbody');
    tbody.innerHTML = window.TOX_REFERENCE_DB.map(
      t => `
      <tr>
        <td><strong>${t.name}</strong><br/><span class="mono" style="font-size:0.68rem;color:#64748b">${t.preferredMethod} · ${t.formula}</span></td>
        <td class="mono">${t.mw.toFixed(1)}</td>
        <td class="mono">${t.lethalThreshold} ${t.unit}</td>
      </tr>
    `
    ).join('');
  }

  // ==================== STAGE 0: CASE BRIEFING ====================
  function renderCaseBriefing() {
    const grid = $('casesGrid');
    const solvedIds = Object.keys(state.solvedCases);
    $('solvedCount').textContent = solvedIds.length;

    grid.innerHTML = window.FORENSIC_CASES.map(c => {
      const solved = state.solvedCases[c.id];
      return `
        <article class="case-card ${solved ? 'solved' : ''}">
          <div>
            <div class="case-card-top">
              <span class="case-category">${c.caseNumber} · ${c.category}</span>
              <span class="case-difficulty">${c.difficulty}</span>
            </div>
            <h3>${c.title}</h3>
            <p class="case-backstory">${c.backstory}</p>
            <div class="case-meta-list">
              <div class="case-meta-row"><span>Sample ID</span><strong class="mono">${c.sampleId}</strong></div>
              <div class="case-meta-row"><span>Matrix</span><strong>${c.sampleType}</strong></div>
              <div class="case-meta-row"><span>Stock Standard</span><strong class="mono">${c.stockConc.toLocaleString()} µg/mL</strong></div>
            </div>
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
            ${
              solved
                ? `<span class="solved-pill">✓ Closed (Grade ${solved.grade})</span>`
                : `<span class="mono" style="font-size:0.75rem;color:#64748b">Status: Unanalyzed</span>`
            }
            <button class="btn btn-primary" data-start-case="${c.id}">
              ${solved ? 'Replay Case' : 'Accept Case & Enter Lab →'}
            </button>
          </div>
        </article>
      `;
    }).join('');

    grid.querySelectorAll('[data-start-case]').forEach(btn => {
      btn.addEventListener('click', () => startCase(btn.dataset.startCase));
    });
  }

  function startCase(caseId) {
    const c = window.FORENSIC_CASES.find(item => item.id === caseId);
    if (!c) return;

    state.currentCase = c;
    state.budget = MAX_BUDGET;
    state.unlockedStage = 'bench1';
    updateBudgetUI();

    initBench1State(c.recommendedDilution || 2);
    initBench2State();
    initBench3State();

    $('toastBanner').classList.add('hidden');
    setStage('bench1');
    showToast(`Case Accepted: ${c.title} (${c.sampleId}). Begin with Bench 1 serial dilution.`, 'info');
  }

  // ==================== STAGE 1: BENCH 1 (DILUTION & SPEC) ====================
  function initBench1State(ratio = 2) {
    const c = state.currentCase;
    state.bench1 = {
      ratio,
      pipette: {
        volume: ratio === 2 ? 500 : 100,
        tipClean: true,
        tipLastVessel: null,
        carryOverContaminated: false,
        cargo: null // { volume, conc, sourceId }
      },
      tubes: Array.from({ length: 5 }, (_, idx) => ({
        index: idx + 1,
        volume: 0,
        soluteMass: 0, // µg/mL * µL
        actualConc: 0,
        mixed: true,
        hadPrematureTransfer: false,
        contaminated: false
      })),
      scanned: false,
      regression: null,
      points: [],
      unknownAbs: null,
      curveValid: false
    };

    $('bench1CaseTag').textContent = `${c.caseNumber} // BENCH 1 — ${c.title.toUpperCase()}`;
    $('stockConcLabel').textContent = `${c.stockConc.toLocaleString()} µg/mL`;
    $('wavelengthBadge').textContent = `λ = ${c.wavelength} nm`;
    $('ratio1to2Btn').classList.toggle('active', ratio === 2);
    $('ratio1to10Btn').classList.toggle('active', ratio === 10);

    setPipetteVolume(ratio === 2 ? 500 : 100);
    resetBench1SpecUI();
    renderBench1Guide();
    renderPipetteUI();
    renderTubesRack();
  }

  function resetBench1SpecUI() {
    $('curveEquation').textContent = '—';
    $('curveR2').textContent = '—';
    $('curveR2').className = 'readout-val mono';
    $('unknownAbsDisplay').textContent = '—';
    $('scanUnknownBtn').disabled = true;
    $('proceedBench2Btn').disabled = true;
    $('curveDiagnostics').classList.add('hidden');
    $('standardCurveChart').innerHTML =
      '<div class="chart-placeholder">Prepare Tubes 1–5 and click <strong>Scan Blank &amp; Tubes 1–5</strong> to plot your standard curve.</div>';
  }

  function renderBench1Guide() {
    const r = state.bench1.ratio;
    const guide = $('protocolGuide');
    if (r === 2) {
      guide.innerHTML =
        '<strong>1:2 Protocol:</strong> Add <strong>500 µL</strong> Diluent Buffer to Tubes 1–5. Change tip, transfer <strong>500 µL</strong> Stock → Tube 1, click <strong>Mix</strong>. Change tip, transfer <strong>500 µL</strong> Tube 1 → Tube 2, <strong>Mix</strong>, and continue through Tube 5.';
    } else {
      guide.innerHTML =
        '<strong>1:10 Protocol:</strong> Add <strong>900 µL</strong> Diluent Buffer to Tubes 1–5. Change tip, transfer <strong>100 µL</strong> Stock → Tube 1, click <strong>Mix</strong>. Change tip, transfer <strong>100 µL</strong> Tube 1 → Tube 2, <strong>Mix</strong>, and continue through Tube 5.';
    }
  }

  function setPipetteVolume(vol) {
    const clamped = Math.max(10, Math.min(1000, Number(vol) || 100));
    state.bench1.pipette.volume = clamped;
    $('pipetteVolDisplay').textContent = `${clamped} µL`;
    $('customVolInput').value = clamped;
    document.querySelectorAll('.vol-btn').forEach(btn => {
      btn.classList.toggle('active', Number(btn.dataset.vol) === clamped);
    });
  }

  function changePipetteTip() {
    const p = state.bench1.pipette;
    p.tipClean = true;
    p.tipLastVessel = null;
    p.carryOverContaminated = false;
    p.cargo = null;
    renderPipetteUI();
    renderTubesRack();
  }

  function renderPipetteUI() {
    const p = state.bench1.pipette;
    const tipEl = $('pipetteTipVisual');
    const tipText = $('pipetteTipDisplay');
    const cargoText = $('pipetteCargoDisplay');

    tipEl.classList.remove('contaminated', 'loaded');
    if (p.cargo) {
      tipEl.classList.add('loaded');
      cargoText.textContent = `${p.cargo.volume} µL (${p.cargo.label})`;
      cargoText.style.color = '#22d3ee';
    } else {
      cargoText.textContent = 'Empty';
      cargoText.style.color = '#94a3b8';
    }

    if (p.tipClean) {
      tipText.textContent = 'Fresh Sterile Tip';
      tipText.style.color = '#10b981';
    } else if (p.carryOverContaminated) {
      tipEl.classList.add('contaminated');
      tipText.textContent = `Cross-Contaminated!`;
      tipText.style.color = '#f59e0b';
    } else {
      tipText.textContent = `Used (${p.tipLastVessel})`;
      tipText.style.color = '#cbd5e1';
    }

    $('bufferSourceBtn').classList.toggle('selected-source', p.cargo?.sourceId === 'buffer');
    $('stockSourceBtn').classList.toggle('selected-source', p.cargo?.sourceId === 'stock');
  }

  function handleSourceClick(sourceId) {
    const b1 = state.bench1;
    const p = b1.pipette;
    const c = state.currentCase;

    if (p.cargo) {
      showToast('Pipette already holds liquid! Dispense it into a test tube or click Change Tip.', 'warning');
      return;
    }

    // Check tip cleanliness when dipping into stock or buffer
    if (!p.tipClean && p.tipLastVessel !== sourceId) {
      p.carryOverContaminated = true;
      showToast('Warning: Reused a dirty tip in a reagent bottle! Cross-contamination risk.', 'warning');
    }

    p.tipClean = false;
    p.tipLastVessel = sourceId;
    p.cargo = {
      volume: p.volume,
      conc: sourceId === 'stock' ? c.stockConc : 0,
      sourceId,
      label: sourceId === 'stock' ? 'Stock' : 'Buffer',
      contaminated: p.carryOverContaminated
    };

    renderPipetteUI();
    renderTubesRack();
  }

  function handleFillBufferAll() {
    const b1 = state.bench1;
    const vol = b1.pipette.volume;
    b1.tubes.forEach(t => {
      t.volume += vol;
      t.actualConc = t.volume > 0 ? t.soluteMass / t.volume : 0;
      if (t.soluteMass > 0) t.mixed = false;
    });
    b1.scanned = false;
    resetBench1SpecUI();
    renderTubesRack();
    showToast(`Dispensed ${vol} µL Diluent Buffer into Tubes 1–5 using clean repeater tips.`, 'info');
  }

  function handleTubeClick(tubeIndex) {
    const b1 = state.bench1;
    const p = b1.pipette;
    const tube = b1.tubes[tubeIndex - 1];

    // If pipette holds liquid -> DISPENSE into this tube
    if (p.cargo) {
      if (p.cargo.sourceId === `tube-${tubeIndex}`) {
        // Put back in same tube
        tube.volume += p.cargo.volume;
        tube.soluteMass += p.cargo.volume * p.cargo.conc;
        tube.actualConc = tube.volume > 0 ? tube.soluteMass / tube.volume : 0;
        p.cargo = null;
        renderPipetteUI();
        renderTubesRack();
        return;
      }

      const incomingVol = p.cargo.volume;
      let incomingConc = p.cargo.conc;
      if (p.cargo.contaminated) {
        // Cross-contamination adds skew
        incomingConc = incomingConc * 1.25 + state.currentCase.stockConc * 0.04;
        tube.contaminated = true;
      }

      const hadLiquidBefore = tube.volume > 0;
      tube.volume += incomingVol;
      tube.soluteMass += incomingVol * incomingConc;
      tube.actualConc = tube.volume > 0 ? tube.soluteMass / tube.volume : 0;
      if (hadLiquidBefore && tube.soluteMass > 0) {
        tube.mixed = false;
      }

      p.cargo = null;
      b1.scanned = false;
      resetBench1SpecUI();
      renderPipetteUI();
      renderTubesRack();
      return;
    }

    // Otherwise -> ASPIRATE from this tube
    if (tube.volume < p.volume) {
      showToast(`Tube ${tubeIndex} only has ${tube.volume} µL — cannot aspirate ${p.volume} µL!`, 'warning');
      return;
    }

    const tubeId = `tube-${tubeIndex}`;
    if (!p.tipClean && p.tipLastVessel !== tubeId) {
      p.carryOverContaminated = true;
      showToast(`Tip Warning: Aspirated Tube ${tubeIndex} without changing tip! Expect carry-over error.`, 'warning');
    }

    let drawnConc = tube.actualConc;
    if (!tube.mixed) {
      // Unmixed tube yields severely skewed sample concentration
      drawnConc = tube.actualConc * 0.42;
      tube.hadPrematureTransfer = true;
      showToast(`Tube ${tubeIndex} was NOT mixed before transfer! Concentration inhomogeneity will skew your curve.`, 'warning');
    }

    tube.volume -= p.volume;
    tube.soluteMass = Math.max(0, tube.soluteMass - p.volume * drawnConc);
    tube.actualConc = tube.volume > 0 ? tube.soluteMass / tube.volume : 0;

    p.tipClean = false;
    p.tipLastVessel = tubeId;
    p.cargo = {
      volume: p.volume,
      conc: drawnConc,
      sourceId: tubeId,
      label: `Tube ${tubeIndex}`,
      contaminated: p.carryOverContaminated
    };

    renderPipetteUI();
    renderTubesRack();
  }

  function handleMixTube(tubeIndex) {
    const tube = state.bench1.tubes[tubeIndex - 1];
    if (tube.volume === 0) return;
    tube.mixed = true;
    renderTubesRack();
  }

  function renderTubesRack() {
    const b1 = state.bench1;
    const rack = $('tubesRack');
    const stock = state.currentCase.stockConc;

    rack.innerHTML = b1.tubes
      .map(t => {
        const expectedConc = stock / Math.pow(b1.ratio, t.index);
        const fillPct = Math.min(92, (t.volume / 1200) * 100);
        const alpha = t.soluteMass > 0 ? Math.max(0.18, Math.min(0.85, 0.2 + 0.65 / t.index)) : 0.25;
        const fillColor = t.soluteMass > 0 ? `rgba(34, 211, 238, ${alpha})` : 'rgba(148, 163, 184, 0.35)';
        const isSource = b1.pipette.cargo?.sourceId === `tube-${t.index}`;
        const mixClass = !t.mixed ? 'needed' : t.soluteMass > 0 ? 'mixed' : '';
        const mixText = !t.mixed ? 'Mix Now!' : t.soluteMass > 0 ? '✓ Mixed' : 'Mix';

        return `
          <div class="tube-slot">
            <button type="button" class="tube-click-area ${isSource ? 'source-active' : ''}" data-tube="${t.index}">
              <span class="tube-label">T${t.index} (1:${Math.pow(b1.ratio, t.index)})</span>
              <div class="test-tube-glass">
                <div class="liquid-fill" style="height: ${fillPct}%; background: ${fillColor};"></div>
              </div>
              <span class="tube-vol">${t.volume} µL</span>
              <span class="tube-conc-tag">${formatNumber(expectedConc)} µg/mL</span>
            </button>
            <button type="button" class="mix-btn ${mixClass}" data-mix="${t.index}" ${t.volume === 0 ? 'disabled' : ''}>${mixText}</button>
          </div>
        `;
      })
      .join('');

    rack.querySelectorAll('[data-tube]').forEach(btn => {
      btn.addEventListener('click', () => handleTubeClick(Number(btn.dataset.tube)));
    });
    rack.querySelectorAll('[data-mix]').forEach(btn => {
      btn.addEventListener('click', () => handleMixTube(Number(btn.dataset.mix)));
    });
  }

  function computeRegression(points) {
    const n = points.length;
    let sumX = 0,
      sumY = 0,
      sumXY = 0,
      sumXX = 0;
    for (const p of points) {
      sumX += p.x;
      sumY += p.y;
      sumXY += p.x * p.y;
      sumXX += p.x * p.x;
    }
    const denom = n * sumXX - sumX * sumX;
    const m = denom === 0 ? 0 : (n * sumXY - sumX * sumY) / denom;
    const b = (sumY - m * sumX) / n;
    const meanY = sumY / n;
    let ssTot = 0,
      ssRes = 0;
    for (const p of points) {
      ssTot += Math.pow(p.y - meanY, 2);
      ssRes += Math.pow(p.y - (m * p.x + b), 2);
    }
    const r2 = ssTot === 0 ? 0 : Math.max(0, 1 - ssRes / ssTot);
    return { m, b, r2 };
  }

  function scanStandards() {
    const b1 = state.bench1;
    const c = state.currentCase;

    const emptyTube = b1.tubes.find(t => t.volume <= 0);
    if (emptyTube) {
      showToast(`Tube ${emptyTube.index} is empty! Complete your 5-tube serial dilution before scanning.`, 'warning');
      return;
    }

    const unmixedTube = b1.tubes.find(t => !t.mixed);
    if (unmixedTube) {
      showToast(`Notice: Tube ${unmixedTube.index} was not mixed! Reading unhomogenized cuvette...`, 'warning');
    }

    const points = b1.tubes.map((t, idx) => {
      const nominalConc = c.stockConc / Math.pow(b1.ratio, t.index);
      // Instrument reads actual concentration in the tube (+ realistic 0.5% jitter)
      let effectiveConc = t.actualConc;
      if (!t.mixed) {
        effectiveConc *= idx % 2 === 0 ? 0.58 : 1.38;
      }
      const noise = (Math.sin(t.index * 17.3 + t.volume) * 0.004) * (c.trueSlope * nominalConc + c.trueIntercept);
      const abs = Math.max(0.002, c.trueSlope * effectiveConc + c.trueIntercept + noise);
      return {
        x: nominalConc,
        y: abs,
        label: `Tube ${t.index}`
      };
    });

    const reg = computeRegression(points);
    b1.points = points;
    b1.regression = reg;
    b1.scanned = true;
    b1.curveValid = reg.r2 >= 0.98 && reg.m > 0;

    $('curveEquation').textContent = `y = ${formatSlope(reg.m)}x + ${reg.b.toFixed(4)}`;
    const r2El = $('curveR2');
    r2El.textContent = reg.r2.toFixed(4);
    r2El.className = `readout-val mono ${b1.curveValid ? 'pass' : 'fail'}`;

    const diagEl = $('curveDiagnostics');
    diagEl.classList.remove('hidden', 'pass', 'fail');

    if (b1.curveValid) {
      diagEl.classList.add('pass');
      diagEl.innerHTML = `<strong>Calibration Passed (R² = ${reg.r2.toFixed(4)} ≥ 0.98):</strong> Linearity verified! Now click <strong>Read Unknown Sample</strong> to measure the evidence absorbance.`;
      $('scanUnknownBtn').disabled = false;
    } else {
      diagEl.classList.add('fail');
      const reasons = [];
      if (b1.tubes.some(t => !t.mixed || t.hadPrematureTransfer)) reasons.push('unmixed tube(s)');
      if (b1.tubes.some(t => t.contaminated)) reasons.push('pipette tip cross-contamination');
      if (reasons.length === 0) reasons.push('dilution volume mismatch (check C₁V₁ = C₂V₂ volumes)');
      diagEl.innerHTML = `<strong>Calibration Failed (R² = ${reg.r2.toFixed(4)} &lt; 0.98):</strong> Detected ${reasons.join(' &amp; ')}. Click <strong>Reset Tubes (-$75)</strong> and repeat carefully.`;
      $('scanUnknownBtn').disabled = true;
      $('proceedBench2Btn').disabled = true;
      deductBudget(100, 'Failed standard curve calibration consumed extra reagents and instrument time.');
    }

    LabCharts.renderStandardCurveSVG($('standardCurveChart'), {
      points,
      regression: reg,
      unknownAbs: b1.unknownAbs
    });
  }

  function scanUnknownSample() {
    const b1 = state.bench1;
    const c = state.currentCase;
    if (!b1.curveValid) return;

    const abs = c.trueSlope * c.unknownConc + c.trueIntercept;
    b1.unknownAbs = abs;
    $('unknownAbsDisplay').textContent = `${abs.toFixed(4)} AU`;
    $('proceedBench2Btn').disabled = false;

    LabCharts.renderStandardCurveSVG($('standardCurveChart'), {
      points: b1.points,
      regression: b1.regression,
      unknownAbs: abs
    });

    showToast(`Unknown sample measured: ${abs.toFixed(4)} AU. Record your curve equation & proceed to Bench 2!`, 'success');
  }

  // ==================== STAGE 2: BENCH 2 (CHROMATOGRAPHY) ====================
  function initBench2State() {
    const c = state.currentCase;
    state.bench2 = {
      selectedMethod: null,
      methodCorrect: false,
      activeStandardIds: []
    };

    $('bench2CaseTag').textContent = `${c.caseNumber} // BENCH 2 — ${c.title.toUpperCase()}`;
    $('bench2SampleId').textContent = c.sampleId;
    $('chromStatusBadge').textContent = 'Awaiting Instrument';
    $('standardsOverlayPanel').classList.add('hidden');
    $('methodFeedback').classList.add('hidden');

    ['selectGCBtn', 'selectLCBtn'].forEach(id => {
      $(id).classList.remove('selected-correct', 'selected-wrong');
    });

    $('chemPropertiesGrid').innerHTML = c.properties
      .map(p => `<div class="prop-row"><span>${p.label}</span><strong>${p.value}</strong></div>`)
      .join('');

    $('chromatogramChart').innerHTML =
      '<div class="chart-placeholder">Select the correct chromatography instrument on the left to inject the sample and generate the chromatogram.</div>';
  }

  function handleMethodSelect(method) {
    const c = state.currentCase;
    const b2 = state.bench2;
    const gcBtn = $('selectGCBtn');
    const lcBtn = $('selectLCBtn');
    const fb = $('methodFeedback');

    gcBtn.classList.remove('selected-correct', 'selected-wrong');
    lcBtn.classList.remove('selected-correct', 'selected-wrong');
    fb.classList.remove('hidden', 'error', 'success');

    b2.selectedMethod = method;
    const targetBtn = method === 'GC' ? gcBtn : lcBtn;

    if (method === c.correctMethod) {
      b2.methodCorrect = true;
      targetBtn.classList.add('selected-correct');
      fb.classList.add('success');
      fb.textContent = c.methodRationale[method];

      $('chromStatusBadge').textContent = `${method} Run Complete`;
      $('unknownTrPill').innerHTML = `Unknown t<sub>R</sub>: ${c.unknownRT.toFixed(2)} min`;
      $('standardsOverlayPanel').classList.remove('hidden');

      renderChromatogramControls();
      renderChromatogram();
    } else {
      b2.methodCorrect = false;
      targetBtn.classList.add('selected-wrong');
      fb.classList.add('error');
      fb.textContent = c.methodRationale[method];
      deductBudget(200, 'Repeated chromatography instrument failures exhausted lab budget.');
    }
  }

  function renderChromatogramControls() {
    const c = state.currentCase;
    const b2 = state.bench2;
    const btnsContainer = $('standardsButtons');
    const select = $('chromMatchSelect');

    btnsContainer.innerHTML = c.standards
      .map(
        s => `
        <button type="button" class="std-overlay-btn ${b2.activeStandardIds.includes(s.id) ? 'active' : ''}" data-std-id="${s.id}">
          <span class="std-swatch" style="background:${s.color}"></span>
          ${s.name} (${s.rt.toFixed(2)}m)
        </button>
      `
      )
      .join('');

    btnsContainer.querySelectorAll('[data-std-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.stdId;
        if (b2.activeStandardIds.includes(id)) {
          b2.activeStandardIds = b2.activeStandardIds.filter(x => x !== id);
        } else {
          b2.activeStandardIds.push(id);
        }
        renderChromatogramControls();
        renderChromatogram();
      });
    });

    select.innerHTML =
      '<option value="">-- Select matching standard --</option>' +
      c.standards.map(s => `<option value="${s.id}">${s.name} (tR = ${s.rt.toFixed(2)} min)</option>`).join('');
  }

  function renderChromatogram() {
    const c = state.currentCase;
    const b2 = state.bench2;
    LabCharts.renderChromatogramSVG($('chromatogramChart'), {
      method: b2.selectedMethod,
      unknownRT: c.unknownRT,
      standards: c.standards,
      activeStandardIds: b2.activeStandardIds
    });
  }

  function handleConfirmChromMatch() {
    const c = state.currentCase;
    const chosen = $('chromMatchSelect').value;
    if (!chosen) {
      showToast('Select the reference standard whose retention time matches the unknown peak.', 'warning');
      return;
    }

    if (chosen !== c.correctStandardId) {
      deductBudget(100, 'Misidentified chromatographic peak exhausted lab budget.');
      showToast('Retention time mismatch (-$100)! Overlay the reference standards and compare tR carefully.', 'error');
      return;
    }

    state.unlockedStage = 'bench3';
    prepareBench3View();
    setStage('bench3');
    showToast('Retention time confirmed! Eluent routed to Mass Spectrometer (Bench 3).', 'success');
  }

  // ==================== STAGE 3: BENCH 3 (MASS SPEC & VERDICT) ====================
  function initBench3State() {
    state.bench3 = { selectedMz: null };
    const select = $('inputToxin');
    const sorted = [...window.TOX_REFERENCE_DB].sort((a, b) => a.name.localeCompare(b.name));
    select.innerHTML =
      '<option value="">-- Select confirmed toxin --</option>' +
      sorted.map(t => `<option value="${t.id}">${t.name} (MW ${t.mw.toFixed(1)})</option>`).join('');
    $('finalReportForm').reset();
    $('reportFeedback').classList.add('hidden');
  }

  function prepareBench3View() {
    const c = state.currentCase;
    const b1 = state.bench1;
    const reg = b1.regression;
    const matchedStd = c.standards.find(s => s.id === c.correctStandardId);

    $('bench3CaseTag').textContent = `${c.caseNumber} // BENCH 3 — ${c.title.toUpperCase()}`;
    $('bench3SampleId').textContent = c.sampleId;
    $('reportCurveEq').textContent = `y = ${formatSlope(reg.m)}x + ${reg.b.toFixed(4)}`;
    $('reportUnknownAbs').textContent = `${b1.unknownAbs.toFixed(4)} AU`;
    $('reportChromMatch').textContent = `${matchedStd.name} (tR ${c.unknownRT.toFixed(2)}m on ${c.correctMethod})`;
    $('msHoverReadout').textContent = 'Hover or click any peak';
    $('reportFeedback').classList.add('hidden');

    renderMassSpec();
  }

  function renderMassSpec() {
    const c = state.currentCase;
    LabCharts.renderMassSpecSVG($('massSpecChart'), {
      peaks: c.massSpectrum,
      mzMax: c.mzMax,
      selectedMz: state.bench3.selectedMz,
      onSelectPeak: (peak, isClick) => {
        if (!peak) return;
        $('msHoverReadout').textContent = `m/z ${peak.mz} · ${peak.abundance}% Rel. Abundance · ${peak.label}`;
        if (isClick) {
          state.bench3.selectedMz = peak.mz;
          renderMassSpec();
        }
      }
    });
  }

  function handleFinalReportSubmit(e) {
    e.preventDefault();
    const c = state.currentCase;
    const reg = state.bench1.regression;
    const unknownAbs = state.bench1.unknownAbs;

    const molIonVal = Number($('inputMolIon').value);
    const basePeakVal = Number($('inputBasePeak').value);
    const toxinVal = $('inputToxin').value;
    const concVal = Number($('inputConc').value);
    const lethalRadio = document.querySelector('input[name="lethalVerdict"]:checked');
    const lethalVal = lethalRadio ? lethalRadio.value : '';

    const curveDerivedConc = reg.m > 0 ? (unknownAbs - reg.b) / reg.m : c.unknownConc;
    const tolCurve = Math.abs(concVal - curveDerivedConc) / Math.max(curveDerivedConc, 0.001) <= 0.1;
    const tolTrue = Math.abs(concVal - c.unknownConc) / Math.max(c.unknownConc, 0.001) <= 0.1;

    const errors = [];
    if (molIonVal !== c.molIon) errors.push(`Molecular Ion (M⁺) m/z is incorrect (hint: look for the intact molecule's MW peak).`);
    if (basePeakVal !== c.basePeak) errors.push(`Base Peak m/z is incorrect (hint: find the tallest peak at 100% relative abundance).`);
    if (toxinVal !== c.correctStandardId) errors.push(`Identified Toxin does not match your Bench 2 & Mass Spec evidence.`);
    if (!Number.isFinite(concVal) || (!tolCurve && !tolTrue)) {
      errors.push(`Calculated concentration is outside the ±10% window. Solve x = (y - b) / m using y = ${unknownAbs.toFixed(4)}.`);
    }
    if (lethalVal !== (c.isLethal ? 'yes' : 'no')) {
      errors.push(`Lethal dose determination is incorrect — check the Toxin Reference Database in the Lab Manual.`);
    }

    const fb = $('reportFeedback');
    fb.classList.remove('hidden', 'error');

    if (errors.length > 0) {
      fb.classList.add('error');
      fb.innerHTML = `<strong>Report Rejected (-$150):</strong><ul style="margin:6px 0 0;padding-left:18px;">${errors.map(err => `<li>${err}</li>`).join('')}</ul>`;
      deductBudget(150, 'Repeatedly submitting inaccurate forensic reports exhausted lab budget.');
      return;
    }

    // Win!
    const grade = state.budget >= 1400 ? 'S' : state.budget >= 1150 ? 'A' : state.budget >= 850 ? 'B' : 'C';
    state.solvedCases[c.id] = {
      grade,
      budgetLeft: state.budget,
      conc: concVal,
      r2: Number(reg.r2.toFixed(4)),
      ratio: state.bench1.ratio === 2 ? '1:2' : '1:10',
      method: c.correctMethod,
      completedAt: new Date().toISOString()
    };
    saveProgress();
    renderCaseBriefing();
    showWinOutcome({ grade, concVal, curveDerivedConc });
  }

  function showWinOutcome({ grade, concVal }) {
    const c = state.currentCase;
    const toxin = window.TOX_REFERENCE_DB.find(t => t.id === c.correctStandardId);
    const minsLeft = Math.round((state.budget / MAX_BUDGET) * MAX_TIME_MIN);
    const allSolved = Object.keys(state.solvedCases).length === window.FORENSIC_CASES.length;

    $('outcomeCard').className = 'outcome-card win';
    $('outcomeCard').innerHTML = `
      <span class="outcome-badge win">CASE CLOSED // FORENSIC REPORT CERTIFIED</span>
      <h2>${c.caseNumber}: ${c.title} — Solved!</h2>
      <p style="color:#94a3b8;margin-top:4px;">${allSolved ? '🏆 All 3 Crime Lab cases solved! Outstanding forensic toxicology mastery.' : 'Your analytical chain of custody, calibration curve, and mass spectrum verdict passed peer review.'}</p>

      <div class="outcome-stats">
        <div class="stat-tile"><span>LAB GRADE</span><strong>${grade}</strong></div>
        <div class="stat-tile"><span>BUDGET / TIME LEFT</span><strong>$${state.budget.toLocaleString()} · ${minsLeft}m</strong></div>
        <div class="stat-tile"><span>REPORTED LEVEL</span><strong>${concVal} µg/mL</strong></div>
      </div>

      <div class="outcome-summary-box">
        <div><strong>Confirmed Toxin:</strong> ${toxin.name} (${toxin.formula}, MW ${toxin.mw})</div>
        <div><strong>Chromatography &amp; MS:</strong> ${c.correctMethod} (t<sub>R</sub> ${c.unknownRT.toFixed(2)} min) · M⁺ = ${c.molIon}, Base Peak = ${c.basePeak}</div>
        <div><strong>Lethal Verdict:</strong> ${c.isLethal ? 'LETHAL DOSE EXCEEDED' : 'SUB-LETHAL CONCENTRATION'} (Threshold &gt; ${c.lethalThreshold} µg/mL)</div>
        <p style="margin:10px 0 0;color:#cbd5e1;">${c.verdictExplanation}</p>
      </div>

      <div class="outcome-actions">
        <button class="btn btn-success" id="outcomeExportBtn">🎓 Certificate &amp; Teacher Export</button>
        <button class="btn btn-primary" id="outcomeDocketBtn">Return to Case Docket (${Object.keys(state.solvedCases).length}/3 Solved)</button>
        <button class="btn btn-secondary" id="outcomeReplayBtn">Replay This Case</button>
      </div>
    `;

    $('outcomeExportBtn').addEventListener('click', openExportModal);
    $('outcomeDocketBtn').addEventListener('click', () => {
      state.currentCase = null;
      state.unlockedStage = 'briefing';
      setStage('briefing');
    });
    $('outcomeReplayBtn').addEventListener('click', () => startCase(c.id));

    setStage('outcome');
  }

  // ==================== CERTIFICATE & TEACHER EXPORT ====================
  function computeVerificationCode() {
    const solvedEntries = window.FORENSIC_CASES
      .filter(c => state.solvedCases[c.id])
      .map(c => {
        const s = state.solvedCases[c.id];
        return `${c.id}:${s.grade}:${s.budgetLeft}:${s.conc}`;
      })
      .join('|');
    const payload = `${state.studentName.trim().toUpperCase()}|${state.studentSection.trim().toUpperCase()}|${solvedEntries}`;
    let hash = 2166136261;
    for (let i = 0; i < payload.length; i++) {
      hash ^= payload.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return `TOX-${(hash >>> 0).toString(16).toUpperCase().padStart(8, '0')}`;
  }

  function getSolvedCaseRows() {
    return window.FORENSIC_CASES
      .filter(c => state.solvedCases[c.id])
      .map(c => {
        const s = state.solvedCases[c.id];
        const toxin = window.TOX_REFERENCE_DB.find(t => t.id === c.correctStandardId);
        return {
          caseObj: c,
          solved: s,
          toxinName: toxin ? toxin.name : c.correctStandardId
        };
      });
  }

  function openExportModal() {
    $('certStudentName').value = state.studentName;
    $('certStudentSection').value = state.studentSection;
    $('exportStatusMsg').classList.add('hidden');
    renderCertificatePreview();
    $('exportModal').classList.remove('hidden');
  }

  function closeExportModal() {
    $('exportModal').classList.add('hidden');
  }

  function setExportStatus(msg) {
    const el = $('exportStatusMsg');
    el.textContent = msg;
    el.classList.remove('hidden');
  }

  function renderCertificatePreview() {
    const rows = getSolvedCaseRows();
    const student = state.studentName.trim() || 'Forensic Science Student';
    const section = state.studentSection.trim();
    const code = computeVerificationCode();
    const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
    const count = rows.length;
    const allSolved = count === window.FORENSIC_CASES.length;

    const tableRowsHtml =
      rows.length > 0
        ? rows
            .map(
              ({ caseObj, solved, toxinName }) => `
            <tr>
              <td class="mono">${caseObj.caseNumber}</td>
              <td>${escapeHtml(caseObj.title)}</td>
              <td>${escapeHtml(toxinName)}</td>
              <td class="mono">${solved.r2 !== undefined ? solved.r2.toFixed(4) : '≥ 0.98'}</td>
              <td class="mono">${solved.conc} µg/mL</td>
              <td class="mono"><strong>${solved.grade}</strong> ($${solved.budgetLeft})</td>
            </tr>
          `
            )
            .join('')
        : `<tr><td colspan="6" style="text-align:center;color:#94a3b8;padding:14px;">No cases completed yet. Solve at least one case to populate certified toxicology metrics.</td></tr>`;

    $('certificatePreviewCard').innerHTML = `
      <div class="cert-top-bar">
        <span class="cert-org">CRIME LAB // FORENSIC TOXICOLOGY DIVISION</span>
        <span class="cert-verify-code">VERIFY: ${code}</span>
      </div>
      <h3 class="cert-title">${allSolved ? 'Certificate of Master Forensic Toxicology' : 'Forensic Toxicology Lab Completion Record'}</h3>
      <div class="cert-recipient">${escapeHtml(student)}</div>
      <div class="cert-section-line">
        ${section ? `Section: <strong>${escapeHtml(section)}</strong> · ` : ''}Cases Certified: <strong>${count} / ${window.FORENSIC_CASES.length}</strong> · Issued: <strong>${today}</strong>
      </div>
      <table class="cert-table">
        <thead>
          <tr>
            <th>Case</th>
            <th>Investigation</th>
            <th>Toxin ID</th>
            <th>Std Curve R²</th>
            <th>Conc.</th>
            <th>Grade / Budget</th>
          </tr>
        </thead>
        <tbody>${tableRowsHtml}</tbody>
      </table>
      <div class="cert-footer">
        <span>Skills Verified: Serial Dilution · Beer-Lambert Standard Curve · GC/LC Selection · Mass Spectrometry</span>
        <span class="mono">SIM-ID: TOX-2.6</span>
      </div>
    `;

    const hasRows = rows.length > 0;
    $('downloadCertPngBtn').disabled = !hasRows;
    $('printCertBtn').disabled = !hasRows;
    $('exportCsvBtn').disabled = !hasRows;
    $('copyLmsSummaryBtn').disabled = !hasRows;
  }

  function downloadCertificatePNG() {
    const rows = getSolvedCaseRows();
    if (!rows.length) return;

    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 820;
    const ctx = canvas.getContext('2d');

    // Background
    const grad = ctx.createLinearGradient(0, 0, 1200, 820);
    grad.addColorStop(0, '#070d1a');
    grad.addColorStop(1, '#0f1c33');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1200, 820);

    // Borders
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 4;
    ctx.strokeRect(28, 28, 1144, 764);
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(42, 42, 1116, 736);

    const student = state.studentName.trim() || 'Forensic Science Student';
    const section = state.studentSection.trim();
    const code = computeVerificationCode();
    const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
    const allSolved = rows.length === window.FORENSIC_CASES.length;

    // Header
    ctx.fillStyle = '#22d3ee';
    ctx.font = 'bold 18px Consolas, monospace';
    ctx.fillText('CRIME LAB // FORENSIC TOXICOLOGY SIMULATOR', 76, 94);

    // Verification Badge
    ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
    ctx.fillRect(860, 68, 266, 36);
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(860, 68, 266, 36);
    ctx.fillStyle = '#10b981';
    ctx.font = 'bold 16px Consolas, monospace';
    ctx.fillText(`VERIFY: ${code}`, 884, 92);

    // Title
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 36px "Segoe UI", Arial, sans-serif';
    ctx.fillText(
      allSolved ? 'Certificate of Master Forensic Toxicology' : 'Forensic Toxicology Lab Completion Certificate',
      76,
      160
    );

    ctx.fillStyle = '#94a3b8';
    ctx.font = '20px "Segoe UI", Arial, sans-serif';
    ctx.fillText('This certifies that the student below successfully completed forensic analytical testing:', 76, 202);

    // Student Name
    ctx.fillStyle = '#22d3ee';
    ctx.font = 'bold 42px "Segoe UI", Arial, sans-serif';
    ctx.fillText(student, 76, 264);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '19px "Segoe UI", Arial, sans-serif';
    const metaLine = `${section ? `Class / Section: ${section}   |   ` : ''}Cases Certified: ${rows.length} / ${window.FORENSIC_CASES.length}   |   Date: ${today}`;
    ctx.fillText(metaLine, 76, 304);

    // Table Header
    const tableY = 355;
    ctx.fillStyle = 'rgba(30, 41, 59, 0.85)';
    ctx.fillRect(76, tableY, 1048, 44);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 15px Consolas, monospace';
    const cols = [92, 210, 495, 690, 815, 965];
    ['CASE', 'INVESTIGATION', 'IDENTIFIED TOXIN', 'R²', 'CONC.', 'GRADE / BUDGET'].forEach((h, i) => {
      ctx.fillText(h, cols[i], tableY + 28);
    });

    // Table Rows
    rows.forEach(({ caseObj, solved, toxinName }, idx) => {
      const y = tableY + 44 + idx * 62;
      ctx.fillStyle = idx % 2 === 0 ? 'rgba(15, 23, 42, 0.55)' : 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(76, y, 1048, 60);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.beginPath();
      ctx.moveTo(76, y + 60);
      ctx.lineTo(1124, y + 60);
      ctx.stroke();

      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 16px Consolas, monospace';
      ctx.fillText(caseObj.caseNumber, cols[0], y + 36);

      ctx.font = '17px "Segoe UI", Arial, sans-serif';
      ctx.fillText(caseObj.title, cols[1], y + 36);
      ctx.fillText(toxinName, cols[2], y + 36);

      ctx.font = '16px Consolas, monospace';
      ctx.fillStyle = '#10b981';
      ctx.fillText(solved.r2 !== undefined ? solved.r2.toFixed(4) : '>=0.98', cols[3], y + 36);
      ctx.fillStyle = '#22d3ee';
      ctx.fillText(`${solved.conc} µg/mL`, cols[4], y + 36);
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(`${solved.grade} ($${solved.budgetLeft})`, cols[5], y + 36);
    });

    // Footer
    ctx.fillStyle = '#94a3b8';
    ctx.font = '16px "Segoe UI", Arial, sans-serif';
    ctx.fillText(
      'Verified Competencies: Serial Dilution (C1V1=C2V2), Beer-Lambert Standard Curve, GC/LC Selection, Mass Spectrometry',
      76,
      718
    );
    ctx.fillStyle = '#64748b';
    ctx.font = '14px Consolas, monospace';
    ctx.fillText(`Crime Lab Toxicology Simulator · Verification Seal ${code}`, 76, 750);

    const link = document.createElement('a');
    const safeName = student.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'student';
    link.download = `crime-lab-certificate-${safeName}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    setExportStatus(`Downloaded PNG certificate: ${link.download}`);
  }

  function exportTeacherCSV() {
    const rows = getSolvedCaseRows();
    if (!rows.length) return;
    const student = state.studentName.trim() || 'Forensic Science Student';
    const section = state.studentSection.trim();
    const code = computeVerificationCode();
    const csvEscape = v => `"${String(v ?? '').replace(/"/g, '""')}"`;

    const headers = [
      'Student Name',
      'Class/Section',
      'Case Number',
      'Case Title',
      'Sample ID',
      'Dilution Protocol',
      'Standard Curve R2',
      'Chromatography Method',
      'Identified Toxin',
      'Reported Conc (ug/mL)',
      'Lethal Verdict',
      'Grade',
      'Budget Remaining ($)',
      'Completed At',
      'Verification Code'
    ];

    const lines = [headers.map(csvEscape).join(',')];
    rows.forEach(({ caseObj, solved, toxinName }) => {
      lines.push(
        [
          student,
          section,
          caseObj.caseNumber,
          caseObj.title,
          caseObj.sampleId,
          solved.ratio || '1:2',
          solved.r2 !== undefined ? solved.r2.toFixed(4) : '',
          solved.method || caseObj.correctMethod,
          toxinName,
          solved.conc,
          caseObj.isLethal ? 'Lethal' : 'Sub-Lethal',
          solved.grade,
          solved.budgetLeft,
          solved.completedAt || '',
          code
        ]
          .map(csvEscape)
          .join(',')
      );
    });

    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeName = student.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'student';
    link.href = url;
    link.download = `crime-lab-report-${safeName}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setExportStatus(`Exported teacher CSV report: ${link.download}`);
  }

  async function copyLmsSummary() {
    const rows = getSolvedCaseRows();
    if (!rows.length) return;
    const student = state.studentName.trim() || 'Forensic Science Student';
    const section = state.studentSection.trim();
    const code = computeVerificationCode();

    const summaryLines = [
      `CRIME LAB: FORENSIC TOXICOLOGY SIMULATOR — SUBMISSION REPORT`,
      `Student: ${student}${section ? ` (${section})` : ''}`,
      `Cases Solved: ${rows.length} / ${window.FORENSIC_CASES.length} | Verification Code: ${code}`,
      `---`,
      ...rows.map(
        ({ caseObj, solved, toxinName }) =>
          `${caseObj.caseNumber} (${caseObj.title}): ${toxinName} | Conc: ${solved.conc} ug/mL | R2: ${solved.r2 ?? '>=0.98'} | ${solved.method || caseObj.correctMethod} | Grade ${solved.grade} ($${solved.budgetLeft} left)`
      )
    ];
    const text = summaryLines.join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setExportStatus('Copied formatted LMS submission summary to clipboard!');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setExportStatus('Copied formatted LMS submission summary to clipboard!');
    }
  }

  function showLossOutcome(reason) {
    const c = state.currentCase;
    $('outcomeCard').className = 'outcome-card loss';
    $('outcomeCard').innerHTML = `
      <span class="outcome-badge loss">BUDGET EXHAUSTED // CASE REASSIGNED</span>
      <h2>${c ? `${c.caseNumber}: ${c.title}` : 'Investigation Halted'}</h2>
      <p style="color:#fda4af;">${reason}</p>
      <div class="outcome-summary-box">
        Review the formulas and chromatography selection rules in the <strong>Lab Manual</strong> before retrying this evidence sample.
      </div>
      <div class="outcome-actions">
        ${c ? '<button class="btn btn-primary" id="retryCaseBtn">Retry Case ($1,500 Fresh Budget)</button>' : ''}
        <button class="btn btn-secondary" id="lossDocketBtn">Return to Case Docket</button>
      </div>
    `;
    if (c && $('retryCaseBtn')) {
      $('retryCaseBtn').addEventListener('click', () => startCase(c.id));
    }
    $('lossDocketBtn').addEventListener('click', () => {
      state.currentCase = null;
      state.unlockedStage = 'briefing';
      setStage('briefing');
    });
    setStage('outcome');
  }

  // ==================== EVENT BINDINGS ====================
  function bindGlobalEvents() {
    // Stage stepper
    ['briefing', 'bench1', 'bench2', 'bench3'].forEach(stg => {
      $(`step-${stg}`).addEventListener('click', () => {
        if (!$(`step-${stg}`).disabled) setStage(stg);
      });
    });

    // Lab Manual toggle
    const toggleManual = open => {
      state.manualOpen = open !== undefined ? open : !state.manualOpen;
      $('labManualSidebar').classList.toggle('collapsed', !state.manualOpen);
      $('toggleManualBtn').setAttribute('aria-expanded', String(state.manualOpen));
    };
    $('toggleManualBtn').addEventListener('click', () => toggleManual());
    $('closeManualBtn').addEventListener('click', () => toggleManual(false));

    // Bench 1 controls
    $('backToBriefingBtn').addEventListener('click', () => setStage('briefing'));
    $('ratio1to2Btn').addEventListener('click', () => initBench1State(2));
    $('ratio1to10Btn').addEventListener('click', () => initBench1State(10));
    $('resetDilutionBtn').addEventListener('click', () => {
      if (deductBudget(75, 'Repeated reagent resets exhausted your lab budget.')) return;
      initBench1State(state.bench1.ratio);
      showToast('Rack cleared (-$75 consumables). Ready for fresh serial dilution.', 'info');
    });

    document.querySelectorAll('.vol-btn').forEach(btn => {
      btn.addEventListener('click', () => setPipetteVolume(Number(btn.dataset.vol)));
    });
    $('customVolInput').addEventListener('change', e => setPipetteVolume(Number(e.target.value)));
    $('changeTipBtn').addEventListener('click', changePipetteTip);
    $('fillBufferAllBtn').addEventListener('click', handleFillBufferAll);
    $('bufferSourceBtn').addEventListener('click', () => handleSourceClick('buffer'));
    $('stockSourceBtn').addEventListener('click', () => handleSourceClick('stock'));

    $('scanStandardsBtn').addEventListener('click', scanStandards);
    $('scanUnknownBtn').addEventListener('click', scanUnknownSample);
    $('proceedBench2Btn').addEventListener('click', () => {
      state.unlockedStage = state.unlockedStage === 'bench3' ? 'bench3' : 'bench2';
      setStage('bench2');
      showToast('Standard curve locked in. Evaluate sample chemical properties for Chromatography.', 'info');
    });

    // Bench 2 controls
    $('backToBench1Btn').addEventListener('click', () => setStage('bench1'));
    $('selectGCBtn').addEventListener('click', () => handleMethodSelect('GC'));
    $('selectLCBtn').addEventListener('click', () => handleMethodSelect('LC'));
    $('proceedBench3Btn').addEventListener('click', handleConfirmChromMatch);

    // Bench 3 controls
    $('backToBench2Btn').addEventListener('click', () => setStage('bench2'));
    $('finalReportForm').addEventListener('submit', handleFinalReportSubmit);

    // Certificate & Teacher Export controls
    $('openExportModalBtn').addEventListener('click', openExportModal);
    $('closeExportModalBtn').addEventListener('click', closeExportModal);
    $('exportModal').addEventListener('click', e => {
      if (e.target === $('exportModal')) closeExportModal();
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !$('exportModal').classList.contains('hidden')) closeExportModal();
    });
    $('resetProgressBtn').addEventListener('click', clearSavedProgress);

    $('certStudentName').addEventListener('input', e => {
      state.studentName = e.target.value;
      saveProgress();
      renderCertificatePreview();
    });
    $('certStudentSection').addEventListener('input', e => {
      state.studentSection = e.target.value;
      saveProgress();
      renderCertificatePreview();
    });
    $('downloadCertPngBtn').addEventListener('click', downloadCertificatePNG);
    $('printCertBtn').addEventListener('click', () => window.print());
    $('exportCsvBtn').addEventListener('click', exportTeacherCSV);
    $('copyLmsSummaryBtn').addEventListener('click', copyLmsSummary);
  }

  init();
})();
