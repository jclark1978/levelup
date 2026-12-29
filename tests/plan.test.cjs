const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const {readFileSync} = require('node:fs');
const html = readFileSync(require('node:path').join(__dirname, '../index.html'), 'utf8');
const src = html.match(/<script>\s*\{([\s\S]*?)document\.getElementById\("who-btn"\)\.addEventListener/)[1];
class Element {
  constructor(tag, text = '') { this.tag = tag; this.text = text; this.children = []; this.events = {}; this.classList = {toggle() {}}; }
  append(...nodes) { this.children.push(...nodes); }
  get textContent() { return this.text + this.children.map(n => n.textContent).join(' '); }
  addEventListener(type, cb) { this.events[type] = cb; }
  setAttribute(key, value) { (this.attrs ||= {})[key] = String(value); }
}
function state(profile, expression, script = src) {
  const document = {addEventListener() {}, getElementById: () => null, createElement: tag => new Element(tag), createTextNode: text => new Element('#text', text)};
  return vm.runInNewContext(`${script}\nS.profile=${JSON.stringify(profile)}; S.settings.startDate=TODAY; const result=(${expression}); result?.then ? result.then(JSON.stringify) : JSON.stringify(result);`, {document, Node: Element, window: {addEventListener() {}}, AbortController, setTimeout, clearTimeout});
}
const run = (profile, expr) => JSON.parse(state(profile, expr));
test('every stretch has its own direct, named video link', () => {
  const rows = run('Logan', `(()=>{
    const view=document.createElement('main'); vDailyStretches(view);
    return view.children[0].children.find(n=>n.tag==='ol').children.map(li=>{
      const title=li.children.find(n=>n.tag==='h3').textContent;
      const link=li.children.find(n=>n.tag==='a');
      return {title,href:link?.attrs?.href,label:link?.attrs?.['aria-label'],target:link?.attrs?.target};
    });
  })()`);
  assert.equal(rows.length,5);
  assert.equal(new Set(rows.map(r=>r.href)).size,5);
  for(const row of rows){
    assert.match(row.href,/^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/);
    assert.equal(row.label,'Watch video: '+row.title);
    assert.equal(row.target,'_blank');
  }
});
test('each stretch shows its hold time and whether to switch sides', () => {
  const timings = run('Logan', `(()=>{
    const view=document.createElement('main'); vDailyStretches(view);
    return Object.fromEntries(view.children[0].children.find(n=>n.tag==='ol').children.map(li=>[
      li.children.find(n=>n.tag==='h3').textContent,
      li.children.find(n=>n.textContent.includes('20–30 seconds'))?.textContent ?? null
    ]));
  })()`);
  assert.deepEqual(timings, {
    'Standing quad stretch':'20–30 seconds per side',
    'Seated hamstring stretch':'20–30 seconds per side',
    'Wall calf stretch':'20–30 seconds per side',
    'Hip flexor stretch':'20–30 seconds per side',
    'Doorway chest stretch':'20–30 seconds total, both sides together'
  });
});

test('Logan and Layton get the same days, machines, sets and cardio', () => {
  assert.deepEqual(run('Logan', 'sessionTypes()'), ['A','B','C','X']);
  const plan='sessionTypes().map(t=>{const w=build(TODAY,t);return [t,Object.entries(w.lifts).map(([k,s])=>[k,s.length]),w.cardio.min];})';
  assert.deepEqual(run('Layton', plan), run('Logan', plan));
  assert.deepEqual(run('Logan', 'Object.keys(build(TODAY,"C").lifts)'), ['legpress','chest','lat','calf']);
});
test('Logan sees Day C after A and B even if he did a bonus, and bonus after all three', () => {
  assert.deepEqual(run('Logan', `(()=>{const finish=(t,i)=>{const d=addDays(TODAY,i); S.workouts[d]={...build(d,t),done:true};}; finish('X',0); finish('A',1); finish('B',2); const afterTwo=nextType(TODAY); finish('C',3); return [afterTwo,nextType(TODAY),nextType(addDays(TODAY,7))];})()`), ['C','X','A']);
});
test('new Logan lifting days start with two sets per machine and his bonus is easy cardio only', () => {
  assert.deepEqual(run('Logan', `sessionTypes().map(t=>{const w=build(TODAY,t);return [t,Object.values(w.lifts).map(s=>s.length),w.cardio.min];})`), [['A',[2,2,2,2],10],['B',[2,2,2,2],10],['C',[2,2,2,2],10],['X',[],20]]);
});
test('older workouts still use their original logged lifts, and Layton’s weights carry over from them', () => {
  assert.deepEqual(run('Logan', `workoutLifts({type:'X',lifts:{legpress:[{w:'90',r:'12',d:true}],chest:[],lat:[],abs:[]}})`), ['legpress','chest','lat','abs']);
  assert.deepEqual(run('Layton', `(()=>{
    const d=addDays(TODAY,-7),old={date:d,type:'A',done:true,feel:{},lifts:Object.fromEntries(SESS.A.lifts.map(k=>[k,[{w:'130',r:'13',d:true}]]))};
    S.workouts[d]=old;S.settings.startDate=addDays(TODAY,-7);
    return [workoutSession(old).sub,workoutLifts(old).length,build(TODAY,'A').lifts.legpress.map(s=>s.w),JSON.stringify(S.workouts[d])===JSON.stringify(old)];
  })()`), ['Push + legs',6,['130','130'],true]);
});

test('starting Day C renders its machines and the new bonus renders no set inputs', () => {
  const view = run('Logan', `(()=>{
    touch=w=>{ S.workouts[w.date]=w; }; render=()=>{}; S.date=TODAY;
    const show=()=>{const v=document.createElement('div');vToday(v);return v;};
    const visit=(n,match)=>n.tag==='button'&&n.textContent.startsWith(match)?n:n.children.map(c=>visit(c,match)).find(Boolean);
    visit(show(),'Day C').events.click(); const c=show().textContent;
    visit(show(),'Bonus').events.click(); const x=show().textContent;
    visit(show(),'Day C').events.click();
    return [c,x,getW(TODAY).type];
  })()`);
  assert.match(view[0], /Day C: Full body/);
  assert.match(view[0], /Lat Pulldown/);
  assert.match(view[1], /20 min bike or incline walk/);
  assert.doesNotMatch(view[1], /Weight \(lb\)/);
  assert.equal(view[2], 'C');
});

test('saved Day C remains readable when new three-day plans are disabled', () => {
  const result = state('Logan', '[sessionTypes(),workoutSession({type:"C",plan:"logan-three-day"}).name]', src.replace('THREE_DAY=true','THREE_DAY=false'));
  assert.deepEqual(JSON.parse(result), [['A','B','X'],'Day C']);
});

test('Daily Stretches sits after Bonus and opens without starting or changing a workout', () => {
  for (const profile of ['Logan','Layton']) {
    const result = run(profile, `(()=>{
      S.date=TODAY;
      S.workouts[TODAY]=build(TODAY,'A');
      const snapshot=JSON.stringify(S.workouts);
      let view;
      render=()=>{view=document.createElement('main');vToday(view);};
      const controls=()=>view.children.find(n=>n.tag==='div'&&n.children.some(c=>c.tag==='button'&&c.textContent.startsWith('Bonus'))).children;
      render(); const options=controls();
      const stretch=options.at(-1); const label=stretch.textContent;
      if(!label.startsWith('Daily Stretches')) return {label};
      stretch.events.click(); const text=view.textContent;
      const unchanged=JSON.stringify(S.workouts)===snapshot;
      controls()[0].events.click();
      return {label,previous:options.at(-2).textContent,text,unchanged,returned:!view.textContent.includes('Doorway chest stretch')};
    })()`);
    assert.match(result.label,/^Daily Stretches/);
    assert.match(result.previous,/^Bonus/);
    assert.match(result.text,/Standing quad stretch.*Seated hamstring stretch.*Wall calf stretch.*Hip flexor stretch.*Doorway chest stretch/);
    assert.match(result.text,/20–30 seconds/);
    assert.equal(result.unchanged,true);
    assert.equal(result.returned,true);
  }
});

const coachView = `
  globalThis.localStorage={getItem:()=>JSON.stringify('test-key')};
  S.settings.coachUrl='https://openrouter.ai/api/v1';
  S.settings.coachModel='openai/gpt-4o-mini';
  const show=()=>{const v=document.createElement('main');vCoach(v);return v;};
  const find=(n,match)=>match(n)?n:n.children.map(c=>find(c,match)).find(Boolean);
  render=()=>{};
`;

test('New chat keeps the old one under Past chats, where it can be reopened or deleted', async () => {
  const r=JSON.parse(await state('Logan', `(async()=>{
    ${coachView}
    const store={'levelup:logan:coachKey':'"test-key"'};
    globalThis.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v;}};
    globalThis.scrollTo=()=>{};globalThis.confirm=()=>true;
    globalThis.fetch=async()=>({ok:true,json:async()=>({choices:[{message:{content:'Answer'}}]})});
    S.workouts[TODAY]=build(TODAY,'A');
    const send=async q=>{const v=show();find(v,n=>n.tag==='input').value=q;await find(v,n=>n.tag==='form').events.submit({preventDefault(){}});};
    const button=t=>find(show(),n=>n.tag==='button'&&(n.textContent.startsWith(t)||n.attrs?.['aria-label']===t));
    await send('First question');
    const hiddenWhileOpen=!button('First question');
    button('New chat').events.click();
    const cleared=S.chat.length;
    await send('Second question');
    button('First question').events.click();
    const reopened=S.chat.map(m=>m.content);
    await send('Follow up');
    const saved=chatsOf('Logan').map(c=>c.messages.length);
    button('Delete chat: Second question').events.click();
    return {hiddenWhileOpen,cleared,reopened,saved,left:chatsOf('Logan').length,layton:chatsOf('Layton').length,workout:!!S.workouts[TODAY],pending:Object.keys(store).some(k=>k.includes('pending'))};
  })()`));
  assert.deepEqual(r,{hiddenWhileOpen:true,cleared:0,reopened:['First question','Answer'],saved:[4,2],left:1,layton:0,workout:true,pending:false});
});

test('Coach sends just three prior exchanges and limits the reply', async () => {
  const result=JSON.parse(await state('Logan', `(async()=>{
    ${coachView}
    S.chat=Array.from({length:16},(_,i)=>({role:i%2?'assistant':'user',content:'Message '+i}));
    let payload;
    globalThis.fetch=async (_url,options)=>{
      payload=JSON.parse(options.body);
      return {ok:true,json:async()=>({choices:[{message:{content:'Test answer'}}]})};
    };
    const view=show();
    find(view,n=>n.tag==='input').value='Next question';
    await find(view,n=>n.tag==='form').events.submit({preventDefault(){}});
    return {sent:payload.messages.slice(1).map(m=>m.content),limit:payload.max_tokens,visible:S.chat.length};
  })()`));
  assert.deepEqual(result,{
    sent:['Message 10','Message 11','Message 12','Message 13','Message 14','Message 15','Next question'],
    limit:300,visible:18
  });
});

const ask = (setup, replies) => `(async()=>{
  ${coachView}
  ${setup}
  const sent=[],replies=${JSON.stringify(replies)};
  globalThis.fetch=async (_url,o)=>{sent.push(JSON.parse(o.body));const r=replies.shift();
    return {ok:!r.status,status:r.status||200,json:async()=>({choices:[{message:r}]})};};
  const view=show();
  find(view,n=>n.tag==='input').value='Next question';
  await find(view,n=>n.tag==='form').events.submit({preventDefault(){}});
  return {sent,chat:S.chat,err:S.coachErr};
})()`;
const call = (name, args) => ({role:'assistant',content:null,tool_calls:[{id:'c1',type:'function',function:{name,arguments:args}}]});

test('Coach sees each lifter\'s own plan and today\'s live sets, without the name', async () => {
  const week3 = `S.settings.startDate=addDays(TODAY,-14);`;
  const live = `const w=build(TODAY,'A');w.lifts.legpress[0]={w:'110',r:'13',d:true};w.lifts.legpress[1].w='120';w.feel.legpress='hard';S.workouts[TODAY]=w;`;
  const logan = JSON.parse(await state('Logan', ask(week3+live, [{content:'ok'}]))).sent[0].messages[0].content;
  assert.match(logan, /three full-body days/);
  assert.match(logan, /Day C: Leg Press 2 x 12-15/);
  assert.match(logan, /Day A, in progress/);
  assert.match(logan, /Leg Press \(target 12-15 reps\): done 110 lb x 13; left 120 lb; felt too heavy/);
  assert.doesNotMatch(logan, /Logan/);
  const layton = JSON.parse(await state('Layton', ask(week3, [{content:'ok'}]))).sent[0].messages[0].content;
  assert.match(layton, /three full-body days/);
  assert.match(layton, /Day C: Leg Press 2 x 12-15/);
  assert.match(layton, /not started\. Up next: Day A/);
  assert.doesNotMatch(layton, /Layton/);
});

test('Coach lookups run on the phone and the result goes back to the model', async () => {
  const past = `const d=addDays(TODAY,-7),p=build(d,'A');p.lifts.legpress[0]={w:'100',r:'15',d:true};p.done=true;S.workouts[d]=p;`;
  const r = JSON.parse(await state('Logan', ask(past, [call('lift_history','{"machine":"legpress"}'),{content:'Nice work'}])));
  assert.equal(r.sent.length, 2);
  const tool = r.sent[1].messages.at(-1);
  assert.equal(tool.role, 'tool');
  assert.equal(tool.tool_call_id, 'c1');
  assert.match(tool.content, /100 lb x 15/);
  assert.deepEqual(r.sent[1].provider, {data_collection:'deny'});
  assert.deepEqual(r.chat.map(m=>m.content), ['Next question','Nice work']);
});

test('Bad lookups are refused and lookups stop after two rounds', async () => {
  const r = JSON.parse(await state('Logan', ask('', [call('machine_guide','{"machine":"constructor"}'),call('machine_guide','oops'),{content:'Done'}])));
  assert.deepEqual(r.sent.map(b=>b.tool_choice), ['auto','auto','none']);
  assert.deepEqual(r.sent[2].messages.filter(m=>m.role==='tool').map(m=>m.content), ['Unknown machine.','Unknown machine.']);
  assert.equal(r.chat.at(-1).content, 'Done');
});

test('A failed coach request explains itself and keeps the chat clean; Hermes gets no lookups', async () => {
  const broke = JSON.parse(await state('Logan', ask('', [{status:402}])));
  assert.match(broke.err, /out of credit/);
  assert.equal(broke.chat.length, 0);
  const hermes = JSON.parse(await state('Logan', ask(`S.settings.coachUrl='https://coach.example.com/v1';`, [{content:'ok'}])));
  assert.equal(hermes.sent[0].tools, undefined);
  assert.equal(hermes.sent[0].provider, undefined);
});

test('The coach avatar shows only when the coach is on and connected, and never on the Coach tab', () => {
  const r = run('Logan', `(()=>{
    const store={};globalThis.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v;}};
    S.loaded=true;const out=[dockReady()];
    S.settings.coach=true;out.push(dockReady());
    lsSet('coachKey','k');out.push(dockReady());
    S.settings.coachModel='openai/gpt-4o-mini';out.push(dockReady());
    S.settings.coachAvatar=false;out.push(dockReady());
    S.settings.coachAvatar=true;out.push(dockReady());
    S.tab='coach';out.push(dockReady());
    S.tab='plan';S.settings.coach=false;out.push(dockReady());
    return out;
  })()`);
  assert.deepEqual(r, [false,false,false,true,false,true,false,false]);
});

test('Luffy personality is on by default, can be turned off, and never replaces the safety rules', async () => {
  const prompt = async setup => JSON.parse(await state('Logan', ask(setup, [{content:'ok'}]))).sent[0].messages[0].content;
  const on = await prompt(''), off = await prompt('S.settings.coachVoice=false;');
  assert.match(on, /Monkey D\. Luffy/);
  assert.match(on, /drop the act completely/);
  assert.doesNotMatch(off, /Monkey D\. Luffy|Shishishi/);
  for (const p of [on, off]) { assert.match(p, /Safety comes first/); assert.match(p, /LIVE APP DATA/); }
});
