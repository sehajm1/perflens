import { readFileSync, existsSync } from 'fs';
import { resolve, basename } from 'path';
import { gzipSync } from 'zlib';
import type { BundleChunk, AuditReport, PerfLensConfig } from '../types.js';

function parseSize(size: string): number {
  const match = size.match(/^(\d+(?:\.\d+)?)\s*(kb|mb|b)$/i);
  if (!match) throw new Error(`Invalid size format: "${size}". Use e.g. "150 kB".`);
  const value = parseFloat(match[1]);
  const unit = match[2].toLowerCase();
  if (unit === 'mb') return value * 1024 * 1024;
  if (unit === 'kb') return value * 1024;
  return value;
}

function gzipSize(filePath: string): number {
  const content = readFileSync(filePath);
  return gzipSync(content).length;
}

export function analyzeBundle(
  distDir: string,
  config: PerfLensConfig,
  exceptions: Array<{ path: string; expires: string }> = []
): AuditReport {
  const chunks: BundleChunk[] = [];

  // Walk dist for JS assets
  const { readdirSync, statSync } = require('fs');
  function walk(dir: string): string[] {
    return readdirSync(dir).flatMap((f: string) => {
      const full = resolve(dir, f);
      return statSync(full).isDirectory() ? walk(full) : [full];
    });
  }

  const allFiles = existsSync(distDir) ? walk(distDir) : [];
  const jsFiles = allFiles.filter((f: string) => f.endsWith('.js'));

  for (const file of jsFiles) {
    const raw = readFileSync(file);
    const gz = gzipSync(raw).length;
    chunks.push({
      name: basename(file),
      path: file,
      sizeBytes: raw.length,
      sizeGzip: gz,
      isEntry: file.includes('index') || file.includes('main'),
    });
  }

  const now = new Date().toISOString();
  const activeExceptions = exceptions.filter(
    (e) => new Date(e.expires) > new Date()
  );

  const budgetViolations = [];
  for (const budgetDef of config.bundles) {
    const maxBytes = parseSize(budgetDef.maxSize);
    const matching = chunks.filter((c) =>
      c.path.includes(budgetDef.path.replace(/\*/g, ''))
    );
    for (const chunk of matching) {
      const size = budgetDef.compression === 'gzip' ? chunk.sizeGzip : chunk.sizeBytes;
      const isExcepted = activeExceptions.some((e) => chunk.name.includes(e.path));
      if (size > maxBytes && !isExcepted) {
        budgetViolations.push({
          ...chunk,
          budgetKb: Math.round(maxBytes / 1024),
        });
      }
    }
  }

  // Heuristic lazy-load suggestions
  const lazySuggestions = chunks
    .filter((c) => !c.isEntry && c.sizeGzip > 30 * 1024)
    .map((c) => ({
      route: `/${c.name.replace(/[-.].*$/, '')}`,
      component: c.name,
      estimatedSavingKb: Math.round(c.sizeGzip / 1024),
    }));

  const passed = budgetViolations.length === 0;
  const totalGzip = chunks.reduce((s, c) => s + c.sizeGzip, 0);

  return {
    generatedAt: now,
    chunks,
    budgetViolations,
    compatIssues: [],
    lazySuggestions,
    passed,
    summary: passed
      ? `All budgets passed. Total bundle: ${Math.round(totalGzip / 1024)}KB (gzip)`
      : `${budgetViolations.length} budget violation(s). Total bundle: ${Math.round(totalGzip / 1024)}KB (gzip)`,
  };
}
