import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CalculateApiRequest,
  CostCalculationResult,
  CreateLeadResponse,
  IntakeResponse,
  WorkloadLineInput,
} from '@meterline/shared';
import {
  clearWorkspaceState,
  loadWorkspaceState,
  saveWorkspaceState,
} from '../lib/storage.js';
import {
  createDefaultAssumptionsForm,
  createDefaultWorkloadRow,
  toEditableIntakeDraft,
  validateAssumptionsForm,
  validateEditableIntakeDraft,
  validateWorkloadRow,
} from '../lib/validation.js';
import {
  ApiClientError,
  calculateWorkloadCosts,
  extractWorkloadsFromDescription,
} from '../services/apiClient.js';
import type {
  AssumptionsFieldErrors,
  EditableIntakeDraft,
  OptimizationAssumptionsForm,
  WorkloadFieldErrors,
  WorkloadFormRow,
} from '../types/workload.js';

export type ActiveView = 'builder' | 'results';

export interface IntakeReviewState {
  metadata: {
    provider: string;
    model: string;
    promptVersion: string;
    warnings: string[];
  };
  drafts: EditableIntakeDraft[];
}

export function useMeterlineApp() {
  const initialStateRef = useRef<ReturnType<typeof loadWorkspaceState> | null>(null);
  if (initialStateRef.current === null) {
    initialStateRef.current = loadWorkspaceState();
  }

  const [activeView, setActiveView] = useState<ActiveView>('builder');
  const [workloads, setWorkloads] = useState<WorkloadFormRow[]>(
    () => initialStateRef.current!.workloads,
  );
  const [assumptions, setAssumptions] = useState<OptimizationAssumptionsForm>(
    () => initialStateRef.current!.assumptions,
  );
  const [storageRecoveryNotice, setStorageRecoveryNotice] = useState<boolean>(
    () => initialStateRef.current!.recoveredFromCorruptStorage,
  );

  const [rowErrors, setRowErrors] = useState<Record<string, WorkloadFieldErrors>>({});
  const [assumptionsErrors, setAssumptionsErrors] =
    useState<AssumptionsFieldErrors>({});
  const [builderFormError, setBuilderFormError] = useState<string | null>(null);

  const [isCalculating, setIsCalculating] = useState(false);
  const calculatingRef = useRef(false);
  const [calculationError, setCalculationError] = useState<string | null>(null);
  const [calculationResult, setCalculationResult] =
    useState<CostCalculationResult | null>(null);
  const [lastCalculationRequest, setLastCalculationRequest] =
    useState<CalculateApiRequest | null>(null);
  const [savedReportResult, setSavedReportResult] =
    useState<CreateLeadResponse | null>(null);

  const [intakeDescription, setIntakeDescription] = useState('');
  const [isExtracting, setIsExtracting] = useState(false);
  const extractingRef = useRef(false);
  const [intakeError, setIntakeError] = useState<string | null>(null);
  const [intakeReview, setIntakeReview] = useState<IntakeReviewState | null>(null);
  const [intakeDraftErrors, setIntakeDraftErrors] = useState<
    Record<string, WorkloadFieldErrors>
  >({});

  // Persist manual workloads & calculation assumptions cleanly on every change
  useEffect(() => {
    saveWorkspaceState(workloads, assumptions);
  }, [workloads, assumptions]);

  const addWorkload = useCallback(() => {
    setBuilderFormError(null);
    setWorkloads((prev) => {
      if (prev.length >= 25) {
        return prev;
      }
      return [...prev, createDefaultWorkloadRow(prev.length + 1)];
    });
  }, []);

  const removeWorkload = useCallback((id: string) => {
    setBuilderFormError(null);
    setWorkloads((prev) => prev.filter((w) => w.id !== id));
    setRowErrors((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, []);

  const updateWorkload = useCallback(
    (id: string, patch: Partial<WorkloadFormRow>) => {
      setBuilderFormError(null);
      setCalculationError(null);
      setWorkloads((prev) =>
        prev.map((row) => (row.id === id ? { ...row, ...patch } : row)),
      );
      setRowErrors((prev) => {
        if (!prev[id]) {
          return prev;
        }
        const nextRowErrors = { ...prev[id] };
        for (const k of Object.keys(patch)) {
          delete nextRowErrors[k as keyof WorkloadFieldErrors];
        }
        return { ...prev, [id]: nextRowErrors };
      });
    },
    [],
  );

  const updateAssumptions = useCallback(
    (patch: Partial<OptimizationAssumptionsForm>) => {
      setCalculationError(null);
      setAssumptions((prev) => ({ ...prev, ...patch }));
      setAssumptionsErrors((prev) => {
        const next = { ...prev };
        for (const k of Object.keys(patch)) {
          if (k in next) {
            delete next[k as keyof AssumptionsFieldErrors];
          }
        }
        return next;
      });
    },
    [],
  );

  const resetSavedWorkloads = useCallback(() => {
    clearWorkspaceState();
    const freshRow = createDefaultWorkloadRow(1);
    const freshAssumptions = createDefaultAssumptionsForm();
    setWorkloads([freshRow]);
    setAssumptions(freshAssumptions);
    setRowErrors({});
    setAssumptionsErrors({});
    setBuilderFormError(null);
    setCalculationError(null);
    setCalculationResult(null);
    setLastCalculationRequest(null);
    setSavedReportResult(null);
    setStorageRecoveryNotice(false);
    setActiveView('builder');
  }, []);

  const dismissStorageNotice = useCallback(() => {
    setStorageRecoveryNotice(false);
  }, []);

  const submitCalculation = useCallback(async () => {
    if (calculatingRef.current) {
      return;
    }

    setBuilderFormError(null);
    setCalculationError(null);

    if (workloads.length === 0) {
      setBuilderFormError(
        'Add at least one workload line (or extract one from plain English) before calculating.',
      );
      return;
    }

    const nextRowErrors: Record<string, WorkloadFieldErrors> = {};
    const validWorkloads: WorkloadLineInput[] = [];

    for (const row of workloads) {
      const res = validateWorkloadRow(row);
      if (res.validInput) {
        validWorkloads.push(res.validInput);
      } else {
        nextRowErrors[row.id] = res.errors;
      }
    }

    const assumptionsValidation = validateAssumptionsForm(assumptions);
    setRowErrors(nextRowErrors);
    setAssumptionsErrors(assumptionsValidation.errors);

    if (
      Object.keys(nextRowErrors).length > 0 ||
      !assumptionsValidation.validAssumptions
    ) {
      setBuilderFormError(
        'Fix the highlighted validation errors before calculating your cost analysis.',
      );
      return;
    }

    calculatingRef.current = true;
    setIsCalculating(true);

    const payload: CalculateApiRequest = {
      workloads: validWorkloads,
      assumptions: assumptionsValidation.validAssumptions,
      pricingAsOf: assumptionsValidation.validAssumptions.pricingAsOf,
    };

    try {
      const result = await calculateWorkloadCosts(payload);
      setLastCalculationRequest(payload);
      setCalculationResult(result);
      setSavedReportResult(null);
      setActiveView('results');
    } catch (err) {
      if (err instanceof ApiClientError) {
        const detailText =
          err.issues.length > 0
            ? ` (${err.issues.map((i) => `${i.path}: ${i.message}`).join('; ')})`
            : '';
        setCalculationError(`${err.message}${detailText}`);
      } else {
        setCalculationError(
          'An unexpected error occurred while calculating costs. Your workload inputs have been preserved.',
        );
      }
    } finally {
      calculatingRef.current = false;
      setIsCalculating(false);
    }
  }, [assumptions, workloads]);

  const submitIntake = useCallback(
    async (rawDescription?: string) => {
      if (extractingRef.current) {
        return;
      }
      const text = (rawDescription ?? intakeDescription).trim();
      setIntakeError(null);

      if (!text) {
        setIntakeError('Describe your LLM workload before running extraction.');
        return;
      }
      if (text.length > 2000) {
        setIntakeError(
          'Description must be 2,000 characters or fewer to protect API bounds.',
        );
        return;
      }

      extractingRef.current = true;
      setIsExtracting(true);

      try {
        const response: IntakeResponse =
          await extractWorkloadsFromDescription(text);
        setIntakeReview({
          metadata: {
            provider: response.provider,
            model: response.model,
            promptVersion: response.promptVersion,
            warnings: response.warnings,
          },
          drafts: response.workloads.map(toEditableIntakeDraft),
        });
        setIntakeDraftErrors({});
      } catch (err) {
        if (err instanceof ApiClientError) {
          setIntakeError(err.message);
        } else {
          setIntakeError(
            'Unable to extract workloads right now. You can continue using the manual workload builder below.',
          );
        }
      } finally {
        extractingRef.current = false;
        setIsExtracting(false);
      }
    },
    [intakeDescription],
  );

  const updateIntakeDraft = useCallback(
    (id: string, patch: Partial<EditableIntakeDraft>) => {
      setIntakeReview((prev) => {
        if (!prev) {
          return prev;
        }
        return {
          ...prev,
          drafts: prev.drafts.map((d) =>
            d.id === id ? { ...d, ...patch } : d,
          ),
        };
      });
      setIntakeDraftErrors((prev) => {
        if (!prev[id]) {
          return prev;
        }
        const nextDraftErrors = { ...prev[id] };
        for (const k of Object.keys(patch)) {
          delete nextDraftErrors[k as keyof WorkloadFieldErrors];
        }
        return { ...prev, [id]: nextDraftErrors };
      });
    },
    [],
  );

  const discardIntakeDraft = useCallback((id: string) => {
    setIntakeReview((prev) => {
      if (!prev) {
        return prev;
      }
      const remaining = prev.drafts.filter((d) => d.id !== id);
      return remaining.length > 0 ? { ...prev, drafts: remaining } : null;
    });
  }, []);

  const clearIntakeReview = useCallback(() => {
    setIntakeReview(null);
    setIntakeDraftErrors({});
  }, []);

  const addIntakeDraftToWorkloads = useCallback(
    (id: string) => {
      if (!intakeReview) {
        return;
      }
      const target = intakeReview.drafts.find((d) => d.id === id);
      if (!target) {
        return;
      }

      const validation = validateEditableIntakeDraft(target);
      if (!validation.workloadRow) {
        setIntakeDraftErrors((prev) => ({
          ...prev,
          [id]: validation.errors,
        }));
        return;
      }

      const addedRow = validation.workloadRow;
      setWorkloads((prev) => {
        if (prev.length >= 25) {
          setBuilderFormError('Maximum of 25 workload lines reached.');
          return prev;
        }
        return [...prev, addedRow];
      });
      setBuilderFormError(null);
      discardIntakeDraft(id);
    },
    [discardIntakeDraft, intakeReview],
  );

  return {
    activeView,
    setActiveView,
    workloads,
    assumptions,
    storageRecoveryNotice,
    dismissStorageNotice,
    rowErrors,
    assumptionsErrors,
    builderFormError,
    isCalculating,
    calculationError,
    calculationResult,
    lastCalculationRequest,
    savedReportResult,
    setSavedReportResult,
    addWorkload,
    removeWorkload,
    updateWorkload,
    updateAssumptions,
    resetSavedWorkloads,
    submitCalculation,
    intakeDescription,
    setIntakeDescription,
    isExtracting,
    intakeError,
    intakeReview,
    intakeDraftErrors,
    submitIntake,
    updateIntakeDraft,
    discardIntakeDraft,
    clearIntakeReview,
    addIntakeDraftToWorkloads,
  };
}
