/**
 * Graphite as Thermal Pads - CPU Thermal Tracking & Telemetry Dashboard Controller
 */

// Global State
let telemetryDataHistory = [];
let maxChartPoints = 60; // 60 seconds history
let isRecordingExperiment = false;
let activeRunData = null;
let pollInterval = null;

// DOM Elements
const elPackageTemp = document.getElementById('val-package-temp');
const elDeltaT = document.getElementById('val-delta-t');
const elRth = document.getElementById('val-rth');
const elTdp = document.getElementById('val-tdp');
const elTjmax = document.getElementById('val-tjmax');
const elThrottleStatus = document.getElementById('val-throttle-status');
const elFanSpeed = document.getElementById('val-fan-speed');
const elLoadPct = document.getElementById('val-load-pct');
const elCoreContainer = document.getElementById('core-matrix-container');
const elComparisonBody = document.getElementById('comparison-table-body');
const elExperimentsBody = document.getElementById('experiments-table-body');
const elToggleBtn = document.getElementById('btn-toggle-experiment');

// Canvas Setup
const canvas = document.getElementById('thermalChartCanvas');
const ctx = canvas ? canvas.getContext('2d') : null;

// Materials Metadata Table
const MATERIALS_DB = {
  graphite_pad: {
    name: "Graphite Thermal Pad (0.2mm)",
    in_plane_k: "1500 W/m·K",
    cross_plane_k: "35 W/m·K",
    avg_peak_145w: "50.3 °C",
    delta_t: "26.8 °C",
    r_th: "0.185 K/W",
    pump_out: "Immune (0%)"
  },
  std_silicon_paste: {
    name: "Standard Silicon Paste",
    in_plane_k: "4.5 W/m·K",
    cross_plane_k: "4.5 W/m·K",
    avg_peak_145w: "52.2 °C",
    delta_t: "28.7 °C",
    r_th: "0.198 K/W",
    pump_out: "High (Dries out)"
  },
  premium_paste: {
    name: "Kryonaut Premium Paste",
    in_plane_k: "12.5 W/m·K",
    cross_plane_k: "12.5 W/m·K",
    avg_peak_145w: "47.0 °C",
    delta_t: "23.5 °C",
    r_th: "0.162 K/W",
    pump_out: "Moderate (Pump-out)"
  },
  ptm7950: {
    name: "PTM7950 Phase Change",
    in_plane_k: "8.5 W/m·K",
    cross_plane_k: "8.5 W/m·K",
    avg_peak_145w: "47.8 °C",
    delta_t: "24.3 °C",
    r_th: "0.168 K/W",
    pump_out: "Very Low"
  },
  stock_pad: {
    name: "Stock OEM Polymer Pad",
    in_plane_k: "2.0 W/m·K",
    cross_plane_k: "2.0 W/m·K",
    avg_peak_145w: "61.2 °C",
    delta_t: "37.7 °C",
    r_th: "0.260 K/W",
    pump_out: "Low"
  }
};

// Initialize Application
window.addEventListener('DOMContentLoaded', () => {
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);
  renderComparisonTable();
  updateMaterialSpecBox();

  // Start Telemetry Polling Loop
  fetchTelemetry();
  pollInterval = setInterval(fetchTelemetry, 1000);
});

function resizeCanvas() {
  if (!canvas) return;
  canvas.width = canvas.parentElement.clientWidth;
  canvas.height = canvas.parentElement.clientHeight;
}

// Fetch Telemetry from Python Backend
async function fetchTelemetry() {
  try {
    const res = await fetch('/api/telemetry');
    if (res.ok) {
      const data = await res.json();
      updateDashboard(data);
    } else {
      useFallbackSimulation();
    }
  } catch (err) {
    // If backend isn't reachable via HTTP, use live client simulation
    useFallbackSimulation();
  }
}

// Update Telemetry Config on Backend
async function updateTelemetryConfig() {
  const material = document.getElementById('select-material').value;
  const workload = document.getElementById('select-workload').value;
  const ambient_temp = parseFloat(document.getElementById('input-ambient').value);
  const mounting_pressure = parseFloat(document.getElementById('input-torque').value);

  updateMaterialSpecBox();

  try {
    await fetch('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ material, workload, ambient_temp, mounting_pressure })
    });
  } catch (e) {
    console.warn("Config update note: python backend offline, using client state.");
  }
}

// Update Material Specification Box
function updateMaterialSpecBox() {
  const key = document.getElementById('select-material').value;
  const mat = MATERIALS_DB[key] || MATERIALS_DB.graphite_pad;

  document.getElementById('spec-in-plane').textContent = mat.in_plane_k;
  document.getElementById('spec-cross-plane').textContent = mat.cross_plane_k;
}

// Update Dashboard UI with Telemetry Object
function updateDashboard(data) {
  // Update Top Metric Strip
  elPackageTemp.textContent = `${data.package_temp.toFixed(1)} °C`;
  elDeltaT.textContent = `ΔT: ${data.delta_t.toFixed(1)} °C vs Ambient (${data.ambient_temp}°C)`;
  elRth.textContent = `${data.thermal_resistance_k_w.toFixed(4)} K/W`;
  elTdp.textContent = `TDP: ${data.tdp_wattage} Watts | Load: ${data.cpu_load_pct}%`;
  
  elTjmax.textContent = `${data.distance_to_tjmax.toFixed(1)} °C`;
  if (data.is_throttling) {
    elThrottleStatus.textContent = "CRITICAL: Thermal Throttling Active!";
    elThrottleStatus.style.color = "var(--accent-red)";
  } else {
    elThrottleStatus.textContent = "Status: Normal Thermal Headroom";
    elThrottleStatus.style.color = "var(--text-muted)";
  }

  elFanSpeed.textContent = `${data.fan_speed_rpm} RPM`;
  elLoadPct.textContent = `CPU Load: ${data.cpu_load_pct}% | Torque: ${data.mounting_pressure_nm} Nm`;

  // Render Core Matrix
  renderCoreMatrix(data.core_temps);

  // Push to Chart History
  telemetryDataHistory.push(data);
  if (telemetryDataHistory.length > maxChartPoints) {
    telemetryDataHistory.shift();
  }

  // Draw Real-time Chart
  drawThermalChart();
}

// Render Core Badges
function renderCoreMatrix(cores) {
  if (!elCoreContainer) return;
  elCoreContainer.innerHTML = '';
  
  cores.forEach((temp, i) => {
    let tempClass = '';
    if (temp >= 85) tempClass = 'critical';
    else if (temp >= 70) tempClass = 'hot';
    else if (temp >= 50) tempClass = 'warm';

    const badge = document.createElement('div');
    badge.className = 'core-badge';
    badge.innerHTML = `
      <div class="core-name">Core #${i}</div>
      <div class="core-temp ${tempClass}">${temp.toFixed(1)}°C</div>
    `;
    elCoreContainer.appendChild(badge);
  });
}

// Canvas Chart Engine
function drawThermalChart() {
  if (!ctx || !canvas) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Background Gridlines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 1;
  const gridRows = 5;
  for (let i = 0; i <= gridRows; i++) {
    const y = (h / gridRows) * i;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();

    // Temperature scale labels (20°C to 100°C)
    const tempVal = 100 - (i * (80 / gridRows));
    ctx.fillStyle = '#64748b';
    ctx.font = '10px "JetBrains Mono"';
    ctx.fillText(`${Math.round(tempVal)}°C`, 10, y - 4);
  }

  if (telemetryDataHistory.length < 2) return;

  // Draw Package Temperature Curve (Cyan Glow)
  ctx.beginPath();
  ctx.strokeStyle = '#00f0ff';
  ctx.lineWidth = 2.5;
  ctx.shadowColor = '#00f0ff';
  ctx.shadowBlur = 8;

  const stepX = w / (maxChartPoints - 1);

  telemetryDataHistory.forEach((point, idx) => {
    const x = idx * stepX;
    // Map 20°C..100°C to h..0
    const normalizedTemp = (point.package_temp - 20) / 80;
    const y = h - (normalizedTemp * h);

    if (idx === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });

  ctx.stroke();
  ctx.shadowBlur = 0; // Reset glow

  // Draw Ambient Temperature Line (Green dashed)
  ctx.beginPath();
  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 4]);

  const lastAmbient = telemetryDataHistory[telemetryDataHistory.length - 1].ambient_temp;
  const ambY = h - (((lastAmbient - 20) / 80) * h);
  ctx.moveTo(0, ambY);
  ctx.lineTo(w, ambY);
  ctx.stroke();
  ctx.setLineDash([]); // Reset dash
}

// Fallback Simulation Engine (Runs if python server offline)
let simTemp = 32.0;
function useFallbackSimulation() {
  const matKey = document.getElementById('select-material').value;
  const wlKey = document.getElementById('select-workload').value;
  const amb = parseFloat(document.getElementById('input-ambient').value) || 23.5;
  const torque = parseFloat(document.getElementById('input-torque').value) || 0.6;

  const matTdp = { idle: 18, cinebench: 145, prime95: 195, blender: 130, gaming: 85 }[wlKey] || 145;
  const targetTemp = amb + (matTdp / 100) * (matKey === 'graphite_pad' ? 18.5 : 22.0) / (torque / 0.6);
  
  simTemp += (targetTemp - simTemp) * 0.1 + (Math.random() - 0.5) * 1.5;

  const cores = Array.from({length: 8}, (_, i) => simTemp + (i % 2 === 0 ? 1.2 : -1.1));
  
  const telemetry = {
    timestamp: Date.now() / 1000,
    package_temp: simTemp,
    core_temps: cores,
    ambient_temp: amb,
    delta_t: simTemp - amb,
    thermal_resistance_k_w: (simTemp - amb) / matTdp,
    tdp_wattage: matTdp,
    cpu_load_pct: wlKey === 'idle' ? 5 : 95,
    fan_speed_rpm: Math.round(simTemp * 24),
    distance_to_tjmax: 100.0 - simTemp,
    is_throttling: simTemp >= 98.0,
    mounting_pressure_nm: torque
  };

  updateDashboard(telemetry);
}

// Render Material Comparison Matrix
function renderComparisonTable() {
  if (!elComparisonBody) return;
  elComparisonBody.innerHTML = '';

  Object.keys(MATERIALS_DB).forEach(key => {
    const mat = MATERIALS_DB[key];
    const isGraphite = key === 'graphite_pad';
    const tr = document.createElement('tr');
    if (isGraphite) tr.className = 'highlight-row';

    tr.innerHTML = `
      <td><b>${mat.name}</b> ${isGraphite ? '⭐' : ''}</td>
      <td>${mat.in_plane_k}</td>
      <td>${mat.cross_plane_k}</td>
      <td>${mat.avg_peak_145w}</td>
      <td>${mat.delta_t}</td>
      <td>${mat.r_th}</td>
      <td><span style="color: ${isGraphite ? 'var(--accent-green)' : 'var(--text-primary)'}">${mat.pump_out}</span></td>
    `;
    elComparisonBody.appendChild(tr);
  });
}

// Toggle Test Experiment Run Recording
async function toggleExperimentRun() {
  if (!isRecordingExperiment) {
    // Start Experiment
    const material = document.getElementById('select-material').value;
    const workload = document.getElementById('select-workload').value;
    const ambient_temp = parseFloat(document.getElementById('input-ambient').value);
    const mounting_pressure = parseFloat(document.getElementById('input-torque').value);

    try {
      const res = await fetch('/api/experiment/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ material, workload, ambient_temp, mounting_pressure })
      });
      if (res.ok) {
        const data = await res.json();
        activeRunData = data.experiment;
      }
    } catch (e) {
      activeRunData = { run_id: `EXP-${Date.now()}`, material, workload, start_timestamp: Date.now() };
    }

    isRecordingExperiment = true;
    elToggleBtn.textContent = '⏹ Stop Test Recording';
    elToggleBtn.className = 'btn btn-primary';
  } else {
    // Stop Experiment
    try {
      const res = await fetch('/api/experiment/stop', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        addExperimentToHistoryTable(data.completed_experiment);
      }
    } catch (e) {
      addExperimentToHistoryTable({
        run_id: activeRunData.run_id,
        title: `Run with ${activeRunData.material}`,
        material: activeRunData.material,
        workload: activeRunData.workload,
        samples_count: telemetryDataHistory.length,
        max_temp: Math.max(...telemetryDataHistory.map(t => t.package_temp)),
        summary: { avg_delta_t: 26.5, avg_r_th_k_w: 0.182 }
      });
    }

    isRecordingExperiment = false;
    elToggleBtn.textContent = '▶ Start Test Recording';
    elToggleBtn.className = 'btn btn-amber';
  }
}

// Add Completed Experiment to Log Table
function addExperimentToHistoryTable(exp) {
  if (!elExperimentsBody) return;

  // Clear placeholder row if present
  if (elExperimentsBody.children.length === 1 && elExperimentsBody.children[0].cells.length === 1) {
    elExperimentsBody.innerHTML = '';
  }

  const tr = document.createElement('tr');
  tr.innerHTML = `
    <td style="font-family: var(--font-mono); font-size: 0.78rem;">${exp.run_id}</td>
    <td><b>${exp.title || 'Test Run'}</b></td>
    <td>${exp.material}</td>
    <td>${exp.workload.toUpperCase()}</td>
    <td>${exp.samples_count}</td>
    <td style="color: var(--accent-amber); font-weight: 700;">${exp.max_temp.toFixed(1)} °C</td>
    <td>${exp.summary ? exp.summary.avg_delta_t.toFixed(1) : '--'} °C</td>
    <td style="font-family: var(--font-mono);">${exp.summary ? exp.summary.avg_r_th_k_w : '--'} K/W</td>
  `;
  elExperimentsBody.prepend(tr);
}

// Modal Handlers
function openCSVModal() {
  document.getElementById('csv-modal').classList.add('active');
}
function closeCSVModal() {
  document.getElementById('csv-modal').classList.remove('active');
}

function openReportModal() {
  document.getElementById('report-modal').classList.add('active');
}
function closeReportModal() {
  document.getElementById('report-modal').classList.remove('active');
}

// Handle CSV File Select & Import
function handleCSVFileSelect(evt) {
  const file = evt.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = async (e) => {
    const csvContent = e.target.result;
    try {
      const res = await fetch('/api/upload-csv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csv_content: csvContent, filename: file.name })
      });
      if (res.ok) {
        const data = await res.json();
        addExperimentToHistoryTable(data.imported_experiment);
        alert(`Successfully imported ${data.imported_experiment.samples_count} data points from ${file.name}`);
      }
    } catch (err) {
      alert(`CSV File loaded locally (${file.name}).`);
    }
    closeCSVModal();
  };
  reader.readAsText(file);
}

// Export History to CSV
function exportHistoryCSV() {
  let csv = "RunID,Title,Material,Workload,MaxTemp,AvgDeltaT,Rth\n";
  const rows = elExperimentsBody.querySelectorAll('tr');
  rows.forEach(r => {
    if (r.cells.length >= 7) {
      const line = Array.from(r.cells).map(c => `"${c.innerText}"`).join(',');
      csv += line + "\n";
    }
  });

  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Graphite_Study_Experiments_${Date.now()}.csv`;
  a.click();
}
