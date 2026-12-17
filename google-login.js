(()=>{
  const labels={fa:'ادامه با Google',en:'Continue with Google',ko:'Google로 계속하기',zh:'使用 Google 继续',tr:'Google ile devam et',fr:'Continuer avec Google',es:'Continuar con Google',hi:'Google से जारी रखें'};
  const language=()=>String(localStorage.getItem('redlighte_language')||'en').split('-')[0];
  const styles=()=>{
    if(document.getElementById('redlighteGoogleStyles'))return;
    const style=document.createElement('style');
    style.id='redlighteGoogleStyles';
    style.textContent='.ra-google-wrap{display:grid;gap:9px;margin-top:10px}.ra-divider{display:flex;align-items:center;gap:10px;color:#777;font-size:10px;font-weight:700}.ra-divider:before,.ra-divider:after{content:"";height:1px;flex:1;background:rgba(255,255,255,.1)}.ra-google{height:50px;border:1px solid rgba(255,255,255,.13);border-radius:15px;background:rgba(255,255,255,.045);color:#fff;display:flex;align-items:center;justify-content:center;gap:10px;font-family:inherit;font-size:13px;font-weight:800;direction:inherit;cursor:pointer;transition:background .16s,border-color .16s,transform .16s}.ra-google:hover{background:rgba(255,255,255,.075);border-color:rgba(255,255,255,.2);transform:translateY(-1px)}.ra-google svg{width:18px;height:18px}.ra-google:disabled{opacity:.55;cursor:wait}';
    document.head.appendChild(style);
  };
  const icon='<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M21.35 12.23c0-.7-.06-1.37-.18-2H12v3.79h5.22a4.46 4.46 0 0 1-1.94 2.93v2.43h3.14c1.84-1.7 2.93-4.2 2.93-7.15Z"/><path fill="#34A853" d="M12 21.75c2.63 0 4.84-.87 6.45-2.36l-3.14-2.43c-.87.58-1.98.92-3.31.92-2.54 0-4.69-1.72-5.46-4.03H3.29v2.5A9.74 9.74 0 0 0 12 21.75Z"/><path fill="#FBBC05" d="M6.54 13.85A5.85 5.85 0 0 1 6.24 12c0-.64.11-1.27.3-1.85v-2.5H3.29A9.75 9.75 0 0 0 2.25 12c0 1.57.38 3.05 1.04 4.35l3.25-2.5Z"/><path fill="#EA4335" d="M12 6.12c1.43 0 2.71.49 3.72 1.45l2.79-2.79C16.84 3.22 14.63 2.25 12 2.25a9.74 9.74 0 0 0-8.71 5.4l3.25 2.5C7.31 7.84 9.46 6.12 12 6.12Z"/></svg>';
  function inject(){
    const form=document.querySelector('#raForm');
    if(!form||form.querySelector('.ra-google-wrap'))return;
    const submit=form.querySelector('.ra-button');
    if(!submit)return;
    const wrap=document.createElement('div');
    wrap.className='ra-google-wrap';
    const divider=document.createElement('div');
    divider.className='ra-divider';
    const lang=language();
    divider.textContent=lang==='fa'?'یا':({en:'or',ko:'또는',zh:'或',tr:'veya',fr:'ou',es:'o',hi:'या'}[lang]||'or');
    const button=document.createElement('button');
    button.className='ra-google';
    button.type='button';
    button.innerHTML=icon+'<span></span>';
    button.querySelector('span').textContent=labels[lang]||labels.en;
    button.addEventListener('click',()=>{
      const next=new URLSearchParams(location.search).get('next');
      const params=new URLSearchParams();
      if(next)params.set('next',next);
      const age=form.querySelector('[name="ageConfirmed"]');
      const privacy=form.querySelector('[name="privacyAcknowledged"]');
      const terms=form.querySelector('[name="termsAccepted"]');
      if(!age||!privacy||!terms)return;
      if(age&&privacy&&terms){
        if(!age.checked){age.focus();age.reportValidity();return;}
        if(!privacy.checked){privacy.focus();privacy.reportValidity();return;}
        if(!terms.checked){terms.focus();terms.reportValidity();return;}
        params.set('ageConfirmed','1');
        params.set('privacyAcknowledged','1');
        params.set('termsAccepted','1');
      }
      location.href='/api/auth/google?'+params.toString();
    });
    wrap.append(divider,button);
    submit.insertAdjacentElement('afterend',wrap);
  }
  styles();
  const observer=new MutationObserver(inject);
  observer.observe(document.documentElement,{subtree:true,childList:true});
  inject();
  setTimeout(inject,300);
})();