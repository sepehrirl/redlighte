(()=> {
  const button = document.getElementById('intelligenceButton');
  if (!button) return;
  const modal = () => document.getElementById('modal');
  const modalTitle = () => document.getElementById('modalTitle');
  const modalBody = () => document.getElementById('modalBody');
  const lang = () => document.documentElement.lang === 'fa' ? 'fa' : 'en';
  const copy = {
    en: {
      title:'🧠 My Intelligence', intro:'A transparent view of what Redlighte has learned and remembers about your account.',
      adaptive:'Adaptive profile', adaptiveDesc:'Patterns are established only after repeated evidence across at least 3 separate conversations.',
      enabled:'Automatic learning', on:'Enabled', off:'Paused', clearProfile:'Clear adaptive profile', clearProfileConfirm:'Clear the adaptive profile for this account?',
      style:'Communication patterns', interests:'Established interests', knowledge:'Demonstrated knowledge', learningHistory:'Learning history', learningHistoryDesc:'A timeline of established summaries. Raw conversation excerpts are not exposed.', seenIn:'Seen in', conversations:'conversations',
      noPatterns:'No established patterns yet. Keep chatting naturally; one-off mentions are not enough.',
      memories:'Explicit memories', memoryDesc:'Information you can inspect and manage directly.', search:'Search memories…',
      all:'All active', pending:'Needs review', archived:'Archived', category:'All categories', add:'＋ Add memory',
      empty:'No memories match this view.', edit:'Edit', delete:'Delete', archive:'Archive', restore:'Restore',
      accept:'Accept update', reject:'Reject', history:'Version history', source:'Source', confidence:'Confidence',
      addTitle:'Add memory', editTitle:'Edit memory', content:'Memory content', save:'Save', cancel:'Cancel',
      required:'Memory content is required.', delConfirm:'Delete this memory permanently?', failed:'Could not load intelligence data.',
      saved:'Memory saved.', deleted:'Memory deleted.', archivedToast:'Memory archived.', restored:'Memory restored.',
      accepted:'Update accepted.', rejected:'Update rejected.', profileCleared:'Adaptive profile cleared.',
      privacy:'Privacy controls', privacyDesc:'Pause automatic learning or clear the adaptive profile. Explicit memories are managed separately.',
      loading:'Loading…', activeCount:'Active memories', pendingCount:'Pending reviews', archiveCount:'Archived memories',
      noValue:'None yet', categories:{identity:'Identity','identity.name':'Name & identity',personal:'Personal','personal.family':'Family','personal.relationships':'Relationships',education:'Education','education.subjects':'Subjects','education.skills':'Skills',career:'Career',technology:'Technology',projects:'Projects',goals:'Goals',preferences:'Preferences','preferences.communication':'Communication style',knowledge:'Knowledge',events:'Important events',custom:'Custom'},
      types:{profile:'Profile',preference:'Preference',skill:'Skill',goal:'Goal',project:'Project',communication:'Communication',fact:'Fact'}
    },
    fa: {
      title:'🧠 هوش من', intro:'نمای شفاف از چیزهایی که Redlighte درباره حساب تو یاد گرفته و به خاطر سپرده است.',
      adaptive:'پروفایل تطبیقی', adaptiveDesc:'الگوها فقط پس از تکرار شواهد در دست‌کم ۳ گفت‌وگوی جداگانه تثبیت می‌شوند.',
      enabled:'یادگیری خودکار', on:'فعال', off:'متوقف', clearProfile:'پاک‌کردن پروفایل تطبیقی', clearProfileConfirm:'پروفایل تطبیقی این حساب پاک شود؟',
      style:'الگوهای ارتباطی', interests:'علایق تثبیت‌شده', knowledge:'دانسته‌های شناسایی‌شده', learningHistory:'تاریخچه یادگیری', learningHistoryDesc:'نمایی از الگوهای تثبیت‌شده؛ متن خام گفت‌وگوها نمایش داده نمی‌شود.', seenIn:'مشاهده‌شده در', conversations:'گفت‌وگو',
      noPatterns:'هنوز الگویی تثبیت نشده است. عادی گفتگو کن؛ اشاره‌های اتفاقی کافی نیستند.',
      memories:'حافظه‌های صریح', memoryDesc:'اطلاعاتی که می‌توانی مستقیماً بررسی و مدیریت کنی.', search:'جست‌وجو در حافظه‌ها…',
      all:'فعال‌ها', pending:'نیازمند بررسی', archived:'بایگانی‌شده', category:'همه دسته‌ها', add:'＋ افزودن حافظه',
      empty:'حافظه‌ای مطابق این فیلتر پیدا نشد.', edit:'ویرایش', delete:'حذف', archive:'بایگانی', restore:'بازیابی',
      accept:'تأیید تغییر', reject:'رد تغییر', history:'تاریخچه نسخه‌ها', source:'منبع', confidence:'اطمینان',
      addTitle:'افزودن حافظه', editTitle:'ویرایش حافظه', content:'محتوای حافظه', save:'ذخیره', cancel:'لغو',
      required:'محتوای حافظه الزامی است.', delConfirm:'این حافظه برای همیشه حذف شود؟', failed:'بارگذاری اطلاعات هوش ناموفق بود.',
      saved:'حافظه ذخیره شد.', deleted:'حافظه حذف شد.', archivedToast:'حافظه بایگانی شد.', restored:'حافظه بازیابی شد.',
      accepted:'تغییر تأیید شد.', rejected:'تغییر رد شد.', profileCleared:'پروفایل تطبیقی پاک شد.',
      privacy:'کنترل‌های حریم خصوصی', privacyDesc:'یادگیری خودکار را متوقف یا پروفایل تطبیقی را پاک کن. حافظه‌های صریح جداگانه مدیریت می‌شوند.',
      loading:'در حال بارگذاری…', activeCount:'حافظه‌های فعال', pendingCount:'موارد در انتظار بررسی', archiveCount:'حافظه‌های بایگانی‌شده',
      noValue:'هنوز موردی نیست', categories:{identity:'هویت','identity.name':'نام و مشخصات',personal:'شخصی','personal.family':'خانواده','personal.relationships':'روابط',education:'تحصیلات','education.subjects':'درس‌ها','education.skills':'مهارت‌ها',career:'مسیر حرفه‌ای',technology:'فناوری',projects:'پروژه‌ها',goals:'اهداف',preferences:'ترجیحات','preferences.communication':'سبک ارتباطی',knowledge:'دانسته‌ها',events:'رویدادهای مهم',custom:'سفارشی'},
      types:{profile:'پروفایل',preference:'ترجیحات',skill:'مهارت',goal:'هدف',project:'پروژه',communication:'نحوه ارتباط',fact:'اطلاعات'}
    }
  };
  const t = () => copy[lang()];
  let state = {profile:null, memories:[], allMemories:[], categories:[], status:'', category:'', query:'', enabled:true, opened:false};
  const api = async (path, options={}) => {
    const response = await fetch(path,{credentials:'include',headers:{'Content-Type':'application/json',Accept:'application/json'},...options});
    let data={}; try{data=await response.json()}catch{}
    if(!response.ok) throw new Error(data.error||t().failed);
    return data;
  };
  const el=(tag,cls,txt)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(txt!==undefined)node.textContent=txt;return node};
  const btn=(label,cls,fn)=>{const node=el('button',cls,label);node.type='button';node.addEventListener('click',fn);return node};
  const style=document.createElement('style');
  style.textContent='.mind-shell{display:grid;gap:16px;max-height:min(72vh,760px);overflow:auto;padding:2px}.mind-intro,.mind-section,.mind-stat,.mind-card{border:1px solid var(--line);border-radius:15px;background:var(--surface2)}.mind-intro{padding:16px}.mind-intro h3{margin:0 0 6px;font-size:16px}.mind-intro p,.mind-muted{margin:0;color:var(--dim);font-size:11px;line-height:1.65}.mind-section{padding:14px}.mind-section-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;margin-bottom:12px}.mind-section-head h3{margin:0 0 4px;font-size:14px}.mind-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.mind-stat{padding:10px}.mind-stat b{display:block;font-size:20px}.mind-stat span{font-size:10px;color:var(--dim)}.mind-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.mind-card{padding:11px;min-width:0}.mind-card h4{margin:0 0 7px;font-size:11px}.mind-chip{display:inline-flex;margin:3px 4px 3px 0;padding:5px 8px;border-radius:20px;background:var(--surface3);font-size:10px;overflow-wrap:anywhere}.mind-toolbar{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0}.mind-toolbar input,.mind-toolbar select,.mind-form select,.mind-form textarea{box-sizing:border-box;width:100%;border:1px solid var(--line);border-radius:10px;background:var(--surface);color:var(--text);padding:10px;font:inherit;font-size:11px;min-width:0}.mind-toolbar input{grid-column:1/-1}.mind-list{display:grid;gap:8px;max-height:340px;overflow:auto}.mind-memory{border:1px solid var(--line);border-radius:12px;padding:11px;background:var(--surface)}.mind-memory-top{display:flex;justify-content:space-between;align-items:center;gap:8px}.mind-tag{font-size:9px;color:var(--red2);font-weight:800}.mind-actions{display:flex;flex-wrap:wrap;gap:6px;margin-top:9px}.mind-btn,.mind-primary,.mind-danger{border:1px solid var(--line);border-radius:8px;background:var(--surface3);color:var(--text);padding:7px 9px;font-size:10px;cursor:pointer}.mind-primary{background:var(--red);border-color:var(--red);color:white}.mind-danger{color:var(--red2)}.mind-switch{display:flex;justify-content:space-between;align-items:center;gap:12px}.mind-empty{padding:18px;text-align:center;color:var(--dim);font-size:11px;line-height:1.6}.mind-form{display:grid;gap:10px}.mind-form textarea{resize:vertical}.mind-history{margin-top:8px;color:var(--dim);font-size:10px}.mind-history summary{cursor:pointer}.mind-history p{margin:6px 0;line-height:1.5}@media(max-width:520px){.mind-grid{grid-template-columns:1fr}.mind-stat{padding:8px}.mind-stat b{font-size:17px}}';
  document.head.appendChild(style);
  function openModal(){state.opened=true;modal().hidden=false;document.body.style.overflow='hidden';modalTitle().textContent=t().title;modalBody().replaceChildren(el('div','mind-empty',t().loading));document.getElementById('modalClose')?.focus();load().catch(e=>showError(e.message));}
  function showError(message){modalBody().replaceChildren(el('div','mind-empty',message));}
  async function load(){
    const results=await Promise.all([api('/api/intelligence/profile'),api('/api/memory/categories')]);
    state.profile=results[0].profile||{};state.enabled=state.profile.enabled!==false;state.categories=results[1].categories||[];
    await loadMemories();render();
  }
  async function loadMemories(){
    const params=new URLSearchParams();
    if(state.query)params.set('q',state.query);
    if(state.category)params.set('category',state.category);
    params.set('status',state.status==='archived'?'archived':state.status==='pending_review'?'pending_review':'active');
    const results=await Promise.all([api('/api/memory?'+params.toString()),api('/api/memory?includeArchived=true')]);
    state.memories=Array.isArray(results[0].memories)?results[0].memories:[];
    state.allMemories=Array.isArray(results[1].memories)?results[1].memories:[];
  }
  function section(title,description){
    const box=el('section','mind-section'),head=el('div','mind-section-head'),copyBox=el('div','');
    copyBox.append(el('h3','',title),el('p','mind-muted',description||''));head.append(copyBox);box.append(head);return box;
  }
  function render(){
    const x=t(),p=state.profile||{},root=el('div','mind-shell'),intro=el('div','mind-intro');
    intro.append(el('h3','',x.title),el('p','',x.intro));root.append(intro);
    const adaptive=section(x.adaptive,x.adaptiveDesc),sw=el('div','mind-switch');
    sw.append(el('span','mind-muted',x.enabled+': '+(state.enabled?x.on:x.off)),btn(state.enabled?x.on:x.off,'mind-btn',toggleLearning));
    adaptive.querySelector('.mind-section-head').append(sw);
    const groups=[[x.style,Object.values(p.style||{}).map(v=>v.value)],[x.interests,(p.interests||[]).map(v=>v.value)],[x.knowledge,(p.knowledge||[]).map(v=>v.value)]],grid=el('div','mind-grid');
    for(const [heading,values] of groups){const card=el('div','mind-card');card.append(el('h4','',heading));if(values.length)for(const value of values)card.append(el('span','mind-chip',value));else card.append(el('p','mind-muted',x.noPatterns));grid.append(card)}
    adaptive.append(grid);root.append(adaptive);
    const learning=section(x.learningHistory,x.learningHistoryDesc);
    const timeline=[
      ...Object.values(p.style||{}).map(item=>({...item,kind:x.style})),
      ...(p.interests||[]).map(item=>({...item,kind:x.interests})),
      ...(p.knowledge||[]).map(item=>({...item,kind:x.knowledge}))
    ].sort((a,b)=>String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')));
    if(!timeline.length)learning.append(el('div','mind-empty',x.noPatterns));
    else for(const item of timeline){
      const entry=el('article','mind-memory');
      const heading=el('div','mind-memory-top');
      heading.append(el('span','mind-tag',item.kind),el('span','mind-muted',item.updatedAt?new Date(item.updatedAt).toLocaleDateString():''));
      entry.append(heading,el('p','',item.value),el('p','mind-muted',x.seenIn+' '+(item.observations||0)+' '+x.conversations));
      learning.append(entry);
    }
    root.append(learning);
    const memories=section(x.memories,x.memoryDesc),counts=el('div','mind-stats');
    for(const [label,count] of [[x.activeCount,state.allMemories.filter(m=>m.status==='active').length],[x.pendingCount,state.allMemories.filter(m=>m.status==='pending_review').length],[x.archiveCount,state.allMemories.filter(m=>m.status==='archived').length]]){
      const stat=el('div','mind-stat');stat.append(el('b','',String(count)),el('span','',label));counts.append(stat)
    }
    memories.append(counts);
    const toolbar=el('div','mind-toolbar'),search=el('input');search.type='search';search.placeholder=x.search;search.value=state.query;search.setAttribute('aria-label',x.search);
    const status=el('select');status.setAttribute('aria-label','Memory status');
    for(const [value,label] of [['',x.all],['pending_review',x.pending],['archived',x.archived]]){const option=el('option','',label);option.value=value;status.append(option)}status.value=state.status;
    const category=el('select');category.setAttribute('aria-label',x.category);const any=el('option','',x.category);any.value='';category.append(any);
    for(const item of state.categories){const option=el('option','',x.categories[item.id]||item.label||item.id);option.value=item.id;category.append(option)}category.value=state.category;
    const add=btn(x.add,'mind-primary',()=>editForm());toolbar.append(search,status,category,add);
    let searchTimer;search.addEventListener('input',()=>{clearTimeout(searchTimer);state.query=search.value;searchTimer=setTimeout(()=>refreshMemories(),220)});
    status.addEventListener('change',()=>{state.status=status.value;refreshMemories()});
    category.addEventListener('change',()=>{state.category=category.value;refreshMemories()});
    memories.append(toolbar);
    const list=el('div','mind-list');if(!state.memories.length)list.append(el('div','mind-empty',x.empty));
    for(const memory of state.memories)list.append(memoryCard(memory));
    memories.append(list);root.append(memories);
    const privacy=section(x.privacy,x.privacyDesc);privacy.append(btn(x.clearProfile,'mind-danger',clearProfile));root.append(privacy);
    modalBody().replaceChildren(root);
  }
  function memoryCard(m){
    const x=t(),card=el('article','mind-memory'),top=el('div','mind-memory-top');
    top.append(el('span','mind-tag',(x.categories[m.category]||m.category||x.types[m.type]||m.type)),el('span','mind-muted',m.status==='pending_review'?x.pending:m.status==='archived'?x.archived:''));
    card.append(top,el('p','',m.content));
    card.append(el('p','mind-muted',x.source+': '+(m.source?.manual?'Manual':m.source?.kind||'Automatic')+' · '+x.confidence+': '+Math.round((Number(m.confidence)||0)*100)+'%'));
    if(Array.isArray(m.versions)&&m.versions.length){const history=el('details','mind-history');history.append(el('summary','',x.history+' ('+m.versions.length+')'));for(const version of [...m.versions].reverse())history.append(el('p','', (version.at?new Date(version.at).toLocaleDateString()+' — ':'')+version.content));card.append(history)}
    const actions=el('div','mind-actions');
    if(m.status==='pending_review')actions.append(btn(x.accept,'mind-primary',()=>resolve(m,'accept')),btn(x.reject,'mind-danger',()=>resolve(m,'reject')));
    else if(m.status==='archived')actions.append(btn(x.restore,'mind-btn',()=>memoryAction(m,'restore')));
    else actions.append(btn(x.edit,'mind-btn',()=>editForm(m)),btn(x.archive,'mind-btn',()=>memoryAction(m,'archive')));
    actions.append(btn(x.delete,'mind-danger',()=>removeMemory(m)));card.append(actions);return card;
  }
  async function refreshMemories(){try{await loadMemories();render()}catch(e){showError(e.message)}}
  async function toggleLearning(){try{const data=await api('/api/intelligence/profile/settings',{method:'PUT',body:JSON.stringify({enabled:!state.enabled})});state.enabled=data.enabled!==false;render()}catch(e){showError(e.message)}}
  async function clearProfile(){
    const x=t();if(!confirm(x.clearProfileConfirm))return;
    try{await api('/api/intelligence/profile',{method:'DELETE'});state.profile={enabled:state.enabled,style:{},interests:[],knowledge:[]};render();toast(x.profileCleared)}catch(e){showError(e.message)}
  }
  function editForm(memory){
    const x=t(),root=el('div','mind-form'),type=el('select'),category=el('select'),content=el('textarea');
    modalTitle().textContent=memory?x.editTitle:x.addTitle;
    for(const [value,label] of Object.entries(x.types)){const option=el('option','',label);option.value=value;type.append(option)}
    for(const item of state.categories){const option=el('option','',x.categories[item.id]||item.label||item.id);option.value=item.id;category.append(option)}
    content.rows=5;content.maxLength=500;content.placeholder=x.content;content.value=memory?.content||'';
    type.value=memory?.type||'fact';category.value=memory?.category||'knowledge';
    const actions=el('div','mind-actions');
    actions.append(btn(x.cancel,'mind-btn',render),btn(x.save,'mind-primary',async()=>{
      const value=content.value.trim();if(!value)return toast(x.required);
      try{const payload={type:type.value,category:category.value,content:value};
        if(memory)await api('/api/memory/'+encodeURIComponent(memory.id),{method:'PUT',body:JSON.stringify(payload)});
        else await api('/api/memory',{method:'POST',body:JSON.stringify(payload)});
        state.status='';await loadMemories();render();toast(x.saved);
      }catch(e){toast(e.message)}
    }));
    root.append(type,category,content,actions);modalBody().replaceChildren(root);
  }
  async function resolve(memory,action){
    const x=t();try{await api('/api/memory/'+encodeURIComponent(memory.id)+'/resolve',{method:'POST',body:JSON.stringify({action})});await loadMemories();render();toast(action==='accept'?x.accepted:x.rejected)}catch(e){showError(e.message)}
  }
  async function memoryAction(memory,action){
    const x=t();try{await api('/api/memory/'+encodeURIComponent(memory.id)+'/'+action,{method:'POST'});await loadMemories();render();toast(action==='archive'?x.archivedToast:x.restored)}catch(e){showError(e.message)}
  }
  async function removeMemory(memory){
    const x=t();if(!confirm(x.delConfirm))return;
    try{await api('/api/memory/'+encodeURIComponent(memory.id),{method:'DELETE'});await loadMemories();render();toast(x.deleted)}catch(e){showError(e.message)}
  }
  function toast(message){const node=document.getElementById('toast');if(!node)return;node.textContent=message;node.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>node.classList.remove('show'),1800)}
  button.addEventListener('click',openModal);
  document.getElementById('modalClose')?.addEventListener('click',()=>{state.opened=false});
  document.getElementById('modalBackdrop')?.addEventListener('click',()=>{state.opened=false});
  window.addEventListener('redlighte:languagechange',()=>{if(state.opened&&!modal().hidden){modalTitle().textContent=t().title;render()}});
})();