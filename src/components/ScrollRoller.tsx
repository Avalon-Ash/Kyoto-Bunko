import type { Ref } from 'react';

/** The roller at either end of an unrolled volume, dressed as the rolls in the box are; decoration only. */
export function ScrollRoller({ ref, end }: { ref?: Ref<HTMLDivElement>; end: 'head' | 'tail' }) {
  return <div ref={ref} className="scroll-roller" data-end={end} aria-hidden="true">
    <span className="roller-end" />
    <span className="roller-paper" />
    <span className="roller-end" />
  </div>;
}
