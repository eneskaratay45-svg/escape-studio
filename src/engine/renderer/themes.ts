export const themes = [
  {name:'Original Dark', background:'#040813', ring:'#558fe9', light:'#c4dafa', ball:'#ffbb54'},
  {name:'Neon Cyberpunk', background:'#10091c', ring:'#ab51ec', light:'#55edee', ball:'#fff18c'},
  {name:'Black Hole', background:'#06040a', ring:'#8557bf', light:'#f1d3ad', ball:'#ffe2ab'},
  {name:'Liquid Gold', background:'#100b04', ring:'#ba7f23', light:'#ffdc8a', ball:'#fff2bd'},
  {name:'Ice Galaxy', background:'#04111a', ring:'#3e9bcb', light:'#c9ffff', ball:'#ffe18c'},
  {name:'Blood Moon', background:'#130408', ring:'#a51d42', light:'#ff9b83', ball:'#ffeac4'},
  {name:'Rainbow Escape', background:'#07091a', ring:'#7e52ff', light:'#6efbd9', ball:'#fff18e'},
  {name:'Minimal Satisfying', background:'#07090b', ring:'#a6abb3', light:'#fafcff', ball:'#ffc75a'},
  {name:'Electric Storm', background:'#03091b', ring:'#076be9', light:'#50e7ff', ball:'#ffce72'},
  {name:'Custom', background:'#080a16', ring:'#7177e7', light:'#d8e5ff', ball:'#ffaf67'},
];
export type VisualSettings = {theme:number;background:string;ring:string;light:string;ball:string;bloom:number;particles:number;trail:number;glow:number;camera:string;counter:string;finalText:string;beat:boolean};
export const defaultVisual:VisualSettings={...themes[0],theme:0,bloom:.65,particles:.7,trail:.65,glow:.85,camera:'Otomatik kadraj',counter:'Klasik sayı',finalText:'',beat:true};
export function selectTheme(index:number,current:VisualSettings):VisualSettings {return {...current,...themes[index],theme:index};}

