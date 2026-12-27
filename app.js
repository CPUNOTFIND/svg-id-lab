'use strict';
(() => {
  const V=globalThis.VectorScope, $=id=>document.getElementById(id);
  let entries=[], selected=null, next=1, result=V.analyze([]), isDemo=false, toastTimer=0;
  let dark=matchMedia('(prefers-color-scheme: dark)').matches;
  try{const pref=localStorage.getItem('vector-scope-theme');if(pref!==null)dark=pref==='dark'}catch{}
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
  const makeButton=(text,title,action,disabled=false)=>{const b=el('button','',text);b.type='button';b.title=title;b.setAttribute('aria-label',title);b.dataset.action=action;b.disabled=disabled;return b};
  function sample(name, colors, shape='round') {
    const path=shape==='round'?'<rect x="20" y="10" width="80" height="80" rx="26" fill="url(#paint)"/>':'<path d="M60 7 102 30 102 70 60 93 18 70 18 30Z" fill="url(#paint)"/>';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 100" role="img" aria-labelledby="name"><title id="name">'+V.escape(name)+'</title><defs><linearGradient id="paint" x1="0" y1="0" x2="1" y2="1" gradientUnits="objectBoundingBox"><stop offset="0" stop-color="'+colors[0]+'"/><stop offset="1" stop-color="'+colors[1]+'"/></linearGradient></defs>'+path+'<path d="M36 35h15l9 13 9-13h15M60 48v20" fill="none" stroke="#fff" stroke-opacity=".9" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }
  function notify(msg){
    clearTimeout(toastTimer);$('toast').textContent=msg;$('toast').dataset.on='true';
    toastTimer=setTimeout(()=>$('toast').dataset.on='false',3500);
  }
  function setTheme(){
    document.documentElement.dataset.theme=dark?'dark':'light';
    $('theme').textContent=dark?'Light mode':'Dark mode';$('theme').setAttribute('aria-label',dark?'Switch to light theme':'Switch to dark theme');
    try{localStorage.setItem('vector-scope-theme',dark?'dark':'light')}catch{}
  }
  function chosen(){return entries.find(e=>e.key===selected)||null}
  function syncEditor(){
    const e=chosen();
    $('editor-title').textContent=e?'Edit '+e.key:'Paste a vector';
    $('source-name').value=e?e.name:'';
    $('source-svg').value=e?e.source:'';
    $('update-source').disabled=!e;
    $('export-svg').disabled=!(e&&V.fix(e.parsed,e.key));
  }
  function add(name,source,rerender=true) {
    if(entries.length>=V.LIMIT.instances){notify('Up to '+V.LIMIT.instances+' instances can be compared at once.');return false}
    if(!String(source).trim()){notify('Paste or select an SVG first.');return false}
    if(source.length>V.LIMIT.chars){notify('Skipped '+name+': SVG is larger than the local input limit.');return false}
    const key='i'+next++;
    entries.push({key,name:String(name||'SVG '+key).slice(0,70),source,parsed:V.parse(source),hidden:false});
    selected=key;isDemo=false;
    if(rerender){render();syncEditor()}
    return true;
  }
  function loadDemo(confirmReplace=true){
    if(confirmReplace&&entries.length&&!isDemo&&!confirm('Replace the current local test instances with the example?'))return;
    entries=[];selected=null;next=1;
    add('Sunset.svg',sample('Sunset',['#ffd480','#e94b58']),false);
    add('Lagoon.svg',sample('Lagoon',['#9bf3e0','#246dd4']),false);
    add('Lagoon repeated',sample('Lagoon',['#9bf3e0','#246dd4']),false);
    selected=entries[1].key;isDemo=true;
    render();syncEditor();
  }
  function select(key){selected=key;syncEditor();renderList()}
  function changes(key,action){
    const i=entries.findIndex(x=>x.key===key);
    if(i<0)return;
    const e=entries[i];
    let focusKey=key,focusAction=action;
    if(action==='duplicate'){
      if(entries.length>=V.LIMIT.instances){notify('Instance limit reached.');return}
      const k='i'+next++;
      entries.splice(i+1,0,{...e,key:k,name:(e.name+' copy').slice(0,70),hidden:false});selected=k;focusKey=k;focusAction='select';
    } else if(action==='hide') e.hidden=!e.hidden;
    else if(action==='up'&&i>0)[entries[i-1],entries[i]]=[entries[i],entries[i-1]];
    else if(action==='down'&&i<entries.length-1)[entries[i+1],entries[i]]=[entries[i],entries[i+1]];
    else if(action==='remove'){
      entries.splice(i,1);
      if(selected===key)selected=entries[Math.min(i,entries.length-1)]?.key||null;
      focusKey=selected;focusAction='select';
    }
    isDemo=false;render();syncEditor();
    const active=[...$('instances').querySelectorAll('button')].find(b=>b.dataset.key===focusKey&&b.dataset.action===focusAction&&!b.disabled);
    (active||$('new-source')).focus({preventScroll:true});
  }
  function renderList(){
    const list=$('instances');list.replaceChildren();$('limit').textContent=entries.length+' / '+V.LIMIT.instances;
    if(!entries.length)list.append(el('p','empty','No SVGs yet. Load the example or add your own.'));
    entries.forEach((e,i)=>{
      const item=el('div','instance'+(selected===e.key?' selected':''));
      const head=el('button','instance-select');head.type='button';head.dataset.action='select';head.dataset.key=e.key;
      head.setAttribute('aria-label','Select '+e.name+' '+e.key);head.setAttribute('aria-pressed',String(selected===e.key));
      head.append(el('strong','',e.name),el('small','',e.hidden?'hidden':!e.parsed.valid?'invalid':e.parsed.issues.length?'review':e.key));head.addEventListener('click',()=>{select(e.key);[...list.querySelectorAll('button')].find(b=>b.dataset.key===e.key&&b.dataset.action==='select')?.focus({preventScroll:true})});
      const controls=el('div','instance-controls');
      const choices=[['+ Copy','Duplicate '+e.name,'duplicate',entries.length>=V.LIMIT.instances],[e.hidden?'Show':'Hide',(e.hidden?'Show ':'Hide ')+e.name,'hide',false],['↑','Move '+e.name+' earlier','up',i===0],['↓','Move '+e.name+' later','down',i===entries.length-1],['×','Remove '+e.name,'remove',false]];
      for(const [label,title,action,disabled] of choices){
        const b=makeButton(label,title,action,disabled);b.dataset.key=e.key;if(action==='remove')b.classList.add('remove');if(action==='hide')b.setAttribute('aria-pressed',String(e.hidden));b.addEventListener('click',()=>changes(e.key,action));controls.append(b);
      }
      item.append(head,controls);list.append(item);
    });
  }
  function renderDiagnostics(){
    const defs=$('definition-list');defs.replaceChildren();
    if(!result.duplicates.length)defs.append(el('span','definition-chip','No duplicate ID definitions in the current set.'));
    for(const d of result.duplicates.slice(0,40)){
      const chip=el('div','definition-chip');chip.append(el('b','','#'+d.id),el('span','',d.definitions.map(x=>x.name+' ('+x.key+(x.hidden?', hidden':'')+')').join(' → ')));defs.append(chip);
    }
    if(result.duplicates.length>40)defs.append(el('span','definition-chip','+'+(result.duplicates.length-40)+' more IDs in JSON report'));
    const rows=$('refs');rows.replaceChildren();const filter=$('filter').value;
    const visible=result.rows.filter(r=>filter==='all'||(filter==='risks'?r.state!=='resolved':r.state===filter));
    if(!visible.length){const tr=el('tr');const td=el('td','','No references match this filter.');td.colSpan=5;tr.append(td);rows.append(tr)}
    for(const r of visible.slice(0,400)){
      const tr=el('tr'),ref=el('td'),who=el('td'),local=el('td','',String(r.local)),first=el('td'),state=el('td');
      ref.append(el('code','','#'+r.ref.id),el('small','',r.ref.kind+' · '+r.ref.where));
      who.append(el('strong','',r.name),el('small','',r.key+(r.hidden?' · hidden':'')));
      if(r.first){first.append(el('span','',r.first.name),el('small','',r.first.key+(r.first.hidden?' · hidden':'')+' · '+r.targets+' total'))}else first.textContent='None';
      const finding=el('span','finding',V.RISK[r.state]);finding.dataset.state=r.state;state.append(finding);
      tr.append(ref,who,local,first,state);rows.append(tr);
    }
    if(visible.length>400){const tr=el('tr');const td=el('td','','Showing 400 of '+visible.length+' references. Export the complete JSON report.');td.colSpan=5;tr.append(td);rows.append(tr)}
    const issues=$('issues');issues.replaceChildren();
    result.items.forEach(e=>{
      if(!e.parsed.issues.length)return;
      const details=el('details','issue');details.open=true;details.append(el('summary','',e.name+' ('+e.key+') — '+e.parsed.issues.length+' issue'+(e.parsed.issues.length===1?'':'s')));
      const ul=el('ul');for(const problem of e.parsed.issues.slice(0,20)){const li=el('li','',problem.message+' ');li.append(el('code','',problem.where));ul.append(li)}if(e.parsed.issues.length>20)ul.append(el('li','','Additional issues are in the JSON report.'));
      details.append(ul);issues.append(details);
    });
  }
  function render(){
    result=V.analyze(entries);renderList();
    const c=result.counts;
    $('stat-instances').textContent=c.instances;$('stat-refs').textContent=c.references;$('stat-duplicates').textContent=c.duplicateIds;$('stat-captured').textContent=c.captured;$('stat-blocked').textContent=c.blocked;
    const status=$('scan-status');status.replaceChildren();
    let title,msg;
    if(!entries.length){status.dataset.kind='none';title='Ready to compare.';msg=' Add two SVGs or duplicate one instance to test document-level collisions.'}
    else if(!result.repairable){status.dataset.kind='warning';title='Automatic collection repair blocked.';msg=' '+c.blocked+' instance(s) require manual review. The isolated/shared previews omit unsupported active content; inspect the issue list.'}
    else if(c.duplicateIds){status.dataset.kind='warning';title=c.duplicateIds+' duplicate ID'+(c.duplicateIds===1?'':'s')+' found.';msg=' '+c.captured+' reference(s) have another instance’s definition first. The scoped lane renames every local definition and matching reference.'}
    else{status.dataset.kind='ok';title='No duplicate IDs detected.';msg=' All parsed references have one local definition. The scoped preview remains available.'}
    status.append(el('strong','',title),document.createTextNode(msg));
    for(const mode of ['isolated','shared','fixed']){
      const frame=$(mode);frame.srcdoc=V.previewHTML(result,mode,{dark});frame.style.height=Math.max(126,entries.length*126)+'px';
    }
    $('export-repro').disabled=!entries.length;
    $('export-fixed').disabled=!result.repairable;
    $('export-report').disabled=!entries.length;
    const current=chosen();$('export-svg').disabled=!(current&&V.fix(current.parsed,current.key));
    renderDiagnostics();
  }
  function download(name,body,type){
    const uri=URL.createObjectURL(new Blob([body],{type}));const a=el('a');a.href=uri;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(uri),1000);notify('Prepared '+name+' for download.');
  }
  async function importFiles(files){
    let count=0,skipped=0;
    for(const f of files){
      if(!/\.svg$/i.test(f.name)&&f.type!=='image/svg+xml'){skipped++;continue}
      if(f.size>V.LIMIT.chars*4||entries.length>=V.LIMIT.instances){skipped++;continue}
      try{if(add(f.name,await f.text(),false))count++;else skipped++}catch{skipped++}
    }
    render();syncEditor();notify('Imported '+count+' SVG(s)'+(skipped?' · '+skipped+' skipped by type/size/instance limit.':'.'));
  }
  $('theme').addEventListener('click',()=>{dark=!dark;setTheme();render()});
  $('load-demo').addEventListener('click',()=>loadDemo());
  $('clear').addEventListener('click',()=>{if(!entries.length||confirm('Clear the current local instances?')){entries=[];selected=null;next=1;isDemo=false;render();syncEditor()}});
  $('new-source').addEventListener('click',()=>{selected=null;syncEditor();renderList();$('source-name').focus()});
  $('source-form').addEventListener('submit',e=>{e.preventDefault();add($('source-name').value.trim(),$('source-svg').value)});
  $('update-source').addEventListener('click',()=>{const e=chosen(),source=$('source-svg').value;if(!e)return;if(!source.trim()||source.length>V.LIMIT.chars){notify('Enter a nonempty SVG within the size limit.');return}e.name=($('source-name').value.trim()||e.name).slice(0,70);e.source=source;e.parsed=V.parse(source);isDemo=false;render();syncEditor();notify('Updated '+e.name+'.')});
  $('svg-files').addEventListener('change',e=>{const files=[...e.target.files];e.target.value='';void importFiles(files)});
  const drop=$('drop-zone');for(const name of ['dragenter','dragover'])drop.addEventListener(name,e=>{e.preventDefault();drop.classList.add('dragover')});
  for(const name of ['dragleave','drop'])drop.addEventListener(name,e=>{e.preventDefault();drop.classList.remove('dragover');if(name==='drop'&&e.dataTransfer)void importFiles([...e.dataTransfer.files])});
  // Label opens the native file picker; give the visually-hidden input a
  // meaningful focus target in keyboard navigation.
  $('svg-files').addEventListener('focus',()=>drop.classList.add('dragover'));
  $('svg-files').addEventListener('blur',()=>drop.classList.remove('dragover'));
  $('filter').addEventListener('change',renderDiagnostics);
  $('export-repro').addEventListener('click',()=>download('vectorscope-repro.html',V.previewHTML(result,'shared',{dark,download:true}),'text/html;charset=utf-8'));
  $('export-fixed').addEventListener('click',()=>{if(result.repairable)download('vectorscope-scoped.html',V.previewHTML(result,'fixed',{dark,download:true}),'text/html;charset=utf-8')});
  $('export-svg').addEventListener('click',()=>{const current=chosen(),svg=current&&V.fix(current.parsed,current.key);if(svg)download('scoped-'+current.key+'-'+V.slug(current.name.replace(/\.svg$/i,''))+'.svg',svg,'image/svg+xml')});
  $('export-report').addEventListener('click',()=>download('vectorscope-report.json',JSON.stringify(V.report(result),null,2),'application/json;charset=utf-8'));
  setTheme();loadDemo(false);
})();
