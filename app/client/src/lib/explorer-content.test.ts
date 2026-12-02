import { describe, expect, test } from 'vitest';
import explorer from '../../../config/content/explorer.json';
import appConfig from '../../../config/app.config.json';
import { evaluateSizer, type SizerRules } from './sizer';

// Ties the editable Explorer content to the sizer code, so a content edit that breaks a rule fails CI.
const rules = explorer.sizer as unknown as SizerRules;

describe('explorer sizer content', () => {
  test('every preset is a valid configuration under the documented rules', () => {
    for (const p of explorer.sizer.presets) {
      const r = evaluateSizer(rules, p);
      expect(r.valid, `${p.key}: ${r.issues.map((i) => i.message).join(' | ')}`).toBe(true);
      expect(r.estimate, p.key).not.toBeNull();
    }
  });

  test('presets reference real workload profiles', () => {
    const keys = new Set(explorer.sizer.profiles.map((p) => p.key));
    for (const p of explorer.sizer.presets) expect(keys.has(p.profileKey), p.key).toBe(true);
  });

  test('the dev sandbox preset saves compute against always-on', () => {
    const dev = explorer.sizer.presets.find((p) => p.key === 'dev')!;
    expect(evaluateSizer(rules, dev).estimate!.savingsPct).toBeGreaterThan(50);
  });

  test('explorer module links exist in app.config.json', () => {
    const keys = new Set(appConfig.modules.map((m) => m.key));
    for (const row of [...explorer.whatsNew, ...explorer.chooser]) {
      if ('module' in row && row.module) expect(keys.has(row.module), row.id).toBe(true);
    }
  });
});
