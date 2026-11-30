(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const account = el('account-dialog');
  const shop = el('upgrade-dialog');
  const form = el('credentials');
  const pending = new Map();
  const prefix = 'zl-profile-wave:';
  let player = null;
  let run = null;
  let decisions = [];
  let registering = false;
  let busy = false;
  let flushing = null;
  let savingMessage = '';
  let retryTimer;
  let loadFailed = false;
  let returnToShop = false;
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(prefix)) {
        const value = JSON.parse(localStorage.getItem(key));
        if (value?.receipt) pending.set(value.receipt,value);
      }
    }
  } catch { /* Memory queue remains available if storage is disabled. */ }

  async function request(action,body) {
    let response;
    try {
      response = await fetch('/api/'+action,body===undefined ? {cache:'no-store'} : {
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
      });
    } catch { throw new Error('Нет связи с сервером. Попробуйте ещё раз.'); }
    const data=await response.json().catch(()=>({error:'Сервис сохранений временно недоступен.'}));
    if (!response.ok || data.error) throw Object.assign(new Error(data.error),{status:response.status});
    return data;
  }
  const upgrades = [
    ['health','Прочность ворот',n=>(100+50*n)+' HP'],
    ['damage','Урон всех турелей',n=>'+'+(10*n)+'%'],
    ['reach','Дальность стрельбы',n=>'+'+(10*n)+'%'],
    ['rate','Скорострельность',n=>'+'+(10*n)+'%']
  ];
  function render() {
    el('open-account').textContent=player?.login || 'Аккаунт';
    el('account-title').textContent=player?.login || (registering?'Создать аккаунт':'Вход в аккаунт');
    form.hidden=!!player;
    el('signed-in').hidden=!player;
    el('account-summary').textContent=player ? 'Побед: '+player.wins+' · Кредитов: '+player.credits : '';
    el('auth-mode').textContent=registering?'Уже есть аккаунт? Войти':'Создать аккаунт';
    el('auth-submit').textContent=registering?'Зарегистрироваться':'Войти';
    form.elements.password.autocomplete=registering?'new-password':'current-password';
    form.elements.password.minLength=8;
    el('upgrade-balance').textContent=player?'Баланс: '+player.credits+' кредитов':'Войдите, чтобы получать кредиты за победы. Награда зависит от сложности.';
    el('shop-login').hidden=!!player;
    const list=el('upgrade-list');
    list.replaceChildren();
    for (const [key,title,value] of upgrades) {
      const level=player?.levels[key]??0;
      const price=ZL.upgradePrice(level);
      const row=document.createElement('div');
      row.className='upgrade-row';
      const info=document.createElement('div');
      const label=document.createElement('strong');
      label.textContent=title;
      const next=document.createElement('small');
      next.textContent=value(level)+' → '+value(level+1);
      info.append(label,next);
      const buy=document.createElement('button');
      buy.type='button'; buy.className='button-secondary';
      buy.textContent=String(price)+' кр.';
      buy.setAttribute('aria-label',title+' за '+price+' кредитов');
      buy.disabled=busy || !player || player.credits<price;
      buy.onclick=()=>purchase(key,level);
      row.append(info,buy); list.append(row);
    }
    const saved=player?.resume;
    el('resume-run').hidden=!saved;
    el('resume-run').textContent=saved?'Продолжить · волна '+saved.wave+'/'+((saved.waveLimit??ZL.DEFAULT_WAVE_LIMIT)||'∞'):'';
    el('profile-hint').textContent=player ? savingMessage :
      (loadFailed?'Нет связи с аккаунтом. Доступна игра гостем.':'Гостевая игра. Для сохранения прогресса войдите в аккаунт.');
  }
  async function reload() {
    const data=await request('profile');
    player=data.profile; loadFailed=false; render();
  }
  function openAccount(fromShop=false) {
    returnToShop=fromShop;
    registering=false;
    el('auth-message').textContent=savingMessage;
    render();
    account.showModal();
  }
  el('open-account').onclick=()=>openAccount();
  el('open-upgrades').onclick=async()=>{
    el('upgrade-message').textContent=savingMessage || 'Каждый следующий уровень стоит на 10% дороже предыдущего. Цена округляется до целых кредитов.';
    render(); shop.showModal();
    try { await reload(); await flush(); } catch (e) { el('upgrade-message').textContent=e.message; }
  };
  el('shop-login').onclick=()=>{ shop.close(); openAccount(true); };
  account.addEventListener('close',()=>{
    form.elements.password.value='';
    if (returnToShop) { returnToShop=false; if (!shop.open) shop.showModal(); }
  });
  el('auth-mode').onclick=()=>{
    registering=!registering;
    el('auth-message').textContent=registering?'Логин от 3 символов, пароль от 8.':'';
    render();
  };
  form.onsubmit=async event=>{
    event.preventDefault();
    if (busy) return;
    busy=true; el('auth-submit').disabled=true; el('auth-mode').disabled=true;
    try {
      const data=await request(registering?'register':'login',{login:form.elements.login.value,password:form.elements.password.value});
      player=data.profile; form.reset(); savingMessage=''; render();
      el('auth-message').textContent='Прогресс сохраняется в этом аккаунте.';
      if (returnToShop && account.open) account.close();
      void flush();
    } catch(e) { el('auth-message').textContent=e.message; }
    finally { busy=false; el('auth-submit').disabled=false; el('auth-mode').disabled=false; render(); }
  };
  el('logout').onclick=async()=>{
    if (busy) return;
    busy=true;
    try {
      await flush();
      await request('logout',{});
      player=null; run=null; registering=false; savingMessage='';
      el('auth-message').textContent='Вы вышли из аккаунта.';
    } catch(e) { el('auth-message').textContent=e.message; }
    finally { busy=false; render(); }
  };
  async function purchase(key,level) {
    if (busy || !player) return;
    busy=true; render();
    try {
      const result=await request('purchase',{player:player.id,key,level});
      player=result.profile;
      el('upgrade-message').textContent='Улучшение куплено. Действует с начала новой партии.';
    } catch(e) {
      el('upgrade-message').textContent=e.message;
      await reload().catch(()=>{});
    } finally { busy=false; render(); }
  }
  function drop(item) {
    pending.delete(item.receipt);
    try { localStorage.removeItem(prefix+item.receipt); } catch {}
  }
  async function sendPending() {
    while (player) {
      const item=Array.from(pending.values()).filter(entry=>entry.player===player.id)
        .sort((a,b)=>a.run.localeCompare(b.run)||a.wave-b.wave)[0];
      if (!item) return;
      try {
        const data=await request(item.action,item);
        drop(item);
        if (player?.id===item.player) {
          player=data.profile;
          savingMessage='';
          if (data.earnedCredits != null && run?.id === item.run) {
            const summary = item.action === 'clear' ? 'Лаборатория спасена' : 'Ворота разрушены';
            el('result-copy').textContent = summary + ' · +' + data.earnedCredits.toLocaleString('ru-RU') + ' кр.';
          }
          render();
        }
      } catch (e) {
        savingMessage=e.message;
        if ([400,404,409].includes(e.status)) {
          drop(item);
          // Other decisions from this divergent run cannot replace its server checkpoint.
          for (const later of pending.values()) if (later.run===item.run) drop(later);
        } else {
          clearTimeout(retryTimer);
          if (e.status!==401) retryTimer=setTimeout(flush,10000);
        }
        el('auth-message').textContent=savingMessage;
        el('upgrade-message').textContent=savingMessage;
        render();
        return;
      }
    }
  }
  function flush() {
    if (!flushing) flushing=sendPending().finally(()=>{flushing=null;});
    return flushing;
  }
  async function begin(difficulty,waveLimit,resume=false) {
    await initial;
    if (loadFailed) await reload().catch(()=>{});
    decisions=[]; run=null;
    if (!player) return null;
    await flush();
    if (resume && !player.resume) throw new Error('Нет незавершённой партии.');
    const data=await request(resume?'resume':'start',resume?
      {player:player.id,run:player.resume.id}:{player:player.id,difficulty,waveLimit});
    run={id:data.run,player:player.id};
    return data.checkpoint;
  }
  function finishWave(wave,defeat=false) {
    if (!run) return;
    const item={player:run.player,run:run.id,wave,receipt:crypto.randomUUID(),action:defeat?'defeat':'clear',actions:decisions};
    decisions=[];
    pending.set(item.receipt,item);
    try { localStorage.setItem(prefix+item.receipt,JSON.stringify(item)); } catch {}
    void flush();
  }
  window.addEventListener('online',flush);
  const initial=reload().then(flush).catch(()=>{loadFailed=true;render();});
  render();
  globalThis.ZLProfile={begin,finishWave,record:action=>{if(run) decisions.push(action);},get ranked(){return !!run;},initial};
})();
