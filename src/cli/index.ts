#!/usr/bin/env node
import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import { writeFileSync, existsSync, readFileSync } from 'fs';
import { resolve } from 'path';
import { analyzeBundle } from '../analyze/bundle.js';
import type { PerfLensConfig, AuditReport } from '../types.js';

const DEFAULT_CONFIG: PerfLensConfig = {
  bundles: [
    { path: 'dist/assets/*.js', maxSize: '150 kB', compression: 'gzip' },
  ],
};

const program = new Command();

program
  .name('perflens')
  .description('Frontend performance budget auditor')
  .version('0.1.0');

program
  .command('audit')
  .description('Audit bundle size and performance budgets')
  .option('-d, --dist <path>', 'Path to dist directory', 'dist')
  .option('-c, --config <path>', 'Path to .perflens.json config', '.perflens.json')
  .option('-o, --output <path>', 'Write JSON report to file')
  .option('--ci', 'Exit with code 1 on budget violations (for CI use)')
  .action(async (opts) => {
    const spinner = ora('Analyzing bundle...').start();

    const configPath = resolve(process.cwd(), opts.config);
    const config: PerfLensConfig = existsSync(configPath)
      ? JSON.parse(readFileSync(configPath, 'utf-8'))
      : DEFAULT_CONFIG;

    const exceptionsPath = resolve(process.cwd(), 'budget-exceptions.json');
    const exceptions = existsSync(exceptionsPath)
      ? JSON.parse(readFileSync(exceptionsPath, 'utf-8'))
      : [];

    const distDir = resolve(process.cwd(), opts.dist);

    const report: AuditReport = analyzeBundle(distDir, config, exceptions);

    spinner.stop();

    // Print chunks table
    console.log('\n' + chalk.bold('Bundle Analysis') + '\n');
    for (const chunk of report.chunks) {
      const kb = Math.round(chunk.sizeGzip / 1024);
      const bar = kb > 150 ? chalk.red(`${kb}KB`) : kb > 100 ? chalk.yellow(`${kb}KB`) : chalk.green(`${kb}KB`);
      console.log(`  ${chalk.gray(chunk.name.padEnd(50))} ${bar} (gzip)`);
    }

    console.log('\n' + (report.passed ? chalk.green('PASS') : chalk.red('FAIL')) + '  ' + report.summary + '\n');

    if (report.budgetViolations.length > 0) {
      console.log(chalk.red('Budget violations:'));
      for (const v of report.budgetViolations) {
        const actual = Math.round(v.sizeGzip / 1024);
        console.log(`  ${chalk.red('x')} ${v.name}: ${actual}KB exceeds ${v.budgetKb}KB budget`);
        console.log(`    Add a temporary exception to budget-exceptions.json with a ticket link.`);
      }
      console.log();
    }

    if (report.lazySuggestions.length > 0) {
      console.log(chalk.yellow('Lazy-load suggestions:'));
      for (const s of report.lazySuggestions) {
        console.log(`  ${chalk.yellow('!')} ${s.component}: consider dynamic import (~${s.estimatedSavingKb}KB saving)`);
      }
      console.log();
    }

    if (opts.output) {
      writeFileSync(opts.output, JSON.stringify(report, null, 2));
      console.log(chalk.gray(`Report written to ${opts.output}`));
    }

    if (opts.ci && !report.passed) {
      process.exit(1);
    }
  });

program
  .command('init')
  .description('Create a default .perflens.json in the current directory')
  .action(() => {
    const configPath = resolve(process.cwd(), '.perflens.json');
    if (existsSync(configPath)) {
      console.log(chalk.yellow('.perflens.json already exists.'));
      return;
    }
    writeFileSync(configPath, JSON.stringify(DEFAULT_CONFIG, null, 2) + '\n');
    console.log(chalk.green('Created .perflens.json'));
  });

program.parse();
