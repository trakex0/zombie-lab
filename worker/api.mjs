const { Game, seededRandom, DIFFICULTIES, DEFAULT_WAVE_LIMIT, WAVE_LIMITS, upgradePrice,
  VICTORY_BONUS, ENDLESS_WAVE_PERCENT } = globalThis.ZL;
const attributes = ['health','damage','reach','rate'];
const str = new TextEncoder();
const cookieName = '__Host-zl_player';
const lifetime = 30 * 86400;
const hex = bytes => Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2,'0')).join('');
const token = size => hex(crypto.getRandomValues(new Uint8Array(size)));
const digest = async value => hex(await crypto.subtle.digest('SHA-256',str.encode(value)));
function issue(status, message) { throw Object.assign(new Error(message),{status}); }
function json(data, status = 200, headers = {}) {
  return Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}});
}
async function passwordHash(password, salt) {
  const key = await crypto.subtle.importKey('raw',str.encode(password),'PBKDF2',false,['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations:100000,salt:str.encode(salt)},key,256));
}
function equalHash(a,b) {
  let different = 0;
  for (let i=0;i<a.length;i++) different |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return different === 0 && a.length === b.length;
}
const levels = p => Object.fromEntries(attributes.map(key => [key,p[key]]));
async function profile(db,id) {
  const p = await db.prepare('SELECT id,login,credits,wins,health,damage,reach,rate FROM players WHERE id=?').bind(id).first();
  const resume = await db.prepare(`SELECT id,wave,COALESCE(json_extract(checkpoint,'$.waveLimit'),?) AS waveLimit
    FROM runs WHERE player_id=? AND wave>0 AND checkpoint<>'{}' ORDER BY updated_at DESC,rowid DESC LIMIT 1`)
    .bind(DEFAULT_WAVE_LIMIT,id).first();
  return {id:p.id,login:p.login,credits:p.credits,wins:p.wins,levels:levels(p),resume};
}
async function limit(db,key,max,now) {
  const row = await db.prepare(`INSERT INTO login_limits(bucket,attempts,expires_at) VALUES(?,1,?)
    ON CONFLICT(bucket) DO UPDATE SET attempts=CASE WHEN expires_at<=? THEN 1 ELSE attempts+1 END,
    expires_at=CASE WHEN expires_at<=? THEN excluded.expires_at ELSE expires_at END RETURNING attempts`)
    .bind(key,now+900,now,now).first();
  if (row.attempts > max) issue(429,'Слишком много попыток. Попробуйте через 15 минут.');
}
async function authorize(db, req, action, body, now) {
  const {password} = body;
  const login = typeof body.login === 'string' ? body.login.trim().normalize('NFKC') : '';
  if (!/^[\p{L}\p{N}_-]{3,24}$/u.test(login)) issue(400,'Логин должен содержать от 3 до 24 букв, цифр, дефисов или подчёркиваний.');
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) issue(400,'Длина пароля — от 8 до 128 символов.');
  const loginKey = login.toLowerCase();
  const ip = req.headers.get('CF-Connecting-IP') || 'unknown';
  await limit(db,'ip:'+await digest(ip),action==='register'?30:100,now);
  await limit(db,'login:'+await digest(loginKey),18,now);
  let id;
  if (action === 'register') {
    id = crypto.randomUUID();
    const salt = token(16);
    const hash = await passwordHash(password,salt);
    const row = await db.prepare('INSERT INTO players(id,login,login_key,salt,password_hash) VALUES(?,?,?,?,?) ON CONFLICT(login_key) DO NOTHING RETURNING id')
      .bind(id,login,loginKey,salt,hash).first();
    if (!row) issue(409,'Этот логин уже занят.');
  } else {
    const row = await db.prepare('SELECT id,salt,password_hash FROM players WHERE login_key=?').bind(loginKey).first();
    const hash = await passwordHash(password,row?.salt ?? '00000000000000000000000000000000');
    if (!equalHash(hash,row?.password_hash ?? '0'.repeat(64)) || !row) issue(401,'Неверный логин или пароль.');
    id = row.id;
  }
  const secret = token(32);
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE expires_at<=?').bind(now),
    db.prepare('DELETE FROM login_limits WHERE expires_at<=?').bind(now),
    db.prepare('DELETE FROM login_limits WHERE bucket=?').bind('login:'+await digest(loginKey)),
    db.prepare('INSERT INTO sessions(token_hash,player_id,expires_at) VALUES(?,?,?)').bind(await digest(secret),id,now+lifetime)
  ]);
  return json({profile:await profile(db,id)},200,{'Set-Cookie':sessionCookie(secret,lifetime)});
}
function sessionCookie(value,age) {
  return cookieName+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+age;
}
function verifyWave(checkpoint, actions, defeat) {
  if (!Array.isArray(actions) || actions.length>3000) issue(400,'Некорректная запись волны.');
  const game = new Game();
  game.restore(checkpoint,0);
  const operations = {buy:1,sell:1,reroll:0,move:2,unlock:1};
  for (const action of actions) {
    if (!Array.isArray(action)) issue(400,'Некорректное действие.');
    const [name,...args] = action;
    if (!Object.hasOwn(operations,name) || args.length !== operations[name] || !args.every(Number.isInteger) || !game[name](...args)) {
      issue(409,'Не удалось подтвердить расстановку башен.');
    }
  }
  game.start();
  const maxTicks = 36000 + game.waveSize * 60;
  for (let tick=0;tick<maxTicks && game.phase==='battle';tick++) game.step(1/60,tick*1000/60);
  const verified = defeat ? game.phase === 'defeat' : game.phase === 'prepare' || game.phase === 'victory';
  if (!verified) issue(409,'Не удалось подтвердить результат волны.');
  return game;
}
async function runAction(db,id,action,body,now) {
  if (action==='start') {
    if (!Number.isInteger(body.difficulty) || !DIFFICULTIES[body.difficulty]) issue(400,'Выберите сложность.');
    const waveLimit = body.waveLimit === undefined ? DEFAULT_WAVE_LIMIT : body.waveLimit;
    if (!WAVE_LIMITS.includes(waveLimit)) issue(400,'Выберите количество волн.');
    const p = await profile(db,id);
    const game = new Game(undefined,seededRandom(crypto.getRandomValues(new Uint32Array(1))[0]));
    game.reset(0,DIFFICULTIES[body.difficulty],p.levels,waveLimit);
    const checkpoint = game.checkpoint();
    const run = crypto.randomUUID();
    await db.prepare('INSERT INTO runs(id,player_id,wave,checkpoint,updated_at) VALUES(?,?,1,?,?)')
      .bind(run,id,JSON.stringify(checkpoint),now).run();
    return json({run,checkpoint});
  }
  if (typeof body.run !== 'string') issue(400,'Не указана партия.');
  const row = await db.prepare('SELECT * FROM runs WHERE id=? AND player_id=?').bind(body.run,id).first();
  if (!row) issue(404,'Сохранение не найдено.');
  const active = row.wave > 0 && row.checkpoint !== '{}';
  if (action==='resume') {
    if (!active) issue(409,'Партия завершена.');
    return json({run:row.id,checkpoint:JSON.parse(row.checkpoint)});
  }
  if (typeof body.receipt !== 'string' || body.receipt.length>64) issue(400,'Не указана запись волны.');
  const checkpoint = JSON.parse(row.checkpoint);
  if (row.receipt===body.receipt) return json({profile:await profile(db,id),earnedCredits:checkpoint.earnedCredits ?? null});
  if (!active || row.wave!==body.wave) issue(409,'Эта партия уже изменена на другом устройстве.');
  const defeat = action === 'defeat';
  const endless = checkpoint.waveLimit === 0;
  // Replay any outcome that can grant credits, including the unfinished wave in endless mode.
  const game = !defeat || endless ? verifyWave(checkpoint,body.actions,defeat) : null;
  const won = game?.phase === 'victory';
  const finished = won || defeat;
  let earnedCredits = null;
  if (won || (defeat && endless)) {
    const percent = won ? 100 + VICTORY_BONUS[game.waveLimit] : (game.wave - 1) * ENDLESS_WAVE_PERCENT;
    earnedCredits = Math.round(game.difficulty.victoryCredits * percent / 100);
  }
  const statements = [];
  if (earnedCredits > 0) statements.push(db.prepare('UPDATE players SET credits=credits+?,wins=wins+? WHERE id=? AND EXISTS(SELECT 1 FROM runs WHERE id=? AND player_id=? AND wave=?)')
    .bind(earnedCredits,Number(won),id,row.id,id,row.wave));
  statements.push(db.prepare('UPDATE runs SET wave=?,checkpoint=?,receipt=?,updated_at=? WHERE id=? AND wave=?')
    .bind(finished?0:game.wave,JSON.stringify(finished?{earnedCredits}:game.checkpoint()),body.receipt,now,row.id,row.wave));
  const changes = await db.batch(statements);
  if (!changes.at(-1).meta.changes) {
    const last = await db.prepare('SELECT receipt FROM runs WHERE id=?').bind(row.id).first();
    if (last?.receipt!==body.receipt) issue(409,'Эта партия уже изменена на другом устройстве.');
  }
  return json({profile:await profile(db,id),earnedCredits});
}

async function api(req,env,url) {
  const action = url.pathname.slice(5);
  const db = env.DB;
  const now = Math.floor(Date.now()/1000);
  let body = {};
  if (action!=='profile' || req.method!=='GET') {
    if (req.method!=='POST') issue(405,'Метод недоступен.');
    if ((req.headers.get('origin') && req.headers.get('origin')!==url.origin) ||
        req.headers.get('sec-fetch-site')==='cross-site' || !/^application\/json(?:;|$)/i.test(req.headers.get('content-type')??'')) issue(403,'Запрос отклонён.');
    if (Number(req.headers.get('content-length'))>100000) issue(413,'Слишком большой запрос.');
    const raw = await req.text();
    if (raw.length>100000) issue(413,'Слишком большой запрос.');
    try { body=JSON.parse(raw); } catch { issue(400,'Некорректный запрос.'); }
    if (!body || typeof body!=='object' || Array.isArray(body)) issue(400,'Некорректный запрос.');
  }
  if (action==='register' || action==='login') return authorize(db,req,action,body,now);
  const secret = (req.headers.get('cookie')??'').match(/(?:^|;\s*)__Host-zl_player=([a-f0-9]{64})(?:;|$)/)?.[1];
  const hash = secret && await digest(secret);
  const user = hash && await db.prepare('SELECT player_id FROM sessions WHERE token_hash=? AND expires_at>?').bind(hash,now).first();
  if (action==='profile') return json({profile:user ? await profile(db,user.player_id) : null});
  if (action==='logout') {
    if (hash) await db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(hash).run();
    return json({profile:null},200,{'Set-Cookie':sessionCookie('',0)});
  }
  if (!user) issue(401,'Войдите в аккаунт, чтобы сохранить прогресс.');
  const id=user.player_id;
  if (body.player!==id) issue(401,'Аккаунт изменился. Войдите повторно.');
  if (action==='purchase') {
    const key=body.key, expected=body.level;
    if (!attributes.includes(key) || !Number.isSafeInteger(expected) || expected<0) issue(400,'Неизвестное улучшение.');
    const cost=upgradePrice(expected);
    if (!Number.isSafeInteger(cost)) issue(409,'Проверьте баланс и текущий уровень улучшения.');
    const row=await db.prepare(`UPDATE players SET credits=credits-?, ${key}=${key}+1 WHERE id=? AND ${key}=? AND credits>=? RETURNING id`)
      .bind(cost,id,expected,cost).first();
    if (!row) issue(409,'Проверьте баланс и текущий уровень улучшения.');
    return json({profile:await profile(db,id)});
  }
  if (['start','resume','clear','defeat'].includes(action)) return runAction(db,id,action,body,now);
  issue(404,'Страница не найдена.');
}
export default {
  async fetch(request,env) {
    const url=new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try { return await api(request,env,url); }
      catch (error) {
        if (!error.status) console.error('Account API:',error.message);
        return json({error:error.status?error.message:'Сервис сохранений временно недоступен.'},error.status||503);
      }
    }
    const name=url.pathname==='/'?'/index.html':url.pathname;
    if (!Object.hasOwn(assets,name)) return new Response('Не найдено',{status:404});
    const [type,data]=assets[name];
    return new Response(request.method==='HEAD'?null:Uint8Array.from(atob(data),ch=>ch.charCodeAt(0)),{
      headers:{'Content-Type':type+(type.startsWith('text/')?'; charset=utf-8':''),'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'}
    });
  }
};
