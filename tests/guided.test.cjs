const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM, VirtualConsole } = require("jsdom");
const D = require("../assets/guided-engine.js");
const LIVE = "ds-aravinthaya-sheet-v1",
  PRACTICE = "ds-guided-practice-v1";
const start = () =>
  D.apply(D.apply(D.fresh(), { type: "start" }), { type: "turn" });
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
  let s = start();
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
  let s = start();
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
  p.click("#watchBeginTurn");
  p.click('[data-action="mark"]');
  p.fill("#target", "Ogre");
  p.check("#targetConfirmed");
  p.click("#recordSimple");
  assert.equal(p.state().mark, "Ogre");
  p.click('[data-action="patient"]');
  p.check("#targetConfirmed");
  p.fill("#die1", "5");
  p.fill("#die2", "4");
  p.click("#resolveDice");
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
test("changing dice invalidates the preview and reopening a simple action has no stale input handler", async (t) => {
  const p = await page(t);
  p.click("#start");
  p.click("#watchBeginTurn");
  p.click('[data-action="patient"]');
  p.fill("#target", "Ogre");
  p.check("#targetConfirmed");
  p.fill("#die1", "5");
  p.fill("#die2", "4");
  p.click("#resolveDice");
  p.fill("#die1", "6");
  assert.equal(p.q("#rollResult").hidden, true);
  p.click("#actionDialog [data-close]");
  p.click('[data-action="mark"]');
  p.fill("#target", "Ogre");
  p.check("#targetConfirmed");
  p.click("#recordSimple");
  assert.equal(p.state().mark, "Ogre");
});
test("live mode requires explicit confirmation and preserves existing campaign data", async (t) => {
  const s = D.fresh();
  s.stam = 15;
  s.vict = 4;
  s.projects = [{ n: "Map", p: 2, g: 9 }];
  const p = await page(t, { [LIVE]: JSON.stringify(s) });
  p.click("#switchMode");
  assert.equal(p.q("#modeLabel").textContent, "Practice");
  p.click("#confirmMode");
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
 const p=await page(t);p.click('[data-quick-damage="5"]');assert.equal(p.state(PRACTICE).stam,D.fresh().stam-5);assert.equal(p.q('dialog[open]'),null);
 const input=p.q('#focus');input.value='7';input.dispatchEvent(new p.w.Event('change',{bubbles:true}));assert.equal(p.state(PRACTICE).focus,7);p.click('#undo');assert.equal(p.state(PRACTICE).focus,0);
 input.value='-1';input.dispatchEvent(new p.w.Event('change',{bubbles:true}));assert.equal(p.state(PRACTICE).focus,0);assert.equal(input.value,'0');
});
test('damage breakdown matches actual unmodified ability damage for both kits and weapons',()=>{
 for(const kit of ['shining','mountain','panther'])for(const id of ['patient','melee','mind'])for(const ranged of [false,true]){
 const s=start();s.kit2=kit;const b=D.breakdown(s,id,ranged);for(const [i,dice] of [[0,[1,1]],[1,[6,6]],[2,[10,10]]]){const r=D.rollResult(s,id,{...options,d1:dice[0],d2:dice[1],markEffect:false,ranged});assert.equal(r.damage,b.base[i]+b.stat[i]+b.kit[i]+b.treasure[i],kit+' '+id+' '+i);}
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
 assert.match(p.q('#ruleLibrary').textContent,/Starter Rules/);
 search.value=''; search.dispatchEvent(new p.w.Event('input'));
 p.q('#learnScope').value='hero';p.q('#learnScope').dispatchEvent(new p.w.Event('change'));
 assert.equal(p.q('#rule-charge'),null);
 assert.ok(p.q('#rule-ability-patient'));
 search.value='zzzzzz';search.dispatchEvent(new p.w.Event('input'));
 assert.match(p.q('#ruleLibrary').textContent,/No matching rules/);
});
test('temporary Stamina reports non-stacking, absorbs damage, and bleeding bypasses it', async t => {
 const p=await page(t); const initial=D.fresh().stam;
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
 assert.equal(p.q('#railRecoveries').value,'2');assert.equal(p.q('#recoveries').textContent,'2');assert.equal(p.state(PRACTICE).rec,2);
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
  // Fresh hero at rest: full Stamina blocks Recovery, with the reason on the button
  assert.equal(p.q("#recover").disabled, true);
  assert.match(p.q("#recover .why").textContent, /Stamina is already full/);
  // In combat: rest-phase buttons name the encounter as the blocker
  p.click("#start");
  assert.match(p.q("#recover .why").textContent, /end the encounter first/);
  assert.match(p.q("#respite .why").textContent, /end the encounter first/);
  assert.equal(p.q("#beginTurn").disabled, false);
  assert.equal(p.q("#beginTurn .why"), null);
  // Take the turn: begin-turn explains it was already taken
  p.click("#watchBeginTurn");
  assert.match(p.q("#beginTurn .why").textContent, /already took your turn/);
});

test('"Show all" lists every ability card except the creative prompt', async (t) => {
  const p = await page(t);
  p.click("#start");
  p.click("#beginTurn");
  p.click("#resetIntent");
  const names = [...p.d.querySelectorAll("#actionCards h3")].map((h) => h.textContent);
  for (const n of ["Mark a foe","Patient Shot","Free Strike","Mind Game","Strike Now!","Squad! Forward!","Move","Disengage","Catch Breath","Defend"])
    assert.ok(names.includes(n), n + " missing from Show all");
  assert.ok(!names.includes("Try something else"));
});

test("Free Strike resolves melee by kit and bow at 4/6/12 with the adjacent bane", () => {
  let s = D.apply(D.apply(D.fresh(), { type: "start" }), { type: "turn" });
  assert.deepEqual(D.abilities(s).freestrike.damage, [6, 9, 11]);
  const roll = { d1: 5, d2: 5, edges: 0, banes: 0, surges: 0, target: "Goblin", confirm: true, markEffect: false };
  assert.equal(D.rollResult(s, "freestrike", roll).damage, 9);
  assert.equal(D.rollResult(s, "freestrike", { ...roll, ranged: true }).damage, 6);
  assert.equal(D.rollResult(s, "freestrike", { ...roll, ranged: true, adjacent: true }).damage, 4);
  let p = D.apply(D.fresh(), { type: "kit", kit: "panther" });
  assert.deepEqual(D.abilities(p).freestrike.damage, [5, 8, 14]);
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
  p.click("#resetIntent");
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
  p.check("#targetConfirmed");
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

test("Vanguard: Parry uses the triggered action, optionally spends 1 Focus, and is blocked by Dazed or Slowed", () => {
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
  assert.throws(() => D.apply(t, { type: "parry" }), /Slowed/);
  assert.throws(() => D.apply(start(), { type: "overwatch" }));
});

test("a Mastermind save loads as Vanguard: Timescape becomes Gamble and Overwatch becomes Parry", () => {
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
  assert.deepEqual(s.characterChoices.skills, ["Strategy", "Society", "Gamble", "Rumors", "Lead", "Flirt"]);
  assert.deepEqual(s.characterChoices.abilities, ["Mark", "Strike Now!", "Parry"]);
  assert.equal(s.xp, 11);
  // An already-Vanguard save is left alone
  const again = D.validate(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(again.characterChoices, s.characterChoices);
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

test("saves without a level or perks load as level 1 with level-1 Stamina", () => {
  const old = JSON.parse(JSON.stringify(D.fresh()));
  delete old.level;
  delete old.characterChoices.perks;
  old.xp = 11;
  const s = D.validate(old);
  assert.equal(s.level, 1);
  assert.deepEqual(s.characterChoices.perks, []);
  assert.deepEqual(D.vitals(s), { max: 33, wind: 16, heal: 11, level: 1 });
  for (const [kit, max, wind, heal] of [["panther", 27, 13, 9], ["mountain", 30, 15, 10]])
    assert.deepEqual(D.vitals({ ...s, kit2: kit }), { max, wind, heal, level: 1 });
  assert.throws(() => D.validate({ ...old, level: 0 }), /level/);
  assert.throws(() => D.validate({ ...old, level: 11 }), /level/);
  assert.throws(() => D.validate({ ...old, level: "2" }));
});

test("XP thresholds follow Heroic Advancement: 16 for level 2, then every 16 to 144", () => {
  assert.deepEqual([0, 15, 16, 31, 32, 47, 48, 143, 144, 500].map(D.levelForXp), [1, 1, 2, 2, 3, 3, 4, 9, 10, 10]);
  const s = D.fresh();
  s.xp = 15;
  assert.deepEqual(D.progress(s), { level: 1, next: 2, needed: 16, toGo: 1, ready: false, supported: true });
  s.xp = 16;
  assert.equal(D.progress(s).ready, true);
  s.level = 2;
  s.xp = 32;
  assert.deepEqual(D.progress(s), { level: 2, next: 3, needed: 32, toGo: 0, ready: true, supported: false });
  s.level = 10;
  assert.equal(D.progress(s).next, null);
});

test("level 2 adds 9 Stamina, records the perk and Vanguard choices, and is refused early, in combat or beyond level 2", () => {
  let s = D.fresh();
  s.xp = 15;
  const event = { type: "levelUp", perk: "Lie Detector", ability: "No Dying on My Watch" };
  assert.throws(() => D.apply(s, event), /16 XP/);
  s.xp = 16;
  assert.throws(() => D.apply(D.apply(s, { type: "start" }), event), /combat/);
  assert.throws(() => D.apply(s, { ...event, perk: " " }), /perk/);
  assert.throws(() => D.apply(s, { ...event, ability: "Fog of War" }), /Vanguard ability/);
  s.stam = 30;
  const up = D.apply(s, event);
  assert.equal(up.level, 2);
  assert.equal(up.stam, 39);
  assert.deepEqual(D.vitals(up), { max: 42, wind: 21, heal: 14, level: 2 });
  assert.deepEqual(D.vitals({ ...up, kit2: "panther" }), { max: 36, wind: 18, heal: 12, level: 2 });
  assert.deepEqual(D.vitals({ ...up, kit2: "mountain" }), { max: 39, wind: 19, heal: 13, level: 2 });
  assert.deepEqual(up.characterChoices.perks, ["Lie Detector"]);
  assert.ok(up.characterChoices.abilities.includes("Melee Superiority"));
  assert.ok(up.characterChoices.abilities.includes("No Dying on My Watch"));
  assert.equal(s.level, 1, "apply does not mutate the previous state");
  up.xp = 40;
  assert.throws(() => D.apply(up, event), /up to 2/);
  // The new maximum is used by healing, Recoveries and the round trip through a backup
  let r = D.apply(up, { type: "respite" });
  assert.equal(r.stam, 42);
  r = D.validate(JSON.parse(JSON.stringify(r)));
  assert.equal(r.level, 2);
  assert.equal(r.stam, 42);
  r.stam = 20;
  assert.equal(D.apply(r, { type: "recovery" }).stam, 34);
});

test("Melee Superiority and the chosen 2nd-level ability work only after level 2", () => {
  let s = start();
  s.focus = 6;
  s.mark = "Ogre";
  assert.throws(() => D.apply(s, { type: "superiority" }), /2nd-level/);
  assert.equal(D.abilities(s).onme, undefined);
  const leveled = (ability) => {
    const base = D.fresh();
    base.xp = 16;
    let t = D.apply(base, { type: "levelUp", perk: "Teamwork", ability });
    t = D.apply(D.apply(t, { type: "start" }), { type: "turn" });
    t.focus = 6;
    t.mark = "Ogre";
    return t;
  };
  let t = leveled("Squad! On Me!");
  t = D.apply(t, { type: "superiority" });
  assert.equal(t.focus, 4);
  assert.equal(t.trig, false, "a free triggered action leaves Parry available");
  t.conds.Dazed = "eot";
  assert.throws(() => D.apply(t, { type: "superiority" }), /Dazed/);
  delete t.conds.Dazed;
  t.focus = 1;
  assert.throws(() => D.apply(t, { type: "superiority" }), /2 Focus/);
  assert.throws(() => D.apply(t, { type: "nodying" }), /not chosen/);
  t.focus = 5;
  t.surge = 1;
  t = D.apply(t, { type: "record", id: "onme", options: {} });
  assert.equal(t.focus, 0);
  assert.equal(t.surge, 3);
  assert.equal(t.guide.used.maneuver, true);
  assert.equal(D.origin("onme", t).label, "Your subclass · Vanguard");

  let n = leveled("No Dying on My Watch");
  assert.equal(D.abilities(n).onme, undefined);
  n = D.apply(n, { type: "nodying" });
  assert.equal(n.focus, 1);
  assert.equal(n.trig, true);
  assert.throws(() => D.apply(n, { type: "parry" }), /triggered action/);
  assert.throws(() => D.apply(n, { type: "nodying" }));
});

test("level-up through My Hero: headers, Stamina and Learn update, and Undo restores level 1", async (t) => {
  const s = D.fresh();
  s.xp = 11;
  s.vict = 5;
  const p = await page(t, { [PRACTICE]: JSON.stringify(s) });
  assert.equal(p.q("#railLevel").textContent, "1");
  assert.equal(p.q("#levelUp").hidden, true);
  assert.match(p.q("#levelProgress").textContent, /level 2 at 16 XP \(5 to go\)/);
  p.click("#respite");
  p.click("#confirmRespite");
  assert.equal(p.state().xp, 16);
  assert.match(p.q("#notice").textContent, /level up in My Hero/);
  assert.equal(p.q("#levelReady").hidden, false);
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
  assert.deepEqual(after.characterChoices.perks, ["Spot the Tell"]);
  assert.equal(p.q("#railLevel").textContent, "2");
  assert.equal(p.q("#heroLevel").textContent, "2");
  assert.equal(p.q("#maxStamina").textContent, "42");
  assert.match(p.q("#tempStamina").textContent, /Winded at 21 · Recovery value 14/);
  assert.match(p.q("#levelFeatures").textContent, /Spot the Tell.*Melee Superiority.*Squad! On Me!/);
  assert.equal(p.q("#levelUp").hidden, true);
  assert.equal(p.q("#levelReady").hidden, true);
  p.click('[data-view="play"]');
  p.click("#start");
  p.click('[data-phase="watch"]');
  assert.equal(p.q("#superiorityCard").hidden, false);
  assert.equal(p.q("#oppSuperiority").hidden, false);
  assert.equal(p.q("#noDyingCard").hidden, true);
  p.click('[data-phase="turn"]');
  p.click("#beginTurn");
  assert.ok(p.q('[data-action="onme"]'), "Squad! On Me! card is shown");
  p.click('[data-view="learn"]');
  p.fill("#learnSearch", "Melee Superiority");
  assert.ok(p.q("#rule-melee-superiority"));
  p.click("#undo");
  p.click("#undo");
  assert.equal(p.state().level, 2, "undoing the encounter keeps the level-up");
  p.click("#undo");
  const undone = p.state();
  assert.equal(undone.level, 1);
  assert.equal(undone.stam, 33);
  assert.deepEqual(undone.characterChoices.perks, []);
  assert.ok(!undone.characterChoices.abilities.includes("Melee Superiority"));
  assert.equal(p.q("#railLevel").textContent, "1");
  assert.equal(p.q("#maxStamina").textContent, "33");
  p.fill("#learnSearch", "Melee Superiority");
  assert.equal(p.q("#rule-melee-superiority"), null);
});
