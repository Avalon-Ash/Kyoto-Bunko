/** One distant ridge across the endpaper. Keep the foreground clear for the title. */
export function CoverArt() {
  return <svg className="cover-art" viewBox="0 0 520 108" aria-hidden="true" focusable="false" fill="currentColor">
    <circle cx="365" cy="42" r="30" opacity=".82" />
    <path opacity=".16" d="M0 91 Q54 94 105 73 T178 64 C222 77 239 29 276 41 S349 81 400 56 S483 22 520 29 V108 H0Z" />
    <path opacity=".29" d="M85 108 C135 92 133 74 190 75 S263 100 338 65 Q382 44 414 58 T520 43 V108Z" />
    <path opacity=".32" d="M216 108 C271 100 293 84 336 87 S428 76 456 60 T520 47 V108Z" />
    <g fill="none" stroke="currentColor" strokeWidth=".9">
      <path d="M15 96 Q66 96 111 77 T178 69 C222 82 239 34 276 46 S349 86 400 61 S483 27 520 34" opacity=".62" />
      <path d="M128 94 Q176 75 221 85 T338 70 Q382 49 414 63 T520 48 M249 108 Q295 89 339 93 T457 65 Q491 48 520 52" opacity=".75" />
      <path d="M180 103 H289 M307 103 H342 M387 94 H516 M439 88 H486 M116 87 H182 M260 67 H310 M276 62 H328" />
    </g>
    <path fill="var(--art-ground)" opacity=".86" d="M300 42h68a2 2 0 0 1 0 4h-68zM322 50h98a1.5 1.5 0 0 1 0 3h-98zM379 21h50v2h-50z" />
    <path d="M194 31q10-1 15 4 5-8 18-9-12 4-17 12-5-5-16-7M232 15q7 0 11 4 6-5 13-4-8 2-13 7-4-5-11-7M246 33q6-1 10 2 4-5 12-6-8 3-11 9-5-4-11-5" />
  </svg>;
}
