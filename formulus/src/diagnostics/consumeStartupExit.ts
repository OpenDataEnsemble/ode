import { consumePendingDirtyExit } from './consumeDirtyExit';

// A profile transition remounts the UI inside the same JS runtime.
// Start the heartbeat once, allowing an unmounted listener to hand off to its successor.
let startup: ReturnType<typeof consumePendingDirtyExit> | undefined;
let delivered = false;

export async function consumeStartupExit(active: () => boolean) {
  startup ??= consumePendingDirtyExit();
  const exit = await startup;
  if (delivered || !active()) return null;
  delivered = true;
  return exit;
}
