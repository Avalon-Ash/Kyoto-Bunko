import type { Ref } from 'react';

/** The tail's paper cylinder, gold collars and spindle ends; decoration only. */
export function ScrollRoller({ ref }: { ref?: Ref<HTMLDivElement> }) {
  return <div ref={ref} className="scroll-roller" aria-hidden="true">
    <span className="roller-end" />
    <span className="roller-paper" />
    <span className="roller-end" />
  </div>;
}
