import { useEffect } from 'react';

type PaintStage = 'picker' | 'render';
type Stage = PaintStage | 'pickerPending' | 'choice' | 'initialized' | 'failed';

export function reportFormOpening(
  operationId: string | undefined,
  stage: Stage,
  draftReadMs?: number,
): void {
  if (!operationId) return;
  try {
    window.ReactNativeWebView?.postMessage(
      JSON.stringify({
        type: '__odeFormOpening',
        operationId,
        stage,
        draftReadMs,
      }),
    );
  } catch {
    // Diagnostics must not interrupt form initialization or user actions.
  }
}

export function readDraftForOpening<T>(
  operationId: string | undefined,
  readDraft: () => T | null,
): T | null {
  if (!operationId) return readDraft();
  const started = performance.now();
  const draft = readDraft();
  // A missing draft leaves the picker open and its trace waiting for a choice.
  if (draft !== null) {
    reportFormOpening(
      operationId,
      'choice',
      Math.round(performance.now() - started),
    );
  }
  return draft;
}

export function FormOpeningPaintMark({
  operationId,
  stage,
  isCurrent,
}: {
  operationId?: string;
  stage: PaintStage;
  isCurrent?: (operationId: string) => boolean;
}) {
  useEffect(() => {
    if (!operationId) return;

    // Two callbacks give the committed branch a paint opportunity. They
    // cannot confirm when the device compositor actually displays the frame.
    let secondFrame: number | undefined;
    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => {
        if (isCurrent?.(operationId) ?? true)
          reportFormOpening(operationId, stage);
      });
    });
    return () => {
      cancelAnimationFrame(firstFrame);
      if (secondFrame !== undefined) cancelAnimationFrame(secondFrame);
    };
  }, [operationId, stage, isCurrent]);

  return null;
}
