import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { BookOpen, CalendarRange, ChevronDown } from 'lucide-react';
import { CoverArt } from './CoverArt';
import { ReloadButton } from './ReloadButton';
import { EVENT_OCCURRENCES, loadEvents, type LoadedEvent } from '../data/events/loader';
import { SEASONS, type Season } from '../data/events/seasons';
import { STATUS_RULES, type IsoDate } from '../data/events/types';
import { translate } from '../data/i18n';
import { getSpotLocation } from '../data/municipalities';
import { loadSpotsByWard } from '../data/spots-loader';
import {
  consecutiveRuns, isStale, listSeason, listYear, parseIsoDay, queryRange, seasonBounds, selectCatalogYear, sessionDates,
  tokyoToday,
  validateRange,
  type AlmanacView, type RangeErrorCode, type SeasonalQueryMatch,
} from '../lib/seasonal-query';
import { rectQuad, setUnrollOrigin } from '../lib/unroll';
import type { Lang, WardKey } from '../types';

const BROWSE_OPTIONS = ['year', ...SEASONS] as const;
const OCCURRENCE_YEARS = Object.entries(EVENT_OCCURRENCES)
  .filter(([, occurrences]) => occurrences.length > 0)
  .map(([year]) => Number(year));
const LOCALES: Record<Lang, string> = { zh: 'zh-TW', ja: 'ja-JP' };

type DateRange = NonNullable<AlmanacView['range']>;
type OpenVenue = (wardId: WardKey, venue: { spotId: string; focus: string }) => void;

interface SeasonalCatalog {
  events: LoadedEvent[];
  spotNames: ReadonlyMap<string, string>;
  checkedOn: IsoDate;
}

async function loadCatalog(lang: Lang, year: number | undefined): Promise<SeasonalCatalog> {
  const events = (await loadEvents(lang)).flatMap(event => {
    const occurrences = event.occurrences.filter(occurrence => occurrence.year === year);
    return occurrences.length ? [{ ...event, occurrences }] : [];
  });
  const venues = events.flatMap(event => event.venues).filter(venue => venue.kind === 'spot');
  const wards = new Set(venues.map(venue => venue.wardId));
  const spots = (await Promise.all([...wards].map(ward => loadSpotsByWard(ward, lang)))).flat();
  const spotNames = new Map(spots.map(spot => [spot.id, spot.name]));
  const missingVenue = venues.find(venue => !spotNames.has(venue.spotId));
  if (missingVenue) throw new Error(`Missing event venue name: ${missingVenue.spotId}`);

  const checkedOn = events.flatMap(event => event.occurrences.map(row => row.source.checkedOn)).sort().at(-1) ?? '';
  return { events, spotNames, checkedOn };
}

function calendarDay(date: IsoDate): Date {
  const day = parseIsoDay(date);
  if (!day) throw new Error(`Invalid calendar day: ${date}`);
  return day;
}

function seasonalFormats(lang: Lang) {
  const locale = LOCALES[lang];
  return {
    date: new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }),
    day: new Intl.DateTimeFormat(locale, { month: 'long', day: 'numeric', timeZone: 'UTC' }),
    month: new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }),
    list: new Intl.ListFormat(locale, { type: 'unit' }),
    number: new Intl.NumberFormat(locale, { useGrouping: false }),
  };
}

function formatDateRange({ from, to }: DateRange, format: Intl.DateTimeFormat): string {
  return `${format.format(calendarDay(from))} – ${format.format(calendarDay(to))}`;
}

/** The dates as runs of consecutive days, one tag each; the year is left out where it is the catalogue's (the title says it). */
function DateRuns({ dates, year, formats }: {
  dates: IsoDate[];
  year: number;
  formats: ReturnType<typeof seasonalFormats>;
}) {
  return (
    <ul className="seasonal-dates">
      {consecutiveRuns(dates).map(({ from, to }) => {
        const [start, end] = [calendarDay(from), calendarDay(to)];
        const format = start.getUTCFullYear() === year && end.getUTCFullYear() === year ? formats.day : formats.date;
        return (
          <li key={from}>
            <time dateTime={from}>{from === to ? format.format(start) : `${format.format(start)}–${format.format(end)}`}</time>
          </li>
        );
      })}
    </ul>
  );
}

function seasonRangeLabel(year: number, season: Season, number: Intl.NumberFormat): string | undefined {
  const { from, to } = seasonBounds(year, season);
  const days = [calendarDay(from), calendarDay(to)];
  if (days[0].getUTCFullYear() === days[1].getUTCFullYear()) return undefined;
  return days.map(day => `${number.format(day.getUTCFullYear())}/${number.format(day.getUTCMonth() + 1)}`).join('–');
}

function SeasonalEntry({ match, lang, today, spotNames, formats, onOpenVenue }: {
  match: SeasonalQueryMatch<LoadedEvent>;
  lang: Lang;
  today: IsoDate;
  spotNames: SeasonalCatalog['spotNames'];
  formats: ReturnType<typeof seasonalFormats>;
  onOpenVenue: OpenVenue;
}) {
  const { event, occurrence, dates, fullPeriod } = match;
  const rule = STATUS_RULES[occurrence.status];
  const summary = occurrence.basis === 'usual' ? rule.usualSummary ?? rule.summary : rule.summary;
  const showDates = rule.dateQuery === 'with-sessions' && dates.length > 0;
  const matchedDays = new Set(dates);
  const times = showDates ? occurrence.sessions.flatMap(session => {
    if (!session.hours) return [];
    const days = sessionDates(session).filter(date => matchedDays.has(date));
    return days.length ? [{ days, ...session.hours }] : [];
  }) : [];
  const access = [];
  if (occurrence.admission !== 'unknown') access.push(translate(`seasonal_admission_${occurrence.admission}`, lang));
  if (occurrence.reservation === 'required') access.push(translate('reservation', lang));

  // A venue that is a place opens its ward's volume; a venue that is only a ward stays text (there is no card to show).
  const venues = new Map(event.venues.map(venue => {
    const location = getSpotLocation(venue);
    const city = location.city[lang];
    if (venue.kind === 'ward') return [location.ward?.[lang] ?? city, undefined] as const;
    const name = spotNames.get(venue.spotId) ?? venue.spotId;
    return [location.isNearby ? `${name}（${city}）` : name, venue] as const;
  }));

  return (
    <li className="seasonal-entry">
      <h3>{event.name}</h3>
      <p className="ui-muted">{formats.list.formatToParts([...venues.keys()]).map((part, index) => {
        const place = part.type === 'element' ? venues.get(part.value) : undefined;
        if (!place) return part.value;
        const focus = `${event.id}/${place.spotId}`;
        return (
          <button key={index} className="seasonal-venue" type="button" data-venue-key={focus}
            aria-label={translate('seasonal_open_venue', lang).replace('{name}', part.value)}
            onClick={click => {
              setUnrollOrigin({ quad: rectQuad(click.currentTarget.getBoundingClientRect()) });
              onOpenVenue(place.wardId, { spotId: place.spotId, focus });
            }}>
            <BookOpen size={16} aria-hidden="true" />{part.value}
          </button>
        );
      })}</p>
      <p>{event.desc}</p>
      <p className="seasonal-status">
        <span>{translate(`seasonal_status_${summary}`, lang)}</span>
        {isStale(occurrence.source.checkedOn, today) && (
          <span>{translate('seasonal_stale', lang)}</span>
        )}
      </p>
      {summary === 'usual-months' && (
        <p>{translate('seasonal_usual_months', lang).replace('{months}', formats.list.format(
          event.usualMonths.map(month => formats.month.format(new Date(Date.UTC(occurrence.year, month - 1, 1)))),
        ))}</p>
      )}
      {showDates && <DateRuns dates={dates} year={occurrence.year} formats={formats} />}
      {showDates && fullPeriod && <p className="ui-muted"><small>{translate('seasonal_full_period', lang)
        .replace('{dates}', formatDateRange(fullPeriod, formats.date))}</small></p>}
      {times.map(({ days, open, close }, index) => (
        <div key={index} className="seasonal-time">
          {days.length !== dates.length && <DateRuns dates={days} year={occurrence.year} formats={formats} />}
          <p><time dateTime={open}>{open}</time>–<time dateTime={close}>{close}</time></p>
        </div>
      ))}
      {access.length > 0 && <p className="ui-muted"><small>{formats.list.format(access)}</small></p>}
      <p className="ui-muted"><small>{translate('seasonal_organizer', lang)
        .replace('{name}', event.organizer)}</small></p>
      {event.note && <p className="ui-muted"><small>{event.note}</small></p>}
      <a className="seasonal-official" href={event.officialUrl} target="_blank" rel="noopener"
        aria-label={translate('seasonal_official_event', lang).replace('{name}', event.name)}>
        {translate('seasonal_official', lang)} <span aria-hidden="true">↗</span>
      </a>
    </li>
  );
}

export function SeasonalView({ lang, view, onViewChange, returnFocusId, onOpenVenue }: {
  lang: Lang;
  view: AlmanacView;
  onViewChange: (view: AlmanacView) => void;
  returnFocusId: string | null;
  onOpenVenue: OpenVenue;
}) {
  const today = tokyoToday(new Date());
  const year = selectCatalogYear(today, OCCURRENCE_YEARS);
  const { browse, range } = view;
  const [draft, setDraft] = useState<DateRange>(() => range ?? { from: '', to: '' });
  const { from, to } = draft;
  // Open on the way back when a range is on; afterwards the reader's own.
  const [rangeOpen] = useState(range !== null);
  const [error, setError] = useState<RangeErrorCode | null>(null);
  const [catalog, setCatalog] = useState<{ lang: Lang; year: number | undefined; data: SeasonalCatalog | null } | null>(null);
  const id = useId();

  useEffect(() => {
    let current = true;
    loadCatalog(lang, year).then(data => {
      if (current) setCatalog({ lang, year, data });
    }).catch((error: unknown) => {
      if (current) {
        console.error(error);
        setCatalog({ lang, year, data: null });
      }
    });
    return () => { current = false; };
  }, [lang, year]);

  const currentCatalog = catalog?.lang === lang && catalog.year === year ? catalog : null;
  const data = currentCatalog?.data;
  // Back from a venue: focus it again, once, when the catalogue has arrived.
  const rootRef = useRef<HTMLElement>(null);
  const focusPending = useRef(returnFocusId);
  useEffect(() => {
    if (!data || !focusPending.current) return;
    const target = rootRef.current?.querySelector<HTMLElement>(`[data-venue-key="${focusPending.current}"]`);
    focusPending.current = null;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'center' });
  }, [data]);

  const t = (key: string) => translate(key, lang);
  const formats = seasonalFormats(lang);
  const matches = data && year !== undefined ? (range
    ? queryRange(data.events, range.from, range.to)
    : browse === 'year' ? listYear(data.events, year) : listSeason(data.events, year, browse)) : [];

  function submitRange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = validateRange(from, to);
    setError(validation);
    // A refused range drops the last one too, or its results would still be listed under the error.
    onViewChange({ browse, range: validation ? null : draft });
    if (validation) {
      const field = event.currentTarget.elements.namedItem(from ? 'to' : 'from');
      if (field instanceof HTMLInputElement) field.focus();
    }
  }

  function changeDate(field: keyof DateRange, value: IsoDate) {
    setDraft(previous => ({ ...previous, [field]: value }));
    setError(null);
    if (!value) onViewChange({ browse, range: null });
  }

  function clearRange(next = browse) {
    setDraft({ from: '', to: '' });
    onViewChange({ browse: next, range: null });
    setError(null);
  }

  const errorId = `${id}-range-error`;
  const fromInvalid = error === 'invalid-date' && !from;
  const toInvalid = error === 'end-before-start' || (error === 'invalid-date' && !to);
  const emptyKey = range ? 'seasonal_empty_range' : browse === 'year' ? 'seasonal_empty_year' : 'seasonal_empty_season';

  return (
    <section ref={rootRef} className="bunko-index seasonal-index" aria-labelledby={`${id}-title`}>
      <header className="index-heading">
        <CoverArt />
        <h2 id={`${id}-title`}>
          {year === undefined ? t('mode_seasonal') : t('seasonal_title').replace('{year}', formats.number.format(year))}
        </h2>
        {data && year !== undefined && <p className="index-caption">{t('seasonal_caption')
          .replace('{n}', formats.number.format(data.events.length)).replace('{date}', data.checkedOn)}</p>}
      </header>
      <section className="seasonal-filters">
        <h3 className="sr-only" id={`${id}-seasons`}>{t('seasonal_seasons')}</h3>
        <div className="seasonal-controls" role="group" aria-labelledby={`${id}-seasons`}>
          {BROWSE_OPTIONS.map(key => {
            const label = key === 'year' || year === undefined ? undefined : seasonRangeLabel(year, key, formats.number);
            return (
              <button key={key} className="ui-button" type="button" aria-pressed={!range && key === browse}
                onClick={() => clearRange(key)}>
                {t(`seasonal_${key}`)}{label && <small>{label}</small>}
              </button>
            );
          })}
        </div>
      </section>

      <details className="seasonal-range" open={rangeOpen}>
        <summary id={`${id}-range`}><CalendarRange size={18} />{t('seasonal_range')}<ChevronDown size={16} /></summary>
        <form aria-labelledby={`${id}-range`} noValidate onSubmit={submitRange}>
          <div className="seasonal-fields">
            <label htmlFor={`${id}-from`}>{t('seasonal_from')}
              <input id={`${id}-from`} name="from" type="date" value={from} required
                aria-invalid={fromInvalid} aria-describedby={fromInvalid ? errorId : undefined}
                onChange={event => changeDate('from', event.target.value)} />
            </label>
            <label htmlFor={`${id}-to`}>{t('seasonal_to')}
              <input id={`${id}-to`} name="to" type="date" value={to} required
                aria-invalid={toInvalid} aria-describedby={toInvalid ? errorId : undefined}
                onChange={event => changeDate('to', event.target.value)} />
            </label>
          </div>
          {error && <p className="seasonal-error" id={errorId} role="alert">{t(`seasonal_error_${error}`)}</p>}
          <div className="seasonal-controls seasonal-actions">
            <button className="ui-button" type="submit">{t('seasonal_search')}</button>
            <button className="ui-button" type="button" onClick={() => clearRange()}>{t('seasonal_clear')}</button>
          </div>
        </form>
      </details>

      <section className="index-group" aria-labelledby={`${id}-results`}>
        <div className="seasonal-summary">
          <h3 id={`${id}-results`}>{range
            ? formatDateRange(range, formats.date)
            : t(`seasonal_${browse}`)}</h3>
          <p className="ui-muted seasonal-result-summary" role="status">
            {data === null ? t('seasonal_load_failed') : !data ? t('loading')
              : matches.length ? t('seasonal_result_count').replace('{n}', formats.number.format(matches.length))
                : t(emptyKey)}
          </p>
          {data === null && <ReloadButton t={t} />}
        </div>
        {data && matches.length > 0 && (
          <ul className="seasonal-results" role="list">
            {matches.map(match => (
              <SeasonalEntry key={`${match.event.id}:${match.occurrence.year}`} match={match} lang={lang}
                today={today} spotNames={data.spotNames} formats={formats} onOpenVenue={onOpenVenue} />
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}
