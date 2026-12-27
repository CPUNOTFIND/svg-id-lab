/* VectorScope Lab — original local SVG reference analysis. MIT. */
'use strict';
(function (root) {
  const NS = 'http://www.w3.org/2000/svg';
  const XLINK = 'http://www.w3.org/1999/xlink';
  const XMLNS = 'http://www.w3.org/2000/xmlns/';
  const ID = /^[A-Za-z0-9_][A-Za-z0-9_.:-]{0,159}$/;
  const LIMIT = { chars: 250000, nodes: 1800, instances: 12, references: 5000, ids: 1200 };
  const TAGS = new Set(('svg g defs title desc metadata path rect circle ellipse line polyline polygon text tspan textPath symbol use switch pattern linearGradient radialGradient stop clipPath mask marker filter feBlend feColorMatrix feComponentTransfer feComposite feConvolveMatrix feDiffuseLighting feDisplacementMap feDistantLight feDropShadow feFlood feFuncA feFuncB feFuncG feFuncR feGaussianBlur feMerge feMergeNode feMorphology feOffset fePointLight feSpecularLighting feSpotLight feTile feTurbulence').split(' '));
  // A conservative static-vector subset. Unknown attributes block automatic
  // rewriting rather than being silently removed from a downloadable asset.
  const ATTRS = new Set(('id class role lang xml:lang xml:space xmlns xmlns:xlink viewBox preserveAspectRatio width height x y x1 y1 x2 y2 cx cy r rx ry d points pathLength transform transform-origin opacity color display visibility fill fill-opacity fill-rule stroke stroke-width stroke-dasharray stroke-dashoffset stroke-opacity stroke-linecap stroke-linejoin stroke-miterlimit paint-order vector-effect clip-path clip-rule mask mask-type filter marker-start marker-mid marker-end pointer-events shape-rendering image-rendering text-rendering color-interpolation color-interpolation-filters color-rendering font-family font-size font-style font-weight font-variant font-stretch dominant-baseline alignment-baseline baseline-shift text-anchor text-decoration textLength lengthAdjust letter-spacing word-spacing direction writing-mode unicode-bidi dx dy rotate startOffset method spacing side overflow style gradientUnits gradientTransform spreadMethod fx fy fr offset stop-color stop-opacity patternUnits patternContentUnits patternTransform clipPathUnits maskUnits maskContentUnits markerUnits markerWidth markerHeight refX refY orient filterUnits primitiveUnits in in2 result stdDeviation edgeMode kernelMatrix order divisor bias targetX targetY kernelUnitLength preserveAlpha k1 k2 k3 k4 operator mode type values tableValues slope intercept amplitude exponent offset scale xChannelSelector yChannelSelector radius baseFrequency numOctaves seed stitchTiles surfaceScale diffuseConstant specularConstant specularExponent limitingConeAngle azimuth elevation pointsAtX pointsAtY pointsAtZ z flood-color flood-opacity lighting-color href xlink:href').split(' '));
  const STYLES = new Set(('color display visibility opacity fill fill-opacity fill-rule stroke stroke-width stroke-dasharray stroke-dashoffset stroke-opacity stroke-linecap stroke-linejoin stroke-miterlimit paint-order vector-effect clip-path clip-rule mask mask-type filter marker-start marker-mid marker-end pointer-events shape-rendering image-rendering text-rendering color-interpolation color-interpolation-filters color-rendering font-family font-size font-style font-weight font-variant font-stretch dominant-baseline alignment-baseline baseline-shift text-anchor text-decoration letter-spacing word-spacing direction writing-mode overflow transform transform-origin stop-color stop-opacity flood-color flood-opacity lighting-color').split(' '));
  const IDREFS = new Set(('aria-labelledby aria-describedby aria-controls aria-owns aria-activedescendant aria-details aria-errormessage aria-flowto').split(' '));
  const HREFS = new Set(['href','xlink:href']);
  const URLATTRS = new Set('fill stroke filter clip-path mask marker-start marker-mid marker-end style'.split(' '));
  const URL = /url\s*\(\s*(?:(["'])([^"']*)\1|([^)'"]*))\s*\)/gi;
  const RISK = {
    resolved: 'Local reference',
    collision: 'Duplicate target',
    captured: 'Other instance first',
    ambiguous: 'Ambiguous in source',
    missing: 'Missing in source',
  };
  const serialize = node => new XMLSerializer().serializeToString(node);
  const escape = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const slug = value => String(value).normalize('NFKD').replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,50) || 'asset';
  const unique = xs => [...new Set(xs)];
  function checkStyle(value) {
    // Reject escaped tokens/custom properties or unknown functions in styles.
    // Simple static declarations (including local url()) remain repairable.
    if (/[\\{}<>@]/.test(value) || /\/\*|(?:var|attr|expression|src|(?:-webkit-)?image-set|image|cross-fade|element|paint)\s*\(/i.test(value)) return 'Complex inline CSS is not auto-rewritten.';
    for (const decl of value.split(';')) {
      if (!decl.trim()) continue;
      const colon = decl.indexOf(':');
      if (colon < 1 || !STYLES.has(decl.slice(0,colon).trim().toLowerCase())) return 'Unsupported inline CSS declaration.';
    }
    return '';
  }
  function references(name, value, report, rewrite) {
    let result = value;
    const ref = (id, kind) => {
      if (!ID.test(id)) { report('unsupported-fragment', 'Unsupported fragment reference.'); return id; }
      return rewrite(id,kind) || id;
    };
    if (HREFS.has(name)) {
      if (value.startsWith('#') && ID.test(value.slice(1))) result = '#' + ref(value.slice(1),'href');
      else report('external-href','Only local fragment hrefs are supported.');
      return result;
    }
    if (IDREFS.has(name)) {
      return value.replace(/\S+/g,id=>ref(id,'ARIA idref'));
    }
    if (!URLATTRS.has(name)) return value;
    // Recognize quoted/unquoted local url() in presentation attributes and
    // inline style. Any non-local or unparsed URL blocks export and is removed
    // from the inert preview, not fetched.
    let count = 0;
    result = value.replace(URL, (whole,quote,quoted,unquoted) => {
      count++;
      const token = String(quoted ?? unquoted ?? '').trim();
      if (!token.startsWith('#') || !ID.test(token.slice(1))) {
        report('external-url','External or unsupported url() reference.');
        return whole;
      }
      const next = ref(token.slice(1),'url()');
      return 'url('+(quote||'')+'#'+next+(quote||'')+')';
    });
    if ((value.match(/url\s*\(/gi)||[]).length !== count) report('unsupported-url','Unparsed url() reference.');
    return result;
  }
  function parse(source) {
    const refs = [], definitions = [], issues = [];
    const add = (code,message,where) => issues.push({code,message,where});
    if (typeof source !== 'string' || source.length > LIMIT.chars) return {valid:false,ids:[],refs:[],issues:[{code:'size',message:'SVG exceeds the local size limit.',where:'input'}],safeSvg:''};
    if (/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(source)) return {valid:false,ids:[],refs:[],issues:[{code:'doctype',message:'DOCTYPE and entity declarations are not accepted.',where:'input'}],safeSvg:''};
    const parser = new DOMParser();
    let doc = parser.parseFromString(source,'image/svg+xml');
    if (doc.documentElement?.localName === 'svg' && !doc.documentElement.namespaceURI && !/\sxmlns\s*=/.test(doc.documentElement.outerHTML)) {
      doc = parser.parseFromString(source.replace(/<svg(?=[\s>])/,'<svg xmlns="'+NS+'"'),'image/svg+xml');
    }
    const svg = doc.documentElement;
    if (!svg || svg.localName !== 'svg' || svg.namespaceURI !== NS || doc.getElementsByTagName('parsererror').length)
      return {valid:false,ids:[],refs:[],issues:[{code:'xml',message:'Expected one well-formed SVG XML document.',where:'input'}],safeSvg:''};
    // Reject document-level processing instructions (including stylesheet).
    for (const child of doc.childNodes) if (child.nodeType === 7) add('processing-instruction','Processing instructions are not previewed.','document');
    const elements = [svg,...svg.querySelectorAll('*')];
    if (elements.length > LIMIT.nodes) return {valid:false,ids:[],refs:[],issues:[{code:'nodes',message:'SVG has too many elements for a responsive local preview.',where:'input'}],safeSvg:''};
    const clone = svg.cloneNode(true);
    const clones = [clone,...clone.querySelectorAll('*')];
    const label = (el,i) => '<'+el.localName+(el.hasAttribute('id')?' id="'+el.getAttribute('id')+'"':'')+'> · '+(i+1);
    const blocked = new Set();
    for (const [i,el] of elements.entries()) {
      const where=label(el,i), target=clones[i];
      if (el.namespaceURI !== NS || !TAGS.has(el.localName)) {
        add('unsupported-element','Element is not in the inert static SVG subset.',where);
        blocked.add(target);
      }
      if (el.hasAttribute('id')) {
        const id=el.getAttribute('id');
        definitions.push({id,where,tag:el.localName});
        if (!ID.test(id)) { add('unsupported-id','ID syntax requires a manual review.',where); target.removeAttribute('id'); }
      }
      for (const attr of [...el.attributes]) {
        const name=attr.name, value=attr.value;
        const site=where+' @'+name;
        if (name==='id') continue;
        let unsafe=false;
        const flag=(code,msg)=>{add(code,msg,site);unsafe=true};
        if (attr.namespaceURI && ![XMLNS,XLINK,'http://www.w3.org/XML/1998/namespace'].includes(attr.namespaceURI)) flag('unsupported-namespace','Attribute namespace is unsupported.');
        if (/^on/i.test(name)||(!ATTRS.has(name)&&!/^aria-[a-z-]+$/.test(name)&&!/^data-[a-zA-Z0-9_-]+$/.test(name))) flag('unsupported-attribute','Attribute is unsupported; it is not executed in previews.');
        if (attr.namespaceURI===XMLNS && !((name==='xmlns'&&value===NS)||(name==='xmlns:xlink'&&value===XLINK))) flag('namespace','Unexpected namespace declaration.');
        if (name==='xmlns'||name==='xmlns:xlink') { if(unsafe)target.removeAttributeNode(target.getAttributeNode(name)); continue; }
        if (name==='style') { const why=checkStyle(value); if(why)flag('css',why); }
        if (URLATTRS.has(name) && /(?:var|attr|expression|src|(?:-webkit-)?image-set|image|cross-fade|element|paint)\s*\(/i.test(value)) flag('complex-paint','Complex CSS resource functions require manual review.');
        if (!URLATTRS.has(name) && !HREFS.has(name) && !IDREFS.has(name) && !/^(?:aria|data)-/.test(name) && /(?:url|src)\s*\(/i.test(value)) flag('unsupported-url-context','URL reference is outside the supported fragment attributes.');
        // XML base can change fragment resolution and is never allowed. (It
        // is not in the attribute allowlist.) Any escaped or animated URLs are
        // deliberately unsupported instead of guessed.
        if (/\\|\/\*|\u0000/.test(value)) flag('escaped-value','Escapes/comments require manual review.');
        references(name,value,flag,(id,kind)=>{refs.push({id,kind,where:site,tag:el.localName,attribute:name});return id});
        if (unsafe) {
          if (attr.namespaceURI) target.removeAttributeNS(attr.namespaceURI,attr.localName);
          else target.removeAttribute(name);
        }
      }
    }
    if (definitions.length>LIMIT.ids || refs.length>LIMIT.references)
      return {valid:false,ids:[],refs:[],issues:[{code:'complexity',message:'ID/reference limit exceeded; split this source into smaller assets.',where:'input'}],safeSvg:''};
    // Strip non-element active content. Canonicalize CDATA to text before
    // embedding serialized XML inside an HTML sandbox (different parsers).
    for (const item of blocked) item.remove();
    const walker=clone.ownerDocument.createTreeWalker(clone,NodeFilter.SHOW_COMMENT|NodeFilter.SHOW_PROCESSING_INSTRUCTION|NodeFilter.SHOW_CDATA_SECTION);
    const unwanted=[];while(walker.nextNode()) unwanted.push(walker.currentNode); unwanted.forEach(n=>{if(n.nodeType===4)n.replaceWith(n.ownerDocument.createTextNode(n.data));else{if(n.nodeType===7)add('processing-instruction','Nested processing instructions are not previewed.','SVG');n.remove()}});
    // metadata is unnecessary to the visual test; if it contains foreign
    // namespace children those have already generated blocking issues.
    const idsBy=new Map();
    for(const def of definitions){const a=idsBy.get(def.id)||[];a.push(def);idsBy.set(def.id,a)}
    for(const [id,defs] of idsBy) if(defs.length>1) add('duplicate-local','ID "'+id+'" is defined more than once in this SVG.',defs[0].where);
    for(const ref of refs) if(!idsBy.has(ref.id)) add('missing-local','Reference #'+ref.id+' has no target in its own SVG.',ref.where);
    if (blocked.has(clone)) return {valid:false,ids:definitions,refs,issues,safeSvg:''};
    return {valid:true,ids:definitions,refs,issues,safeSvg:serialize(clone)};
  }
  function fix(parsed,key) {
    if (!parsed?.valid || parsed.issues.length || !parsed.safeSvg || !/^[a-z0-9-]{1,40}$/.test(key)) return null;
    const doc=new DOMParser().parseFromString(parsed.safeSvg,'image/svg+xml'), svg=doc.documentElement;
    const names=new Map(parsed.ids.map(def=>[def.id,'vs-'+key+'-'+def.id]));
    for (const el of [svg,...svg.querySelectorAll('*')]) {
      if (el.hasAttribute('id')) el.setAttribute('id',names.get(el.getAttribute('id')));
      for(const attr of [...el.attributes]) {
        if (attr.name==='id'||attr.namespaceURI===XMLNS) continue;
        const value=references(attr.name,attr.value,()=>{},id=>names.get(id)||id);
        if(value!==attr.value) {
          if(attr.namespaceURI)el.setAttributeNS(attr.namespaceURI,attr.name,value);
          else el.setAttribute(attr.name,value);
        }
      }
    }
    return serialize(svg);
  }
  function analyze(items) {
    const defs=new Map(), rows=[], per=[];
    for(const item of items){
      const p=item.parsed||parse(item.source), local=new Map();
      for(const d of p.ids){
        const entry={...d,key:item.key,name:item.name,hidden:!!item.hidden};
        if(!defs.has(d.id)) defs.set(d.id,[]); defs.get(d.id).push(entry);
        local.set(d.id,(local.get(d.id)||0)+1);
      }
      per.push({...item,parsed:p,local});
    }
    for(const item of per) for(const ref of item.parsed.refs){
      const local=item.local.get(ref.id)||0, targets=defs.get(ref.id)||[], first=targets[0];
      const state=local===0?'missing':local>1?'ambiguous':targets.length>1?(first.key!==item.key?'captured':'collision'):'resolved';
      rows.push({key:item.key,name:item.name,hidden:!!item.hidden,ref,local,targets:targets.length,first:first?{key:first.key,name:first.name,hidden:first.hidden,where:first.where}:null,state});
    }
    const duplicates=[...defs.entries()].filter(([,v])=>v.length>1).map(([id,v])=>({id,definitions:v}));
    const repairable=per.length>0&&per.every(i=>i.parsed.valid&&!i.parsed.issues.length);
    return {items:per,rows,duplicates,repairable,counts:{instances:per.length,definitions:[...defs.values()].reduce((a,b)=>a+b.length,0),references:rows.length,duplicateIds:duplicates.length,captured:rows.filter(r=>r.state==='captured').length,missing:rows.filter(r=>r.state==='missing').length,ambiguous:rows.filter(r=>r.state==='ambiguous').length,blocked:per.filter(x=>!x.parsed.valid||x.parsed.issues.length).length}};
  }
  function b64(text) {
    const bytes=new TextEncoder().encode(text);let s='';
    for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return btoa(s);
  }
  const CSP="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; object-src 'none'; font-src 'none'; connect-src 'none'";
  function previewHTML(result,mode,{dark=false,download=false}={}) {
    const cards=result.items.map(item=>{
      let art='';
      if(mode==='fixed'&&!result.repairable)art='<span class="unavailable">Repair blocked</span>';
      else if(item.parsed.safeSvg){
        if(mode==='isolated')art='<img alt="" src="data:image/svg+xml;base64,'+b64(item.parsed.safeSvg)+'">';
        else art=mode==='fixed'?fix(item.parsed,item.key):item.parsed.safeSvg;
      } else art='<span class="unavailable">Invalid SVG</span>';
      const notice=item.parsed.issues.length?' · limited preview':'';
      return '<section data-vs-tile><div data-vs-label><span>'+escape(item.name)+'</span><small>'+escape(item.key+(item.hidden?' · hidden':'')+notice)+'</small></div><div data-vs-art'+(item.hidden?' data-hidden="true"':'')+'>'+art+'</div>'+(item.hidden?'<span data-vs-hidden>Hidden from painting · still present in shared DOM</span>':'')+'</section>';
    }).join('');
    const title={isolated:'Isolated SVG images',shared:'Shared inline DOM',fixed:'Per-instance scoped SVG'}[mode]||'SVG preview';
    return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="'+escape(CSP)+'"><title>'+title+'</title><style>html{color-scheme:'+(dark?'dark':'light')+'}*{box-sizing:border-box}body{margin:'+(download?'18px':'0')+';font:12px/1.4 system-ui,sans-serif;color:'+(dark?'#dce7f0':'#25304d')+';background:'+(dark?'#111a2a':'#f5f7fc')+'}h1{font-size:18px}p{max-width:750px}body>section[data-vs-tile]{position:relative;height:126px;border-bottom:1px solid '+(dark?'#2c3950':'#e2e9f3')+';padding:8px 12px;overflow:hidden}body>section[data-vs-tile]>div[data-vs-label]{display:flex;gap:5px;justify-content:space-between;align-items:center;white-space:nowrap;overflow:hidden}body>section[data-vs-tile]>div[data-vs-label]>span{font-weight:650;overflow:hidden;text-overflow:ellipsis;max-width:62%}body>section[data-vs-tile]>div[data-vs-label]>small{font-size:10px;overflow:hidden;text-overflow:ellipsis;color:'+(dark?'#a2b2d0':'#6b7891')+'}body>section[data-vs-tile]>div[data-vs-art]{height:94px;display:flex;align-items:center;justify-content:center;overflow:hidden}body>section[data-vs-tile]>div[data-vs-art]>svg,body>section[data-vs-tile]>div[data-vs-art]>img{max-width:96%;max-height:88px;width:100%;height:88px;object-fit:contain;overflow:hidden}body>section[data-vs-tile]>div[data-vs-art][data-hidden]{display:none}body>section[data-vs-tile]>span[data-vs-hidden]{display:block;text-align:center;padding:26px 4px;color:'+(dark?'#b9c5d8':'#6b7891')+';font-size:10px}.unavailable{color:#c87962}</style></head><body>'+(download?'<h1>'+title+'</h1><p>Inert static preview exported by VectorScope Lab. Hidden instances remain in this document. Unsupported markup is omitted from this reproduction.</p>':'')+cards+'</body></html>';
  }
  function report(result) {
    return {version:1,counts:result.counts,repairable:result.repairable,duplicateIds:result.duplicates,refs:result.rows,instances:result.items.map(({key,name,hidden,parsed})=>({key,name,hidden,valid:parsed.valid,issues:parsed.issues}))};
  }
  root.VectorScope={parse,fix,analyze,previewHTML,report,escape,slug,LIMIT,RISK};
})(globalThis);
