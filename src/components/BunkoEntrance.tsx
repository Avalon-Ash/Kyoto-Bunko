import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { translate } from '../data/i18n';
import type { Lang } from '../types';
import { BUNKO_STAGE } from '../studies/toji/template';
import { mountBunko } from '../studies/toji/study.js';
import { CABINETS, cabinetFor } from '../studies/toji/collection';
import '../studies/toji/bunko.css';
import { arrived, opened } from '../lib/opening';
import { rollQuad, setUnrollOrigin } from '../lib/unroll';
import type { Season } from '../data/events/seasons';
import { SeasonPicker, type SeasonStatus } from './SeasonPicker';
import { GardenSwitch } from './GardenSwitch';

/** garden: the garden outside the window may be heard. */
export interface BunkoPreferences { night: boolean; paused: boolean; garden: boolean }
interface Props {
  lang: Lang;
  wardId: string;
  preferences: BunkoPreferences;
  onPreferencesChange: (value: BunkoPreferences) => void;
  /** null: the season Kyoto is in today. */
  season: Season | null;
  onSeasonChange: (season: Season | null) => void;
  onWardChange: (ward: string) => void;
  /** The lid is open: unroll that ward's volume (from the middle roll in the box, docs/adr/0033). */
  onOpenVolume: (ward: string) => void;
}

/** React owns navigation, language and preferences; the controller owns the canvas. */
export function BunkoEntrance(props: Props) {
  const root=useRef<HTMLDivElement>(null);
  const actions=useRef<HTMLDivElement>(null);
  const current=useRef(props);current.current=props;
  const controller=useRef<ReturnType<typeof mountBunko> | null>(null);
  /** Dark from its first paint by night; from then on the controller keeps the class. */
  const [className] = useState(props.preferences.night ? 'bunko night' : 'bunko');
  const [seasonStatus, setSeasonStatus] = useState<SeasonStatus>('idle');
  /** The ward picked from the list, until its box is here. */
  const [goal, setGoal] = useState<string | null>(null);
  useEffect(()=>{
    const element=root.current;
    if(!element)return;
    // Static source markup only. All ward text is written with textContent.
    element.innerHTML=BUNKO_STAGE;
    const initial=current.current;
    const instance=mountBunko(element,{
      embedded:true,language:initial.lang,wardId:initial.wardId,season:initial.season,...initial.preferences,
      controls:()=>actions.current?.children??[],
      onArrive:arrived,seen:opened,
      onState:state=>{
        setSeasonStatus(state.seasonStatus);
        if(state.seasonStatus==='failed'&&state.season!==current.current.season)current.current.onSeasonChange(state.season);
      },
      onWardChange:ward=>{setGoal(null);current.current.onWardChange(ward);},
      onOpenVolume:(ward,roll)=>{setUnrollOrigin(roll?{quad:rollQuad(roll.axis,roll.halfWidth),picture:roll.picture}:null);current.current.onOpenVolume(ward);},
    });
    controller.current=instance;
    return ()=>{instance.destroy();controller.current=null;element.replaceChildren();};
  },[]);
  useEffect(()=>{controller.current?.setLanguage(props.lang);},[props.lang]);
  useEffect(()=>{controller.current?.setPreferences(props.preferences);},[props.preferences]);
  useEffect(()=>{controller.current?.setSeason(props.season);},[props.season]);
  const t = (key: string) => translate(key, props.lang);
  // In the DOM the ways in come before the box and what is set on it, as they stand on the page.
  return <div className="cabinet-frame">
    <div ref={actions} className="cabinet-actions">
      <button type="button" aria-label={t('bunko_prev')} onClick={e => controller.current?.changeCabinet(-1, e.currentTarget)}>
        <ChevronLeft />
      </button>
      <button type="button" aria-label={t('bunko_next')} onClick={e => controller.current?.changeCabinet(1, e.currentTarget)}>
        <ChevronRight />
      </button>
    </div>
    {/* Over the ward's name in the caption (bunko-ui.css): the name itself opens the list of the eleven. */}
    <select className="ward-select" aria-label={t('bunko_pick_ward')} value={goal ?? props.wardId} aria-busy={goal !== null}
      onChange={e => { setGoal(e.target.value); controller.current?.goTo(e.target.value); }}>
      {CABINETS.map(c => <option key={c.id} value={c.id}>{c.names[props.lang]}・{c.landmark.oldName[props.lang]}</option>)}
    </select>
    <button type="button" className="open-box" aria-disabled={goal !== null} onClick={e => { if (goal === null) controller.current?.openBook(e.currentTarget); }}>
      {goal === null ? t('bunko_open').replace('{n}', String(cabinetFor(props.wardId).count)) : t('bunko_fetching').replace('{name}', cabinetFor(goal).names[props.lang])}
    </button>
    <div ref={root} className={className} data-embedded="true" />
    <SeasonPicker lang={props.lang} season={props.season} status={seasonStatus} onChange={props.onSeasonChange} />
    <GardenSwitch lang={props.lang} preferences={props.preferences} onChange={props.onPreferencesChange} />
  </div>;
}
