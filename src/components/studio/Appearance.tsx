import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import {themes,type VisualSettings} from '../../engine/renderer/themes';

export function ThemePicker({visual,choose}:{visual:VisualSettings;choose:(i:number)=>void}) {
 const pages=[[0,1,3],[2,4,5],[6,7,8],[9]];
 const [page,setPage]=useState(0);
 return <section className="settings-section"><div className="section-row"><h2>Görsel tema</h2><span className="pager"><button aria-label="Önceki temalar" onClick={()=>setPage((page+3)%4)}><ChevronLeft/></button><button aria-label="Sonraki temalar" onClick={()=>setPage((page+1)%4)}><ChevronRight/></button></span></div>
 <div className="theme-list">{pages[page].map(id=><button className={'theme-card '+(visual.theme===id?'chosen':'')} onClick={()=>choose(id)} aria-pressed={visual.theme===id} key={id}>
 <span className="theme-art" style={{'--tone':themes[id].ring,'--shine':themes[id].light,'--ground':themes[id].background} as CSSProperties}><i/>{visual.theme===id&&<b><Check size={11}/></b>}</span><span>{themes[id].name}</span></button>)}</div></section>;
}

