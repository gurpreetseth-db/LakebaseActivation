import { describe, expect, test } from 'vitest';
import { loadConfig, loadExplorer, loadKnowledge, loadModules, loadQuestions } from './loader.js';

// These tests validate the externally-editable content files so a bad edit to
// config/app.config.json or config/content/*.json fails CI instead of the UI.

describe('content files', () => {
  test('config loads and module weights sum to 100', () => {
    const config = loadConfig();
    expect(config.modules.length).toBeGreaterThan(0);
    const totalWeight = config.modules.reduce((sum, m) => sum + m.weight, 0);
    expect(totalWeight).toBe(100);
  });

  test('every module has learning content and a lab', () => {
    const config = loadConfig();
    const modules = loadModules();
    for (const meta of config.modules) {
      const content = modules.modules[meta.key];
      expect(content, `missing content for module ${meta.key}`).toBeDefined();
      expect(content.overview.length).toBeGreaterThan(0);
      expect(content.objectives.length).toBeGreaterThan(0);
      expect(content.lab.steps.length).toBeGreaterThan(0);
    }
  });

  test('every question is well-formed and its answer is a valid choice', () => {
    const questions = loadQuestions();
    const config = loadConfig();
    const moduleKeys = new Set(config.modules.map((m) => m.key));
    expect(questions.length).toBeGreaterThan(0);
    for (const q of questions) {
      expect(moduleKeys.has(q.moduleKey), `question ${q.id} has unknown module ${q.moduleKey}`).toBe(true);
      expect(q.choices.length).toBeGreaterThanOrEqual(2);
      const choiceKeys = q.choices.map((c) => c.key);
      expect(choiceKeys, `question ${q.id} answer not in choices`).toContain(q.correctAnswer);
      expect(q.explanation.length).toBeGreaterThan(0);
    }
  });

  test('question ids are unique', () => {
    const ids = loadQuestions().map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('every module has at least one question', () => {
    const questions = loadQuestions();
    for (const meta of loadConfig().modules) {
      const count = questions.filter((q) => q.moduleKey === meta.key).length;
      expect(count, `module ${meta.key} has no questions`).toBeGreaterThan(0);
    }
  });

  test('lakebase target is fully configured (no hardcoded values in code)', () => {
    const { lakebase } = loadConfig();
    expect(lakebase.schema).toMatch(/^[a-z_][a-z0-9_]*$/);
    expect(lakebase.branch.startsWith(lakebase.project)).toBe(true);
    expect(lakebase.database.startsWith(lakebase.branch)).toBe(true);
    expect(lakebase.endpoint.startsWith(lakebase.branch)).toBe(true);
  });

  test('every documentation link has a bullet summary and the module is dated', () => {
    const modules = loadModules();
    for (const [key, m] of Object.entries(modules.modules)) {
      expect(m.docsCheckedOn, `module ${key} needs docsCheckedOn`).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      for (const d of m.docLinks) {
        expect(d.summary.length, `${key} ${d.path} has no summary`).toBeGreaterThan(0);
      }
    }
  });

  test('lab snippets are non-empty and use a known language', () => {
    for (const [key, m] of Object.entries(loadModules().modules)) {
      for (const sn of m.lab.snippets) {
        expect(sn.label.length, `${key} snippet label`).toBeGreaterThan(0);
        expect(sn.code.trim().length, `${key}: ${sn.label}`).toBeGreaterThan(0);
        expect(['sql', 'bash']).toContain(sn.language);
      }
    }
  });

  test('every module records when its documentation summary was last checked', () => {
    for (const [key, m] of Object.entries(loadModules().modules)) {
      expect(m.docsCheckedOn, `module ${key} has no docsCheckedOn`).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
});

describe('explorer content', () => {
  const explorer = loadExplorer();
  const moduleKeys = new Set(loadConfig().modules.map((m) => m.key));
  const docPaths = new Set(Object.keys(loadKnowledge().docs));

  test('asOf is a date and every row has a source', () => {
    expect(explorer.asOf).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const row of [...explorer.whatsNew, ...explorer.limits, ...explorer.chooser]) {
      expect(row.source, row.id).toMatch(/^(\/[a-z0-9-]+\/|https:\/\/docs\.databricks\.com\/)/);
    }
  });

  test('ids are unique within each list', () => {
    for (const list of [explorer.whatsNew, explorer.limits, explorer.chooser]) {
      const ids = list.map((r) => r.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  test('module links point at real modules', () => {
    for (const row of [...explorer.whatsNew, ...explorer.chooser]) {
      if (row.module) expect(moduleKeys.has(row.module), `${row.id} -> ${row.module}`).toBe(true);
    }
  });

  test('relative doc sources are pages the knowledge base also knows', () => {
    for (const row of [...explorer.whatsNew, ...explorer.limits, ...explorer.chooser]) {
      if (row.source.startsWith('/')) expect(docPaths.has(row.source), `${row.id} cites ${row.source}, missing from knowledge.json docs`).toBe(true);
    }
  });

  test('the sizer rules are internally consistent', () => {
    const z = explorer.sizer;
    expect(z.maxSpreadCu).toBeLessThanOrEqual(z.maxAutoscaleCu);
    expect(z.scaleToZeroMaxCu).toBeLessThanOrEqual(z.maxAutoscaleCu);
    expect(z.maxAutoscaleCu).toBeLessThanOrEqual(z.maxFixedCu);
    expect(z.minIdleMinutes).toBeLessThan(z.maxIdleMinutes);
    expect(z.defaultIdleMinutes).toBeGreaterThanOrEqual(z.minIdleMinutes);
    expect(z.defaultIdleMinutes).toBeLessThanOrEqual(z.maxIdleMinutes);
  });
});
