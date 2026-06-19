export interface BundleChunk {
  name: string;
  path: string;
  sizeBytes: number;
  sizeGzip: number;
  isEntry: boolean;
}

export interface CompatIssue {
  feature: string;
  file: string;
  targetBrowsers: string[];
  severity: 'error' | 'warning';
}

export interface LazyLoadSuggestion {
  route: string;
  component: string;
  estimatedSavingKb: number;
}

export interface BudgetException {
  path: string;
  reason: string;
  ticket: string;
  expires: string;
  addedBy: string;
}

export interface PerfLensConfig {
  bundles: Array<{ path: string; maxSize: string; compression: 'gzip' | 'brotli' }>;
  thirdParty?: { maxTotalSize: string };
}

export interface AuditReport {
  generatedAt: string;
  chunks: BundleChunk[];
  budgetViolations: Array<BundleChunk & { budgetKb: number }>;
  compatIssues: CompatIssue[];
  lazySuggestions: LazyLoadSuggestion[];
  passed: boolean;
  summary: string;
}
