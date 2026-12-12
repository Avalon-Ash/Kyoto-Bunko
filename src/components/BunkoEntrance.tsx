import { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, Scroll } from 'lucide-react';
import { translate } from '../data/i18n';
import type { Lang } from '../types';
import { cabinetFor } from '../studies/toji/collection';
import { BUNKO_STAGE } from '../studies/toji/template';
import { mountBunko } from '../studies/toji/study.js';
import '../studies/toji/bunko.css';
import { rollQuad, setUnrollOrigin } from '../lib/unroll';

export interface BunkoPreferences { night: boolean; paused: boolean }
interface Props {
  lang: Lang;
  wardId: string;
  preferences: BunkoPreferences;
  onWardChange: (ward: string) => void;
  /** The lid is open: unroll that ward's volume (from the middle roll in the box, docs/adr/0033). */
  onOpenVolume: (ward: string) => void;
}

/** React owns navigation, language and preferences; the controller owns the canvas. */
export function BunkoEntrance(props: Props) {
  const root=useRef<HTMLDivElement>(null);
  const current=useRef(props);current.current=props;
  const controller=useRef<ReturnType<typeof mountBunko> | null>(null);
  useEffect(()=>{
    const element=root.current;
    if(!element)return;
    // Static source markup only. All ward text is written with textContent.
    element.innerHTML=BUNKO_STAGE;
    const initial=current.current;
    const instance=mountBunko(element,{
      embedded:true,language:initial.lang,wardId:initial.wardId,...initial.preferences,
      onWardChange:ward=>current.current.onWardChange(ward),
      onOpenVolume:(ward,roll)=>{setUnrollOrigin(roll?{quad:rollQuad(roll.axis,roll.halfWidth),source:'box'}:null);current.current.onOpenVolume(ward);},
    });
    controller.current=instance;
    return ()=>{instance.destroy();controller.current=null;element.replaceChildren();};
  },[]);
  useEffect(()=>{controller.current?.setLanguage(props.lang);},[props.lang]);
  useEffect(()=>{controller.current?.setPreferences(props.preferences);},[props.preferences]);
  const t = (key: string) => translate(key, props.lang);
  return <div className="cabinet-frame">
    <div ref={root} className="bunko" data-embedded="true" />
    <div className="cabinet-actions">
      <button type="button" aria-label={t('bunko_prev')} onClick={e => controller.current?.changeCabinet(-1, e.currentTarget)}>
        <ChevronLeft />
      </button>
      <button type="button" className="cabinet-open" onClick={e => controller.current?.openBook(e.currentTarget)}>
        <Scroll size={18} />{t('bunko_open')}<small>{cabinetFor(props.wardId).count} {t('unit_spot')}</small>
      </button>
      <button type="button" aria-label={t('bunko_next')} onClick={e => controller.current?.changeCabinet(1, e.currentTarget)}>
        <ChevronRight />
      </button>
    </div>
  </div>;
}
