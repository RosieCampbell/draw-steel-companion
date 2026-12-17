const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM, VirtualConsole } = require("jsdom");
const D = require("../assets/guided-engine.js");
// The hero's default kit is Mountain (December 2026). Most engine tests below
// were written with Shining Armor numbers (33 Stamina, 6/9/11 free strike),
// so D.fresh() here returns a Shining Armor hero. realFresh() is the real default.
const realFresh = D.fresh;
D.fresh = () => {
  const s = realFresh();
  s.kit2 = "shining";
  s.stam = 33;
  return s;
};
const LIVE = "ds-aravinthaya-sheet-v1",
  PRACTICE = "ds-guided-practice-v1";
const start = () =>
  D.apply(D.apply(D.fresh(), { type: "start" }), { type: "turn" });
// Heroes from before December 2026 had Mind Game as their 5-Focus ability.
const withMind = (s) => {
  s.characterChoices.abilities.push("Mind Game");
  return s;
};
const options = {
  target: "Ogre",
  confirm: true,
  d1: 5,
  d2: 4,
  edges: 0,
  banes: 0,
  surges: 0,
  markEffect: true,
};
test("one complete round keeps Focus correct, spends actions, and refreshes round triggers separately", () => {
  let s = start();
  assert.equal(s.focus, 2);
  s = D.apply(s, { type: "record", id: "mark", options });
  s = D.apply(s, {
    type: "record",
    id: "patient",
    options: { ...options, hold: true, surges: 1 },
  });
  assert.equal(s.focus, 3);
  assert.equal(s.surge, 0);
  assert.deepEqual(s.guide.used, { main: true, maneuver: true, move: true });
  assert.equal(s.mUsed, true);
  assert.throws(() => D.apply(s, { type: "markHit" }));
  s = D.apply(s, { type: "watch" });
  s = D.apply(s, { type: "perk" });
  s = D.apply(s, { type: "allyHeroic" });
  s = D.apply(s, { type: "parry" });
  assert.equal(s.focus, 3);
  assert.equal(s.trig, true);
  s = D.apply(s, { type: "round" });
  assert.equal(s.focus, 3);
  assert.equal(s.trig, false);
  assert.equal(s.mUsed, false);
  s = D.apply(s, { type: "turn" });
  assert.equal(s.focus, 5);
});
test("preview is pure; Mind Game includes one edge, cost deducted only when recorded", () => {
  let s = withMind(start());
  s.focus = 5;
  const before = JSON.stringify(s);
  const r = D.rollResult(s, "mind", options);
  assert.equal(r.tier, 2);
  assert.equal(r.damage, 10);
  assert.equal(JSON.stringify(s), before);
  s = D.apply(s, { type: "record", id: "mind", options });
  assert.equal(s.focus, 1);
  assert.equal(s.mark, "Ogre");
  assert.equal(s.mUsed, true);
  assert.throws(() => D.apply(s, { type: "record", id: "mind", options }));
});
test("natural 19-20 beats double banes and surge overspend is rejected", () => {
  let s = start();
  const r = D.rollResult(s, "patient", { ...options, d1: 10, d2: 9, banes: 2 });
  assert.equal(r.tier, 3);
  assert.equal(r.crit, true);
  assert.throws(() => D.rollResult(s, "patient", { ...options, surges: 2 }));
  assert.throws(() => D.rollResult(s, "patient", { ...options, d1: 0 }));
  assert.throws(() =>
    D.rollResult(s, "patient", { ...options, confirm: false }),
  );
});
test("damage, direct loss, death and outside-combat recovery differ", () => {
  let s = start();
  s.temp = 5;
  s = D.apply(s, { type: "health", kind: "damage", amount: 7 });
  assert.equal(s.stam, 31);
  assert.equal(s.temp, 0);
  s.temp = 5;
  s = D.apply(s, { type: "health", kind: "loss", amount: 33 });
  assert.equal(s.stam, -2);
  assert.equal(s.temp, 5);
  assert.throws(() => D.apply(s, { type: "record", id: "recover" }));
  s = D.apply(s, { type: "end" });
  s = D.apply(s, { type: "recovery" });
  assert.equal(s.stam, 9);
  assert.equal(s.rec, 9);
  assert.equal(s.temp, 0);
  s.stam = -16;
  assert.throws(() => D.apply(s, { type: "recovery" }));
});
test("Dazed restricts actions but a rule-granted extra action can still be recorded", () => {
  let s = start();
  s.conds.Dazed = "save";
  s = D.apply(s, { type: "record", id: "mark", options });
  assert.match(D.whyUnavailable(s, "patient"), /Dazed/);
  assert.throws(() => D.apply(s, { type: "parry" }));
  s = D.apply(s, { type: "extra", slot: "main" });
  assert.equal(D.whyUnavailable(s, "patient"), "");
  s = D.apply(s, { type: "record", id: "patient", options });
  assert.equal(s.guide.granted, null);
});
test("main action can trade down, never up or after spending it", () => {
  let s = start();
  s = D.apply(s, { type: "record", id: "mark", options });
  s = D.apply(s, { type: "trade", slot: "maneuver" });
  assert.equal(s.guide.used.main, true);
  assert.equal(s.guide.used.maneuver, false);
  assert.throws(() => D.apply(s, { type: "trade", slot: "move" }));
});
test("legacy backup migration preserves inventory and data; corrupt inputs are rejected", () => {
  const old = D.fresh();
  delete old.guide;
  old.projects = [{ n: "A map", p: 12, g: 30 }];
  old.stam = 20;
  const s = D.validate(old);
  assert.deepEqual(s.projects, old.projects.map(row=>({...row,d:"",status:"active",prerequisites:[]})));
  assert.equal(s.stam, 20);
  assert.equal(s.guide.phase, "rest");
  for (const bad of [
    { ...old, projects: null },
    { ...old, kit2: "constructor" },
    { ...old, focus: "4" },
    { ...old, conds: { Bad: "save" } },
  ])
    assert.throws(() => D.validate(bad));
});
test("dying cannot maintain a Mark or gain its edge from Mind Game", () => {
  let s = withMind(start());
  s.stam = -1;
  s.focus = 5;
  assert.equal(D.rollResult(s, "mind", options).markEdge, false);
  s = D.apply(s, { type: "record", id: "mind", options });
  assert.equal(s.mark, "");
  assert.equal(s.focus, 0);
});
async function page(t, storage = {}) {
  const errors = [],
    vc = new VirtualConsole();
  vc.on("jsdomError", (e) => errors.push(e.message));
  let html = fs
    .readFileSync(path.join(__dirname, "../guided.html"), "utf8")
    .replace(/<script[^>]*>[\s\S]*?<\/script>/g, "");
  const dom = new JSDOM(html, {
    url: "https://companion.test/guided.html",
    runScripts: "dangerously",
    virtualConsole: vc,
    beforeParse(w) {
      w.HTMLDialogElement.prototype.showModal = function () {
        this.open = true;
      };
      w.HTMLDialogElement.prototype.close = function () {
        this.open = false;
      };
      w.URL.createObjectURL = () => "blob:test";
      w.URL.revokeObjectURL = () => {};
      Object.entries(storage).forEach(([k, v]) => w.localStorage.setItem(k, v));
    },
  });
  for (const file of ["guided-engine.js", "guided-learning.js", "guided.js"])
    dom.window.eval(
      fs.readFileSync(path.join(__dirname, "../assets", file), "utf8"),
    );
  t.after(() => {
    dom.window.close();
    assert.deepEqual(errors, []);
  });
  const w = dom.window,
    d = w.document;
  return {
    w,
    d,
    q: (s) => d.querySelector(s),
    click(s) {
      const e = d.querySelector(s);
      assert.ok(e, s);
      e.click();
    },
    fill(s, value) {
      const e = d.querySelector(s);
      e.value = value;
      e.dispatchEvent(new w.Event("input", { bubbles: true }));
    },
    check(s) {
      const e = d.querySelector(s);
      e.checked = true;
      e.dispatchEvent(new w.Event("input", { bubbles: true }));
    },
    state(key = PRACTICE) {
      return JSON.parse(w.localStorage.getItem(key));
    },
  };
}
test("practice round through the UI resolves an attack, records once, undoes, and leaves live data unchanged", async (t) => {
  const live = D.fresh();
  live.stam = 17;
  const raw = JSON.stringify(live),
    p = await page(t, { [LIVE]: raw });
  p.click("#start");
  p.click("#beginTurn");
  p.click('[data-action="mark"]');
  p.fill("#target", "Ogre");
  p.click("#recordSimple");
  assert.equal(p.state().mark, "Ogre");
  p.click('[data-action="patient"]');
  p.fill("#die1", "5");
  p.fill("#die2", "4");
  assert.match(p.q("#rollResult").textContent, /8 damage/);
  assert.equal(p.state().guide.used.main, false);
  p.click("#recordRoll");
  assert.equal(p.state().focus, 3);
  assert.equal(p.state().guide.used.main, true);
  p.click("#undo");
  assert.equal(p.state().focus, 2);
  assert.equal(p.state().guide.used.main, false);
  assert.equal(p.w.localStorage.getItem(LIVE), raw);
});
test("the result recalculates as dice change and reopening a simple action has no stale input handler", async (t) => {
  const p = await page(t);
  p.click("#start");
  p.click("#beginTurn");
  p.click('[data-action="patient"]');
  p.fill("#target", "Ogre");
  p.fill("#die1", "5");
  assert.equal(p.q("#rollResult").hidden, true, "no result until both dice are in");
  p.fill("#die2", "4");
  assert.match(p.q("#rollResult").textContent, /5 damage · tier 1/);
  p.fill("#die1", "6");
  assert.match(p.q("#rollResult").textContent, /8 damage · tier 2/);
  p.fill("#die2", "");
  assert.equal(p.q("#rollResult").hidden, true);
  p.click("#actionDialog [data-close]");
  p.click('[data-action="mark"]');
  p.fill("#target", "Ogre");
  p.click("#recordSimple");
  assert.equal(p.state().mark, "Ogre");
});
test("switching to an existing saved hero is immediate and preserves campaign data", async (t) => {
  const s = D.fresh();
  s.stam = 15;
  s.vict = 4;
  s.projects = [{ n: "Map", p: 2, g: 9 }];
  const p = await page(t, { [LIVE]: JSON.stringify(s) });
  assert.equal(p.q("#modeNote").hidden, false, "practice strip shows");
  assert.equal(p.q("#restoreTarget").textContent, "practice");
  p.click("#switchMode");
  assert.equal(p.q("#modeLabel").textContent, "Live hero");
  assert.equal(p.q("#utilityDialog").open, false, "no confirmation pop-up");
  assert.equal(p.q("#modeNote").hidden, true);
  assert.equal(p.q("#restoreTarget").textContent, "your saved hero");
  assert.equal(p.q("#stamina").value, "15");
  p.click("#start");
  assert.equal(p.state(LIVE).focus, 4);
  assert.deepEqual(p.state(LIVE).projects, s.projects.map(row=>({...row,d:"",status:"active",prerequisites:[]})));
  assert.equal(p.w.localStorage.getItem(PRACTICE), null);
});
test("conflicting live updates are loaded without overwriting another tracker", async (t) => {
  const s = D.fresh(),
    p = await page(t, { [LIVE]: JSON.stringify(s), "ds-guided-mode": "live" });
  const newer = D.fresh();
  newer.stam = 7;
  p.w.localStorage.setItem(LIVE, JSON.stringify(newer));
  p.click("#start");
  assert.equal(p.state(LIVE).stam, 7);
  assert.equal(p.state(LIVE).inCombat, false);
  assert.match(p.q("#notice").textContent, /changed in another tracker/);
});
test("all labels target controls and all linked local pages exist", async (t) => {
  const p = await page(t),
    ids = [...p.d.querySelectorAll("[id]")].map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const label of p.d.querySelectorAll("label[for]"))
    assert.ok(p.d.getElementById(label.htmlFor));
  for (const a of p.d.querySelectorAll("a[href]")) {
    const file = a.getAttribute("href").split("#")[0];
    if (file && !/^https:\/\//.test(file)) assert.ok(fs.existsSync(path.join(__dirname, "..", file)), file);
  }
});

test('direct counters apply damage through temporary Stamina and support editing and undo without dialogs',async t=>{
 const p=await page(t);p.click('[data-quick-damage="5"]');assert.equal(p.state(PRACTICE).stam,realFresh().stam-5);assert.equal(p.q('dialog[open]'),null);
 const input=p.q('#focus');input.value='7';input.dispatchEvent(new p.w.Event('change',{bubbles:true}));assert.equal(p.state(PRACTICE).focus,7);p.click('#undo');assert.equal(p.state(PRACTICE).focus,0);
 input.value='-1';input.dispatchEvent(new p.w.Event('change',{bubbles:true}));assert.equal(p.state(PRACTICE).focus,0);assert.equal(input.value,'0');
});
test('damage breakdown matches actual unmodified ability damage for both kits and weapons',()=>{
 for(const kit of ['shining','mountain','panther'])for(const id of ['patient','melee','mind'])for(const ranged of [false,true]){
 const s=withMind(start());s.kit2=kit;const b=D.breakdown(s,id,ranged);for(const [i,dice] of [[0,[1,1]],[1,[6,6]],[2,[10,10]]]){const r=D.rollResult(s,id,{...options,d1:dice[0],d2:dice[1],markEffect:false,ranged});assert.equal(r.damage,b.base[i]+b.stat[i]+b.kit[i]+b.treasure[i],kit+' '+id+' '+i);}
 }
});
test('campaign list editing saves literal text, persists, and undo restores removed entries',async t=>{
 const p=await page(t);p.click('[data-view="hero"]');p.click('[data-list="projects"][data-operation="add"]');const row=p.q('[data-list-row="projects"]');row.querySelector('[data-field="n"]').value='<b>Map</b>';row.querySelector('[data-field="p"]').value='3';row.querySelector('[data-field="g"]').value='10';p.click('[data-list="projects"][data-operation="save"]');assert.equal(p.state(PRACTICE).projects[0].n,'<b>Map</b>');p.click('[data-list="projects"][data-operation="remove"]');assert.equal(p.state(PRACTICE).projects.length,0);p.click('#undo');assert.equal(p.state(PRACTICE).projects[0].p,3);
});
test('saved equipment displays as text; Edit opens a form and Cancel discards changes', async t => {
  const p = await page(t);
  p.click('[data-view="hero"]');
  assert.equal(p.q('[data-list-row="gear"] input'), null);
  p.click('[data-list="gear"][data-operation="edit"]');
  const original = p.q('[data-list-row="gear"] textarea').value;
  p.q('[data-list-row="gear"] textarea').value = 'Discard this';
  p.click('[data-list="gear"][data-operation="cancel"]');
  assert.equal(p.q('[data-list-row="gear"] textarea'), null);
  assert.ok(p.q('[data-list-row="gear"]').textContent.includes(original));
  p.click('[data-list="gear"][data-operation="edit"]');
  p.q('[data-list-row="gear"] textarea').value = 'Updated\nnotes';
  p.click('[data-list="gear"][data-operation="save"]');
  assert.equal(p.q('[data-list-row="gear"] textarea'), null);
  assert.equal(p.state(PRACTICE).gear[0].d, 'Updated\nnotes');
});

test('Learn is a searchable reference with separate character notes and no training controls', async t => {
 const p=await page(t);p.click('[data-view="learn"]');
 assert.equal(p.q('[data-learn="quiz"]'),null);
 assert.equal(p.q('#lessonCard'),null);
 const search=p.q('#learnSearch'); search.value='Charge';search.dispatchEvent(new p.w.Event('input'));
 assert.match(p.q('#ruleLibrary').textContent,/straight line/);
 assert.doesNotMatch(p.q('#ruleLibrary').textContent,/Source:/);
 search.value=''; search.dispatchEvent(new p.w.Event('input'));
 p.q('#learnScope').value='hero';p.q('#learnScope').dispatchEvent(new p.w.Event('change'));
 assert.equal(p.q('#rule-charge'),null);
 assert.ok(p.q('#rule-ability-patient'));
 search.value='zzzzzz';search.dispatchEvent(new p.w.Event('input'));
 assert.match(p.q('#ruleLibrary').textContent,/No matching rules/);
});
test('temporary Stamina reports non-stacking, absorbs damage, and bleeding bypasses it', async t => {
 const p=await page(t); const initial=realFresh().stam;
 const grant=n=>{p.click('[data-stamina-extra="temp"]');p.q('#healthAmount').value=String(n);p.click('[data-health="temp"]');};
 grant(5);assert.equal(p.state(PRACTICE).temp,5);grant(3);assert.equal(p.state(PRACTICE).temp,5);assert.match(p.q('#notice').textContent,/stays at 5/);
 p.click('[data-quick-damage="1"]');assert.equal(p.state(PRACTICE).temp,4);assert.equal(p.state(PRACTICE).stam,initial);
 p.click('[data-stamina-extra="loss"]');p.q('#healthAmount').value='2';p.click('[data-health="loss"]');assert.equal(p.state(PRACTICE).temp,4);assert.equal(p.state(PRACTICE).stam,initial-2);
});
test('respite restores resources and converts Victories once, with confirmation and undo',async t=>{
 const s=D.fresh();s.stam=4;s.rec=2;s.vict=3;s.xp=7;
 const p=await page(t,{[PRACTICE]:JSON.stringify(s)});p.click('#respite');assert.equal(p.state(PRACTICE).stam,4);p.click('#confirmRespite');
 assert.equal(p.state(PRACTICE).stam,D.vitals(s).max);assert.equal(p.state(PRACTICE).rec,10);assert.equal(p.state(PRACTICE).xp,10);assert.equal(p.state(PRACTICE).vict,0);
 p.click('#respite');p.click('#confirmRespite');assert.equal(p.state(PRACTICE).xp,10);p.click('#undo');p.click('#undo');assert.equal(p.state(PRACTICE).stam,4);
 assert.throws(()=>D.apply(start(),{type:'respite'}));
});
test('an ally-granted Recovery heals during combat without spending the maneuver, including while dying',()=>{
 let s=start();s.stam=-2;const before={...s.guide.used};s=D.apply(s,{type:'grantedRecovery'});
 assert.equal(s.rec,9);assert.equal(s.stam,D.vitals(s).heal-2);assert.deepEqual(s.guide.used,before);
 s.rec=0;assert.throws(()=>D.apply(s,{type:'grantedRecovery'}));
});
test('file restore preserves low Recoveries in the sidebar, saved state and subsequent reload',async t=>{
 const p=await page(t);const backup=D.fresh();backup.rec=2;backup.stam=15;
 Object.defineProperty(p.q('#restoreFile'),'files',{configurable:true,value:[{text:async()=>JSON.stringify(backup)}]});
 await p.q('#restoreFile').onchange();
 assert.equal(p.q('#railRecoveries').value,'2');assert.equal(p.state(PRACTICE).rec,2);
 const reload=await page(t,{[PRACTICE]:JSON.stringify(p.state(PRACTICE))});assert.equal(reload.q('#railRecoveries').value,'2');
});

test('Panther uses its own stats and Devastating Rush, preserves action budget and respects movement restrictions',()=>{
 let s=D.apply(D.fresh(),{type:'kit',kit:'panther'});
 assert.equal(s.stam,27);assert.equal(D.vitals(s).heal,9);assert.equal(D.KITS.panther.stability,1);
 s=D.apply(D.apply(s,{type:'start'}),{type:'turn'});
 assert.equal(D.abilities(s).melee.name,'Devastating Rush');
 assert.equal(D.rollResult(s,'melee',{...options,rush:3}).damage,9);
 s=D.apply(s,{type:'record',id:'melee',options:{...options,rush:3}});assert.equal(s.guide.used.move,false);
 assert.equal(D.validate(JSON.parse(JSON.stringify(s))).kit2,'panther');
 s.conds.Grabbed='save';assert.throws(()=>D.rollResult(s,'melee',{...options,rush:1}));
});
test('project points migrate to 195, preserve zero and edited balances through JSON restore',async t=>{
 const old=D.fresh();delete old.projectPoints;
 assert.equal(D.validate(old).projectPoints,195);
 const zero=D.apply(D.fresh(),{type:'set',key:'projectPoints',value:0});assert.equal(D.validate(JSON.parse(JSON.stringify(zero))).projectPoints,0);
 assert.throws(()=>D.apply(zero,{type:'set',key:'projectPoints',value:-1}));
 const p=await page(t,{[LIVE]:JSON.stringify(old),'ds-guided-mode':'live'});
 p.click('[data-view="hero"]');const field=p.q('[data-set="projectPoints"]');assert.equal(field.value,'195');
 field.value='175';field.dispatchEvent(new p.w.Event('change',{bubbles:true}));assert.equal(p.state(LIVE).projectPoints,175);
 const raw=JSON.stringify(p.state(LIVE));
 const restored=await page(t,{'ds-guided-mode':'live'});
 Object.defineProperty(restored.q('#restoreFile'),'files',{configurable:true,value:[{text:async()=>raw}]});await restored.q('#restoreFile').onchange();
 assert.equal(restored.q('[data-set="projectPoints"]').value,'175');assert.equal(restored.state(LIVE).projectPoints,175);
});
test('project spending transfers points atomically, completes a project and rejects overspending',()=>{
 let s=D.fresh();s.projects=[{n:'Potion',p:10,g:30,d:'Needs herbs',status:'active',prerequisites:[]}];
 s=D.apply(s,{type:'allocateProject',index:0,amount:20});assert.equal(s.projectPoints,175);assert.equal(s.projects[0].p,30);assert.equal(s.projects[0].status,'completed');
 assert.throws(()=>D.apply(s,{type:'allocateProject',index:0,amount:1}));assert.equal(s.projectPoints,175);
 const restored=D.validate(JSON.parse(JSON.stringify(s)));assert.deepEqual(restored.projects,s.projects);
 assert.throws(()=>D.validate({...s,backupVersion:99}));
});
test('UI project allocation updates both balances and Undo restores both',async t=>{
 const s=D.fresh();s.projects=[{n:'Potion',p:0,g:30,status:'planned',d:'Herbs required'}];
 const p=await page(t,{[PRACTICE]:JSON.stringify(s)});p.click('[data-view="hero"]');p.click('[data-allocate="0"]');p.q('#allocateAmount').value='20';p.click('#confirmAllocation');
 assert.equal(p.state().projectPoints,175);assert.equal(p.state().projects[0].p,20);p.click('#undo');assert.equal(p.state().projectPoints,195);assert.equal(p.state().projects[0].p,0);
});
test('downloaded JSON contains metadata, consumable descriptions and character choices and restores them',async t=>{
 const s=D.fresh();s.items=[{n:'Potion',c:2,d:'Restore Stamina'}];s.characterChoices.skills=['Strategy'];
 const p=await page(t,{[PRACTICE]:JSON.stringify(s)});let blob;
 p.w.URL.createObjectURL=b=>{blob=b;return 'blob:test';};p.w.HTMLAnchorElement.prototype.click=function(){};
 p.click('#download');const raw=await new Promise((resolve,reject)=>{const r=new p.w.FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsText(blob);});
 const backup=JSON.parse(raw);assert.equal(backup.backupVersion,1);assert.ok(Number.isFinite(Date.parse(backup.exportedAt)));assert.equal(backup.items[0].d,'Restore Stamina');assert.deepEqual(backup.characterChoices.skills,['Strategy']);assert.equal(backup.projectPoints,195);
 const restored=D.validate(backup);assert.deepEqual(restored.items,s.items);assert.deepEqual(restored.characterChoices,s.characterChoices);
});

test('project prerequisites can be checked, edited and restored without losing completion state',async t=>{
 const s=D.fresh();s.projects=[{n:'Potion',p:0,g:30,status:'planned',d:'',prerequisites:[]}];
 const p=await page(t,{[PRACTICE]:JSON.stringify(s)});p.click('[data-view="hero"]');p.click('[data-list="projects"][data-operation="edit"]');
 p.q('[data-field="prerequisitesText"]').value='Recipe\nHerbs';p.click('[data-list="projects"][data-operation="save"]');
 const checkbox=p.q('[data-prerequisite="0"]');checkbox.checked=true;checkbox.dispatchEvent(new p.w.Event('change',{bubbles:true}));
 assert.equal(p.state().projects[0].prerequisites[0].met,true);
 p.click('[data-list="projects"][data-operation="edit"]');p.q('[data-field="n"]').value='Healing potion';p.click('[data-list="projects"][data-operation="save"]');
 assert.equal(p.state().projects[0].prerequisites[0].met,true);
 const restored=D.validate(p.state());assert.deepEqual(restored.projects[0].prerequisites,[{text:'Recipe',met:true},{text:'Herbs',met:false}]);
});

test("disabled buttons explain why", async (t) => {
  const p = await page(t);
  // Fresh hero at rest: full Stamina hides the Recovery button
  assert.equal(p.q("#recover").hidden, true);
  p.click('[data-quick-damage="5"]');
  assert.equal(p.q("#recover").hidden, false);
  assert.equal(p.q("#recover").disabled, false);
  // In combat: rest-phase buttons name the encounter as the blocker
  p.click("#start");
  assert.match(p.q("#recover .why").textContent, /end the encounter first/);
  assert.match(p.q("#respite .why").textContent, /end the encounter first/);
  assert.equal(p.q("#beginTurn").disabled, false);
  assert.equal(p.q("#beginTurn .why"), null);
  // Take the turn: begin-turn explains it was already taken
  p.click("#beginTurn");
  assert.match(p.q("#beginTurn .why").textContent, /already took your turn/);
});

test('"Show all" lists every ability card except the creative prompt', async (t) => {
  const p = await page(t);
  p.click("#start");
  p.click("#beginTurn");
  const names = [...p.d.querySelectorAll("#actionCards h3")].map((h) => h.textContent);
  for (const n of ["Mark a foe","Patient Shot","Free Strike","Strike Now!","Battle Cry","This Is What We Planned For","Move","Disengage","Catch Breath","Defend"])
    assert.ok(names.includes(n), n + " missing from Show all");
  assert.ok(!names.includes("Try something else"));
});

test("Free Strike resolves melee by kit and bow at 4/6/12 with the adjacent bane", () => {
  let s = D.apply(D.apply(D.fresh(), { type: "start" }), { type: "turn" });
  assert.deepEqual(D.damage(s, "freestrike"), [6, 9, 11]);
  const roll = { d1: 5, d2: 5, edges: 0, banes: 0, surges: 0, target: "Goblin", confirm: true, markEffect: false };
  assert.equal(D.rollResult(s, "freestrike", roll).damage, 9);
  assert.equal(D.rollResult(s, "freestrike", { ...roll, ranged: true }).damage, 6);
  assert.equal(D.rollResult(s, "freestrike", { ...roll, ranged: true, adjacent: true }).damage, 4);
  let p = D.apply(D.fresh(), { type: "kit", kit: "panther" });
  assert.deepEqual(D.damage(p, "freestrike"), [5, 8, 14]);
});

test("party data lists each ally with two signature options and a best-use hint", () => {
  assert.deepEqual(D.PARTY.map((h) => h.name), ["Brummix", "Gorak", "Deesrak"]);
  for (const h of D.PARTY) {
    assert.equal(h.abilities.length, 2, h.name);
    for (const a of h.abilities)
      for (const field of ["name", "source", "reach", "effect", "use"])
        assert.ok(a[field], h.name + " " + a.name + " " + field);
  }
  assert.match(D.abilities(D.fresh()).strike.detail, /Dazed ally cannot/);
});

test("Strike Now! shows party options in Play and Learn without changing saved state", async (t) => {
  const p = await page(t);
  p.click("#start");
  p.click("#beginTurn");
  const card = [...p.d.querySelectorAll("#actionCards .action-card")].find(
    (c) => c.querySelector("h3").textContent === "Strike Now!",
  );
  assert.match(card.querySelector(".party-hint").textContent, /Brummix, Gorak, Deesrak/);
  card.querySelector("[data-action]").click();
  const panel = p.q("#actionBody .party-options");
  assert.ok(panel);
  const text = panel.textContent;
  for (const name of ["Brummix", "Witty Banter", "Raider’s Awe", "Gorak", "Back, Blasphemer!", "Protective Attack", "Deesrak", "Entropic Bolt", "Kinetic Grip"])
    assert.ok(text.includes(name), name + " missing");
  assert.equal(panel.querySelectorAll(".party-use").length, 6);
  assert.match(p.q("#actionBody").textContent, /does not use their turn or their one triggered action/);
  assert.deepEqual(
    [...p.d.querySelectorAll("#partyNames option")].map((o) => o.value),
    ["Brummix", "Gorak", "Deesrak"],
  );
  assert.equal(p.q("#target").getAttribute("list"), "partyNames");
  // Recording still works and other actions do not show the panel
  p.fill("#target", "Gorak");
  p.click("#recordSimple");
  assert.equal(p.state().guide.used.main, true);
  assert.equal(p.state().party, undefined);
  p.click('[data-action="mark"]');
  assert.equal(p.q("#actionBody .party-options"), null);
  // Readable in Learn and searchable by ally name
  p.click('[data-view="learn"]');
  const search = p.q("#learnSearch");
  search.value = "Kinetic Grip";
  search.dispatchEvent(new p.w.Event("input"));
  assert.ok(p.q("#rule-ability-strike .party-options"));
});

test("Vanguard: Parry uses the triggered action, optionally spends 1 Focus, is blocked by Dazed, and still works while Slowed", () => {
  let s = start();
  assert.equal(s.characterChoices.subclass, "Vanguard");
  s = D.apply(s, { type: "parry", focus: true });
  assert.equal(s.trig, true);
  assert.equal(s.focus, 1);
  assert.throws(() => D.apply(s, { type: "parry" }));
  let t = start();
  t.focus = 0;
  assert.throws(() => D.apply(t, { type: "parry", focus: true }), /Focus/);
  t.conds.Slowed = "eot";
  // The shift is optional, so Slowed doesn't stop the damage being halved
  const slowed = D.apply(t, { type: "parry" });
  assert.equal(slowed.trig, true);
  assert.match(slowed.guide.log[0], /no shift \(Slowed\).*half the damage/);
  t.conds = { Dazed: "eot" };
  assert.throws(() => D.apply(t, { type: "parry" }), /triggered action/);
  // With Focus: reach 1 + Reason, shift up to Reason (Reason 3 from level 4)
  const four = fight(levelTo(4));
  assert.match(D.apply(four, { type: "parry", focus: true }).guide.log[0], /reach 4, shift up to 3/);
  assert.throws(() => D.apply(start(), { type: "overwatch" }));
});

test("a Mastermind save loads as Vanguard: Society becomes Gamble, Timescape stays, Overwatch becomes Parry", () => {
  const old = D.fresh();
  old.characterChoices = {
    skills: ["Strategy", "Society", "Timescape", "Rumors", "Lead", "Flirt"],
    languages: ["Caelian"],
    abilities: ["Mark", "Strike Now!", "Overwatch"],
    ancestry: "Memonek",
    career: "Sage",
    subclass: "Mastermind",
  };
  old.xp = 11;
  const s = D.validate(JSON.parse(JSON.stringify(old)));
  assert.equal(s.characterChoices.subclass, "Vanguard");
  assert.deepEqual(s.characterChoices.skills, ["Strategy", "Gamble", "Timescape", "Rumors", "Lead", "Flirt"]);
  assert.deepEqual(s.characterChoices.abilities, ["Mark", "Strike Now!", "Parry"]);
  assert.equal(s.xp, 11);
  // An already-Vanguard save is left alone
  const again = D.validate(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(again.characterChoices, s.characterChoices);
});

test("a save from the first Vanguard update gets Timescape back in place of Society", () => {
  assert.deepEqual(D.fresh().characterChoices.skills.slice(0, 4), ["Strategy", "Timescape", "Gamble", "Rumors"]);
  assert.ok(!D.fresh().characterChoices.skills.includes("Society"));
  const old = JSON.parse(JSON.stringify(D.fresh()));
  old.characterChoices.skills = ["Strategy", "Society", "Gamble", "Rumors", "Lead", "Flirt", "Navigate", "Gymnastics", "Alertness"];
  old.xp = 20;
  const s = D.validate(old);
  assert.deepEqual(s.characterChoices.skills, ["Strategy", "Timescape", "Gamble", "Rumors", "Lead", "Flirt", "Navigate", "Gymnastics", "Alertness"]);
  assert.equal(s.xp, 20);
  assert.deepEqual(D.validate(JSON.parse(JSON.stringify(s))).characterChoices, s.characterChoices, "runs once");
  // Society taken later as a level-up skill is kept
  const later = JSON.parse(JSON.stringify(s));
  later.characterChoices.skills.push("Society");
  later.characterChoices.advances = [{ level: 4, skill: "Society" }];
  assert.ok(D.validate(later).characterChoices.skills.includes("Society"));
});

test("Vanguard shows in the page, Parry is recordable in Other turns, and Learn links both rulebooks", async (t) => {
  const p = await page(t);
  assert.match(p.d.body.textContent, /Memonek · Vanguard · Level 1/);
  assert.doesNotMatch(p.d.body.textContent, /Overwatch|Mastermind/);
  p.click("#start");
  assert.equal(p.q("#parry").disabled, false);
  p.click("#parry");
  p.q("#parryFocus").checked = false;
  p.click("#confirmParry");
  assert.equal(p.state().trig, true);
  assert.equal(p.q("#parry").disabled, true);
  assert.match(p.q("#parryStatus").textContent, /already used/);
  const links = [...p.d.querySelectorAll(".rulebook-links a")];
  assert.deepEqual(links.map((a) => a.textContent), ["Heroes (PDF)", "Starter Rules (PDF)"]);
  for (const a of links) {
    assert.match(a.href, /^https:\/\/drive\.google\.com\/file\/d\/[\w-]+\/view$/);
    assert.equal(a.target, "_blank");
    assert.equal(a.rel, "noopener");
  }
  p.click('[data-view="learn"]');
  const search = p.q("#learnSearch");
  search.value = "Parry";
  search.dispatchEvent(new p.w.Event("input"));
  assert.match(p.q("#rule-parry").textContent, /Your subclass · Vanguard/);
});

// Choices used to level Aravinthaya from 2 to 10 in these tests.
const PICKS = {
  2: { perk: "Teamwork", ability: "Squad! On Me!" },
  3: { ability: "Hit ’Em Hard!" },
  4: { perk: "Linguist", skill: "History" },
  5: { ability: "Win This Day!" },
  6: { perk: "Lie Detector", ability: "To Me Squad!" },
  7: { skill: "Intimidate" },
  8: { perk: "Polymath", ability: "I’ll Open and You’ll Close" },
  9: { ability: "That One Is Mine!" },
  10: { perk: "Brawny", skill: "Monsters" },
};
function levelTo(level, picks = PICKS, s = D.fresh()) {
  for (let l = (s.level || 1) + 1; l <= level; l++) {
    s.xp = Math.max(s.xp, D.XP_LEVELS[l - 1]);
    s = D.apply(s, { type: "levelUp", ...picks[l] });
  }
  return s;
}
const fight = (s) => {
  s = D.apply(D.apply(s, { type: "start" }), { type: "turn" });
  s.focus = 20;
  s.mark = "Ogre";
  return s;
};

test("saves without a level, perks or level history load as level 1 with level-1 numbers", () => {
  const old = JSON.parse(JSON.stringify(D.fresh()));
  for (const k of ["level", "command", "lasting"]) delete old[k];
  delete old.characterChoices.perks;
  delete old.characterChoices.advances;
  old.xp = 11;
  const s = D.validate(old);
  assert.equal(s.level, 1);
  assert.equal(s.command, 0);
  assert.deepEqual(s.lasting, []);
  assert.deepEqual(s.characterChoices.perks, ["Expert Sage"], "the Sage career perk is added");
  assert.deepEqual(s.characterChoices.advances, []);
  assert.deepEqual(D.vitals(s), { max: 33, wind: 16, heal: 11, level: 1 });
  for (const [kit, max, wind, heal] of [["panther", 27, 13, 9], ["mountain", 30, 15, 10]])
    assert.deepEqual(D.vitals({ ...s, kit2: kit }), { max, wind, heal, level: 1 });
  assert.deepEqual(D.characteristics(s), { Might: 2, Agility: -1, Reason: 2, Intuition: -1, Presence: 2 });
  assert.throws(() => D.validate({ ...old, level: 0 }), /level/);
  assert.throws(() => D.validate({ ...old, level: 11 }), /level/);
  assert.throws(() => D.validate({ ...old, level: "2" }));
  assert.throws(() => D.validate({ ...old, lasting: [5] }), /lasting/);
});

test("XP thresholds follow Heroic Advancement: 16 for level 2, then every 16 to 144", () => {
  assert.deepEqual([0, 15, 16, 31, 32, 47, 48, 143, 144, 500].map(D.levelForXp), [1, 1, 2, 2, 3, 3, 4, 9, 10, 10]);
  const s = D.fresh();
  s.xp = 15;
  assert.deepEqual(D.progress(s), { level: 1, next: 2, needed: 16, toGo: 1, ready: false, supported: true });
  s.xp = 16;
  assert.equal(D.progress(s).ready, true);
  s.level = 9;
  s.xp = 144;
  assert.deepEqual(D.progress(s), { level: 9, next: 10, needed: 144, toGo: 0, ready: true, supported: true });
  s.level = 10;
  assert.equal(D.progress(s).next, null);
  assert.throws(() => D.apply(s, { type: "levelUp" }), /already level 10/);
});

test("each level up checks XP, combat and that level's choices", () => {
  let s = D.fresh();
  s.xp = 15;
  const event = { type: "levelUp", perk: "Lie Detector", ability: "No Dying on My Watch" };
  assert.throws(() => D.apply(s, event), /16 XP/);
  s.xp = 16;
  assert.throws(() => D.apply(D.apply(s, { type: "start" }), event), /combat/);
  assert.throws(() => D.apply(s, { ...event, perk: " " }), /perk/);
  assert.throws(() => D.apply(s, { ...event, perk: "Linguist" }), /exploration, interpersonal, intrigue/);
  assert.throws(() => D.apply(s, { ...event, ability: "Fog of War" }), /2nd-level Vanguard ability/);
  s.stam = 30;
  const up = D.apply(s, event);
  assert.equal(up.level, 2);
  assert.equal(up.stam, 39);
  assert.equal(s.level, 1, "apply does not mutate the previous state");
  assert.deepEqual(up.characterChoices.advances, [{ level: 2, perk: "Lie Detector", ability: "No Dying on My Watch" }]);
  // Level 4 may take any perk, plus a new skill
  let four = levelTo(3, PICKS, up);
  assert.throws(() => D.apply({ ...four, xp: 48 }, { type: "levelUp", perk: "Lie Detector", skill: "History" }), /already have Lie Detector/);
  assert.throws(() => D.apply({ ...four, xp: 48 }, { type: "levelUp", perk: "Linguist", skill: "Strategy" }), /already have the Strategy skill/);
  four = D.apply({ ...four, xp: 48 }, { type: "levelUp", perk: "Linguist", skill: "History" });
  assert.ok(four.characterChoices.skills.includes("History"));
  assert.ok(four.characterChoices.perks.includes("Linguist"));
});

test("Stamina, characteristics, Focus and damage follow the level and echelon", () => {
  const expected = {
    1: [33, 16, 11, 2, 2, 1, [5, 8, 15]],
    2: [42, 21, 14, 2, 2, 1, [5, 8, 15]],
    3: [51, 25, 17, 2, 2, 1, [5, 8, 15]],
    4: [72, 36, 24, 3, 2, 2, [6, 9, 16]],
    6: [90, 45, 30, 3, 2, 2, [6, 9, 16]],
    7: [111, 55, 37, 4, 3, 2, [7, 10, 17]],
    9: [129, 64, 43, 4, 3, 2, [7, 10, 17]],
    10: [150, 75, 50, 5, 4, 2, [8, 11, 18]],
  };
  for (const [level, [max, wind, heal, might, turn, markGain, patient]] of Object.entries(expected)) {
    const s = levelTo(Number(level));
    assert.deepEqual(D.vitals(s), { max, wind, heal, level: Number(level) }, "level " + level);
    assert.equal(D.characteristics(s).Might, might);
    assert.equal(D.characteristics(s).Reason, might);
    assert.equal(D.turnFocus(s), turn);
    assert.equal(D.markFocus(s), markGain);
    assert.deepEqual(D.damage(s, "patient"), patient);
    assert.equal(s.stam, max, "levelling at full Stamina keeps it full");
  }
  assert.deepEqual(D.characteristics(levelTo(7)), { Might: 4, Agility: 0, Reason: 4, Intuition: 0, Presence: 3 });
  assert.deepEqual(D.potency(levelTo(10)), [3, 4, 5]);
  assert.equal(D.surgeDamage(levelTo(10)), 5);
  assert.deepEqual(D.vitals({ ...levelTo(10), kit2: "panther" }).max, 21 + 81 + 24);
  // Turn Focus and Mark Focus use the new numbers
  let s = fight(levelTo(7));
  assert.equal(s.focus, 20);
  s = D.apply(D.apply(D.apply(s, { type: "watch" }), { type: "round" }), { type: "turn" });
  assert.equal(s.focus, 23);
  s = D.apply(s, { type: "markHit" });
  assert.equal(s.focus, 25);
});

test("kit-weapon features add an edge, cancel a bane and finally force tier 3", () => {
  const roll = { target: "Ogre", confirm: true, d1: 4, d2: 4, edges: 0, banes: 0, surges: 0, markEffect: false };
  const at = (level) => fight(levelTo(level));
  // 8 + 2 Might = 10: tier 1 at level 3
  assert.equal(D.rollResult(at(3), "patient", roll).tier, 1);
  // Level 4: Might 3 and an edge: 8 + 3 + 2 = 13, tier 2
  const r4 = D.rollResult(at(4), "patient", roll);
  assert.equal(r4.tier, 2);
  assert.match(r4.math, /Improved Field Arsenal/);
  // Mind Game is not a kit ability: no edge
  assert.equal(D.rollResult(withMind(at(4)), "mind", roll).tier, 1);
  // Level 6: a double bane becomes a single bane, then the edge cancels it
  const r6 = D.rollResult(at(6), "freestrike", { ...roll, banes: 2 });
  assert.equal(r6.tier, 1);
  assert.match(r6.math, /= 11 · Improved.*Master of Arms/);
  // Level 9: kit abilities are tier 3 on any roll, but only 19–20 is a critical hit
  const r9 = D.rollResult(at(9), "melee", { ...roll, d1: 1, d2: 1 });
  assert.equal(r9.tier, 3);
  assert.equal(r9.crit, false);
  assert.equal(D.rollResult(at(9), "thatone", { ...roll, d1: 1, d2: 1 }).tier, 1);
  // Surges add the highest characteristic
  const s10 = at(10);
  s10.surge = 2;
  assert.equal(D.rollResult(s10, "patient", { ...roll, surges: 2 }).damage, 18 + 10);
});

test("chosen heroic abilities appear as cards with their own effects", () => {
  let s = fight(levelTo(10));
  const cards = D.abilities(s);
  for (const id of ["onme", "hitem", "windays", "tomesquad", "illopen", "thatone"]) assert.ok(cards[id], id);
  for (const id of ["frontal", "rout", "gearcheck", "training", "gonow", "noescape"]) assert.equal(cards[id], undefined, id);
  assert.equal(D.origin("thatone", s).label, "Your subclass · Vanguard");
  assert.equal(D.origin("hitem", s).label, "Your class · Tactician");
  // Hit 'Em Hard! is a lasting effect until the encounter ends or you are dying
  s = D.apply(s, { type: "record", id: "hitem", options: {} });
  assert.equal(s.focus, 13);
  assert.deepEqual(s.lasting, ["Hit ’Em Hard!"]);
  s = D.apply(s, { type: "extra", slot: "main" });
  s.conds.Weakened = "save";
  s.surge = 0;
  s = D.apply(s, { type: "record", id: "windays", options: {} });
  assert.equal(s.surge, 2);
  assert.deepEqual(s.conds, {});
  // That One Is Mine! marks its target and deals 8/13/17 + Might 5 + kit
  s = D.apply(s, { type: "extra", slot: "main" });
  s.focus = 20;
  s = D.apply(s, { type: "record", id: "thatone", options: { target: "Troll", confirm: true, d1: 5, d2: 5, edges: 0, banes: 0, surges: 0, markEffect: true } });
  assert.equal(s.mark, "Troll");
  assert.deepEqual(s.lasting, ["Hit ’Em Hard!", "That One Is Mine!"]);
  s = D.apply(s, { type: "health", kind: "damage", amount: 200 });
  assert.deepEqual(s.lasting, [], "dying ends the lasting effects");
  let g = fight(levelTo(5, { ...PICKS, 5: { ability: "Squad! Gear Check!" } }));
  g = D.apply(g, { type: "record", id: "gearcheck", options: { target: "Ogre", confirm: true, d1: 5, d2: 5, edges: 0, banes: 0, surges: 0, markEffect: false } });
  assert.equal(g.temp, 10);
  // 5 + 5 + Might 3 = 13, tier 2: 13 + Might 3 + Shining Armor 2
  assert.match(g.guide.log[0], /deal 18 damage/);
});

test("Other turns triggers check their feature, Focus, Mark, Dazed and the triggered action", () => {
  let s = fight(D.fresh());
  assert.throws(() => D.apply(s, { type: "superiority" }), /isn’t one of your features/);
  s = fight(levelTo(2));
  s = D.apply(s, { type: "superiority" });
  assert.equal(s.focus, 18);
  assert.equal(s.trig, false, "a free triggered action leaves Parry available");
  s.conds.Dazed = "eot";
  assert.throws(() => D.apply(s, { type: "superiority" }), /Dazed/);
  delete s.conds.Dazed;
  s.mark = "";
  assert.throws(() => D.apply(s, { type: "superiority" }), /Mark a creature/);
  assert.throws(() => D.apply(s, { type: "nodying" }), /isn’t one of your features/);
  let n = fight(levelTo(2, { ...PICKS, 2: { perk: "Teamwork", ability: "No Dying on My Watch" } }));
  n = D.apply(n, { type: "nodying" });
  assert.equal(n.focus, 15);
  assert.equal(n.trig, true);
  assert.throws(() => D.apply(n, { type: "parry" }), /triggered action/);
  assert.throws(() => D.apply(n, { type: "nodying" }), /already used/);
  // Out of Position: only as the encounter starts
  let o = D.apply(levelTo(3), { type: "start" });
  assert.throws(() => D.apply(o, { type: "outOfPosition", target: "" }), /Name the enemy/);
  o = D.apply(o, { type: "outOfPosition", target: "Bandit chief" });
  assert.equal(o.mark, "Bandit chief");
  assert.throws(() => D.apply(o, { type: "outOfPosition", target: "Other" }), /encounter starts/);
  // Instant Retaliation and Finish Them! are free; See Your Enemies Driven Before You needs a Mark
  let t = fight(levelTo(8, { ...PICKS, 6: { perk: "Lie Detector", ability: "Instant Retaliation" }, 8: { perk: "Polymath", ability: "Finish Them!" } }));
  t.focus = 22;
  t = D.apply(D.apply(D.apply(t, { type: "instant" }), { type: "finish" }), { type: "driven" });
  assert.equal(t.focus, 0, "spends 9, 11 and 2 Focus");
  assert.equal(t.trig, false);
});

test("Shake It Off spends Stamina to end an effect; Command grows at each respite", () => {
  let s = levelTo(5);
  s.conds.Slowed = "save";
  assert.throws(() => D.apply(s, { type: "shake", roll: 7 }), /d6/);
  assert.throws(() => D.apply(s, { type: "shake", roll: 3, condition: "Prone" }), /not on you/);
  s = D.apply(s, { type: "shake", roll: 3, condition: "Slowed" });
  assert.equal(s.stam, D.vitals(s).max - 3);
  assert.deepEqual(s.conds, {});
  assert.throws(() => D.apply(levelTo(4), { type: "shake", roll: 3 }), /5th-level/);
  let c = levelTo(10);
  c.vict = 6;
  c = D.apply(c, { type: "respite" });
  assert.equal(c.command, 6);
  c = D.apply(c, { type: "adjust", key: "command", delta: -1 });
  assert.equal(c.command, 5);
  let nine = levelTo(9);
  nine.vict = 6;
  assert.equal(D.apply(nine, { type: "respite" }).command, 0);
});

test("level-up through My Hero: headers, Stamina and Learn update, and Undo restores level 1", async (t) => {
  const s = D.fresh();
  s.xp = 11;
  s.vict = 5;
  const p = await page(t, { [PRACTICE]: JSON.stringify(s) });
  assert.equal(p.q("#railLevel").textContent, "1");
  assert.equal(p.q("#levelUp").hidden, true);
  assert.match(p.q("#levelProgress").textContent, /Level 2 at 16 XP · 5 to go/);
  p.click("#respite");
  p.click("#confirmRespite");
  assert.equal(p.state().xp, 16);
  assert.match(p.q("#notice").textContent, /Level up ready/);
  assert.equal(p.q("#levelUp").hidden, false, "level-up button appears in the Campaign card");
  assert.match(p.q("#railLevelReady").textContent, /level up ready/);
  p.click('[data-view="hero"]');
  assert.equal(p.q("#levelUp").hidden, false);
  p.click("#levelUp");
  assert.match(p.q("#utilityBody").textContent, /Maximum 33 → 42/);
  p.click("#confirmLevelUp");
  assert.match(p.q("#utilityDialog [data-dialog-notice]").textContent, /perk/);
  assert.equal(p.state().level, 1);
  p.q("#levelPerk").value = "Spot the Tell";
  p.q('input[name="levelAbility"][value="Squad! On Me!"]').checked = true;
  p.click("#confirmLevelUp");
  const after = p.state();
  assert.equal(after.level, 2);
  assert.equal(after.stam, 42);
  assert.deepEqual(after.characterChoices.perks, ["Expert Sage", "Spot the Tell"]);
  assert.equal(p.q("#railLevel").textContent, "2");
  assert.equal(p.q("#heroLevel").textContent, "2");
  assert.equal(p.q("#maxStamina").textContent, "42");
  assert.match(p.q("#tempStamina").textContent, /^Winded at 21$/);
  assert.match(p.q("#levelFeatures").textContent, /Level 2 · Melee Superiority, Squad! On Me!, perk: Spot the Tell/);
  assert.equal(p.q("#levelUp").hidden, true);
  p.click('[data-view="play"]');
  p.click("#start");
  assert.ok(p.q('[data-trigger="superiority"]'), "Melee Superiority is in Other turns");
  assert.equal(p.q('[data-trigger="nodying"]'), null);
  assert.equal(p.q("#oppSuperiority").hidden, false);
  p.click("#beginTurn");
  assert.ok(p.q('[data-action="onme"]'), "Squad! On Me! card is shown");
  p.click('[data-view="learn"]');
  p.fill("#learnSearch", "Melee Superiority");
  assert.ok(p.q("#rule-feature-melee-superiority"));
  p.click("#undo");
  p.click("#undo");
  assert.equal(p.state().level, 2, "undoing the encounter keeps the level-up");
  p.click("#undo");
  const undone = p.state();
  assert.equal(undone.level, 1);
  assert.equal(undone.stam, 33);
  assert.deepEqual(undone.characterChoices.perks, ["Expert Sage"]);
  assert.ok(!undone.characterChoices.abilities.includes("Melee Superiority"));
  assert.equal(p.q("#railLevel").textContent, "1");
  assert.equal(p.q("#maxStamina").textContent, "33");
  p.fill("#learnSearch", "Melee Superiority");
  assert.equal(p.q("#rule-feature-melee-superiority"), null);
});

test("higher levels through the page: skill choice, new numbers, triggers and Shake It Off", async (t) => {
  const s = levelTo(9);
  s.xp = 144;
  s.conds.Slowed = "eot";
  const p = await page(t, { [PRACTICE]: JSON.stringify(s) });
  assert.match(p.q("#characteristics").textContent, /Might \+4.*Agility 0.*Presence \+3/);
  p.click('[data-view="hero"]');
  p.click("#levelUp");
  assert.match(p.q("#utilityBody").textContent, /Maximum 129 → 150/);
  assert.match(p.q("#utilityBody").textContent, /Might and Reason increase to 5/);
  assert.equal(p.q('#levelSkill option[value="History"]'), null, "skills you have are not offered");
  p.q("#levelPerk").value = "Brawny";
  p.q("#levelSkill").value = "Monsters";
  p.click("#confirmLevelUp");
  assert.equal(p.state().level, 10);
  assert.equal(p.q("#maxStamina").textContent, "150");
  assert.match(p.q("#characteristics").textContent, /Might \+5/);
  assert.equal(p.q("#commandBox").hidden, false);
  assert.equal(p.q("#shakeOff").hidden, false);
  p.click("#shakeOff");
  p.q("#shakeRoll").value = "4";
  p.q("#shakeWhat").value = "Slowed";
  p.click("#confirmShake");
  assert.equal(p.state().stam, 146);
  assert.deepEqual(p.state().conds, {});
  p.click('[data-view="play"]');
  p.click("#start");
  assert.match(p.q("#beginTurn").textContent, /\+4 Focus/);
  p.click('[data-trigger="outOfPosition"]');
  p.q("#triggerTarget").value = "Ogre";
  p.click("#confirmTrigger");
  assert.equal(p.state().mark, "Ogre");
  assert.equal(p.q('[data-trigger="outOfPosition"]').disabled, true);
  assert.match(p.q(".mark-focus").textContent, /2/);
});

test("Battle Cry replaces Squad! Forward!: Reason roll for 1 / 2 / 3 surges, 3 Focus, old saves migrate", () => {
  assert.ok(D.fresh().characterChoices.abilities.includes("Battle Cry"));
  assert.ok(!D.fresh().characterChoices.abilities.includes("Squad! Forward!"));
  const old = JSON.parse(JSON.stringify(D.fresh()));
  old.characterChoices.abilities = old.characterChoices.abilities.map((n) => (n === "Battle Cry" ? "Squad! Forward!" : n));
  const migrated = D.validate(old);
  assert.ok(migrated.characterChoices.abilities.includes("Battle Cry"));
  assert.ok(!migrated.characterChoices.abilities.includes("Squad! Forward!"));
  assert.deepEqual(Object.keys(migrated).sort(), Object.keys(D.fresh()).sort(), "save format unchanged");

  let s = D.apply(D.apply(D.fresh(), { type: "start" }), { type: "turn" });
  s.focus = 4;
  s.mark = "Ogre";
  const a = D.abilities(s).battlecry;
  assert.equal(a.name, "Battle Cry");
  assert.equal(a.type, "maneuver");
  assert.equal(a.cost, 3);
  assert.equal(a.intent, "help");
  const roll = { target: "Brummix, Gorak, Deesrak", confirm: true, edges: 0, banes: 0, surges: 0 };
  // Reason 2: 9 → 11 tier 1, 10 → 12 tier 2, 15 → 17 tier 3
  for (const [d1, d2, tier] of [[4, 5, 1], [5, 5, 2], [7, 7, 2], [7, 8, 3], [1, 1, 1]]) {
    const r = D.rollResult(s, "battlecry", { ...roll, d1, d2 });
    assert.equal(r.tier, tier, d1 + "+" + d2);
    assert.equal(r.surges, tier);
    assert.equal(r.damage, null);
  }
  assert.equal(D.rollResult(s, "battlecry", { ...roll, d1: 4, d2: 5, edges: 1 }).tier, 2, "an edge adds 2");
  assert.equal(D.rollResult(s, "battlecry", { ...roll, d1: 5, d2: 5, banes: 2 }).tier, 1, "a double bane drops a tier");
  assert.match(D.rollResult(s, "battlecry", { ...roll, d1: 5, d2: 5 }).math, /5 \+ 5 \+ 2 Reason = 12/);
  assert.throws(() => D.rollResult(s, "battlecry", { ...roll, d1: 5, d2: 5, surges: 1 }), /deals none/);
  assert.throws(() => D.rollResult(s, "battlecry", { ...roll, confirm: false, d1: 5, d2: 5 }), /target/);
  const before = s.surge;
  s = D.apply(s, { type: "record", id: "battlecry", options: { ...roll, d1: 7, d2: 8 } });
  assert.equal(s.focus, 1, "spends 3 Focus");
  assert.equal(s.surge, before, "your own surges are unchanged");
  assert.equal(s.guide.used.maneuver, true);
  assert.equal(s.guide.used.main, false);
  assert.match(s.guide.log[0], /Battle Cry on Brummix, Gorak, Deesrak: each of you gains 3 surges/);
  assert.throws(() => D.apply(s, { type: "record", id: "battlecry", options: { ...roll, d1: 7, d2: 8 } }));
  // At level 7, Reason 4: 8 natural is tier 2
  const high = fight(levelTo(7));
  assert.equal(D.rollResult(high, "battlecry", { ...roll, d1: 4, d2: 4 }).tier, 2);
});

test("Battle Cry through the page: roll, surges per ally, record and Undo", async (t) => {
  const hero = D.fresh();
  hero.vict = 2;
  const p = await page(t, { [PRACTICE]: JSON.stringify(hero) });
  p.click("#start");
  p.click("#beginTurn");
  p.click('[data-action="battlecry"]');
  assert.equal(p.q("#target").value, "", "Battle Cry doesn't prefill the Mark");
  assert.equal(p.q("#spendSurges"), null);
  p.fill("#target", "Brummix, Gorak, Deesrak");
  p.fill("#die1", "6");
  p.fill("#die2", "5");
  assert.match(p.q("#rollResult").textContent, /2 surges per ally · tier 2/);
  assert.match(p.q("#rollResult").textContent, /each of you gains 2 surges/);
  const focus = p.state().focus;
  assert.equal(focus, 4, "2 Victories + 2 at the turn's start");
  p.click("#recordRoll");
  assert.equal(p.state().focus, focus - 3);
  assert.equal(p.state().guide.used.maneuver, true);
  p.click("#undo");
  assert.equal(p.state().focus, focus);
});

test("Lie Detector can be chosen at level 2 and is shown with its hero-token reminder", async (t) => {
  const s = D.fresh();
  s.xp = 16;
  const p = await page(t, { [PRACTICE]: JSON.stringify(s) });
  p.click('[data-view="hero"]');
  p.click("#levelUp");
  assert.ok(p.q('#levelPerk optgroup[label="Interpersonal"] option[value="Lie Detector"]'), "offered at level 2");
  p.q("#levelPerk").value = "Lie Detector";
  p.q('input[name="levelAbility"][value="Squad! On Me!"]').checked = true;
  p.click("#confirmLevelUp");
  assert.deepEqual(p.state().characterChoices.perks, ["Expert Sage", "Lie Detector"]);
  assert.match(p.q("#levelFeatures").textContent, /Lie Detector · interpersonal perk · .*spend 1 hero token.*which parts were lies/);
  p.click('[data-view="learn"]');
  p.fill("#learnSearch", "Lie Detector");
  assert.match(p.q("#rule-perk-lie-detector").textContent, /hero token.*Hero tokens in the sidebar/);
});

test("My Hero groups chosen heroic abilities apart from class features, kit abilities and perks", async (t) => {
  let s = D.fresh();
  s.kit2 = "mountain";
  s.xp = 16;
  s = D.apply(s, { type: "levelUp", perk: "Lie Detector", ability: "No Dying on My Watch" });
  const p = await page(t, { [PRACTICE]: JSON.stringify(s) });
  p.click('[data-view="hero"]');
  const rows = [...p.d.querySelectorAll("#savedChoices li")].map((li) => li.textContent);
  assert.deepEqual(rows.slice(0, 4), [
    "Heroic abilities you chose: Battle Cry (3 Focus), This Is What We Planned For (5 Focus), No Dying on My Watch (5 Focus, level 2)",
    "Kit signature abilities: Pain for Pain (Mountain), Patient Shot (Sniper)",
    "Class and doctrine features: Mark, Strike Now!, Parry, Melee Superiority",
    "Perks: Expert Sage, Lie Detector",
  ]);
  assert.equal(rows[4], "Titles: Monster Bane: Beast Bane");
  const groups = [...p.q("#savedChoices .skill-groups").querySelectorAll("div")].map((d) => d.querySelector("dt").textContent + ": " + d.querySelector("dd").textContent);
  assert.deepEqual(groups, ["Exploration: Navigate, Gymnastics", "Interpersonal: Gamble, Lead, Flirt", "Intrigue: Alertness", "Lore: Strategy, Timescape, Rumors"]);
  assert.equal(rows[5], "Culture: Nomadic environment (Flirt), Communal organization (Navigate), Academic upbringing (Strategy)");
  assert.match(rows[7], /^Languages: Axiomatic/);
});

test("This Is What We Planned For replaces Mind Game: a 5-Focus maneuver for two allies, and old saves migrate", () => {
  const abilities = D.fresh().characterChoices.abilities;
  assert.ok(abilities.includes("This Is What We Planned For"));
  assert.ok(!abilities.includes("Mind Game"));
  const old = JSON.parse(JSON.stringify(D.fresh()));
  old.characterChoices.abilities = ["Mark", "Strike Now!", "Parry", "Battle Cry", "Mind Game", "Melee Superiority", "No Dying on My Watch"];
  old.level = 2;
  old.xp = 16;
  const s = D.validate(old);
  assert.deepEqual(s.characterChoices.abilities, ["Mark", "Strike Now!", "Parry", "Battle Cry", "This Is What We Planned For", "Melee Superiority", "No Dying on My Watch"]);
  assert.deepEqual(Object.keys(s).sort(), Object.keys(D.fresh()).sort(), "save format unchanged");
  let f = start();
  assert.equal(D.abilities(f).mind, undefined, "no Mind Game card");
  const a = D.abilities(f).planned;
  assert.equal(a.name, "This Is What We Planned For");
  assert.equal(a.type, "maneuver");
  assert.equal(a.cost, 5);
  assert.equal(a.intent, "help");
  assert.throws(() => D.rollResult(f, "planned", options), /power roll/);
  assert.match(D.whyUnavailable(f, "planned"), /Needs 5 Focus/);
  f.focus = 6;
  assert.throws(() => D.apply(f, { type: "record", id: "planned", options: { target: "Gorak", confirm: false } }), /target/);
  f = D.apply(f, { type: "record", id: "planned", options: { target: "Gorak and Deesrak", confirm: true } });
  assert.equal(f.focus, 1);
  assert.equal(f.guide.used.maneuver, true);
  assert.equal(f.guide.used.main, false);
  assert.match(f.guide.log[0], /This Is What We Planned For on Gorak and Deesrak: each of you who hasn’t acted/);
  assert.equal(f.mark, "", "it doesn't mark anyone");
});

test("This Is What We Planned For through the page: ally names, record and Undo", async (t) => {
  const hero = D.fresh();
  hero.vict = 3;
  const p = await page(t, { [PRACTICE]: JSON.stringify(hero) });
  p.click("#start");
  p.click("#beginTurn");
  p.state().focus === 5 || assert.fail("3 Victories + 2 at the turn's start");
  p.click('[data-action="planned"]');
  assert.equal(p.q('label[for="target"]').textContent, "Which two allies?");
  assert.equal(p.q("#target").value, "");
  assert.equal(p.q("#die1"), null, "no roll");
  p.fill("#target", "Gorak and Deesrak");
  p.click("#recordSimple");
  assert.equal(p.state().focus, 0);
  assert.equal(p.state().guide.used.maneuver, true);
  p.click("#undo");
  assert.equal(p.state().focus, 5);
  p.click('[data-view="learn"]');
  p.fill("#learnSearch", "Planned");
  assert.ok(p.q("#rule-ability-planned"), "Learn has the new ability");
  assert.match(p.q("#rule-ability-planned").textContent, /Your class · Tactician/);
  assert.equal(p.q("#rule-ability-mind"), null, "Learn no longer has Mind Game");
});

test("accuracy pass: Mountain is the default, kit bonuses scale with Might, Sniper range, Shake It Off on your turn, until-removed conditions", () => {
  const f = realFresh();
  assert.equal(f.kit2, "mountain");
  assert.equal(f.stam, D.vitals(f).max);
  assert.equal(f.stam, 30);
  assert.deepEqual(f.characterChoices.perks, ["Expert Sage"]);
  assert.match(f.gear.find((g) => g.n === "Heelcutter").d, /giants.*prone.*grabs/);
  // Patient Shot and Pain for Pain add Might (or Agility), not a flat 2
  const roll = { target: "Ogre", confirm: true, d1: 5, d2: 5, edges: 0, banes: 0, surges: 0, markEffect: false };
  const one = fight(realFresh()), four = fight(levelTo(4, PICKS, realFresh()));
  const extra = (s, id, o) => D.rollResult(s, id, { ...roll, ...o }).damage - D.rollResult(s, id, roll).damage;
  assert.equal(extra(one, "patient", { hold: true }), 2);
  assert.equal(extra(four, "patient", { hold: true }), 3);
  assert.equal(extra(one, "melee", { hurt: true }), 2);
  assert.equal(extra(four, "melee", { hurt: true }), 3);
  assert.match(D.abilities(four).patient.detail, /add 3 damage/);
  // Sniper's +10 ranged distance applies to Ranged Weapon heroic abilities
  assert.match(D.FEATURES["No Dying on My Watch"].text(D.characteristics(one), D.potency(one)), /ranged 15/);
  assert.equal(D.TRIGGERS.nodying.when, "An enemy within 15 squares damages an ally");
  const ten = fight(levelTo(10, PICKS, realFresh()));
  assert.equal(D.abilities(ten).thatone.range, "Adjacent or 15 squares");
  // Shake It Off is a free maneuver: only on your own turn in combat
  let s = levelTo(5, PICKS, realFresh());
  s = D.apply(s, { type: "start" });
  s.conds.Slowed = "save";
  assert.throws(() => D.apply(s, { type: "shake", roll: 2, condition: "Slowed" }), /your own turn/);
  s = D.apply(s, { type: "turn" });
  assert.deepEqual(D.apply(s, { type: "shake", roll: 2, condition: "Slowed" }).conds, {});
  // Prone can last until removed
  const prone = D.apply(start(), { type: "condition", name: "Prone", duration: "until" });
  assert.equal(prone.conds.Prone, "until");
  assert.equal(D.validate(JSON.parse(JSON.stringify(prone))).conds.Prone, "until");
});

test("Monster Bane (Beast Bane) is recorded as a title, added to older saves, and explained in Learn", async (t) => {
  assert.deepEqual(realFresh().characterChoices.titles, ["Monster Bane: Beast Bane"]);
  const old = JSON.parse(JSON.stringify(realFresh()));
  delete old.characterChoices.titles;
  assert.deepEqual(D.validate(old).characterChoices.titles, ["Monster Bane: Beast Bane"]);
  const none = JSON.parse(JSON.stringify(realFresh()));
  none.characterChoices.titles = [];
  assert.deepEqual(D.validate(none).characterChoices.titles, [], "a cleared list stays cleared");
  assert.throws(() => D.validate({ ...none, characterChoices: { ...none.characterChoices, titles: [5] } }));
  assert.match(D.titleNote("Monster Bane: Beast Bane"), /Animal keyword take a bane on strikes against you/);
  const p = await page(t);
  p.click('[data-view="learn"]');
  p.fill("#learnSearch", "Beast Bane");
  assert.match(p.q("#rule-title-monster-bane-beast-bane").textContent, /Your title.*Animal keyword/);
});

test("table usability: cards show damage, choosing an action starts the turn, and the stats bar tracks resources", async (t) => {
  const p = await page(t);
  p.click("#start");
  const card = (name) =>
    [...p.d.querySelectorAll("#actionCards .action-card")].find((c) => c.querySelector("h3").textContent === name);
  // Damage and range are on the card face
  assert.match(card("Patient Shot").querySelector(".card-stats").textContent, /Main · Ranged · 15 squares · 5 \/ 8 \/ 15 damage/);
  const hero = p.state();
  assert.ok(
    card("Free Strike").querySelector(".card-stats").textContent.endsWith(
      "melee " + D.damage(hero, "freestrike").join("/") + " · bow " + D.damage(hero, "freestrike", true).join("/"),
    ),
  );
  // Before the turn is recorded, cards say picking one starts it
  assert.match(card("Patient Shot").querySelector(".starts-turn").textContent, /Starts your turn · \+2 Focus/);
  assert.equal(card("Patient Shot").querySelector(".reason"), null);
  assert.equal(p.state().focus, 0);
  p.click('[data-action="patient"]');
  assert.equal(p.state().turnTaken, true, "choosing an action recorded the turn start");
  assert.equal(p.state().focus, 2);
  assert.equal(p.q("#actionDialog").open, true);
  assert.match(p.q("#actionBody .dialog-damage").textContent, /5 \/ 8 \/ 15/);
  assert.equal(p.q("#actionBody .how-it-works").open, false, "explanation starts collapsed for rolls");
  // Undo reverses the automatic turn start
  p.click("#actionDialog [data-close]");
  p.click("#undo");
  assert.equal(p.state().turnTaken, false);
  assert.equal(p.state().focus, 0);
  // A card that stays unavailable after the turn starts does not start the turn
  p.click('[data-action="planned"]');
  assert.equal(p.state().turnTaken, false, "reading an unaffordable ability changes nothing");
  p.click("#actionDialog [data-close]");
  // The stats bar mirrors the rail
  assert.equal(p.q("#qbStamina").textContent, hero.stam + "/" + D.vitals(hero).max);
  assert.equal(p.q("#qbFocus").textContent, "0");
  assert.equal(p.q("#qbSurges").textContent, "1");
  assert.equal(p.q("#qbRound").textContent, "1");
  assert.match(p.q("#modeNote").className, /practice/);
});

test("plain UI: new-hero warning, start button shows Focus, no end-of-turn pop-up without saves, applied modifiers listed", async (t) => {
  const hero = D.fresh();
  hero.vict = 3;
  const p = await page(t, { [PRACTICE]: JSON.stringify(hero) });
  // Starting a brand-new saved hero still warns
  p.click("#switchMode");
  assert.equal(p.q("#utilityDialog").open, true);
  assert.match(p.q("#utilityBody").textContent, /starts a new hero/);
  p.click("#utilityDialog [data-close]");
  assert.equal(p.q("#modeLabel").textContent, "Practice");
  assert.match(p.q("#start").textContent, /3 Focus, 1 surge/);
  p.click("#start");
  p.click("#beginTurn");
  p.click('[data-action="mark"]');
  p.fill("#target", "Ogre");
  p.click("#recordSimple");
  assert.match(p.q("#notice").textContent, /^Mark a foe recorded\.$/);
  p.click('[data-action="patient"]');
  assert.equal(p.q("#markEdgeRow").hidden, false, "target prefilled with the Mark");
  p.fill("#target", "Goblin");
  assert.equal(p.q("#markEdgeRow").hidden, true, "not the Mark: no Mark edge option");
  p.fill("#target", "Ogre");
  p.fill("#die1", "5");
  p.fill("#die2", "4");
  assert.match(p.q("#rollResult").textContent, /Included: Mark edge/);
  assert.match(p.q("#recordRoll").textContent, /Record Patient Shot/);
  p.click("#recordRoll");
  assert.equal(p.q("#notice").textContent, "Patient Shot recorded.");
  p.click("#endTurn");
  assert.equal(p.q("#utilityDialog").open, false, "no pop-up without save-ends conditions");
  assert.equal(p.state().guide.phase, "watch");
  // XP is edited in the Level card
  const xp = p.q("#xpInput");
  xp.value = "9";
  xp.dispatchEvent(new p.w.Event("change", { bubbles: true }));
  assert.equal(p.state().xp, 9);
});

test("three-column layout: right column follows combat state, rules open anywhere, Sheet has no side column", async (t) => {
  const p = await page(t);
  const shown = (sel) => !p.q(sel).hidden;
  assert.ok(shown("#restPanel") && !shown("#turnPanel"), "out of combat: between-fights tasks");
  assert.ok(shown("#downtimePanel") && !shown("#reactionsPanel"), "out of combat: notes on the right");
  p.click("#start");
  assert.ok(shown("#turnPanel") && !shown("#restPanel"));
  assert.ok(shown("#reactionsPanel") && !shown("#downtimePanel"), "in combat: reactions on the right");
  assert.ok(shown("#combatControls"));
  assert.equal(p.q("#playTitle").textContent, "Waiting for your turn");
  p.click("#beginTurn");
  assert.equal(p.q("#playTitle").textContent, "Your turn");
  assert.ok(shown("#reactionsPanel"), "reactions stay visible on your turn");
  p.click("#rulesToggle");
  assert.ok(shown("#learnView") && !shown("#reactionsPanel"));
  assert.equal(p.q("#rulesToggle").getAttribute("aria-pressed"), "true");
  p.click("#rulesClose");
  assert.ok(!shown("#learnView") && shown("#reactionsPanel"));
  p.click('[data-view="hero"]');
  assert.ok(!shown("#sidePanel"));
  assert.ok(p.q(".layout").classList.contains("no-side"));
  p.click("#rulesToggle");
  assert.ok(shown("#sidePanel") && shown("#learnView"), "rules open beside the Sheet");
  // Practice strip switches hero directly when a saved hero exists
  p.w.localStorage.setItem(LIVE, JSON.stringify(D.fresh()));
  p.click("#modeNoteSwitch");
  assert.equal(p.q("#modeLabel").textContent, "Live hero");
  assert.equal(p.q("#modeNote").hidden, true);
  assert.match(p.q("#menuMode").textContent, /saved hero/);
});

test("between fights: abilities are browsable and Victories and XP sit in the Campaign card", async (t) => {
  const p = await page(t);
  assert.equal(p.q("#abilitiesBlock").hidden, false);
  assert.equal(p.q("#abilitiesTitle").textContent, "Your abilities");
  assert.equal(p.q("#creative").hidden, true);
  assert.equal(p.q("#actionCards .reason"), null, "no availability reasons out of combat");
  p.click('[data-action="patient"]');
  assert.equal(p.q("#actionDialog").open, true);
  assert.equal(p.q("#actionBody .inline-error"), null);
  assert.equal(p.q("#die1"), null, "nothing to roll between fights");
  p.q("#actionDialog").close();
  assert.equal(p.q("#campaignPanel").hidden, false);
  p.click('[data-adjust="vict"][data-delta="1"]');
  assert.equal(p.state().vict, 1);
  assert.equal(p.q("#campaignVictories").value, "1");
  assert.match(p.q("#start").textContent, /1 Focus/);
  p.click("#start");
  assert.equal(p.q("#campaignPanel").hidden, true);
  assert.equal(p.q("#abilitiesTitle").textContent, "What do you want to do?");
  assert.equal(p.q("#creative").hidden, false);
});

test("attacking your Mark offers Focus for extra damage under the result, recorded as one undoable step", async (t) => {
  const p = await page(t);
  const reason = D.characteristics(D.fresh()).Reason;
  p.click("#start");
  p.click("#beginTurn");
  p.click('[data-action="mark"]');
  p.fill("#target", "Ogre");
  p.click("#recordSimple");
  // Not the Mark: no option
  p.click('[data-action="patient"]');
  p.fill("#target", "Goblin");
  p.fill("#die1", "5");
  p.fill("#die2", "4");
  assert.equal(p.q("#markBonus"), null);
  // The Mark: option shown, adds 2 × Reason damage and 1 Focus to the cost
  p.fill("#target", "Ogre");
  const base = Number(p.q(".result-number").firstChild.textContent);
  assert.equal(p.q("#markBonus").checked, false);
  p.check("#markBonus");
  assert.equal(Number(p.q(".result-number").firstChild.textContent), base + 2 * reason);
  assert.match(p.q(".say").textContent, new RegExp("deal " + (base + 2 * reason) + " damage"));
  assert.match(p.q("#recordRoll").textContent, /spend 1 Focus/);
  const before = p.state();
  p.click("#recordRoll");
  const after = p.state();
  assert.equal(after.focus, before.focus + D.markFocus(before) - 1, "Mark hit gain, minus 1 for the benefit");
  assert.match(after.guide.log.join(" "), new RegExp("\\+" + 2 * reason + " damage"));
  p.click("#undo");
  assert.equal(p.state().focus, before.focus, "one undo reverses the attack and the benefit");
});

test("cheat sheet: opens from any screen, lists Mark benefits with your numbers even when no Mark is recorded", async (t) => {
  const p = await page(t);
  const reason = D.characteristics(D.fresh()).Reason;
  p.click("#cheatToggle");
  assert.equal(p.q("#cheatView").hidden, false);
  assert.equal(p.q("#downtimePanel").hidden, true);
  const text = p.q("#cheatBody").textContent;
  assert.match(text, new RegExp("Deal " + 2 * reason + " extra damage"));
  assert.match(text, /Start of your turn: \+2/);
  assert.match(text, /Battle Cry · 3 Focus/);
  assert.match(text, /Parry:/);
  assert.match(text, /You can’t be surprised/, "ancestry traits");
  assert.match(text, /Lore: Strategy, Timescape/, "skills grouped by category");
  assert.match(text, /Languages:/);
  assert.match(text, /Expert Sage:/, "perks with what they do");
  assert.match(text, /Monster Bane: Beast Bane:/, "titles");
  assert.match(p.q("#ancestryTraits").textContent, /You can’t be surprised/, "Sheet keeps the traits");
  p.click("#rulesToggle");
  assert.equal(p.q("#cheatView").hidden, true, "rules replace the cheat sheet");
  assert.equal(p.q("#learnView").hidden, false);
  p.click("#cheatToggle");
  p.click('[data-view="hero"]');
  assert.equal(p.q("#sidePanel").hidden, false, "open beside the Sheet");
  p.click("#cheatToggle");
  assert.equal(p.q("#sidePanel").hidden, true, "the toggle closes it");
});

test("cheat sheet: conditions, rolls, actions, numbers and party; active conditions first", async (t) => {
  const p = await page(t);
  const v = D.vitals(realFresh());
  p.click("#cheatToggle");
  const text = p.q("#cheatBody").textContent;
  assert.match(text, /Restrained:/);
  assert.match(text, /17\+ tier 3/);
  assert.match(text, /Natural 19 or 20:/);
  assert.match(text, /Knockback · maneuver:/);
  assert.match(text, new RegExp("winded at " + v.wind + " · dying at 0 or lower · dead at −" + v.wind));
  assert.match(text, /Brummix · Witty Banter:/);
  const jumps = [...p.q("#cheatBody").querySelectorAll("[data-jump]")].map((b) => b.dataset.jump);
  assert.deepEqual(jumps, ["mark", "heroic", "focus", "triggered", "actions", "conditions", "rolls", "party", "numbers", "ancestry", "skills", "perks"], "spending Focus first, reference last");
  assert.match(text, /Mark · maneuver:.*Free strike · main:.*Charge · main:/, "one Actions list");
  assert.ok(jumps.every((id) => p.q("#cheat-" + id)), "every jump link has a section");

  const q = await page(t, { [PRACTICE]: JSON.stringify({ ...realFresh(), conds: { Slowed: "save" } }) });
  q.click("#cheatToggle");
  assert.equal(q.q("#cheatBody .cheat-section").id, "cheat-conditions", "a condition you have moves Conditions to the top");
  const first = q.q("#cheat-conditions li");
  assert.ok(first.classList.contains("cheat-active"));
  assert.match(first.textContent, /^Slowed · you have this \(save ends\)/);
});

test("cheat sheet: folded sections and the column width are remembered, outside the hero save", async (t) => {
  const p = await page(t);
  p.click("#cheatToggle");
  const sec = p.q("#cheat-rolls");
  assert.equal(sec.open, true);
  sec.open = false;
  sec.dispatchEvent(new p.w.Event("toggle"));
  assert.deepEqual(JSON.parse(p.w.localStorage.getItem("ds-cheat-folded")), ["rolls"]);
  p.click("#cheatClose");
  p.click("#cheatToggle");
  assert.equal(p.q("#cheat-rolls").open, false, "stays folded after re-render");
  p.click('[data-jump="rolls"]');
  assert.equal(p.q("#cheat-rolls").open, true, "jumping unfolds it");

  const handle = p.q("#sideResize");
  handle.dispatchEvent(new p.w.KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
  const saved = Number(p.w.localStorage.getItem("ds-side-width"));
  assert.ok(saved >= 280 && saved <= 720, "width saved within limits");
  assert.equal(p.q(".layout").style.getPropertyValue("--side-width"), saved + "px");
  const again = await page(t, { "ds-side-width": "500" });
  assert.equal(again.q(".layout").style.getPropertyValue("--side-width"), Math.min(500, Math.max(280, Math.min(720, again.w.innerWidth - 760))) + "px");
  assert.equal(p.w.localStorage.getItem(LIVE) === null || !/ds-side|cheat-folded/.test(p.w.localStorage.getItem(LIVE)), true);
});

test("the action journal stays visible during combat", async (t) => {
  const p = await page(t);
  p.click("#start");
  assert.equal(p.q("#journalPanel").hidden, false, "journal hidden in combat");
  assert.match(p.q("#journal").textContent, /Focus/);
});

test("journal entries carry a timestamp, shown dimmed and stripped from notices", async (t) => {
  const s = D.apply(D.fresh(), { type: "start" });
  assert.match(s.guide.log[0], /^\d{4}-\d{2}-\d{2} \d{1,2}:\d{2} · /);
  const p = await page(t);
  p.click("#start");
  assert.match(p.q("#journal .log-time").textContent, /^\d{1,2}:\d{2}$/);
  assert.doesNotMatch(p.q("#journal li").textContent.slice(p.q("#journal .log-time").textContent.length), /^\d{1,2}:\d{2} · /);
});

test("journal shows the date on entries from another day, time only today", async (t) => {
  const old = D.fresh();
  old.guide.log.unshift("2026-01-05 9:30 \u00b7 An old deed.");
  const p = await page(t, { [PRACTICE]: JSON.stringify(old) });
  p.click("#start");
  const times = [...p.d.querySelectorAll("#journal .log-time")].map((e) => e.textContent);
  // Today's entry: bare time, no date
  assert.match(times[0], /^\d{1,2}:\d{2}$/);
  // The older save's entry renders with its date
  assert.ok(times.some((x) => x.includes("Jan") && x.includes("9:30")), "dated entry shown: " + times.join(", "));
});

test("culture is recorded, migrated into old saves, and shown in character choices", async (t) => {
  assert.deepEqual(D.fresh().characterChoices.culture, { environment: "Nomadic", organization: "Communal", upbringing: "Academic" });
  const old = D.fresh();
  delete old.characterChoices.culture;
  assert.deepEqual(D.validate(old).characterChoices.culture, { environment: "Nomadic", organization: "Communal", upbringing: "Academic" });
  const p = await page(t);
  p.click('[data-view="hero"]');
  assert.match(p.q("#savedChoices").textContent, /Culture:.*Nomadic environment \(Flirt\), Communal organization \(Navigate\), Academic upbringing \(Strategy\)/);
});
