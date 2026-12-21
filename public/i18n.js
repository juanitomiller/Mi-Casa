'use strict';
(()=>{
 const key='micasa-language', nodes=new WeakMap(),attrs=new WeakMap();let dictionary={},language='es',busy=false,queued=false;
 const excluded='script,style,noscript,svg,iframe,.language-toggle,.news-grid,.abstract-draft p[lang="en"],.video-frame';
 const dynamic=(s)=>{
  let m=s.match(/^Datos CNE actualizados por la fuente: (.+)\. La frecuencia de publicación depende de cada organismo\.$/);if(m)return 'CNE source data updated: '+m[1]+'. Publication frequency depends on each agency.';
  m=s.match(/^Portafolio \/ (.+)$/);if(m)return 'Portfolio / '+(dictionary[m[1]]||m[1]);
  m=s.match(/^Última consulta: (.+)$/);if(m)return 'Last checked: '+m[1];
  m=s.match(/^Estimación: ([\d.,]+) litros\/mes$/);if(m)return `Estimate: ${m[1]} litres/month`;
  m=s.match(/^Aproximadamente (.+) litros al día · (.+) litros al mes \((.+) m³\)\.$/);if(m)return `Approximately ${m[1]} litres/day · ${m[2]} litres/month (${m[3]} m³).`;
  return null;
 };
 function applyNode(node){const parent=node.parentElement;if(!parent||parent.closest(excluded))return;const current=node.nodeValue;if(!current||!current.trim())return;let state=nodes.get(node);if(state&&current!==state.rendered)state=null;if(!state)state={source:current,rendered:current};const m=state.source.match(/^(\s*)([\s\S]*?)(\s*)$/);const translated=dictionary[m[2]]||dynamic(m[2]);const target=language==='en'&&translated?m[1]+translated+m[3]:state.source;state.rendered=target;nodes.set(node,state);if(current!==target)node.nodeValue=target}
 function applyAttributes(el){if(el.closest(excluded))return;for(const key of ['placeholder','aria-label','title']){let current=el.getAttribute(key);if(!current)continue;let state=attrs.get(el)||{};let entry=state[key];if(entry&&current!==entry.rendered)entry=null;if(!entry)entry={source:current,rendered:current};const target=language==='en'&&dictionary[entry.source]?dictionary[entry.source]:entry.source;entry.rendered=target;state[key]=entry;attrs.set(el,state);if(current!==target)el.setAttribute(key,target)}}
 function render(){if(busy)return;busy=true;const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);while(walker.nextNode())applyNode(walker.currentNode);document.querySelectorAll('[placeholder],[aria-label],[title]').forEach(applyAttributes);document.documentElement.lang=language;document.querySelectorAll('.language-toggle button').forEach(button=>{const active=button.dataset.language===language;button.setAttribute('aria-pressed',String(active))});busy=false}
 function schedule(){if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;render()})}
 function choose(lang){language=lang;try{localStorage.setItem(key,lang)}catch{}render()}
 document.querySelectorAll('.language-toggle button').forEach(button=>button.addEventListener('click',()=>choose(button.dataset.language)));
 try{language=localStorage.getItem(key)==='en'?'en':'es'}catch{}
 fetch('/i18n-en.json').then(r=>{if(!r.ok)throw Error('translation unavailable');return r.json()}).then(data=>{dictionary=data;document.querySelectorAll('.language-toggle button').forEach(b=>b.disabled=false);render();new MutationObserver(schedule).observe(document.body,{subtree:true,childList:true,characterData:true})}).catch(()=>{document.querySelectorAll('.language-toggle button').forEach(b=>b.disabled=false);language='es';render()});
})();
