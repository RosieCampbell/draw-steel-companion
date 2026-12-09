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
    phase = "rest",
    intent = "all",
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
    phase = state.guide.phase;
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
    $("#saveStatus").textContent =
      saveProblem ||
      (mode === "practice"
        ? "Practice saved separately."
        : "Hero saved in this browser.");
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
      const next = D.apply(state, event);
      history.push(JSON.stringify(state));
      if (history.length > 40) history.shift();
      state = next;
      phase = state.guide.phase;
      saved();
      render();
      return true;
    } catch (e) {
      notice(e.message);
      return false;
    }
  }
  function showView(next) {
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
    return [a.type[0].toUpperCase() + a.type.slice(1), a.range, dmg && (a.reach === "either" ? dmg : dmg + " damage")]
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
    $("#modeNote").textContent =
      mode === "practice"
        ? "Practice mode · not your saved hero. Changes here never touch it."
        : "Live hero · changes save in this browser.";
    $("#modeNote").classList.toggle("practice", mode === "practice");
    $("#qbStamina").textContent = state.stam + "/" + v.max;
    $("#qbStamina").classList.toggle("low", state.stam <= v.wind);
    $("#qbFocus").textContent = state.focus;
    $("#qbSurges").textContent = state.surge;
    $("#qbRound").textContent = state.inCombat ? state.round : "–";
    $("#saveStatus").textContent =
      saveProblem ||
      (mode === "practice"
        ? "Practice saved separately."
        : "Hero saved in this browser.");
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
      ? state.temp + " temporary Stamina · absorbs damage first"
      : "Winded at " + v.wind + " · Recovery value " + v.heal;
    $("#focus").value = state.focus;
    $("#surges").value = state.surge;
    $('#railRecoveries').value = state.rec;
    $('#railRecoveryValue').textContent = 'Each restores '+v.heal+' Stamina · maximum 10';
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
        '<p class="small muted">No active conditions.</p>';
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
    for (const name of ["play", "hero", "learn"])
      $("#" + name + "View").hidden = view !== name;
    $$(".primary [data-view]").forEach((b) =>
      b.setAttribute(
        "aria-current",
        b.dataset.view === view ? "page" : "false",
      ),
    );
    $$("[data-phase]").forEach((b) => {
      b.classList.toggle("active", b.dataset.phase === phase);
      b.setAttribute("aria-pressed", String(b.dataset.phase === phase));
    });
    for (const name of ["turn", "watch", "rest"])
      $("#" + name + "Panel").hidden = phase !== name;
    $("#roundLabel").textContent = state.inCombat
      ? "ROUND " +
        state.round +
        " / " +
        (state.turnTaken ? "TURN RECORDED" : "YOUR TURN AWAITS")
      : "BEFORE THE NEXT ROLL";
    $("#playTitle").textContent =
      phase === "turn"
        ? "What’s your next move?"
        : phase === "watch"
          ? "Other turns"
          : state.guide.log.length
            ? "Between encounters"
            : "Before combat";
    $("#playIntro").textContent =
      phase === "turn"
        ? "Choose an action below. Your available actions and Focus are tracked here."
        : phase === "watch"
          ? "Record your class triggers when their conditions are met."
          : "Check your resources, recover, or start an encounter.";
    $("#victories").textContent = state.vict;
    $("#recoveries").textContent = state.rec;
    $("#recoveryValue").textContent = v.heal;
    explainDisabled($("#start"), state.inCombat ? "already in an encounter" : "");
    $("#recover").textContent = "Spend a Recovery · +" + v.heal;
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
    explainDisabled($("#victory"), state.inCombat ? "end the encounter first" : "");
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
    explainDisabled($("#watchBeginTurn"), turnReason);
    $("#nextRound").disabled = !state.inCombat;
    $("#endCombat").disabled = !state.inCombat;
    $("#endTurn").disabled = !state.inCombat || g.phase !== "turn";
    $("#actionBudget").innerHTML = ["main", "maneuver", "move"]
      .map(
        (t) =>
          '<span class="' +
          (g.used[t] ? "used" : "") +
          '">' +
          (g.used[t] ? "✓ Used" : "○ Available") +
          " · " +
          t +
          "</span>",
      )
      .join("");
    const abilities = D.abilities(state),
      ids =
        intent === "all"
          ? Object.keys(abilities).filter((id) => id !== "creative")
          : Object.keys(abilities).filter(
              (id) => abilities[id].intent === intent && id !== "creative",
            );
    if (intent === "protect" && state.kit2 === "shining") ids.unshift("melee");
    const autoStart = canAutoStart(),
      ahead = autoStart ? D.apply(state, { type: "turn" }) : state;
    $("#actionCards").replaceChildren();
    for (const id of ids) {
      const a = abilities[id],
        why = D.whyUnavailable(ahead, id),
        origin = D.origin(id, state),
        article = document.createElement("article");
      article.className =
        "action-card" + (id === "mark" ? " featured" : "") + (why ? " unavailable" : "");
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
        (why
          ? '<p class="reason">' + escapeText(why) + "</p>"
          : autoStart
            ? '<p class="starts-turn">Starts your turn · +' + D.turnFocus(state) + " Focus</p>"
            : "") +
        '<button class="text-button card-open" data-action="' +
        id +
        '">' +
        (why ? "Read ability" : "Choose this") +
        " →</button>";
      $("#actionCards").append(article);
    }
    $$("[data-intent]").forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.intent === intent)),
    );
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
          : "Uses your one triggered action for the round.";
    $("#freeStrikeNumbers").textContent =
      "Your melee free strike: 2d10 + " + c.Might + " Might; damage " + D.damage(state, "freestrike").join(" / ") + ".";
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
    $$(".turn-focus").forEach((el) => (el.textContent = D.turnFocus(state)));
    $$(".mark-focus").forEach((el) => (el.textContent = D.markFocus(state)));
    $("#characteristics").innerHTML = Object.entries(c)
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
      li.textContent = entry;
      $("#journal").append(li);
    }
    if (!g.log.length)
      $("#journal").innerHTML =
        "<li>Your recorded actions will appear here.</li>";
    $("#kitName").textContent = k.name + " + Sniper";
    $("#kitSummary").textContent =
      "Stamina " +
      v.max +
      " (level " + v.level + ")" +
      " · Stability " +
      k.stability +
      " · Speed 6 · Disengage shift 2." +
      (["mountain","panther"].includes(state.kit2)
        ? " Melee damage includes your campaign’s Heelcutter +1."
        : "");
    $("#kitSelect").value = state.kit2;
    $("#kitSelect").disabled = state.inCombat;
    $("#kitHelp").textContent = state.inCombat
      ? "Locked during combat. After a 24-hour respite, record it in Play before changing kits."
      : "Change only after a completed respite. You can record the respite in Play; this selector relies on you to confirm the timing.";
    if (document.activeElement !== $("#notes")) $("#notes").value = g.notes;
    $("#adjustments").innerHTML = ["focus", "surge", "rec", "vict", "tok"]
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
    $("#levelReady").hidden = !canLevel;
    $("#levelReadyText").textContent = canLevel
      ? "You have " + state.xp + " XP. Choose your level " + p.next + " features in My Hero."
      : "";
    $("#levelTitle").textContent = "Level " + p.level;
    $("#levelProgress").textContent = !p.next
      ? state.xp + " XP · the highest level."
      : p.ready
        ? state.xp + " XP · enough for level " + p.next + " (" + p.needed + " XP)."
        : state.xp + " XP · level " + p.next + " at " + p.needed + " XP (" + p.toGo + " to go).";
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
    const a = D.abilities(state),
      row = (label, items) =>
        "<li><b>" + label + ":</b> " + escapeText(items.length ? items.join(", ") : "none yet") + "</li>";
    $("#savedChoices").innerHTML =
      row("Heroic abilities you chose", chosen) +
      row("Kit signature abilities", [a.melee.name + " (" + D.KITS[state.kit2].name + ")", a.patient.name + " (Sniper)"]) +
      row("Class and doctrine features", features) +
      row("Perks", ch.perks) +
      row("Titles", ch.titles) +
      row("Skills", ch.skills) +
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
        "You have " + state.xp + " XP; level " + level + " needs " + D.XP_LEVELS[level - 1] + ". You gain the level during the respite in which you reach it. Source: Heroes, Tactician (condensed).",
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
        notice("Level " + state.level + " recorded. Undo is available.");
      }
    };
  }
  function renderCampaign() {
    renderChoices();
    const names={wealth:'Wealth',renown:'Renown',xp:'Experience',projectPoints:'Unspent project points'};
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
      html += detail(
        "Describe what you want to accomplish. Ask the Director for the action cost and roll. Record any resource changes in My Hero, and look up general actions in Learn.",
      );
      $("#actionBody").innerHTML = html;
      openDialog($("#actionDialog"));
      return;
    }
    if (why) {
      html += '<p class="inline-error">' + escapeText(why) + "</p>";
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
        '" placeholder="A name you’ll recognize"><p class="small muted field-hint">Check range and line of effect before you roll.</p>' +
        (id === "strike"
          ? '<datalist id="partyNames">' +
            D.PARTY.map((h) => '<option value="' + escapeText(h.name) + '">').join("") +
            "</datalist>"
          : "");
    const diceInputs =
        '<fieldset class="dice-row"><legend>Your 2d10</legend><button id="rollDice" class="primary-button" type="button">Roll for me</button><span class="dice-or">or enter</span><input id="die1" type="number" min="1" max="10" inputmode="numeric" aria-label="First d10"><input id="die2" type="number" min="1" max="10" inputmode="numeric" aria-label="Second d10"></fieldset>',
      choice = (sel, label, max) =>
        '<div><label for="' + sel + '">' + label + '</label><select id="' + sel + '">' +
        Array.from({ length: max + 1 }, (_, n) => "<option>" + n + "</option>").join("") +
        "</select></div>",
      results = '<div id="rollError" class="inline-error" role="alert"></div><div id="rollResult" hidden></div>';
    if (a.roll)
      html +=
        diceInputs +
        '<div class="modifier-row">' + choice("edges", "Edges", 2) + choice("banes", "Other banes", 2) + "</div>" +
        '<p class="small muted">Power roll + ' +
        a.roll +
        " (" + D.characteristics(state)[a.roll] + "). Weakened and Restrained are counted for you. No damage, so surges and your Mark’s edge don’t apply.</p>" +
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
        '<label class="checkbox"><input id="markEffect" type="checkbox" checked>Mark’s line-of-effect requirements are met. ' +
        (a.marks
          ? a.name + " applies Mark before the roll."
          : "An edge is included if this is your Mark.") +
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
      html +=
        '<p class="small muted">Mark, Weakened, Prone, Restrained and the adjacent-enemy box are counted for you. Add cover, terrain, fear or taunt under Other edges and banes.</p>' +
        results;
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
    let prepared = null;
    function preview() {
      try {
        const o = actionOptions(),
          r = D.rollResult(state, id, o);
        prepared = o;
        $("#rollError").textContent = "";
        $("#rollResult").hidden = false;
        $("#rollResult").innerHTML =
          '<div class="result"><p class="eyebrow">SAY IT AT THE TABLE</p><div class="result-number">' +
          (r.damage === null
            ? r.surges + " <small>surge" + (r.surges > 1 ? "s" : "") + " per ally · tier " + r.tier
            : r.damage + " <small>damage · tier " + r.tier) +
          '</small></div><p class="say">“' +
          escapeText(r.say) +
          '”</p><p class="math">' +
          escapeText(r.math) +
          (r.damage === null
            ? "<br>Each ally adds the surges to their own tracker."
            : "<br>Damage includes Might, kit bonuses and " + o.surges + " surge(s)." +
              (r.markEdge ? " Mark edge included." : "")) +
          '</p><button id="recordRoll" class="primary-button">Record action' +
          (a.cost ? " · spend " + a.cost + " Focus" : "") +
          ' →</button><p class="small muted">Recording updates your action, Focus and surges together. Rolling alone changes nothing.</p></div>';
        $("#recordRoll").onclick = () => {
          if (prepared && commit({ type: "record", id, options: prepared })) {
            $("#actionDialog").close();
            notice("Action recorded. Undo is available.");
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
    $("#actionBody").oninput = $("#actionBody").onchange = () => {
      prepared = null;
      if ($("#die1").value && $("#die2").value) preview();
      else {
        $("#rollResult").hidden = true;
        $("#rollError").textContent = "";
      }
    };
  }
  function switchMode() {
    const next = mode === "practice" ? "live" : "practice";
    utility(
      next === "live" ? "Use your saved hero?" : "Return to practice?",
      detail(
        next === "live"
          ? read(LIVE)
            ? "Actions will update your saved hero. Your practice encounter stays separate."
            : "There is no saved hero at this address yet. Live mode will start a fresh hero. To bring an existing session here, switch modes and restore its JSON backup under My Hero. Practice stays separate."
          : "Your live hero stays saved. You’ll return to your separate practice encounter.",
      ) +
        '<button id="confirmMode" class="primary-button">' +
        (next === "live" ? "Use my saved hero" : "Return to practice") +
        "</button>",
    );
    $("#confirmMode").onclick = () => {
      mode = next;
      saveProblem = "";
      history = [];
      load();
      try {
        localStorage.setItem("ds-guided-mode", mode);
      } catch (e) {}
      view = "play";
      $("#utilityDialog").close();
      render();
    };
  }
  function conditionDialog() {
    utility(
      "What’s affecting you?",
      '<label for="conditionName">Condition</label><select id="conditionName">' +
        Object.keys(D.CONDITIONS)
          .map((n) => "<option>" + n + "</option>")
          .join("") +
        '</select><label for="conditionDuration">Duration</label><select id="conditionDuration"><option value="save">Save ends</option><option value="eot">End of next turn (EoT)</option><option value="until">Until removed (e.g. Prone until you stand, Grabbed until you escape)</option><option value="clear">Remove condition</option></select><p class="small muted">Track the source and timing at the table. Save ends: roll a d10 at the end of your turn; 6+ ends it. Bleeding from dying lasts until you are no longer dying.</p><button id="applyCondition" class="primary-button">Update condition</button>',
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
    if (commit({ type: "watch" })) {
      const saves = Object.keys(state.conds).filter(
        (n) => state.conds[n] === "save",
      );
      utility(
        "Before you pass the turn.",
        detail(
          saves.length
            ? "Roll a d10 for each save-ends condition: " +
                saves.join(", ") +
                ". A 6+ ends that effect."
            : "No save-ends conditions are recorded. Check for effects ending now.",
        ) +
          detail(
            "Resolve bleeding from your actions and any EoT effects with the table. Use Conditions to remove an effect that ended.",
          ) +
          '<button class="primary-button" data-close>Watch the next turn →</button>',
      );
    }
  }
  const clickEvents = {
    start: { type: "start" },
    beginTurn: { type: "turn" },
    watchBeginTurn: { type: "turn" },
    nextRound: { type: "round" },
    endCombat: { type: "end" },
    recover: { type: "recovery" },
    victory: { type: "adjust", key: "vict", delta: 1 },
    markHit: { type: "markHit" },
    allyHeroic: { type: "allyHeroic" },
  };
  for (const [id, event] of Object.entries(clickEvents))
    $("#" + id).onclick = () => {
      if (commit(event)) notice(state.guide.log[0]);
    };
  $('#grantedRecovery').onclick = () => {
    utility('Spend a Recovery granted by an ability', detail('Use this when an ally’s ability or another effect lets you spend one of your Recoveries. This spends 1 Recovery and restores up to '+D.vitals(state).heal+' Stamina, without using your maneuver. It does not grant permission on its own.') + '<button id="confirmGrantedRecovery" class="primary-button">Spend 1 Recovery and heal</button>');
    $('#confirmGrantedRecovery').onclick = () => {if(commit({type:'grantedRecovery'}))$('#utilityDialog').close();};
  };
  $('#respite').onclick = () => {
    utility('Complete a respite', detail('Confirm that your hero has completed 24 uninterrupted hours of rest. This restores all Stamina and Recoveries and converts your '+state.vict+' Victories to XP. Ending a fight alone is not a respite. Resolve your respite activity and any lasting effects with the Director.') + '<button id="confirmRespite" class="primary-button">Record completed respite</button>');
    $('#confirmRespite').onclick = () => { if(commit({type:'respite'})){ $('#utilityDialog').close(); const p=D.progress(state); notice(p.ready&&p.supported?'Respite recorded. You have '+state.xp+' XP: level up in My Hero.':'Respite recorded. Change kits in My Hero if needed.'); } };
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
  $("#resetIntent").onclick = () => {
    intent = "all";
    render();
  };
  $("#creative").onclick = () => openAction("creative");
  $("#undo").onclick = () => {
    if (!history.length || conflict()) return;
    state = D.validate(JSON.parse(history.pop()));
    phase = state.guide.phase;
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
      "An extra action or a correction.",
      detail(
        "Use this only when a rule grants an extra action, such as a critical hit, or to correct the tracker. It does not grant extra actions by itself.",
      ) +
        '<p><b>Trade your available main action</b> for another maneuver or move:</p><div class="button-row"><button class="secondary" data-trade="maneuver">Main → maneuver</button><button class="secondary" data-trade="move">Main → move</button></div><p>Or record an action granted by a rule / correct a mistake:</p><div class="button-row">' +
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
        "Trigger: a creature deals damage to you or an ally within melee 2. Shift 1 square. If the target is you, or you end the shift next to them, they take half the damage, and any potency on it drops by 1.",
      ) +
        detail(
          "If you are the target, enter only the halved damage on your Stamina.",
        ) +
        '<label class="checkbox"><input id="parryFocus" type="checkbox"' +
        (state.focus < 1 ? " disabled" : "") +
        ">Spend 1 Focus: reach melee " + (1 + D.characteristics(state).Reason) + " and shift up to " + D.characteristics(state).Reason + " squares.</label>" +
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
      detail(
        "Confirm you or an ally dealt rolled damage to your Mark with an ability. Choose one benefit for that hit:",
      ) +
        '<ul><li>Deal ' + 2 * D.characteristics(state).Reason + ' extra damage.</li><li>The attacker may spend one of their own Recoveries.</li><li>The attacker may shift up to ' + D.characteristics(state).Reason + ' squares.</li><li>Only on your own melee hit: taunt the target until the end of its next turn.</li></ul><p>The attacker records their own healing or movement. This spends 1 Focus and does not use your regular triggered action.</p><button id="confirmPerk" class="primary-button">Confirm a benefit · spend 1 Focus</button>',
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
      phase = state.guide.phase;
      saveProblem = "";
      saved();
      render();
      notice("Backup restored. Undo is available.");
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
    if (b.dataset.phase) {
      phase = b.dataset.phase;
      render();
      return;
    }
    if (b.dataset.intent) {
      intent = b.dataset.intent;
      render();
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
      utility('Spend project points',detail(((project.prerequisites||[]).some(r=>!r.met)?'Some prerequisites are still marked unmet. Confirm eligibility with your Director before spending. ':'')+'Allocate points to '+project.n+'. This subtracts from your unspent balance and adds to this project’s progress together. Confirm any project requirements with your Director. You have '+state.projectPoints+' points available.')+'<label for="allocateAmount">Points to spend</label><input id="allocateAmount" type="number" min="1" value="1"><button id="confirmAllocation" class="primary-button">Allocate points</button>');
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
          ? 'Only add this when an ability or effect grants temporary Stamina. It is a separate buffer, not healing. Your damage buttons use it first automatically. A new amount replaces the old buffer only if larger; the amounts do not add together.'
          : 'Enter the Stamina loss specified by the effect. This bypasses temporary Stamina. For ordinary damage, use the minus buttons instead.') +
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
