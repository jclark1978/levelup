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
  const document = {addEventListener() {}, createElement: tag => new Element(tag), createTextNode: text => new Element('#text', text)};
  return vm.runInNewContext(`${script}\nS.profile=${JSON.stringify(profile)}; S.settings.startDate=TODAY; JSON.stringify(${expression});`, {document, Node: Element, window: {addEventListener() {}}});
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

test('Logan can build a short full-body Day C and Layton keeps his choices', () => {
  assert.deepEqual(run('Logan', 'sessionTypes()'), ['A','B','C','X']);
  assert.deepEqual(run('Layton', 'sessionTypes()'), ['A','B','X']);
  assert.deepEqual(run('Logan', 'Object.keys(build(TODAY,"C").lifts)'), ['legpress','chest','lat','calf']);
});
test('Logan sees Day C after A and B even if he did a bonus, and bonus after all three', () => {
  assert.deepEqual(run('Logan', `(()=>{const finish=(t,i)=>{const d=addDays(TODAY,i); S.workouts[d]={...build(d,t),done:true};}; finish('X',0); finish('A',1); finish('B',2); const afterTwo=nextType(TODAY); finish('C',3); return [afterTwo,nextType(TODAY),nextType(addDays(TODAY,7))];})()`), ['C','X','A']);
});
test('new Logan lifting days start with two sets per machine and his bonus is easy cardio only', () => {
  assert.deepEqual(run('Logan', `sessionTypes().map(t=>{const w=build(TODAY,t);return [t,Object.values(w.lifts).map(s=>s.length),w.cardio.min];})`), [['A',[2,2,2,2],10],['B',[2,2,2,2],10],['C',[2,2,2,2],10],['X',[],20]]);
});
test('older Logan workouts still use their original logged lifts and Layton’s plan is unchanged', () => {
  assert.deepEqual(run('Logan', `workoutLifts({type:'X',lifts:{legpress:[{w:'90',r:'12',d:true}],chest:[],lat:[],abs:[]}})`), ['legpress','chest','lat','abs']);
  assert.deepEqual(run('Layton', `['A','B','X'].map(t=>Object.keys(build(TODAY,t).lifts).length)`), [6,6,4]);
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
  const result = state('Logan', '[sessionTypes(),workoutSession({type:"C",plan:"logan-three-day"}).name]', src.replace('LOGAN_THREE_DAY=true','LOGAN_THREE_DAY=false'));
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
