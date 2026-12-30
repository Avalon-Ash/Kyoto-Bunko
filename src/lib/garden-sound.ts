import type { StorageLike } from './saved-spots';

/** Whether the garden outside the window is heard (docs/adr/0067), as this browser's visitor left it. */
export const GARDEN_SOUND_KEY = 'kyoto-bunko:garden-sound';
/** For who has never touched the switch. */
export const GARDEN_SOUND_AT_FIRST = true;

function storage(): StorageLike | null {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

export function readGardenSound(from: StorageLike | null = storage()): boolean {
  try {
    const kept = from?.getItem(GARDEN_SOUND_KEY);
    return kept === 'on' || (kept !== 'off' && GARDEN_SOUND_AT_FIRST);
  } catch { return GARDEN_SOUND_AT_FIRST; }
}

/** Written only once it differs from what a first visit gets, so a later change of GARDEN_SOUND_AT_FIRST reaches whoever never chose. */
export function keepGardenSound(heard: boolean, to: StorageLike | null = storage()): void {
  try { if (heard !== readGardenSound(to)) to?.setItem(GARDEN_SOUND_KEY, heard ? 'on' : 'off'); } catch { /* a private window keeps nothing */ }
}
