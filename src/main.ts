import './style.css';
import * as d3 from 'd3';
import type { AuditReport, BundleChunk } from './types';

// --- Demo data shown until a real report is dropped ---
const DEMO_REPORT: AuditReport = {
  generatedAt: new Date().toISOString(),
  passed: false,
  summary: 'Demo report — drop a perflens-report.json to load real data',
  chunks: [
    { name: 'index-BjQ2Xk9c.js', path: '', sizeBytes: 310000, sizeGzip: 98304, isEntry: true },
    { name: 'vendor-react-CvKpA.js', path: '', sizeBytes: 520000, sizeGzip: 163840, isEntry: false },
    { name: 'vendor-chartjs-Dz1.js', path: '', sizeBytes: 280000, sizeGzip: 88064, isEntry: false },
    { name: 'DashboardView-Bc.js', path: '', sizeBytes: 90000, sizeGzip: 29696, isEntry: false },
    { name: 'ScheduleView-Cf.js', path: '', sizeBytes: 45000, sizeGzip: 14848, isEntry: false },
    { name: 'AnalyticsView-Da.js', path: '', sizeBytes: 38000, sizeGzip: 12288, isEntry: false },
    { name: 'utils-shared-Ab.js', path: '', sizeBytes: 22000, sizeGzip: 7168, isEntry: false },
  ],
  budgetViolations: [],
  compatIssues: [],
  lazySuggestions: [
    { route: '/dashboard', component: 'DashboardView-Bc.js', estimatedSavingKb: 29 },
    { route: '/analytics', component: 'AnalyticsView-Da.js', estimatedSavingKb: 12 },
  ],
};

DEMO_REPORT.budgetViolations = DEMO_REPORT.chunks
  .filter(c => c.sizeGzip > 150 * 1024)
  .map(c => ({ ...c, budgetKb: 150 }));

// --- Render functions ---

function renderTreemap(chunks: BundleChunk[], container: HTMLElement) {
  container.innerHTML = '';
  const W = container.clientWidth || 600;
  const H = 280;
  const BUDGET_BYTES = 150 * 1024;

  const root = d3.hierarchy({ name: 'root', children: chunks } as any)
    .sum((d: any) => d.sizeGzip ?? 0)
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));

  d3.treemap<any>().size([W, H]).padding(3)(root);

  const svg = d3.select(container)
    .append('svg')
    .attr('width', W)
    .attr('height', H)
    .style('display', 'block');

  const color = (bytes: number) =>
    bytes > BUDGET_BYTES ? '#ff6b6b' : bytes > BUDGET_BYTES * 0.7 ? '#ffd93d' : '#6bcb77';

  const cell = svg.selectAll('g')
    .data(root.leaves())
    .join('g')
    .attr('transform', (d: any) => `translate(${d.x0},${d.y0})`);

  cell.append('rect')
    .attr('width', (d: any) => Math.max(0, d.x1 - d.x0))
    .attr('height', (d: any) => Math.max(0, d.y1 - d.y0))
    .attr('rx', 4)
    .attr('fill', (d: any) => color(d.data.sizeGzip))
    .attr('fill-opacity', 0.85)
    .append('title')
    .text((d: any) => `${d.data.name}\n${Math.round(d.data.sizeGzip / 1024)}KB (gzip)`);

  cell.filter((d: any) => (d.x1 - d.x0) > 60)
    .append('text')
    .attr('x', 6)
    .attr('y', 16)
    .attr('fill', '#000')
    .attr('font-size', 11)
    .attr('font-weight', 600)
    .text((d: any) => {
      const kb = Math.round(d.data.sizeGzip / 1024);
      const name = d.data.name.replace(/[-.].*$/, '');
      return `${name} ${kb}KB`;
    });
}

function renderBarChart(chunks: BundleChunk[], container: HTMLElement) {
  container.innerHTML = '';
  const W = container.clientWidth || 600;
  const BUDGET_KB = 150;
  const barH = 32;
  const pad = { left: 180, right: 80, top: 8, bottom: 8 };
  const H = chunks.length * (barH + 8) + pad.top + pad.bottom;

  const maxKb = Math.max(...chunks.map(c => c.sizeGzip / 1024), BUDGET_KB + 20);
  const xScale = d3.scaleLinear().domain([0, maxKb]).range([0, W - pad.left - pad.right]);

  const svg = d3.select(container)
    .append('svg')
    .attr('width', W)
    .attr('height', H);

  const g = svg.append('g').attr('transform', `translate(${pad.left},${pad.top})`);

  // Budget line
  const budgetX = xScale(BUDGET_KB);
  g.append('line')
    .attr('x1', budgetX).attr('x2', budgetX)
    .attr('y1', 0).attr('y2', H - pad.top - pad.bottom)
    .attr('stroke', '#fe2c55')
    .attr('stroke-dasharray', '4 3')
    .attr('stroke-width', 1.5);

  g.append('text')
    .attr('x', budgetX + 4).attr('y', 12)
    .attr('fill', '#fe2c55')
    .attr('font-size', 10)
    .text('150KB budget');

  chunks.forEach((chunk, i) => {
    const kb = chunk.sizeGzip / 1024;
    const barW = xScale(kb);
    const y = i * (barH + 8);
    const overBudget = kb > BUDGET_KB;

    g.append('rect')
      .attr('x', 0).attr('y', y)
      .attr('width', barW).attr('height', barH)
      .attr('rx', 4)
      .attr('fill', overBudget ? '#ff6b6b' : '#4d96ff')
      .attr('fill-opacity', 0.8);

    // Label left
    svg.append('text')
      .attr('x', pad.left - 8).attr('y', pad.top + y + barH / 2 + 4)
      .attr('text-anchor', 'end')
      .attr('fill', '#aaa')
      .attr('font-size', 12)
      .text(chunk.name.slice(0, 28));

    // Size right
    g.append('text')
      .attr('x', barW + 6).attr('y', y + barH / 2 + 4)
      .attr('fill', overBudget ? '#ff6b6b' : '#888')
      .attr('font-size', 11)
      .attr('font-weight', overBudget ? 700 : 400)
      .text(`${Math.round(kb)}KB`);
  });
}

function renderReport(report: AuditReport) {
  const statusEl = document.getElementById('status')!;
  const summaryEl = document.getElementById('summary')!;
  const treemapEl = document.getElementById('treemap')!;
  const barsEl = document.getElementById('bars')!;
  const suggestionsEl = document.getElementById('suggestions')!;
  const generatedEl = document.getElementById('generated')!;

  statusEl.textContent = report.passed ? 'PASS' : 'FAIL';
  statusEl.className = `status ${report.passed ? 'status--pass' : 'status--fail'}`;
  summaryEl.textContent = report.summary;
  generatedEl.textContent = `Generated ${new Date(report.generatedAt).toLocaleString()}`;

  renderTreemap(report.chunks, treemapEl);
  renderBarChart(
    [...report.chunks].sort((a, b) => b.sizeGzip - a.sizeGzip),
    barsEl
  );

  if (report.lazySuggestions.length > 0) {
    suggestionsEl.innerHTML = report.lazySuggestions.map(s => `
      <div class="suggestion">
        <span class="suggestion__icon">!</span>
        <div>
          <strong>${s.component}</strong>
          <span>Consider dynamic import to save ~${s.estimatedSavingKb}KB</span>
        </div>
      </div>
    `).join('');
  } else {
    suggestionsEl.innerHTML = '<p class="no-suggestions">No lazy-load suggestions.</p>';
  }
}

// --- Drop zone ---
function setupDrop() {
  const dropzone = document.getElementById('dropzone')!;

  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('dropzone--active');
  });

  dropzone.addEventListener('dragleave', () => {
    dropzone.classList.remove('dropzone--active');
  });

  dropzone.addEventListener('drop', async (e) => {
    e.preventDefault();
    dropzone.classList.remove('dropzone--active');
    const file = e.dataTransfer?.files[0];
    if (!file || !file.name.endsWith('.json')) return;
    const text = await file.text();
    try {
      renderReport(JSON.parse(text));
    } catch {
      alert('Could not parse JSON report.');
    }
  });
}

// --- Boot ---
renderReport(DEMO_REPORT);
setupDrop();
window.addEventListener('resize', () => renderReport(DEMO_REPORT));

