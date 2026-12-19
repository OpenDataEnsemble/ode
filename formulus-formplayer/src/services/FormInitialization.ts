/** Ownership of initialization within one Formplayer document. */
export class FormInitialization<T extends { operationId?: string }> {
  private current?: { request: T; started: boolean };
  private retired = false;

  accept(request: T): boolean {
    // Mobile opens mount one document per operation. Desktop and the testbed
    // can supply unscoped requests to an existing document.
    if (this.retired || this.current?.request.operationId) return false;
    this.current = { request, started: false };
    return true;
  }

  canStart(request: T): boolean {
    return this.current?.request === request && !this.current.started;
  }

  start(request: T): (() => boolean) | undefined {
    const current = this.current;
    if (current?.request !== request || current.started) return undefined;
    current.started = true;
    return () => this.current === current;
  }

  owns(operationId: string): boolean {
    return this.current?.request.operationId === operationId;
  }

  activate(): void {
    this.retired = false;
  }

  retire(): void {
    this.retired = true;
    this.current = undefined;
  }
}
