import type { FormCompletionResult } from '../webview/FormulusInterfaceDefinition';

type Opening = {
  formType: string;
  timer?: ReturnType<typeof setTimeout>;
};

type OpenCallbacks<T> = {
  loadSpecs: () => Promise<readonly T[]>;
  mount: (spec: T) => void;
  getInitializer: (isLive: () => boolean) => (() => Promise<void>) | undefined;
  showFailure: (title: string, message: string) => void;
};

/** Owns native opening work for the lifetime of one profile host. */
export class FormplayerOpenings {
  private readonly openings = new Map<string, Opening>();

  constructor(
    private readonly settle: (id: string, result: FormCompletionResult) => void,
  ) {}

  isLive(id: string): boolean {
    return this.openings.has(id);
  }

  async open<T extends { id: string }>(
    id: string,
    formType: string,
    { loadSpecs, mount, getInitializer, showFailure }: OpenCallbacks<T>,
  ): Promise<void> {
    if (this.isLive(id)) return;
    const opening: Opening = { formType };
    this.openings.set(id, opening);
    const isLive = () => this.openings.get(id) === opening;
    const fail = (title: string, message: string) => {
      if (isLive() && this.retire(id, 'error', message)) {
        showFailure(title, message);
      }
    };

    try {
      const specs = await loadSpecs();
      if (!isLive()) return;
      if (specs.length === 0) {
        fail(
          'No Forms Available',
          'No forms are available. Please sync forms first.',
        );
        return;
      }
      const spec = specs.find(candidate => candidate.id === formType);
      if (!spec) {
        fail(
          'Form Not Found',
          `Form "${formType}" not found. Please sync forms first.`,
        );
        return;
      }

      mount(spec);

      let retries = 0;
      const waitForModal = () => {
        if (!isLive()) return;
        if (getInitializer(isLive)) {
          opening.timer = setTimeout(() => {
            if (!isLive()) return;
            opening.timer = undefined;
            const initialize = getInitializer(isLive);
            if (initialize) {
              void initialize().catch(error =>
                fail('Error', `Failed to open form: ${String(error)}`),
              );
            } else {
              // The ref may have detached during the delay. Use the remaining
              // polling budget and apply the delay to any replacement handle.
              pollAgain();
            }
          }, 200);
        } else {
          pollAgain();
        }
      };
      const pollAgain = () => {
        if (!isLive()) return;
        if (retries >= 20) {
          fail('Error', 'The form could not be opened. Please try again.');
          return;
        }
        retries += 1;
        opening.timer = setTimeout(waitForModal, 100);
      };
      waitForModal();
    } catch (error) {
      fail(
        'Error',
        `Failed to open form: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  close(id: string): boolean {
    return this.retire(id, 'cancelled', 'Form was closed without submission');
  }

  dispose(): void {
    for (const id of this.openings.keys()) this.close(id);
  }

  private retire(
    id: string,
    status: 'error' | 'cancelled',
    message: string,
  ): boolean {
    const opening = this.openings.get(id);
    if (!opening) return false;
    this.openings.delete(id);
    if (opening.timer !== undefined) clearTimeout(opening.timer);
    this.settle(id, { status, formType: opening.formType, message });
    return true;
  }
}
