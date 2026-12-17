(function () {
  "use strict";
  const D = window.DrawSteel,
    $ = (s) => document.querySelector(s),
    $$ = (s) => [...document.querySelectorAll(s)];
  const LIVE = "ds-aravinthaya-sheet-v1",
    PRACTICE = "ds-guided-practice-v1";
  function explainDisabled(el, reason) {
    el.disabled = !!reason;
    let why = el.querySelector(".why");
    if (reason) {
      if (!why) {
        why = document.createElement("span");
        why.className = "why";
        el.appendChild(why);
      }
      why.textContent = " — " + reason;
      el.title = reason;
    } else {
      if (why) why.remove();
      el.removeAttribute("title");
    }
  }
  let mode = "practice",
    state = D.fresh(),
    history = [],
    lastRaw = null,
    saveProblem = "",
    view = "play",
    side = "",
    timer, learning;
  const editingRows = new Set(), newRows = new Set();
  function read(key) {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      saveProblem = "Saving is unavailable. Download a backup before closing.";
      return null;
    }
  }
  try {
    mode = read("ds-guided-mode") === "live" ? "live" : "practice";
  } catch (e) {}
  function key() {
    return mode === "live" ? LIVE : PRACTICE;
  }
  function load() {
    editingRows.clear(); newRows.clear();
    lastRaw = read(key());
    try {
      state = lastRaw ? D.validate(JSON.parse(lastRaw)) : D.fresh();
    } catch (e) {
      state = D.fresh();
      saveProblem =
        "Saved data could not be read. It has been preserved. Restore a valid backup to continue.";
    }
  }
  load();
  function notice(text) {
    const dialog = $("dialog[open]");
    if (dialog) {
      let msg = dialog.querySelector("[data-dialog-notice]");
      if (!msg) {
        msg = document.createElement("p");
        msg.dataset.dialogNotice = "";
        msg.className = "inline-error";
        msg.setAttribute("role", "alert");
        dialog.append(msg);
      }
      msg.textContent = text;
    }
    $("#notice").textContent = text;
    $("#notice").classList.add("visible");
    clearTimeout(timer);
    timer = setTimeout(() => $("#notice").classList.remove("visible"), 3000);
  }
  function escapeText(text) {
    const el = document.createElement("span");
    el.textContent = text;
    return el.innerHTML;
  }
  function saved() {
    try {
      const raw = JSON.stringify(state);
      localStorage.setItem(key(), raw);
      lastRaw = raw;
      saveProblem = "";
    } catch (e) {
      saveProblem = "Not saved. Download a backup before closing.";
    }
    $("#saveStatus").textContent = saveProblem;
  }
  function conflict() {
    const latest = read(key());
    if (latest !== lastRaw) {
      load();
      history = [];
      render();
      notice(
        "This hero changed in another tracker. Loaded the latest data; try your action again.",
      );
      return true;
    }
    if (saveProblem.includes("could not be read")) {
      notice(saveProblem);
      return true;
    }
    return false;
  }
  function commit(event) {
    if (conflict()) return false;
    try {
      // An array applies several events as one undoable change.
      const next = [].concat(event).reduce((s, e) => D.apply(s, e), state);
      history.push(JSON.stringify(state));
      if (history.length > 40) history.shift();
      state = next;
      saved();
      render();
      return true;
    } catch (e) {
      notice(e.message);
      return false;
    }
  }
  function showView(next) {
    if (next === "learn") {
      side = "rules";
      render();
      $("#learnSearch").focus({ preventScroll: true });
      return;
    }
    view = next;
    render();
    $("#content").focus({ preventScroll: true });
  }
  function openDialog(dialog) {
    if (dialog.open) dialog.close();
    dialog.showModal();
  }
  function utility(title, body) {
    $("#utilityDialog [data-dialog-notice]")?.remove();
    $("#utilityTitle").textContent = title;
    $("#utilityBody").innerHTML = body;
    openDialog($("#utilityDialog"));
  }
  function detail(text) {
    return "<p>" + escapeText(text) + "</p>";
  }
  const TERMS = {
    stamina:
      "Stamina is how much punishment you can take. At half your maximum or less, you are winded. At 0 or less, you are dying and bleeding, but can still act. Death occurs at negative your winded value.",
    focus: (s) =>
      "Focus is your tactician resource. Start combat with Focus equal to your Victories; gain " + D.turnFocus(s) + " at the start of your turn. Two separate events can each grant more once per round: the first damage to your Mark (" + D.markFocus(s) + "), and an ally within 10 using a heroic ability (1). Unspent Focus ends with the encounter.",
    surge: (s) =>
      "A surge can add " + D.surgeDamage(s) + " damage (your highest characteristic) to one target of rolled damage. Spend up to 3 per hit. You can also spend 2 surges to raise one potency by 1; subtract two surges directly when you choose that option. Surges disappear at encounter end.",
    mark: "Mark is a maneuver targeting a creature within 10 squares. You and allies within your line of effect gain an edge on power rolls against it while the target is also within your line of effect. On qualifying rolled damage, spend 1 Focus for one Mark benefit.",
    edge: "One edge adds 2 to a power roll. Two edges raise the outcome by one tier instead. Banes work in reverse. Count up to two of each, then cancel them. Natural 19–20 is always tier 3.",
    recovery:
      "A Recovery is a limited healing resource, not an amount of extra Stamina. Spend one to regain a third of maximum Stamina, rounded down. Catch Breath costs a maneuver in combat and cannot be used while dying; outside combat, you can spend Recoveries even while dying.",
    turn: "Your turn is your opportunity to take a main action, maneuver and move action. A round contains everyone’s turns. Beginning your turn grants Focus; beginning a new round refreshes round-limited benefits. Those are different moments.",
  };
  // In combat, before your turn is recorded, choosing an action records the
  // turn start first (Focus gain included) so the player skips a separate tap.
  // Modifiers the tracker applied on its own, listed under the roll result.
  function included(r, o, a) {
    const list = [];
    if (r.markEdge) list.push("Mark edge");
    if (o.adjacent && (a.reach === "ranged" || o.ranged)) list.push("adjacent-enemy bane");
    for (const c of ["Weakened", "Prone", "Restrained"])
      if (state.conds[c] && (c !== "Prone" || r.damage !== null)) list.push(c + " bane");
    if (o.hold) list.push("holding still");
    if (o.hurt) list.push("Pain for Pain bonus");
    if (o.surges) list.push(o.surges + " surge" + (o.surges > 1 ? "s" : ""));
    return list;
  }
  // Off your turn every card is unavailable for the same reason; the Begin
  // button already says so.
  const WAIT = "Begin your turn first.";
  const ANCESTRY = [
    "You can’t be surprised.",
    "Gain 1 surge when combat starts.",
    "Enemies can’t move through your space unless you allow it.",
    "Reduce falls by 2 squares. Count one size smaller when another creature tries to force move you.",
    "Edge on tests to read maps, schematics and other orderly documents. Treat unknown languages as a related one you know.",
  ];
  // Your skills under the book's five skill groups, in book order.
  function skillGroups() {
    const skills = state.characterChoices.skills,
      groups = Object.entries(D.SKILLS)
        .map(([group, list]) => [group, skills.filter((n) => list.includes(n))])
        .filter(([, list]) => list.length),
      other = skills.filter((n) => !Object.values(D.SKILLS).flat().includes(n));
    if (other.length) groups.push(["Other", other]);
    return groups;
  }
  function markBenefits() {
    const r = D.characteristics(state).Reason;
    return [
      "Deal " + 2 * r + " extra damage.",
      "The attacker may spend one of their own Recoveries.",
      "The attacker may shift up to " + r + " squares.",
      "Only on your own melee hit: taunt the target until the end of its next turn.",
    ];
  }
  // Everything you can do, as a static list: it doesn't depend on what has
  // been recorded, so it still helps if the Mark wasn't tracked.
  // Cheat sheet folding and the right column's width live in this browser
  // only, apart from the hero save.
  const FOLD_KEY = "ds-cheat-folded",
    WIDTH_KEY = "ds-side-width";
  function folded() {
    try {
      const v = JSON.parse(localStorage.getItem(FOLD_KEY));
      return Array.isArray(v) ? v : [];
    } catch (e) {
      return [];
    }
  }
  function cheatSheet() {
    const ch = state.characterChoices,
      shut = folded(),
      li = (name, text) => "<li><b>" + escapeText(name) + "</b> " + escapeText(text) + "</li>",
      sec = (id, title, note, items, short) => ({
        id,
        short: short || title,
        html:
          '<details class="cheat-section" id="cheat-' + id + '"' + (shut.includes(id) ? "" : " open") +
          "><summary><h3>" + escapeText(title) + "</h3></summary>" +
          (note ? '<p class="small muted">' + escapeText(note) + "</p>" : "") +
          "<ul>" + items.join("") + "</ul></details>",
      }),
      sign = (n) => (n > 0 ? "+" + n : n < 0 ? "−" + -n : "0"),
      abilities = D.abilities(state),
      v = D.vitals(state),
      k = D.KITS[state.kit2],
      highest = Math.max(...Object.values(D.characteristics(state))),
      heroic = Object.entries(abilities)
        .filter(([id, a]) => a.cost > 0 && id !== "creative")
        .sort((x, y) => x[1].cost - y[1].cost)
        .map(([, a]) => li(a.name + " · " + a.cost + " Focus", a.type + " · " + a.blurb)),
      triggers = Object.values(D.TRIGGERS)
        .filter((t) => D.hasAbility(state, t.feature))
        .map((t) =>
          li(
            t.feature + (t.cost ? " · " + t.cost + " Focus" : ""),
            t.when + ". " + (t.trig ? "Uses your triggered action." : t.free ? "Free triggered action." : "Mark benefit."),
          ),
        ),
      lasts = { save: "save ends", eot: "until the end of your turn", until: "until removed" },
      conditions = Object.entries(D.CONDITIONS)
        .sort(([a], [b]) => (state.conds[b] ? 1 : 0) - (state.conds[a] ? 1 : 0))
        .map(([name, text]) =>
          state.conds[name]
            ? '<li class="cheat-active"><b>' + escapeText(name) + " · you have this (" + lasts[state.conds[name]] + "):</b> " + escapeText(text) + "</li>"
            : li(name + ":", text),
        ),
      active = Object.keys(state.conds).length;
    // Spending Focus first (what's easiest to forget), then refilling it,
    // off-turn options, actions, then reference. A condition you have jumps
    // to the top.
    const parts = [
      sec("mark", "Mark benefits · 1 Focus", "When you or an ally deals rolled damage to your Mark with an ability. One per hit.", markBenefits().map((b) => "<li>" + escapeText(b) + "</li>"), "Mark"),
      heroic.length ? sec("heroic", "Heroic abilities", "", heroic, "Heroic") : null,
      sec("focus", "Gain Focus", "", [
        li("Start of your turn:", "+" + D.turnFocus(state)),
        li("Your Mark takes damage:", "first time each round, from you or an ally: +" + D.markFocus(state)),
        li("An ally uses a heroic ability:", "within 10 squares, first time each round: +1"),
      ], "Focus"),
      sec("triggered", "Triggered and free", "", [
        li("Parry:", "an enemy damages you or an ally within 2 squares of you. Shift 1 square; whoever was hit takes only half the damage if that was you or you end the shift next to them. 1 Focus: reach " + (1 + D.characteristics(state).Reason) + ", shift up to " + D.characteristics(state).Reason + ". Uses your triggered action."),
        li("Opportunity attack:", "an adjacent enemy moves away without shifting. Melee free strike, " + D.damage(state, "freestrike").join(" / ") + " damage. Free."),
        ...triggers,
      ], "Triggered"),
      sec("actions", "Actions", "You can swap your main action for a second maneuver or move.", [
        li("Mark · maneuver:", "one creature within 10 squares. You and allies in your line of effect get an edge against it."),
        li("Free strike · main:", "melee " + D.damage(state, "freestrike").join("/") + " or ranged " + D.damage(state, "freestrike", true).join("/") + "."),
        li("Charge · main:", "move up to your speed in a straight line, then make a melee free strike. No shifting or difficult terrain."),
        li("Defend · main:", "ability rolls against you take a double bane until your next turn; double edge on tests to resist effects. No benefit while you have a creature taunted."),
        li("Heal · main:", "an adjacent creature can spend a Recovery or make a saving throw."),
        li("Aid Attack · maneuver:", "pick an adjacent enemy. An ally’s next ability roll against it before your next turn gains an edge."),
        li("Catch Breath · maneuver:", "spend a Recovery to regain " + v.heal + " Stamina. Not while dying."),
        li("Grab · maneuver:", "melee 1, Might roll. Nothing · grab them but they get a free strike on you · grabbed. Targets your size or smaller (up to your Might in size)."),
        li("Knockback · maneuver:", "melee 1, Might roll. Push 1 / 2 / 3. Same size limit as Grab."),
        li("Escape Grab · maneuver:", "Might or Agility roll. Nothing · escape but they get a free strike on you · escape. Bane if you’re smaller than the grabber."),
        li("Stand Up · maneuver:", "stop being prone, or help a willing adjacent creature up."),
        li("Hide · maneuver:", "needs cover or concealment and nobody observing you."),
        li("Also maneuvers:", "search for hidden creatures, use a potion or other consumable, most tests in combat."),
      ], "Actions"),
      sec("conditions", "Conditions", "", conditions),
      sec("rolls", "Rolls and surges", "", [
        li("Power roll:", "2d10 + characteristic. 11 or lower tier 1 · 12–16 tier 2 · 17+ tier 3."),
        li("Edges and banes:", "edge +2, bane −2. A double edge raises the tier by one; a double bane lowers it. An edge and a bane cancel."),
        li("Natural 19 or 20:", "always tier 3. On a main-action ability roll it’s a critical hit: take another main action straight after."),
        li("Surges:", "when you deal rolled damage, spend up to 3 for +" + highest + " damage each to one target. Or spend 2 to raise one target’s potency by 1."),
        li("Tests:", "a relevant skill adds +2. Skills don’t add to attacks."),
      ], "Rolls"),
      sec("party", "Your party", "Strike Now! lets an ally use one of these. They can always pick a free strike instead.",
        D.PARTY.flatMap((h) => h.abilities.map((a) => li(h.name + " · " + a.name + ":", a.reach + ". " + a.effect))), "Party"),
      sec("numbers", "Your numbers", "", [
        li("Stamina:", v.max + " · winded at " + v.wind + " · dying at 0 or lower · dead at −" + v.wind + "."),
        li("Dying:", "you can’t Catch Breath and you’re bleeding until you’re no longer dying. You can still act; allies can help you spend Recoveries."),
        li("Recoveries:", state.rec + " left · each restores " + v.heal + " Stamina."),
        li("Movement:", "speed 6 · disengage 2 · stability " + k.stability + "."),
        li("Kit:", k.name + " + Sniper."),
        li("Characteristics:", Object.entries(D.characteristics(state)).map(([n, c]) => n + " " + sign(c)).join(" · ") + "."),
        ...state.gear.map((g) => li(g.n + ":", g.d)),
      ], "Numbers"),
      sec("ancestry", "Memonek", "", ANCESTRY.map((t) => "<li>" + escapeText(t) + "</li>")),
      sec(
        "skills",
        "Skills",
        "",
        skillGroups()
          .map(([g, list]) => li(g + ":", list.join(", ")))
          .concat(ch.languages.length ? [li("Languages:", ch.languages.join(", "))] : []),
      ),
      ch.perks.length || ch.titles.length
        ? sec(
            "perks",
            "Perks and titles",
            "",
            ch.perks
              .map((p) => li(p + ":", D.perkNote(p)))
              .concat(ch.titles.map((t) => li(t + ":", D.titleNote(t)))),
            "Perks",
          )
        : null,
    ].filter(Boolean);
    if (active) parts.unshift(...parts.splice(parts.findIndex((x) => x.id === "conditions"), 1));
    return (
      '<nav class="cheat-jump" aria-label="Jump to section">' +
      parts.map((x) => '<button type="button" data-jump="' + x.id + '">' + escapeText(x.short) + "</button>").join("") +
      "</nav>" + parts.map((x) => x.html).join("")
    );
  }
  function canAutoStart() {
    return state.inCombat && !state.turnTaken && state.guide.phase !== "turn";
  }
  function damageText(id, a) {
    const melee = D.damage(state, id);
    if (!melee) return "";
    if (a.reach !== "either") return melee.join(" / ");
    return "melee " + melee.join("/") + " · bow " + D.damage(state, id, true).join("/");
  }
  function cardStats(id, a) {
    const dmg = damageText(id, a);
    const reach =
      a.reach === "melee" ? "Melee" : a.reach === "ranged" ? "Ranged" : "";
    return [a.type[0].toUpperCase() + a.type.slice(1), reach, a.range, dmg && (a.reach === "either" ? dmg : dmg + " damage")]
      .filter(Boolean)
      .join(" · ");
  }
  function render() {
    const k = D.KITS[state.kit2],
      v = D.vitals(state),
      c = D.characteristics(state),
      g = state.guide;
    $("#modeLabel").textContent =
      mode === "practice" ? "Practice" : "Live hero";
    $("#switchMode").textContent =
      mode === "practice" ? "Use my saved hero" : "Return to practice";
    $("#modeNote").hidden = mode !== "practice";
    $("#menuMode").textContent =
      mode === "practice"
        ? ""
        : "You’re using your saved hero.";
    $("#menuMode").hidden = mode === "practice";
    $("#restoreTarget").textContent = mode === "practice" ? "practice" : "your saved hero";
    $("#startFocus").textContent = state.vict;
    if (document.activeElement !== $("#xpInput")) $("#xpInput").value = state.xp;
    $("#qbStamina").textContent = state.stam + "/" + v.max;
    $("#qbStamina").classList.toggle("low", state.stam <= v.wind);
    $("#qbFocus").textContent = state.focus;
    $("#qbSurges").textContent = state.surge;
    $("#qbRound").textContent = state.inCombat ? state.round : "–";
    $("#saveStatus").textContent = saveProblem;
    $("#undo").disabled = !history.length;
    $("#stamina").value = state.stam;
    $("#maxStamina").textContent = v.max;
    $("#healthFill").style.width =
      (Math.max(0, state.stam) / v.max) * 100 + "%";
    $("#healthFill").style.background =
      state.stam <= v.wind ? "var(--red)" : "var(--green)";
    $("#healthState").textContent =
      state.stam <= -v.wind
        ? "Dead"
        : state.stam <= 0
          ? "Dying"
          : state.stam <= v.wind
            ? "Winded"
            : "Steady";
    $("#tempStamina").textContent = state.temp
      ? "+" + state.temp + " temporary Stamina"
      : "Winded at " + v.wind;
    $("#focus").value = state.focus;
    $("#surges").value = state.surge;
    $('#railRecoveries').value = state.rec;
    $('#railRecoveryValue').textContent = '+'+v.heal+' Stamina each';
    $('#grantedRecovery').hidden = state.rec < 1 || state.stam >= v.max || state.stam <= -v.wind;
    explainDisabled(
      $('#grantedRecovery'),
      state.rec < 1
        ? "no Recoveries left"
        : state.stam >= v.max
          ? "Stamina is already full"
          : state.stam <= -v.wind
            ? "your hero is dead"
            : "",
    );
    $("#markName").textContent = state.mark || "No one yet";
    $("#conditionsList").replaceChildren();
    let conditions = Object.keys(state.conds);
    if (state.stam <= 0 && !conditions.includes("Bleeding"))
      conditions.push("Bleeding");
    if (!conditions.length)
      $("#conditionsList").innerHTML =
        '<p class="small muted">None</p>';
    for (const name of conditions) {
      const el = document.createElement("div");
      el.className = "condition-chip";
      el.innerHTML =
        "<b>" +
        escapeText(name) +
        (state.conds[name] === "save"
          ? " · save ends"
          : state.conds[name] === "eot"
            ? " · EoT"
            : state.conds[name] === "until"
              ? " · until removed"
              : " · dying") +
        "</b><p>" +
        escapeText(D.CONDITIONS[name]) +
        "</p>";
      $("#conditionsList").append(el);
    }
    for (const name of ["play", "hero"])
      $("#" + name + "View").hidden = view !== name;
    // Right column: rules when open, otherwise reactions in combat and
    // notes between fights. The Sheet has no right column unless rules are open.
    $("#learnView").hidden = side !== "rules";
    $("#cheatView").hidden = side !== "cheat";
    if (side === "cheat") $("#cheatBody").innerHTML = cheatSheet();
    $("#reactionsPanel").hidden = !!side || view !== "play" || !state.inCombat;
    $("#downtimePanel").hidden = !!side || view !== "play" || state.inCombat;
    $("#journalPanel").hidden = !!side || view !== "play";
    $("#sidePanel").hidden = !side && view !== "play";
    $("#cheatToggle").setAttribute("aria-pressed", String(side === "cheat"));
    $(".layout").classList.toggle("no-side", $("#sidePanel").hidden);
    $("#rulesToggle").setAttribute("aria-pressed", String(side === "rules"));
    $$(".primary [data-view]:not(#rulesToggle)").forEach((b) =>
      b.setAttribute(
        "aria-current",
        b.dataset.view === view ? "page" : "false",
      ),
    );
    $("#restPanel").hidden = state.inCombat;
    $("#campaignPanel").hidden = state.inCombat;
    $("#turnPanel").hidden = !state.inCombat;
    $("#turnFooter").hidden = !state.inCombat;
    $("#creative").hidden = !state.inCombat;
    $("#abilitiesTitle").textContent = state.inCombat ? "What do you want to do?" : "Your abilities";
    $("#combatControls").hidden = !state.inCombat;
    $("#roundLabel").textContent = state.inCombat ? "ROUND " + state.round : "";
    $("#playTitle").textContent = !state.inCombat
      ? state.guide.log.length
        ? "Between encounters"
        : "Before combat"
      : g.phase === "turn"
        ? "Your turn"
        : state.turnTaken
          ? "Waiting for the next round"
          : "Waiting for your turn";
    if (document.activeElement !== $("#campaignVictories")) $("#campaignVictories").value = state.vict;
    explainDisabled($("#start"), state.inCombat ? "already in an encounter" : "");
    $("#recover").textContent = "Spend a Recovery · +" + v.heal;
    // Nothing to heal: hide rather than show a greyed-out button.
    $("#recover").hidden = !state.inCombat && state.stam >= v.max;
    explainDisabled(
      $("#recover"),
      state.inCombat
        ? "end the encounter first"
        : state.rec < 1
          ? "no Recoveries left — complete a respite"
          : state.stam >= v.max
            ? "Stamina is already full"
            : state.stam <= -v.wind
              ? "your hero is dead"
              : "",
    );
    explainDisabled(
      $("#respite"),
      state.inCombat
        ? "end the encounter first"
        : state.stam <= -v.wind
          ? "your hero is dead"
          : "",
    );
    $("#turnStartCard").hidden = state.inCombat && g.phase === "turn";
    const turnReason = !state.inCombat
      ? "begin an encounter first"
      : state.turnTaken
        ? "you already took your turn this round"
        : "";
    explainDisabled($("#beginTurn"), turnReason);
    $("#nextRound").disabled = !state.inCombat;
    $("#endCombat").disabled = !state.inCombat;
    $("#endTurn").disabled = !state.inCombat || g.phase !== "turn";
    const abilities = D.abilities(state),
      ids = Object.keys(abilities).filter((id) => id !== "creative");
    const autoStart = canAutoStart(),
      ahead = autoStart ? D.apply(state, { type: "turn" }) : state;
    $("#actionCards").replaceChildren();
    // Group by action type, so "what can I do with my maneuver?" is one glance.
    // In combat each group says whether that action is still available.
    const groups = { main: "Main actions", maneuver: "Maneuvers", move: "Moves" },
      grids = {};
    for (const [type, label] of Object.entries(groups)) {
      if (!ids.some((id) => abilities[id].type === type)) continue;
      const title = document.createElement("p"),
        used = state.inCombat && g.phase === "turn" && g.used[type];
      title.className = "action-group" + (used ? " used" : "");
      title.innerHTML = escapeText(label) + (state.inCombat && g.phase === "turn" ? '<span class="group-state">' + (used ? "used" : "available") + "</span>" : "");
      grids[type] = document.createElement("div");
      grids[type].className = "action-grid";
      $("#actionCards").append(title, grids[type]);
    }
    for (const id of ids) {
      const a = abilities[id],
        why = state.inCombat ? D.whyUnavailable(ahead, id) : "",
        origin = D.origin(id, state),
        article = document.createElement("article");
      article.className =
        "action-card" + (why ? " unavailable" : "");
      article.innerHTML =
        '<div class="card-top"><h3>' +
        escapeText(a.name) +
        '</h3><span class="cost' + (a.cost ? " paid" : "") + '">' +
        (a.cost ? a.cost + " Focus" : "Free") +
        '</span></div><p class="card-stats">' +
        escapeText(cardStats(id, a)) +
        '</p><p class="card-blurb">' +
        escapeText(a.blurb) +
        "</p>" +
        (id === "strike"
          ? '<p class="party-hint">Party options: ' +
            D.PARTY.map((h) => escapeText(h.name)).join(", ") +
            "</p>"
          : "") +
        '<p class="card-origin"><span class="origin ' + origin.scope + '">' + escapeText(origin.label) + "</span></p>" +
        (why && why !== WAIT
          ? '<p class="reason">' + escapeText(why) + "</p>"
          : autoStart
            ? '<p class="starts-turn">Starts your turn · +' + D.turnFocus(state) + " Focus</p>"
            : "") +
        '<button class="text-button card-open" data-action="' +
        id +
        '">' +
        (!state.inCombat ? "Details" : why ? "Read ability" : "Choose this") +
        " →</button>";
      (grids[a.type] || $("#actionCards")).append(article);
    }
    $("#markHit").disabled = !state.inCombat || !state.mark || state.mUsed;
    $("#markPerk").disabled =
      !state.inCombat || !state.mark || state.focus < 1 || !!state.conds.Dazed;
    $("#allyHeroic").disabled = !state.inCombat || state.aUsed;
    $("#parry").disabled =
      !state.inCombat ||
      state.trig ||
      !!state.conds.Dazed ||
      state.stam <= -v.wind;
    $("#markHitStatus").textContent = state.mUsed
      ? "Already gained this round."
      : !state.mark
        ? "Mark a creature first."
        : "";
    $("#allyStatus").textContent = state.aUsed
      ? "Already gained this round."
      : "";
    $("#parryStatus").textContent = state.trig
      ? "Triggered action already used this round."
      : state.conds.Dazed
        ? "Dazed: triggered actions are unavailable."
        : state.conds.Slowed
          ? "Slowed: you can’t shift, but it still halves damage to you or an adjacent ally."
          : "";
    $("#freeStrikeNumbers").textContent =
      "Opportunity attack: melee free strike, " + D.damage(state, "freestrike").join(" / ") + " damage. Free; not while Dazed or with a bane against it.";
    $("#oppSuperiority").hidden = !D.hasAbility(state, "Melee Superiority");
    $("#featureEvents").innerHTML = Object.entries(D.TRIGGERS)
      .filter(([, t]) => D.hasAbility(state, t.feature))
      .map(([id, t]) => {
        const why = D.triggerUnavailable(state, id);
        return '<article><span class="event-icon">✦</span><div><h3>' + escapeText(t.when) + "</h3><p><b>" + escapeText(t.feature) + (/[!?]$/.test(t.feature) ? "" : ".") + "</b> " +
          (t.cost ? t.cost + " Focus · " : "") + (t.trig ? "uses your triggered action" : t.free ? "free triggered action" : "Mark benefit") +
          '</p><button class="secondary" data-trigger="' + id + '"' + (why ? " disabled" : "") + ">Use " + escapeText(t.feature) + "</button><small>" + escapeText(why) + "</small></div></article>";
      })
      .join("");
    // Dim reactions that can't be used right now.
    $$("#reactionsPanel .event-list article").forEach((el) => {
      const buttons = [...el.querySelectorAll("button")];
      el.classList.toggle("is-unavailable", buttons.length > 0 && buttons.every((b) => b.disabled));
    });
    $$(".turn-focus").forEach((el) => (el.textContent = D.turnFocus(state)));
    $$(".mark-focus").forEach((el) => (el.textContent = D.markFocus(state)));
    $("#ancestryTraits").innerHTML = ANCESTRY.map((t) => "<li>" + escapeText(t) + "</li>").join("");
    $("#characteristics").innerHTML = $("#railStats").innerHTML = Object.entries(c)
      .map(([name, n]) => "<span>" + name + " <b>" + (n > 0 ? "+" + n : n < 0 ? "−" + -n : "0") + "</b></span>")
      .join("");
    $("#lastingBox").hidden = !state.lasting.length;
    $("#lastingList").innerHTML = state.lasting.map((n) => "<li>" + escapeText(n) + "</li>").join("");
    $("#commandBox").hidden = !D.hasAbility(state, "Command");
    $("#railCommand").value = state.command;
    $("#shakeOff").hidden = !D.hasAbility(state, "Shake It Off");
    explainDisabled($("#shakeOff"), state.conds.Dazed ? "Dazed: no free maneuvers" : state.inCombat && g.phase !== "turn" ? "only on your own turn" : "");
    renderLevel(v);
    $("#journal").replaceChildren();
    for (const entry of g.log) {
      const li = document.createElement("li");
      const m = entry.match(/^(?:(\d{4})-(\d{2})-(\d{2}) )?(\d{1,2}:\d{2}) · ([\s\S]*)$/);
      if (m) {
        const now = new Date(),
          sameDay =
            !m[1] ||
            (+m[1] === now.getFullYear() &&
              +m[2] === now.getMonth() + 1 &&
              +m[3] === now.getDate());
        const t = document.createElement("span");
        t.className = "log-time";
        t.textContent = sameDay
          ? m[4]
          : new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString(undefined, {
              day: "numeric",
              month: "short",
            }) + " " + m[4];
        li.append(t, m[5]);
      } else li.textContent = entry;
      $("#journal").append(li);
    }
    if (!g.log.length)
      $("#journal").innerHTML =
        "<li>Your recorded actions will appear here.</li>";
    $("#kitName").textContent = k.name + " + Sniper";
    $("#kitSummary").textContent =
      "Stamina " +
      v.max +
      " · Stability " +
      k.stability +
      " · Speed 6 · Disengage 2";
    $("#kitSelect").value = state.kit2;
    $("#kitSelect").disabled = state.inCombat;
    $('label[for="kitSelect"]').textContent = state.inCombat
      ? "Kit · locked during combat"
      : "Kit";
    if (document.activeElement !== $("#notes")) $("#notes").value = g.notes;
    $("#adjustments").innerHTML = ["focus", "surge", "rec", "tok"]
      .map(
        (key) =>
          '<div class="adjust-row"><span>' +
          {
            focus: "Focus",
            surge: "Surges",
            rec: "Recoveries",
            vict: "Victories",
            tok: "Hero tokens",
          }[key] +
          ": " +
          state[key] +
          '</span><button data-adjust="' +
          key +
          '" data-delta="-1" aria-label="Decrease ' +
          key +
          '">−</button><button data-adjust="' +
          key +
          '" data-delta="1" aria-label="Increase ' +
          key +
          '">+</button></div>',
      )
      .join("");
    renderCampaign();
    learning?.refresh();
  }
  function renderLevel(v) {
    const p = D.progress(state),
      canLevel = p.ready && p.supported,
      floor = D.XP_LEVELS[p.level - 1];
    $("#railLevel").textContent = p.level;
    $("#heroLevel").textContent = p.level;
    $("#railLevelReady").textContent = canLevel ? " · level up ready" : "";
    $("#levelTitle").textContent = "Level " + p.level;
    $("#levelProgress").textContent = !p.next
      ? "Level " + p.level + " · highest level"
      : p.ready
        ? "Ready for level " + p.next
        : "Level " + p.next + " at " + p.needed + " XP · " + p.toGo + " to go";
    $("#xpFill").style.width =
      (p.next ? Math.min(1, Math.max(0, (state.xp - floor) / (p.needed - floor))) : 1) * 100 + "%";
    $("#levelUp").hidden = !canLevel;
    $("#levelUp").firstChild.textContent = "Level up to " + p.next + " →";
    explainDisabled($("#levelUp"), state.inCombat ? "end the encounter first" : "");
    $("#levelNote").textContent =
      "Maximum Stamina " + v.max + " · winded " + v.wind + " · Recovery value " + v.heal + " · echelon " + D.echelon(p.level) + ".";
    const advances = state.characterChoices.advances,
      items = [];
    for (let level = 2; level <= p.level; level++) {
      const def = D.LEVELS[level],
        made = advances.find((r) => r.level === level) || {},
        parts = [...def.grants];
      if (def.abilities) parts.push(made.ability || def.choice + " (not recorded)");
      if (def.perk) parts.push("perk: " + (made.perk || "not recorded"));
      if (def.skill) parts.push("skill: " + (made.skill || "not recorded"));
      items.push("<li><b>Level " + level + "</b> · " + escapeText(parts.join(", ")) + "</li>");
    }
    for (const perk of state.characterChoices.perks)
      items.push(
        '<li class="perk-note"><b>' + escapeText(perk) + "</b> · " + escapeText(D.perkGroup(perk).toLowerCase()) + " perk · " + escapeText(D.perkNote(perk)) + "</li>",
      );
    $("#levelFeatures").innerHTML = items.join("");
  }
  // Group the saved ability names so chosen heroic abilities aren't mixed
  // with features every Tactician (or Vanguard) has.
  function renderChoices() {
    const ch = state.characterChoices,
      cards = Object.values(D.abilities(state)),
      cost = (name) => {
        const card = cards.find((a) => a.name === name),
          trig = Object.values(D.TRIGGERS).find((t) => t.feature === name);
        return (card && card.cost) || (trig && trig.cost) || 0;
      },
      levelOf = (name) => (ch.advances.find((r) => r.ability === name) || {}).level,
      chosen = [],
      features = [];
    for (const name of ch.abilities) {
      const c = cost(name),
        l = levelOf(name);
      if (c && (l || !D.FEATURES[name]))
        chosen.push(name + " (" + c + " Focus" + (l ? ", level " + l : "") + ")");
      else features.push(name);
    }
    const skillRows = () => {
      const groups = skillGroups();
      return (
        '<li><b>Skills:</b>' +
        (groups.length
          ? '<dl class="skill-groups">' +
            groups.map(([g, list]) => "<div><dt>" + g + "</dt><dd>" + escapeText(list.join(", ")) + "</dd></div>").join("") +
            "</dl>"
          : " none yet") +
        "</li>"
      );
    };
    const a = D.abilities(state),
      row = (label, items) =>
        "<li><b>" + label + ":</b> " + escapeText(items.length ? items.join(", ") : "none yet") + "</li>";
    $("#savedChoices").innerHTML =
      row("Heroic abilities you chose", chosen) +
      row("Kit signature abilities", [a.melee.name + " (" + D.KITS[state.kit2].name + ")", a.patient.name + " (Sniper)"]) +
      row("Class and doctrine features", features) +
      row("Perks", ch.perks) +
      row("Titles", ch.titles) +
      row("Culture", [
        ch.culture.environment + " environment (Flirt)",
        ch.culture.organization + " organization (Navigate)",
        ch.culture.upbringing + " upbringing (Strategy)",
      ]) +
      skillRows() +
      row("Languages", ch.languages);
  }
  function triggerDialog(id) {
    const t = D.TRIGGERS[id],
      f = D.FEATURES[t.feature];
    utility(
      t.feature + " · " + (f.from === "Vanguard" ? "Your subclass" : "Your class"),
      detail(D.featureText(state, t.feature)) +
        (id === "superiority"
          ? detail("Your melee free strike: 2d10 + " + D.characteristics(state).Might + " Might; damage " + D.damage(state, "freestrike").join(" / ") + ". If this is the first damage to your Mark this round, also record the Focus gain.")
          : "") +
        (t.target
          ? '<label for="triggerTarget">Which enemy do you mark?</label><input id="triggerTarget" maxlength="120" autocomplete="off" placeholder="A name you’ll recognize">'
          : "") +
        '<button id="confirmTrigger" class="primary-button">Confirm' +
        (t.trig ? " · use triggered action" : "") +
        (t.cost ? " · spend " + t.cost + " Focus" : "") +
        "</button>",
    );
    $("#confirmTrigger").onclick = () => {
      if (commit({ type: id, target: $("#triggerTarget")?.value }))
        $("#utilityDialog").close();
    };
  }
  function levelUpDialog() {
    const level = D.progress(state).next,
      def = D.LEVELS[level],
      now = D.vitals(state),
      after = D.vitals({ ...state, level }),
      group = (names) => names.map((n) => '<option value="' + escapeText(n).replaceAll('"', "&quot;") + '">' + escapeText(n) + "</option>").join(""),
      perkGroups = def.perk || [],
      feature = (name) => "<h4>" + escapeText(name) + "</h4>" + detail(D.featureText({ ...state, level }, name));
    utility(
      "Level up to " + level,
      detail(
        "You have " + state.xp + " XP; level " + level + " needs " + D.XP_LEVELS[level - 1] + ". You gain the level during the respite in which you reach it.",
      ) +
        "<h3>Stamina</h3>" +
        detail(
          "Maximum " + now.max + " → " + after.max + ". Winded " + now.wind + " → " + after.wind + ". Recovery value " + now.heal + " → " + after.heal + ". Your current Stamina also rises by " + (after.max - now.max) + ".",
        ) +
        (def.note ? detail(def.note) : "") +
        "<h3>New features</h3>" +
        def.grants.map(feature).join("") +
        (def.perk
          ? '<label for="levelPerk">Perk: ' + escapeText(perkGroups.join(", ").toLowerCase()) + '</label><select id="levelPerk"><option value="">Choose a perk…</option>' +
            perkGroups
              .map((g) => '<optgroup label="' + g + '">' + group(D.PERKS[g].filter((n) => !state.characterChoices.perks.includes(n))) + "</optgroup>")
              .join("") +
            '</select><p class="small muted">Read the perk in Heroes, Chapter 7: Perks, before choosing.</p>'
          : "") +
        (def.skill
          ? '<label for="levelSkill">Skill: any skill you don’t have</label><select id="levelSkill"><option value="">Choose a skill…</option>' +
            Object.entries(D.SKILLS)
              .map(([g, names]) => '<optgroup label="' + g + '">' + group(names.filter((n) => !state.characterChoices.skills.includes(n))) + "</optgroup>")
              .join("") +
            "</select>"
          : "") +
        (def.abilities
          ? '<fieldset class="level-choice"><legend>' + escapeText(def.choice) + "</legend>" +
            def.abilities
              .map(
                (name) =>
                  '<label class="checkbox"><input type="radio" name="levelAbility" value="' + escapeText(name) + '"><span><b>' + escapeText(name) + "</b><br>" +
                  escapeText(D.featureText({ ...state, level }, name)) + "</span></label>",
              )
              .join("") +
            "</fieldset>"
          : "") +
        '<button id="confirmLevelUp" class="primary-button">Become level ' + level + '</button><p class="small muted">Undo reverses the whole level-up.</p>',
    );
    $("#confirmLevelUp").onclick = () => {
      if (
        commit({
          type: "levelUp",
          perk: $("#levelPerk")?.value,
          skill: $("#levelSkill")?.value,
          ability: $('input[name="levelAbility"]:checked')?.value,
        })
      ) {
        $("#utilityDialog").close();
        notice("Level " + state.level + " recorded.");
      }
    };
  }
  function renderCampaign() {
    renderChoices();
    const names={wealth:'Wealth',renown:'Renown',projectPoints:'Unspent project points'};
    $('#campaignFields').innerHTML=Object.entries(names).map(([key,label])=>'<label>'+label+'<input type="number" min="0" step="1" data-set="'+key+'" value="'+state[key]+'"></label>').join('');
    const schemas = {
      projects: {n: 'Project name', p: 'Progress (manual correction)', g: 'Goal', status: 'Status', d: 'Project notes'},
      items: {n: 'Consumable name', c: 'Quantity', d: 'Description / effect'},
      gear: {n: 'Equipment name', d: 'Notes'}
    };
    const titles = {projects: 'Projects', items: 'Consumables', gear: 'Equipment'};
    const singular = {projects: 'project', items: 'consumable', gear: 'equipment'};
    $('#campaignLists').innerHTML = Object.entries(schemas).map(([key, fields]) =>
      '<section><h3>' + titles[key] + '</h3>' + state[key].map((row, index) =>
        '<div class="campaign-row" data-list-row="' + key + '" data-index="' + index + '">' +
        (editingRows.has(key + ':' + index) ? Object.entries(fields).map(([field, label]) => {
          const value = escapeText(String(row[field]));
          const control = field === 'status' ? '<select data-field="status">'+['planned','active','completed'].map(v=>'<option '+(row.status===v?'selected':'')+'>'+v+'</option>').join('')+'</select>' : field === 'd'
            ? '<textarea data-field="d" rows="3">' + value + '</textarea>'
            : '<input data-field="' + field + '" type="' + (typeof row[field] === 'number' ? 'number' : 'text') + '" value="' + value.replaceAll('"', '&quot;') + '">';
          return '<label class="campaign-field field-' + field + '">' + label + control + '</label>';
        }).join('') +
        (key==='projects'?'<label class="campaign-field field-d">Prerequisites (one per line)<textarea data-field="prerequisitesText" rows="4" placeholder="Project source or recipe&#10;Required materials&#10;Required skill, tool or location">'+escapeText((row.prerequisites||[]).map(r=>r.text).join('\n'))+'</textarea></label>':'') +
        '<div class="campaign-actions"><button data-list="' + key + '" data-operation="save">Save changes</button><button data-list="' + key + '" data-operation="cancel">Cancel</button></div>' :
        '<div class="campaign-summary"><h4>' + escapeText(row.n || 'Unnamed ' + singular[key]) + '</h4>' +
        (key === 'gear' ? '<p>' + escapeText(row.d || 'No notes.') + '</p>' : '<p>' + (key === 'projects' ? 'Progress: ' + row.p + ' / ' + row.g + ' · '+escapeText(row.status) : 'Quantity: ' + row.c) + '</p><p>'+escapeText(row.d || '')+'</p>') +
        (key==='projects'?'<div class="project-prerequisites"><h5>Prerequisites</h5>'+((row.prerequisites||[]).length?(row.prerequisites||[]).map((r,i)=>'<label class="checkbox"><input type="checkbox" data-prerequisite="'+i+'" data-project="'+index+'" '+(r.met?'checked':'')+'>'+escapeText(r.text)+'</label>').join(''):'<p class="small muted">None recorded. Use Edit to add requirements.</p>')+'</div>':'')+
        '</div><div class="campaign-actions">'+(key==='projects'?'<button data-allocate="'+index+'">Spend project points</button>':'')+'<button data-list="' + key + '" data-operation="edit">Edit</button><button data-list="' + key + '" data-operation="remove">Remove</button></div>') + '</div>'
      ).join('') + '<button data-list="' + key + '" data-operation="add">Add ' + singular[key] + '</button></section>'
    ).join('');
  }

  function actionOptions() {
    return {
      target: $("#target")?.value || "",
      confirm: true,
      d1: Number($("#die1")?.value),
      d2: Number($("#die2")?.value),
      edges: Number($("#edges")?.value || 0),
      banes: Number($("#banes")?.value || 0),
      rush: Number($('#rushSquares')?.value || 0),
      surges: Number($("#spendSurges")?.value || 0),
      markEffect: $("#markEffect")?.checked || false,
      adjacent: $("#adjacent")?.checked || false,
      hold: $("#hold")?.checked || false,
      hurt: $("#hurt")?.checked || false,
      ranged: $("#attackRange")?.value === "ranged",
    };
  }
  function openAction(id) {
    $("#actionDialog [data-dialog-notice]")?.remove();
    $("#actionBody").oninput = null;
    if (
      id !== "creative" &&
      canAutoStart() &&
      !D.whyUnavailable(D.apply(state, { type: "turn" }), id)
    ) {
      if (!commit({ type: "turn" })) return;
      notice("Your turn started: +" + D.turnFocus(state) + " Focus.");
    }
    const a = D.abilities(state)[id],
      why = D.whyUnavailable(state, id),
      plays = !why && id !== "creative" && (a.reach || a.roll),
      dmg = damageText(id, a);
    $("#actionTitle").textContent = a.name;
    let html =
      '<p class="origin">' + escapeText(D.origin(id, state).label) + "</p>" +
      '<p class="meta">' +
      a.type +
      " action · " +
      a.cost +
      " Focus · " +
      a.range +
      "</p>" +
      (dmg ? '<p class="dialog-damage">Damage <b>' + escapeText(dmg) + "</b></p>" : "") +
      detail(a.blurb) +
      '<details class="rule-detail how-it-works"' + (plays ? "" : " open") + "><summary>How it works" +
      (D.breakdown(state, id) ? " and damage breakdown" : "") +
      "</summary>" +
      detail(a.detail) +
      window.GuidedLearning.mathBlock(state, id) +
      "</details>";
    if (id === "strike") html += window.GuidedLearning.partyBlock();
    if (id === "creative") {
      $("#actionBody").innerHTML = html;
      openDialog($("#actionDialog"));
      return;
    }
    if (why) {
      if (state.inCombat) html += '<p class="inline-error">' + escapeText(why) + "</p>";
      $("#actionBody").innerHTML = html;
      openDialog($("#actionDialog"));
      return;
    }
    if (a.target)
      html +=
        '<label for="target">' +
        (id === "strike" ? "Which ally?" : a.targetLabel || "Which creature?") +
        '</label><input id="target" maxlength="120" autocomplete="off"' +
        (id === "strike" ? ' list="partyNames"' : "") +
        ' value="' +
        escapeText(id === "strike" || a.targetLabel ? "" : state.mark).replaceAll(
          '"',
          "&quot;",
        ) +
        '" placeholder="A name you’ll recognize">' +
        (id === "strike"
          ? '<datalist id="partyNames">' +
            D.PARTY.map((h) => '<option value="' + escapeText(h.name) + '">').join("") +
            "</datalist>"
          : "");
    const stat = a.roll || "Might",
      statValue = D.characteristics(state)[stat],
      diceInputs =
        '<fieldset class="dice-row"><legend>2d10 + ' + stat + " (" + (statValue < 0 ? "−" + -statValue : "+" + statValue) + ")</legend>" +
        '<button id="rollDice" class="primary-button" type="button">Roll for me</button><span class="dice-or">or enter</span><input id="die1" type="number" min="1" max="10" inputmode="numeric" aria-label="First d10"><input id="die2" type="number" min="1" max="10" inputmode="numeric" aria-label="Second d10"></fieldset>',
      choice = (sel, label, max) =>
        '<div><label for="' + sel + '">' + label + '</label><select id="' + sel + '">' +
        Array.from({ length: max + 1 }, (_, n) => "<option>" + n + "</option>").join("") +
        "</select></div>",
      results = '<div id="rollError" class="inline-error" role="alert"></div><div id="rollResult" hidden></div>';
    if (a.roll)
      html +=
        diceInputs +
        '<div class="modifier-row">' + choice("edges", "Edges", 2) + choice("banes", "Other banes", 2) + "</div>" +
        results;
    else if (a.reach) {
      if (a.reach === "either")
        html +=
          '<label for="attackRange">Weapon</label><select id="attackRange"><option value="melee">Melee · adjacent</option><option value="ranged">Bow · within ' + (a.rangedRange || 15) + " squares</option></select>";
      html +=
        diceInputs +
        '<div class="modifier-row">' + choice("edges", "Other edges", 2) + choice("banes", "Other banes", 2) +
        choice("spendSurges", "Surges (have " + state.surge + ")", Math.min(3, state.surge)) +
        "</div>" +
        '<label class="checkbox" id="markEdgeRow"><input id="markEffect" type="checkbox" checked>Mark edge · your Mark is in your line of effect' +
        (a.marks ? " (this marks the target first)" : "") +
        "</label>";
      if (a.reach !== "melee")
        html +=
          '<label class="checkbox"><input id="adjacent" type="checkbox">An enemy is adjacent to me (bane on a ranged strike).</label>';
      if (id === "patient")
        html +=
          '<label class="checkbox"><input id="hold" type="checkbox" ' +
          (state.guide.used.move ? "disabled" : "") +
          ">I will not use my move action this turn (+" + Math.max(D.characteristics(state).Might, D.characteristics(state).Agility) + " damage).</label>";
      if (id === 'melee' && state.kit2 === 'panther') html += '<label for="rushSquares">Squares moved straight toward the target with this ability (+1 damage each)</label><select id="rushSquares"><option>0</option><option>1</option><option>2</option><option>3</option></select>';
      if (id === "melee" && state.kit2 === "mountain")
        html +=
          '<label class="checkbox"><input id="hurt" type="checkbox">This foe damaged me since the end of my last turn (+' + Math.max(D.characteristics(state).Might, D.characteristics(state).Agility) + " damage).</label>";
      html += results;
    } else
      html +=
        '<button id="recordSimple" class="primary-button">Record ' +
        escapeText(a.name) +
        " →</button>";
    $("#actionBody").innerHTML = html;
    openDialog($("#actionDialog"));
    if (!a.reach && !a.roll) {
      $("#recordSimple").onclick = () => {
        if (commit({ type: "record", id, options: actionOptions() })) {
          $("#actionDialog").close();
          notice(a.name + " recorded.");
        }
      };
      return;
    }
    let prepared = null,
      markBonus = false;
    const bonusDamage = 2 * D.characteristics(state).Reason;
    // Spending Focus on your Mark: offered right under the damage, because
    // it is easy to forget once the dice are rolled.
    function bonusFor(o, r) {
      const t = (o.target || "").trim().toLowerCase();
      if (r.damage === null || !(a.marks || (state.mark && t === state.mark.toLowerCase()))) return null;
      try {
        D.apply(D.apply(state, { type: "record", id, options: o }), { type: "perk", benefit: "damage", amount: bonusDamage });
        return "";
      } catch (e) {
        return state.conds.Dazed ? "Dazed" : "not enough Focus";
      }
    }
    function preview() {
      try {
        const o = actionOptions(),
          r = D.rollResult(state, id, o),
          bonusWhy = bonusFor(o, r),
          bonus = markBonus && bonusWhy === "",
          total = r.damage === null ? null : r.damage + (bonus ? bonusDamage : 0),
          say = bonus ? r.say.replace("deal " + r.damage + " damage", "deal " + total + " damage") : r.say,
          inc = included(r, o, a).concat(bonus ? ["Mark benefit +" + bonusDamage] : []);
        prepared = o;
        $("#rollError").textContent = "";
        $("#rollResult").hidden = false;
        $("#rollResult").innerHTML =
          '<div class="result"><p class="eyebrow">SAY IT AT THE TABLE</p><div class="result-number">' +
          (r.damage === null
            ? r.surges + " <small>surge" + (r.surges > 1 ? "s" : "") + " per ally · tier " + r.tier
            : total + " <small>damage · tier " + r.tier) +
          "</small></div>" +
          (bonusWhy === null
            ? ""
            : '<label class="checkbox mark-bonus"><input id="markBonus" type="checkbox"' +
              (bonus ? " checked" : "") + (bonusWhy ? " disabled" : "") +
              ">Spend 1 Focus · +" + bonusDamage + " damage (Mark)" +
              (bonusWhy ? ' <span class="why">— ' + bonusWhy + "</span>" : "") +
              "</label>") +
          '<p class="say">“' +
          escapeText(say) +
          '”</p><p class="math">' +
          escapeText(r.math) +
          (inc.length ? "<br>Included: " + escapeText(inc.join(", ")) : "") +
          '</p><button id="recordRoll" class="primary-button">Record ' +
          escapeText(a.name) +
          ((a.cost || 0) + (bonus ? 1 : 0) ? " · spend " + ((a.cost || 0) + (bonus ? 1 : 0)) + " Focus" : "") +
          " →</button></div>";
        if ($("#markBonus")) $("#markBonus").oninput = $("#markBonus").onchange = (e) => (markBonus = e.target.checked);
        $("#recordRoll").onclick = () => {
          const events = [{ type: "record", id, options: prepared }];
          if (bonus) events.push({ type: "perk", benefit: "damage", amount: bonusDamage });
          if (prepared && commit(events)) {
            $("#actionDialog").close();
            notice(a.name + " recorded.");
          }
        };
      } catch (e) {
        $("#rollError").textContent = e.message;
        $("#rollResult").hidden = true;
        prepared = null;
      }
    }
    $("#rollDice").onclick = () => {
      $("#die1").value = 1 + Math.floor(Math.random() * 10);
      $("#die2").value = 1 + Math.floor(Math.random() * 10);
      preview();
    };
    // Recalculate as soon as both dice are entered and whenever a modifier
    // changes, so the result always matches what is on screen.
    const markRow = () => {
      if (!$("#markEdgeRow")) return;
      const t = ($("#target")?.value || "").trim().toLowerCase();
      $("#markEdgeRow").hidden = !a.marks && !(state.mark && t === state.mark.toLowerCase());
    };
    markRow();
    $("#actionBody").oninput = $("#actionBody").onchange = () => {
      markRow();
      prepared = null;
      if ($("#die1").value && $("#die2").value) preview();
      else {
        $("#rollResult").hidden = true;
        $("#rollError").textContent = "";
      }
    };
  }
  function switchMode() {
    const next = mode === "practice" ? "live" : "practice",
      go = () => {
        mode = next;
        saveProblem = "";
        history = [];
        load();
        try {
          localStorage.setItem("ds-guided-mode", mode);
        } catch (e) {}
        for (const d of ["#utilityDialog", "#menuDialog"]) if ($(d).open) $(d).close();
        render();
      };
    // Switching is harmless and reversible; only starting a brand-new saved
    // hero needs a warning.
    if (next === "practice" || read(LIVE)) return go();
    utility(
      "No saved hero here yet",
      detail("This starts a new hero. To bring yours here, restore its backup after switching.") +
        '<button id="confirmMode" class="primary-button">Start a new saved hero</button>',
    );
    $("#confirmMode").onclick = go;
  }
  function conditionDialog() {
    utility(
      "What’s affecting you?",
      '<label for="conditionName">Condition</label><select id="conditionName">' +
        Object.keys(D.CONDITIONS)
          .map((n) => "<option>" + n + "</option>")
          .join("") +
        '</select><label for="conditionDuration">Duration</label><select id="conditionDuration"><option value="save">Save ends</option><option value="eot">End of next turn (EoT)</option><option value="until">Until removed (e.g. Prone until you stand, Grabbed until you escape)</option><option value="clear">Remove condition</option></select><p class="small muted">Save ends: d10 at the end of your turn, 6+ ends it.</p><button id="applyCondition" class="primary-button">Update condition</button>',
    );
    $("#applyCondition").onclick = () => {
      if (
        commit({
          type: "condition",
          name: $("#conditionName").value,
          duration: $("#conditionDuration").value,
        })
      )
        $("#utilityDialog").close();
    };
  }
  function download() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify({...state,backupVersion:1,exportedAt:new Date().toISOString()}, null, 2)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download =
      mode === "practice"
        ? "aravinthaya-practice.json"
        : "aravinthaya-tracker.json";
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notice("Backup downloaded.");
  }
  function endTurn() {
    if (!commit({ type: "watch" })) return;
    const saves = Object.keys(state.conds).filter((n) => state.conds[n] === "save");
    if (!saves.length) return notice("Turn finished.");
    utility(
      "Saving throws",
      detail("Roll a d10 for each: " + saves.join(", ") + ". 6+ ends it.") +
        '<button class="primary-button" data-close>Done</button>',
    );
  }
  const clickEvents = {
    start: { type: "start" },
    beginTurn: { type: "turn" },
    nextRound: { type: "round" },
    endCombat: { type: "end" },
    recover: { type: "recovery" },
    markHit: { type: "markHit" },
    allyHeroic: { type: "allyHeroic" },
  };
  for (const [id, event] of Object.entries(clickEvents))
    $("#" + id).onclick = () => {
      if (commit(event)) notice(state.guide.log[0].replace(/^(?:\d{4}-\d{2}-\d{2} )?\d{1,2}:\d{2} · /, ""));
    };
  $('#grantedRecovery').onclick = () => {
    utility('Spend a Recovery granted by an ability', detail('Doesn’t use your maneuver.') + '<button id="confirmGrantedRecovery" class="primary-button">Spend 1 Recovery · +'+D.vitals(state).heal+' Stamina</button>');
    $('#confirmGrantedRecovery').onclick = () => {if(commit({type:'grantedRecovery'}))$('#utilityDialog').close();};
  };
  $('#respite').onclick = () => {
    utility('Complete a respite', detail('24 hours of rest. Restores Stamina and Recoveries; '+state.vict+' Victories become '+state.vict+' XP.') + '<button id="confirmRespite" class="primary-button">Record completed respite</button>');
    $('#confirmRespite').onclick = () => { if(commit({type:'respite'})){ $('#utilityDialog').close(); const p=D.progress(state); notice(p.ready&&p.supported?'Respite recorded. Level up ready.':'Respite recorded.'); } };
  };
  $("#endTurn").onclick = endTurn;
  $("#levelUp").onclick = levelUpDialog;
  $("#shakeOff").onclick = () => {
    const conds = Object.keys(state.conds);
    utility(
      "Shake It Off · Your subclass",
      detail(D.featureText(state, "Shake It Off")) +
        '<label for="shakeRoll">d6 roll (Stamina you lose)</label><div class="form-grid"><div><input id="shakeRoll" type="number" min="1" max="6" inputmode="numeric"></div><div><button id="shakeDie" class="secondary">Roll for me</button></div></div>' +
        '<label for="shakeWhat">What to shake off</label><select id="shakeWhat"><option value="">A consequence from a test</option>' +
        conds.map((n) => "<option>" + escapeText(n) + "</option>").join("") +
        '</select><p class="small muted">Only effects that end on a save or at the end of your turn qualify. The loss is recorded like bleeding: it skips temporary Stamina.</p><button id="confirmShake" class="primary-button">Shake it off</button>',
    );
    $("#shakeDie").onclick = () => ($("#shakeRoll").value = 1 + Math.floor(Math.random() * 6));
    $("#confirmShake").onclick = () => {
      if (commit({ type: "shake", roll: Number($("#shakeRoll").value), condition: $("#shakeWhat").value }))
        $("#utilityDialog").close();
    };
  };
  $("#conditionOpen").onclick = conditionDialog;
  $("#switchMode").onclick = switchMode;
  $("#download").onclick = download;
  $("#modeNoteSwitch").onclick = switchMode;
  $("#menuButton").onclick = () => openDialog($("#menuDialog"));
  $("#rulesClose").onclick = $("#cheatClose").onclick = () => {
    side = "";
    render();
  };
  // Fold or unfold a cheat sheet section; remember it in this browser.
  $("#cheatBody").addEventListener(
    "toggle",
    (e) => {
      const id = e.target.id.replace(/^cheat-/, "");
      if (!e.target.matches("details.cheat-section")) return;
      const set = new Set(folded());
      e.target.open ? set.delete(id) : set.add(id);
      try {
        localStorage.setItem(FOLD_KEY, JSON.stringify([...set]));
      } catch (err) {}
    },
    true,
  );
  $("#cheatBody").addEventListener("click", (e) => {
    const b = e.target.closest("[data-jump]");
    if (!b) return;
    const el = $("#cheat-" + b.dataset.jump);
    el.open = true;
    // Scroll only the right column when it scrolls on its own; otherwise the page.
    const sc = $(".side-scroll"),
      jump = $(".cheat-jump").offsetHeight;
    if (sc.scrollHeight > sc.clientHeight + 1)
      sc.scrollTo({ top: sc.scrollTop + el.getBoundingClientRect().top - sc.getBoundingClientRect().top - jump - 6, behavior: "smooth" });
    else el.scrollIntoView?.({ block: "start", behavior: "smooth" });
  });
  // Drag the right column's left edge to resize it.
  const SIDE_DEFAULT = 340;
  function setSideWidth(px, save) {
    const max = Math.max(280, Math.min(720, window.innerWidth - 760)),
      w = Math.round(Math.min(max, Math.max(280, px)));
    $(".layout").style.setProperty("--side-width", w + "px");
    $("#sideResize").setAttribute("aria-valuenow", String(w));
    if (save)
      try {
        localStorage.setItem(WIDTH_KEY, String(w));
      } catch (err) {}
  }
  setSideWidth(Number(read(WIDTH_KEY)) || SIDE_DEFAULT, false);
  $("#sideResize").addEventListener("pointerdown", (e) => {
    const startX = e.clientX,
      startW = $("#sidePanel").getBoundingClientRect().width,
      handle = e.currentTarget;
    e.preventDefault();
    handle.setPointerCapture?.(e.pointerId);
    document.body.classList.add("resizing");
    const move = (m) => setSideWidth(startW + (startX - m.clientX), false),
      up = (u) => {
        setSideWidth(startW + (startX - u.clientX), true);
        document.body.classList.remove("resizing");
        handle.removeEventListener("pointermove", move);
        handle.removeEventListener("pointerup", up);
        handle.removeEventListener("pointercancel", up);
      };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
    handle.addEventListener("pointercancel", up);
  });
  $("#sideResize").addEventListener("keydown", (e) => {
    const now = $("#sidePanel").getBoundingClientRect().width,
      step = { ArrowLeft: 20, ArrowRight: -20 }[e.key];
    if (step) {
      e.preventDefault();
      setSideWidth(now + step, true);
    }
  });
  $("#sideResize").addEventListener("dblclick", () => setSideWidth(SIDE_DEFAULT, true));
  $("#cheatToggle").onclick = () => {
    side = side === "cheat" ? "" : "cheat";
    render();
  };
  $("#creative").onclick = () => openAction("creative");
  $("#undo").onclick = () => {
    if (!history.length || conflict()) return;
    state = D.validate(JSON.parse(history.pop()));
    saved();
    render();
    notice("Last change undone.");
  };
  $("#kitSelect").onchange = (e) =>
    commit({ type: "kit", kit: e.target.value });
  $("#saveNotes").onclick = () => {
    if (commit({ type: "notes", text: $("#notes").value }))
      notice("Notes saved.");
  };
  $("#extraAction").onclick = () => {
    utility(
      "Extra action",
        '<p><b>Trade your main action</b></p><div class="button-row"><button class="secondary" data-trade="maneuver">Main → maneuver</button><button class="secondary" data-trade="move">Main → move</button></div><p><b>A rule granted an extra action, or a correction</b></p><div class="button-row">' +
        ["main", "maneuver", "move"]
          .map(
            (slot) =>
              '<button class="secondary" data-extra="' +
              slot +
              '">Make ' +
              slot +
              " available</button>",
          )
          .join("") +
        "</div>",
    );
  };
  $("#parry").onclick = () => {
    utility(
      "Parry · Your subclass",
      detail(
        "When: an enemy has just damaged you, or damaged an ally within 2 squares of you.",
      ) +
        detail(
          "What happens: you shift 1 square. Whoever was hit takes only half the damage — if that was you, or if you end the shift next to the hit ally. Any potency rider on the hit (like “R<1: weakened”) also drops by 1, which can turn it off.",
        ) +
        detail(
          "Recording: if you were hit, enter only the halved damage on your Stamina. A parried ally adjusts their own total.",
        ) +
        '<label class="checkbox"><input id="parryFocus" type="checkbox"' +
        (state.focus < 1 ? " disabled" : "") +
        ">Spend 1 Focus: protect anyone within " + (1 + D.characteristics(state).Reason) + " squares and shift up to " + D.characteristics(state).Reason + " squares to reach them.</label>" +
        '<button id="confirmParry" class="primary-button">Confirm · use triggered action</button>',
    );
    $("#confirmParry").onclick = () => {
      if (commit({ type: "parry", focus: $("#parryFocus").checked }))
        $("#utilityDialog").close();
    };
  };
  $("#markPerk").onclick = () => {
    utility(
      "Mark benefit · Your class",
        '<ul>' + markBenefits().map((b) => "<li>" + escapeText(b) + "</li>").join("") + '</ul><button id="confirmPerk" class="primary-button">Confirm a benefit · spend 1 Focus</button>',
    );
    $("#confirmPerk").onclick = () => {
      if (commit({ type: "perk" })) $("#utilityDialog").close();
    };
  };
  $("#restoreFile").onchange = async function () {
    const file = this.files[0];
    this.value = "";
    if (!file) return;
    try {
      const next = D.validate(JSON.parse(await file.text()));
      if (read(key()) !== lastRaw) {
        notice("Saved data changed elsewhere; reload before restoring.");
        return;
      }
      history.push(JSON.stringify(state));
      state = next;
      editingRows.clear(); newRows.clear();
      saveProblem = "";
      saved();
      render();
      if ($("#menuDialog").open) $("#menuDialog").close();
      notice("Backup restored.");
    } catch (e) {
      notice("Could not restore: " + e.message);
    }
  };
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.hasAttribute("data-close")) {
      b.closest("dialog").close();
      return;
    }
    if (b.dataset.view) {
      showView(b.dataset.view);
      return;
    }
    if (b.dataset.action) {
      openAction(b.dataset.action);
      return;
    }
    if (b.dataset.trigger) {
      triggerDialog(b.dataset.trigger);
      return;
    }
    if (b.dataset.term) {
      utility(
        b.textContent === "?" ? "A quick explanation" : b.textContent,
        detail(typeof TERMS[b.dataset.term] === "function" ? TERMS[b.dataset.term](state) : TERMS[b.dataset.term]),
      );
      return;
    }
    if (b.dataset.rule) { b.closest('dialog')?.close(); learning.open(b.dataset.rule); return; }
    if (b.dataset.quickDamage || b.dataset.quickHeal) { commit({type:'health',kind:b.dataset.quickDamage?'damage':'heal',amount:Number(b.dataset.quickDamage||b.dataset.quickHeal)});return; }
    if (b.dataset.allocate !== undefined) {
      const index=Number(b.dataset.allocate), project=state.projects[index];
      utility('Spend project points',((project.prerequisites||[]).some(r=>!r.met)?detail('Some prerequisites are still unmet.'):'')+'<label for="allocateAmount">Points to spend on '+escapeText(project.n)+' · '+state.projectPoints+' available</label><input id="allocateAmount" type="number" min="1" value="1"><button id="confirmAllocation" class="primary-button">Allocate points</button>');
      $('#confirmAllocation').onclick=()=>{if(commit({type:'allocateProject',index,amount:Number($('#allocateAmount').value)}))$('#utilityDialog').close();};return;
    }
    if (b.dataset.list) {
      const key = b.dataset.list, operation = b.dataset.operation;
      const parent = b.closest('[data-list-row]'), index = Number(parent?.dataset.index);
      const token = key + ':' + index;
      if (operation === 'edit') { editingRows.add(token); renderCampaign(); return; }
      if (operation === 'cancel') {
        if (newRows.has(token) && !commit({type:'list',key,operation:'remove',index})) return;
        editingRows.delete(token); newRows.delete(token); renderCampaign(); return;
      }
      const row = {};
      parent?.querySelectorAll('[data-field]').forEach(i => row[i.dataset.field] = i.type === 'number' ? Number(i.value) : i.value);
      if (commit({type:'list',key,operation,index,row})) {
        editingRows.clear(); newRows.clear();
        if (operation === 'add') { const added = key + ':' + (state[key].length - 1); editingRows.add(added); newRows.add(added); }
        renderCampaign();
        if (operation === 'save') notice(saveProblem || 'Changes saved.');
      }
      return;
    }
    if (b.dataset.staminaExtra) {
      const temporary = b.dataset.staminaExtra === 'temp';
      utility(temporary ? 'Temporary Stamina' : 'Bleeding / direct Stamina loss',
        detail(temporary
          ? 'Doesn’t stack: the higher amount stays. Damage uses it first.'
          : 'Skips temporary Stamina.') +
        '<label for="healthAmount">' + (temporary ? 'Temporary Stamina granted' : 'Stamina lost') + '</label><input id="healthAmount" type="number" min="1" max="9999" value="1"><button class="primary-button" data-health="' + (temporary ? 'temp' : 'loss') + '">' + (temporary ? 'Apply temporary Stamina' : 'Record Stamina loss') + '</button>');
      return;
    }
    if (b.dataset.health) {
      const previousTemp = state.temp;
      if (
        commit({
          type: "health",
          kind: b.dataset.health,
          amount: Number($("#healthAmount").value),
        })
      ) {
        $('#utilityDialog').close();
        if(b.dataset.health === 'temp') notice(state.temp === previousTemp
          ? 'Temporary Stamina stays at '+state.temp+'. Keep the higher amount; it does not add together.'
          : 'Temporary Stamina is now '+state.temp+'.');
      }
      return;
    }
    if (b.dataset.trade) {
      if (commit({ type: "trade", slot: b.dataset.trade }))
        $("#utilityDialog").close();
      return;
    }
    if (b.dataset.extra) {
      if (commit({ type: "extra", slot: b.dataset.extra }))
        $("#utilityDialog").close();
      return;
    }
    if (b.dataset.adjust) {
      commit({
        type: "adjust",
        key: b.dataset.adjust,
        delta: Number(b.dataset.delta),
      });
      return;
    }

  });
  window.addEventListener("storage", (e) => {
    if (e.key === key()) {
      for (const dialog of $$("dialog[open]")) dialog.close();
      load();
      history = [];
      render();
      notice("Updated from the other tracker.");
    }
  });
  document.addEventListener('change',e=>{
    if(e.target.dataset.prerequisite !== undefined){if(!commit({type:'prerequisite',index:Number(e.target.dataset.project),requirement:Number(e.target.dataset.prerequisite),met:e.target.checked}))renderCampaign();return;}

    const key=e.target.dataset.set||({stamina:'stam',focus:'focus',surges:'surge'}[e.target.id]);
    if(key){if(!commit({type:'set',key,value:e.target.value.trim()===''?NaN:Number(e.target.value)}))render();}
  });
  // The stats bar appears only while the Stamina panel is scrolled out of
  // view, which in practice means phones, where the panel sits above Play.
  $("#quickBar").onclick = () =>
    $(".hero-rail .stamina").scrollIntoView({ block: "start", behavior: "smooth" });
  if ("IntersectionObserver" in window)
    new IntersectionObserver(([entry]) => {
      $("#quickBar").hidden = entry.isIntersecting;
      document.body.classList.toggle("has-quick-bar", !entry.isIntersecting);
    }).observe($(".hero-rail .stamina"));
  learning=window.GuidedLearning.mount({getState:()=>state,showLearn:()=>showView('learn')});
  render();
  if(location.hash.startsWith('#learn'))learning.open(location.hash.split('/')[1]||'start');
})();
