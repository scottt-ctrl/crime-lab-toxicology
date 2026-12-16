// Forensic Toxicology Simulator — Pure SVG Chart Renderers

window.LabCharts = {
  renderStandardCurveSVG(container, { points, regression, unknownAbs }) {
    const W = 540;
    const H = 310;
    const pad = { top: 24, right: 26, bottom: 48, left: 58 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const maxX = Math.max(...points.map(p => p.x), 1) * 1.1;
    const maxAbsPoints = Math.max(...points.map(p => p.y), unknownAbs || 0, 0.25);
    const maxY = Math.ceil(maxAbsPoints * 11.5) / 10;

    const sx = x => pad.left + (x / maxX) * plotW;
    const sy = y => pad.top + plotH - (y / maxY) * plotH;

    const pass = regression.r2 >= 0.98;
    const lineColor = pass ? '#10b981' : '#f43f5e';

    let gridSVG = '';
    for (let i = 0; i <= 5; i++) {
      const yVal = (maxY / 5) * i;
      const yPos = sy(yVal);
      gridSVG += `
        <line x1="${pad.left}" y1="${yPos}" x2="${W - pad.right}" y2="${yPos}" stroke="rgba(148,163,184,0.14)" stroke-dasharray="3 3" />
        <text x="${pad.left - 8}" y="${yPos + 4}" text-anchor="end" fill="#94a3b8" font-size="10" font-family="JetBrains Mono, Consolas, monospace">${yVal.toFixed(2)}</text>
      `;

      const xVal = (maxX / 5) * i;
      const xPos = sx(xVal);
      gridSVG += `
        <line x1="${xPos}" y1="${pad.top}" x2="${xPos}" y2="${H - pad.bottom}" stroke="rgba(148,163,184,0.12)" stroke-dasharray="3 3" />
        <text x="${xPos}" y="${H - pad.bottom + 16}" text-anchor="middle" fill="#94a3b8" font-size="10" font-family="JetBrains Mono, Consolas, monospace">${xVal >= 100 ? Math.round(xVal) : xVal.toFixed(1)}</text>
      `;
    }

    // Regression line
    const x1 = 0;
    const y1 = regression.m * x1 + regression.b;
    const x2 = maxX * 0.96;
    const y2 = regression.m * x2 + regression.b;

    let unknownSVG = '';
    if (unknownAbs !== null && unknownAbs !== undefined) {
      const uy = sy(unknownAbs);
      const uxVal = regression.m > 0 ? (unknownAbs - regression.b) / regression.m : 0;
      const ux = sx(Math.max(0, Math.min(maxX, uxVal)));
      unknownSVG = `
        <line x1="${pad.left}" y1="${uy}" x2="${ux}" y2="${uy}" stroke="#a78bfa" stroke-width="1.8" stroke-dasharray="5 4" />
        <line x1="${ux}" y1="${uy}" x2="${ux}" y2="${H - pad.bottom}" stroke="#a78bfa" stroke-width="1.8" stroke-dasharray="5 4" />
        <circle cx="${ux}" cy="${uy}" r="5.5" fill="#a78bfa" stroke="#070b14" stroke-width="2" />
        <text x="${Math.min(ux + 8, W - 120)}" y="${uy - 8}" fill="#ddd6fe" font-size="10" font-weight="700" font-family="JetBrains Mono, Consolas, monospace">Unknown (${unknownAbs.toFixed(3)} AU)</text>
      `;
    }

    const pointsSVG = points
      .map(p => {
        const cx = sx(p.x);
        const cy = sy(p.y);
        return `
          <g class="sc-point">
            <circle cx="${cx}" cy="${cy}" r="5" fill="#22d3ee" stroke="#070b14" stroke-width="2">
              <title>${p.label}: ${p.x} µg/mL → ${p.y.toFixed(3)} AU</title>
            </circle>
          </g>
        `;
      })
      .join('');

    container.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Beer-Lambert Standard Curve">
        ${gridSVG}
        <line x1="${pad.left}" y1="${pad.top}" x2="${pad.left}" y2="${H - pad.bottom}" stroke="#64748b" stroke-width="1.5" />
        <line x1="${pad.left}" y1="${H - pad.bottom}" x2="${W - pad.right}" y2="${H - pad.bottom}" stroke="#64748b" stroke-width="1.5" />

        <line x1="${sx(x1)}" y1="${sy(y1)}" x2="${sx(x2)}" y2="${sy(y2)}" stroke="${lineColor}" stroke-width="2.2" />
        ${unknownSVG}
        ${pointsSVG}

        <text x="${pad.left + plotW / 2}" y="${H - 10}" text-anchor="middle" fill="#cbd5e1" font-size="11" font-weight="600">Standard Concentration (µg/mL)</text>
        <text x="16" y="${pad.top + plotH / 2}" text-anchor="middle" fill="#cbd5e1" font-size="11" font-weight="600" transform="rotate(-90 16 ${pad.top + plotH / 2})">Absorbance (AU)</text>
      </svg>
    `;
  },

  renderChromatogramSVG(container, { method, unknownRT, standards, activeStandardIds }) {
    const W = 560;
    const H = 290;
    const pad = { top: 24, right: 24, bottom: 44, left: 52 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;
    const maxT = 13.5;

    const sx = t => pad.left + (t / maxT) * plotW;
    const sy = amp => pad.top + plotH - (amp / 105) * plotH;

    const buildGaussianPath = (centerRT, height = 92, sigma = 0.24, baseline = 2) => {
      const pts = [];
      for (let t = 0; t <= maxT; t += 0.08) {
        const g = height * Math.exp(-0.5 * Math.pow((t - centerRT) / sigma, 2));
        // tiny solvent front near 0.7 min
        const solvent = 12 * Math.exp(-0.5 * Math.pow((t - 0.7) / 0.14, 2));
        const val = Math.min(102, baseline + g + solvent);
        pts.push(`${sx(t).toFixed(1)},${sy(val).toFixed(1)}`);
      }
      return `M ${pts.join(' L ')}`;
    };

    let gridSVG = '';
    for (let t = 0; t <= 13; t += 2) {
      const x = sx(t);
      gridSVG += `
        <line x1="${x}" y1="${pad.top}" x2="${x}" y2="${H - pad.bottom}" stroke="rgba(148,163,184,0.12)" stroke-dasharray="3 3" />
        <text x="${x}" y="${H - pad.bottom + 16}" text-anchor="middle" fill="#94a3b8" font-size="10" font-family="JetBrains Mono, Consolas, monospace">${t}.0</text>
      `;
    }
    for (let a = 0; a <= 100; a += 25) {
      const y = sy(a);
      gridSVG += `
        <line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="rgba(148,163,184,0.12)" stroke-dasharray="3 3" />
        <text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" fill="#94a3b8" font-size="10" font-family="JetBrains Mono, Consolas, monospace">${a}</text>
      `;
    }

    const unknownPath = buildGaussianPath(unknownRT, 92, 0.24, 2);
    const unknownFill = `${unknownPath} L ${sx(maxT).toFixed(1)},${sy(0).toFixed(1)} L ${sx(0).toFixed(1)},${sy(0).toFixed(1)} Z`;

    const overlaysSVG = standards
      .filter(s => activeStandardIds.includes(s.id))
      .map(s => {
        const p = buildGaussianPath(s.rt, 86, 0.23, 2);
        return `
          <path d="${p}" fill="none" stroke="${s.color}" stroke-width="2.2" stroke-dasharray="6 4" />
          <text x="${sx(s.rt)}" y="${sy(93)}" text-anchor="middle" fill="${s.color}" font-size="10" font-weight="700" font-family="JetBrains Mono, Consolas, monospace">${s.name} (${s.rt.toFixed(2)}m)</text>
        `;
      })
      .join('');

    container.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${method} Chromatogram">
        <defs>
          <linearGradient id="chromGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#22d3ee" stop-opacity="0.32" />
            <stop offset="100%" stop-color="#22d3ee" stop-opacity="0.02" />
          </linearGradient>
        </defs>
        ${gridSVG}
        <line x1="${pad.left}" y1="${pad.top}" x2="${pad.left}" y2="${H - pad.bottom}" stroke="#64748b" stroke-width="1.5" />
        <line x1="${pad.left}" y1="${H - pad.bottom}" x2="${W - pad.right}" y2="${H - pad.bottom}" stroke="#64748b" stroke-width="1.5" />

        <path d="${unknownFill}" fill="url(#chromGrad)" />
        <path d="${unknownPath}" fill="none" stroke="#22d3ee" stroke-width="2.5" />
        ${overlaysSVG}

        <circle cx="${sx(unknownRT)}" cy="${sy(94)}" r="4" fill="#22d3ee" />
        <text x="${sx(unknownRT)}" y="${sy(100)}" text-anchor="middle" fill="#22d3ee" font-size="10.5" font-weight="700" font-family="JetBrains Mono, Consolas, monospace">Unknown tR = ${unknownRT.toFixed(2)} min</text>

        <text x="${pad.left + plotW / 2}" y="${H - 8}" text-anchor="middle" fill="#cbd5e1" font-size="11" font-weight="600">Retention Time (min) — ${method} Detector</text>
        <text x="15" y="${pad.top + plotH / 2}" text-anchor="middle" fill="#cbd5e1" font-size="11" font-weight="600" transform="rotate(-90 15 ${pad.top + plotH / 2})">Signal (mAU)</text>
      </svg>
    `;
  },

  renderMassSpecSVG(container, { peaks, mzMax, selectedMz, onSelectPeak }) {
    const W = 560;
    const H = 300;
    const pad = { top: 28, right: 24, bottom: 46, left: 52 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const sx = mz => pad.left + (mz / mzMax) * plotW;
    const sy = ab => pad.top + plotH - (ab / 108) * plotH;

    let gridSVG = '';
    for (let a = 0; a <= 100; a += 25) {
      const y = sy(a);
      gridSVG += `
        <line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="rgba(148,163,184,0.12)" stroke-dasharray="3 3" />
        <text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" fill="#94a3b8" font-size="10" font-family="JetBrains Mono, Consolas, monospace">${a}%</text>
      `;
    }

    const step = mzMax <= 100 ? 20 : 50;
    for (let m = 0; m <= mzMax; m += step) {
      const x = sx(m);
      gridSVG += `
        <line x1="${x}" y1="${pad.top}" x2="${x}" y2="${H - pad.bottom}" stroke="rgba(148,163,184,0.08)" stroke-dasharray="3 3" />
        <text x="${x}" y="${H - pad.bottom + 16}" text-anchor="middle" fill="#94a3b8" font-size="10" font-family="JetBrains Mono, Consolas, monospace">${m}</text>
      `;
    }

    const peaksSVG = peaks
      .map(pk => {
        const x = sx(pk.mz);
        const y = sy(pk.abundance);
        const y0 = sy(0);
        const isBase = pk.abundance === 100;
        const isSelected = selectedMz === pk.mz;
        const strokeColor = isSelected ? '#f59e0b' : isBase ? '#10b981' : '#22d3ee';
        return `
          <g class="ms-peak-group" data-mz="${pk.mz}" style="cursor:pointer;">
            <rect x="${x - 10}" y="${pad.top}" width="20" height="${plotH}" fill="transparent" />
            <line x1="${x}" y1="${y0}" x2="${x}" y2="${y}" stroke="${strokeColor}" stroke-width="${isSelected ? 4.5 : 3}" stroke-linecap="round" />
            <text x="${x}" y="${y - 6}" text-anchor="middle" fill="${strokeColor}" font-size="10.5" font-weight="700" font-family="JetBrains Mono, Consolas, monospace">${pk.mz}</text>
          </g>
        `;
      })
      .join('');

    container.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Mass Spectrum">
        ${gridSVG}
        <line x1="${pad.left}" y1="${pad.top}" x2="${pad.left}" y2="${H - pad.bottom}" stroke="#64748b" stroke-width="1.5" />
        <line x1="${pad.left}" y1="${H - pad.bottom}" x2="${W - pad.right}" y2="${H - pad.bottom}" stroke="#64748b" stroke-width="1.5" />
        ${peaksSVG}
        <text x="${pad.left + plotW / 2}" y="${H - 8}" text-anchor="middle" fill="#cbd5e1" font-size="11" font-weight="600">Mass-to-Charge Ratio (m/z)</text>
        <text x="15" y="${pad.top + plotH / 2}" text-anchor="middle" fill="#cbd5e1" font-size="11" font-weight="600" transform="rotate(-90 15 ${pad.top + plotH / 2})">Relative Abundance (%)</text>
      </svg>
    `;

    container.querySelectorAll('.ms-peak-group').forEach(group => {
      const mz = Number(group.dataset.mz);
      const peakObj = peaks.find(p => p.mz === mz);
      group.addEventListener('mouseenter', () => onSelectPeak && onSelectPeak(peakObj, false));
      group.addEventListener('click', () => onSelectPeak && onSelectPeak(peakObj, true));
    });
  }
};
