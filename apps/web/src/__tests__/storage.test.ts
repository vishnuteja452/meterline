import { describe, expect, it } from 'vitest';
import {
  WORKLOAD_STORAGE_KEY,
  clearWorkspaceState,
  loadWorkspaceState,
  saveWorkspaceState,
} from '../lib/storage.js';
import {
  createDefaultAssumptionsForm,
  createDefaultWorkloadRow,
  validateWorkloadRow,
} from '../lib/validation.js';

describe('Workspace localStorage persistence', () => {
  it('1. restores a valid saved model and remaining workload fields unchanged', () => {
    window.localStorage.clear();

    const row = {
      ...createDefaultWorkloadRow(1),
      name: 'Saved Support Workload',
      provider: 'anthropic' as const,
      modelId: 'claude-sonnet-5-5',
      monthlyRequests: '85000',
      averageInputTokens: '1500',
      averageOutputTokens: '450',
    };
    const assumptions = {
      ...createDefaultAssumptionsForm(),
      pricingAsOf: '2027-01-01',
    };

    saveWorkspaceState([row], assumptions);
    const restored = loadWorkspaceState();
    expect(restored.recoveredFromCorruptStorage).toBe(false);
    expect(restored.workloads).toHaveLength(1);
    expect(restored.workloads[0]!.name).toBe('Saved Support Workload');
    expect(restored.workloads[0]!.provider).toBe('anthropic');
    expect(restored.workloads[0]!.modelId).toBe('claude-sonnet-5-5');
    expect(restored.workloads[0]!.monthlyRequests).toBe('85000');
    expect(restored.assumptions.pricingAsOf).toBe('2027-01-01');

    clearWorkspaceState();
    expect(window.localStorage.getItem(WORKLOAD_STORAGE_KEY)).toBeNull();
  });

  it('2. restores unknown saved model IDs as empty without silently substituting another model', () => {
    window.localStorage.clear();

    const unknownRow = {
      ...createDefaultWorkloadRow(1),
      name: 'Legacy Unknown Model',
      provider: 'openai' as const,
      modelId: 'retired-unknown-model',
      monthlyRequests: '50000',
    };

    saveWorkspaceState([unknownRow], createDefaultAssumptionsForm());
    const restored = loadWorkspaceState();

    expect(restored.recoveredFromCorruptStorage).toBe(false);
    expect(restored.workloads[0]!.name).toBe('Legacy Unknown Model');
    expect(restored.workloads[0]!.provider).toBe('openai');
    expect(restored.workloads[0]!.monthlyRequests).toBe('50000');
    expect(restored.workloads[0]!.modelId).toBe('');

    // Must fail validation until the user picks a verified catalog model
    const validation = validateWorkloadRow(restored.workloads[0]!);
    expect(validation.validInput).toBeNull();
    expect(validation.errors.modelId).toBe('Select a verified catalog model.');
  });

  it('3. restores provider-mismatched saved model IDs as empty without silent substitution', () => {
    window.localStorage.clear();

    const mismatchedRow = {
      ...createDefaultWorkloadRow(1),
      name: 'Mismatched Provider Row',
      provider: 'openai' as const,
      modelId: 'claude-sonnet-5-5',
      monthlyRequests: '75000',
    };

    saveWorkspaceState([mismatchedRow], createDefaultAssumptionsForm());
    const restored = loadWorkspaceState();

    expect(restored.recoveredFromCorruptStorage).toBe(false);
    expect(restored.workloads[0]!.name).toBe('Mismatched Provider Row');
    expect(restored.workloads[0]!.provider).toBe('openai');
    expect(restored.workloads[0]!.monthlyRequests).toBe('75000');
    expect(restored.workloads[0]!.modelId).toBe('');

    const validation = validateWorkloadRow(restored.workloads[0]!);
    expect(validation.validInput).toBeNull();
    expect(validation.errors.modelId).toBe('Select a verified catalog model.');
  });

  it('4. recovers safely from malformed JSON and outdated schema envelopes', () => {
    window.localStorage.setItem(WORKLOAD_STORAGE_KEY, '{corrupt json!!!');
    const recovered = loadWorkspaceState();
    expect(recovered.recoveredFromCorruptStorage).toBe(true);
    expect(recovered.workloads).toHaveLength(1);
    expect(window.localStorage.getItem(WORKLOAD_STORAGE_KEY)).toBeNull();

    window.localStorage.setItem(
      WORKLOAD_STORAGE_KEY,
      JSON.stringify({ version: 99, bad: true }),
    );
    const recoveredSchema = loadWorkspaceState();
    expect(recoveredSchema.recoveredFromCorruptStorage).toBe(true);
  });
});
