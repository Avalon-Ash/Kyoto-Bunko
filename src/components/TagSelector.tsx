import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Lang } from '../types';
import { TAG_REGISTRY } from '../data/tags';
import { translate } from '../data/i18n';

interface TagSelectorProps {
  tags: string[];
  activeTag: string | null;
  onSelect: (tag: string | null) => void;
  lang: Lang;
}

// Scroll offsets can be fractional while clientWidth and scrollWidth are rounded.
function scrollEdges(el: HTMLElement) {
  return {
    before: el.scrollLeft > 1,
    after: el.scrollWidth - el.clientWidth - el.scrollLeft > 1,
  };
}

/** Both filter rows share edge indicators, drag handling and keyboard navigation. */
export function FilterRow({ className, label, lang, children, selection }: {
  className: string;
  label: string;
  lang: Lang;
  children: React.ReactNode;
  selection: string | null;
}) {
  const row = React.useRef<HTMLDivElement>(null);
  const drag = React.useRef<{ x: number; left: number; moved: boolean } | null>(null);
  const [edges, setEdges] = React.useState({ before: false, after: false });
  const measure = React.useCallback(() => {
    const el = row.current;
    if (!el) return;
    const { before, after } = scrollEdges(el);
    setEdges(prev => prev.before === before && prev.after === after ? prev : { before, after });
  }, []);

  const reveal = React.useCallback((button: HTMLElement | null) => {
    const el = row.current;
    if (el && el.scrollWidth > el.clientWidth) {
      button?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, []);

  React.useLayoutEffect(() => {
    const el = row.current;
    if (!el) return;
    const refresh = () => {
      reveal(el.querySelector<HTMLElement>('[aria-pressed=true]'));
      measure();
    };
    refresh();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(refresh);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => observer.disconnect();
  }, [measure, reveal, selection, lang]);

  function step(direction: number) {
    const el = row.current;
    if (!el) return;
    const overlap = el.querySelector('button')?.offsetWidth ?? 0;
    el.scrollBy({ left: direction * Math.max(el.clientWidth / 2, el.clientWidth - overlap) });
    // At either end the paging control disappears. Keep focus and Escape in the volume.
    const { before, after } = scrollEdges(el);
    if (direction < 0 && !before) el.querySelector('button')?.focus();
    if (direction > 0 && !after) el.querySelector<HTMLElement>('button:last-child')?.focus();
  }

  return <div className="filter-strip" data-before={edges.before} data-after={edges.after}>
    <button type="button" className="filter-step" disabled={!edges.before} aria-label={translate('filter_prev', lang)}
      onClick={() => step(-1)}><ChevronLeft size={17} /></button>
    <div ref={row} className={className} role="group" aria-label={label} onScroll={measure}
      onFocus={event => {
        if (event.target.matches('button:focus-visible')) reveal(event.target);
      }}
      onKeyDown={event => {
        const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
        if (!keys.includes(event.key) || event.altKey || event.metaKey || event.ctrlKey) return;
        const buttons = Array.from(event.currentTarget.querySelectorAll('button'));
        const at = buttons.indexOf(event.target as HTMLButtonElement);
        if (at < 0) return;
        event.preventDefault();
        const index = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
          : at + (event.key === 'ArrowLeft' ? -1 : 1);
        buttons[index]?.focus();
      }}
      onPointerDown={event => {
        drag.current = event.pointerType === 'mouse' && event.button === 0
          ? { x: event.clientX, left: event.currentTarget.scrollLeft, moved: false } : null;
      }}
      onPointerMove={event => {
        const start = drag.current, el = event.currentTarget;
        if (!start || !event.buttons || el.scrollWidth <= el.clientWidth) return;
        const dx = event.clientX - start.x;
        const dragThreshold = 4; // tolerate a few pixels of movement during a click
        if (!start.moved && Math.abs(dx) < dragThreshold) return;
        if (!start.moved) el.setPointerCapture(event.pointerId);
        start.moved = true;
        el.scrollLeft = start.left - dx;
      }}
      onPointerCancel={() => { drag.current = null; }}
      onClickCapture={event => {
        if (event.detail && drag.current?.moved) event.stopPropagation();
        drag.current = null;
      }}>
      <div className="filter-items">{children}</div>
    </div>
    <button type="button" className="filter-step" disabled={!edges.after} aria-label={translate('filter_next', lang)}
      onClick={() => step(1)}><ChevronRight size={17} /></button>
  </div>;
}

export const TagSelector: React.FC<TagSelectorProps> = ({ tags, activeTag, onSelect, lang }) => {
  if (tags.length === 0) return null;
  return <FilterRow className="tag-selector" label={translate('tag_filter', lang)} lang={lang} selection={activeTag}>
    <button type="button" aria-pressed={!activeTag} onClick={() => onSelect(null)}>{translate('filter_all', lang)}</button>
    {tags.map(tagId => <button type="button" key={tagId} aria-pressed={activeTag === tagId}
      onClick={() => onSelect(activeTag === tagId ? null : tagId)}>{TAG_REGISTRY[tagId]?.label[lang] ?? tagId}</button>)}
  </FilterRow>;
};
