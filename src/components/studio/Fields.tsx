import {ChevronDown} from 'lucide-react';
import {useState, type ReactNode} from 'react';
import {Input} from '../ui/input';
export function Select({label,value,options,onChange,disabled}:{label:string;value:string|number;options:(string|number|[string|number,string])[];onChange:(s:string)=>void;disabled?:boolean}){
 return <label className="field"><span>{label}</span><span className="select-wrap"><select value={value} onChange={e=>onChange(e.target.value)} disabled={disabled}>{options.map(item=>{const [key,name]=Array.isArray(item)?item:[item,item];return <option key={key} value={key}>{name}</option>})}</select><ChevronDown size={14}/></span></label>;
}
export function Numeric({label,value,onChange,min,max,step=1}:{label:string;value:number;onChange:(n:number)=>void;min:number;max:number;step?:number}){
 const [draft,setDraft]=useState<string|null>(null);
 function commit(){
   if(draft!==null && draft.trim()!=='' && Number.isFinite(Number(draft))){
     const next=Math.min(max,Math.max(min,Number(draft)));
     onChange(step===1?Math.round(next):next);
   }
   setDraft(null);
 }
 return <label className="number-field"><span>{label}</span><Input type="number" value={draft??value} min={min} max={max} step={step} onChange={e=>setDraft(e.target.value)} onBlur={commit} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}/></label>;
}
export function Toggle({label,value,onChange}:{label:string;value:boolean;onChange:(next:boolean)=>void}){return <label className="toggle-field"><span>{label}</span><input type="checkbox" checked={value} onChange={e=>onChange(e.target.checked)}/></label>}
export function Group({name,children}:{name:string;children:ReactNode}){return <details className="group"><summary>{name}<ChevronDown size={15}/></summary><div>{children}</div></details>;}

