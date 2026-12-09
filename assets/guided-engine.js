(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.DrawSteel = factory();
})(typeof window !== "undefined" ? window : this, function () {
  "use strict";
  const clone = (x) => JSON.parse(JSON.stringify(x));
  // Kit Stamina bonuses apply once in the first echelon (levels 1–3).
  // Max Stamina, winded and Recovery value come from vitals(), not from here.
  const KITS = {
    shining: {
      name: "Shining Armor",
      bonus: 12,
      stability: 1,
      free: [6, 9, 11],
      mind: [8, 10, 14],
    },
    panther: {name:"Panther", bonus:6, stability:1, free:[5,8,14], mind:[7,9,17]},
    mountain: {
      name: "Mountain",
      bonus: 9,
      stability: 2,
      free: [5, 8, 14],
      mind: [7, 9, 17],
    },
  };
  // Heroes, Tactician Basics: 21 Stamina at 1st level, +9 per level after.
  const TACTICIAN = { stamina: 21, perLevel: 9, recoveries: 10 };
  // Heroes, Heroic Advancement table: total XP needed for levels 1–10.
  const XP_LEVELS = [0, 16, 32, 48, 64, 80, 96, 112, 128, 144];
  // Level-ups the companion can record with their features.
  const MAX_SUPPORTED_LEVEL = 2;
  // Heroes, Tactician 2nd-level Vanguard ability (choose one). Condensed.
  const LEVEL2_ABILITIES = {
    "No Dying on My Watch": "Triggered · 5 Focus · ranged 5 · one enemy who just damaged an ally. Move up to your speed toward that ally. They can spend a Recovery and gain 5 temporary Stamina per enemy you came adjacent to. Then a Might power roll: the target is frightened of that ally (save ends) if its Reason is below 0 / 1 / 2 by tier.",
    "Squad! On Me!": "Maneuver · 5 Focus · 1 burst · you and each ally in it. Until the start of your next turn each target adds your Might (2) to stability, and each target gains 2 surges.",
  };
  // Heroes, Perks: the exploration, interpersonal and intrigue lists.
  const PERKS = {
    Exploration: ["Brawny", "Camouflage Hunter", "Danger Sense", "Friend Catapult", "I’ve Got You!", "Monster Whisperer", "Put Your Back Into It!", "Team Leader", "Teamwork", "Wood Wise"],
    Interpersonal: ["Charming Liar", "Dazzler", "Engrossing Monologue", "Harmonizer", "Lie Detector", "Open Book", "Pardon My Friend", "Power Player", "So Tell Me …", "Spot the Tell"],
    Intrigue: ["Criminal Contacts", "Forgettable Face", "Gum Up the Works", "Lucky Dog", "Master of Disguise", "Slipped Lead"],
  };
  function vitals(s) {
    const level = s.level || 1,
      max = TACTICIAN.stamina + TACTICIAN.perLevel * (level - 1) + KITS[s.kit2].bonus;
    return { max, wind: Math.floor(max / 2), heal: Math.floor(max / 3), level };
  }
  function levelForXp(xp) {
    let level = 1;
    while (level < XP_LEVELS.length && xp >= XP_LEVELS[level]) level++;
    return level;
  }
  function progress(s) {
    const level = s.level || 1,
      next = level < XP_LEVELS.length ? level + 1 : null,
      needed = next ? XP_LEVELS[next - 1] : null;
    return {
      level,
      next,
      needed,
      toGo: next ? Math.max(0, needed - s.xp) : 0,
      ready: Boolean(next && s.xp >= needed),
      supported: Boolean(next && next <= MAX_SUPPORTED_LEVEL),
    };
  }
  function hasAbility(s, name) {
    return (s.level || 1) >= 2 && s.characterChoices.abilities.includes(name);
  }
  const CONDITIONS = {
    Bleeding:
      "After a main or triggered action, or a Might/Agility roll, lose 1d6 + your level Stamina. Record it as direct loss, not damage.",
    Dazed:
      "One main action, maneuver, or move on your turn. No triggered actions, including free ones, or free maneuvers.",
    Frightened:
      "Bane on ability rolls against the source. Its ability rolls against you gain an edge. You cannot willingly approach its known location.",
    Grabbed:
      "Speed 0. Bane on abilities that do not target the grabber. Use Escape Grab, teleport, or forced movement that separates you.",
    Prone:
      "Your strikes take a bane. Melee abilities against you gain an edge. Crawl at double movement cost; Stand Up is a maneuver.",
    Restrained:
      "Speed 0; no standing or forced movement. Bane on ability rolls and Might/Agility tests. Abilities against you gain an edge. Teleporting ends it.",
    Slowed: "Speed 2 unless already lower. You cannot shift.",
    Taunted:
      "Double bane on ability rolls that do not target the taunter while you have line of effect to them.",
    Weakened: "Bane on all power rolls. Saving throws are not power rolls.",
  };
  // Party signature abilities, shown with Strike Now!. Edit this list when the
  // party or their sheets change. Wording is condensed from Heroes; numbers in
  // `effect` are this table's characters where known, otherwise the book formula.
  const PARTY = [
    {
      name: "Brummix",
      role: "Troubadour · Raider kit",
      abilities: [
        {
          name: "Witty Banter",
          source: "Troubadour",
          reach: "Melee 1 or ranged 5 · one creature · Presence",
          effect:
            "6 / 7 / 9 psychic damage. One ally within 10 squares ends one save-ends or end-of-turn effect on themselves. Spend 1 Drama: that ally can also spend a Recovery.",
          use: "An ally is stuck with a condition, or needs healing.",
        },
        {
          name: "Raider’s Awe",
          source: "Raider kit",
          reach: "Melee 1 or ranged 10 · one creature · Might or Agility",
          effect:
            "3 / 6 / 8 + Might or Agility damage (Raider’s +1 is already in these numbers). The target takes a bane on its next power roll before the end of its next turn.",
          use: "Just before a dangerous enemy acts.",
        },
      ],
    },
    {
      name: "Gorak",
      role: "Censor · Shining Armor kit",
      abilities: [
        {
          name: "Back, Blasphemer!",
          source: "Censor",
          reach: "2 cube within 1 · each enemy in it · Presence",
          effect: "5 / 7 / 9 holy damage; push 1 / 2 / 3.",
          use: "Two or more enemies crowd Gorak or a downed or winded ally.",
        },
        {
          name: "Protective Attack",
          source: "Shining Armor kit",
          reach: "Melee 1 · one creature · Might or Agility",
          effect:
            "6 / 9 / 12 + Might or Agility damage (includes Shining Armor’s +2 and the enchanted weapon’s +1). The target is taunted by Gorak until the end of its next turn.",
          use: "Pull a dangerous enemy’s attacks onto Gorak.",
        },
      ],
    },
    {
      name: "Deesrak",
      role: "Talent",
      abilities: [
        {
          name: "Entropic Bolt",
          source: "Talent",
          reach: "Ranged 10 · one creature or object · Presence",
          effect:
            "2 / 3 / 5 + Presence corruption damage; slowed (save ends) if the target’s Presence is below the tier’s potency. +1 corruption damage for each earlier time it was targeted by this ability this encounter.",
          use: "Slow an enemy that is charging in or running away.",
        },
        {
          name: "Kinetic Grip",
          source: "Talent",
          reach: "Ranged 10 · one creature or object · Reason",
          effect:
            "No damage. Slide 2 / 4 / 6 + Reason; tier 3 also knocks it prone. If Deesrak is strained, it must be a vertical push instead (fall damage).",
          use: "Move an enemy off a downed ally or into a hazard.",
        },
      ],
    },
  ];
  function fresh() {
    return {
      stam: 33,
      temp: 0,
      rec: 10,
      focus: 0,
      surge: 0,
      tok: 0,
      vict: 0,
      wealth: 1,
      renown: 1,
      xp: 0,
      level: 1,
      projectPoints: 195,
      characterChoices: {perks:[],skills:['Strategy','Society','Gamble','Rumors','Lead','Flirt','Navigate','Gymnastics','Alertness'],languages:['Axiomatic','Caelian','Zaliac'],abilities:['Mark','Strike Now!','Parry','Squad! Forward!','Mind Game'],ancestry:'Memonek',career:'Sage',subclass:'Vanguard'},
      conds: {},
      projects: [],
      items: [],
      gear: [
        {
          n: "Heelcutter",
          d: "Campaign heavy weapon; +1 rolled damage when wielded with a heavy-weapon kit, such as Panther or Mountain.",
        },
      ],
      kit2: "shining",
      inCombat: false,
      round: 0,
      turnTaken: false,
      mUsed: false,
      aUsed: false,
      trig: false,
      mark: "",
      guide: {
        phase: "rest",
        used: { main: false, maneuver: false, move: false },
        log: [],
        notes: "",
        lesson: 0,
        granted: null,
      },
    };
  }
  function validate(raw) {
    if (
      !raw ||
      typeof raw !== "object" ||
      Array.isArray(raw) ||
      !Number.isSafeInteger(raw.stam) ||
      !Number.isSafeInteger(raw.rec)
    )
      throw Error("This is not a character backup.");
    if (raw.backupVersion !== undefined && raw.backupVersion !== 1) throw Error('Unsupported backup version.');
    const s = fresh();
    for (const key of Object.keys(s)) {
      if (!(key in raw) || key === "guide") continue;
      const value = raw[key],
        type = typeof s[key];
      if (
        type === "number" &&
        (!Number.isSafeInteger(value) || Math.abs(value) > 1000000)
      )
        throw Error("Invalid character number.");
      if (type === "boolean" && typeof value !== "boolean")
        throw Error("Invalid character flag.");
      if (
        type === "string" &&
        (typeof value !== "string" || value.length > 20000)
      )
        throw Error("Invalid character text.");
      s[key] = clone(value);
    }
    const choices=s.characterChoices;
    if(!choices || typeof choices!=='object' || Array.isArray(choices))throw Error('Invalid character choices.');
    if(choices.perks===undefined)choices.perks=[];
    for(const key of ['perks','skills','languages','abilities']) if(!Array.isArray(choices[key])||choices[key].length>100||choices[key].some(v=>typeof v!=='string'||v.length>200))throw Error('Invalid character choices.');
    for(const key of ['ancestry','career','subclass'])if(typeof choices[key]!=='string'||choices[key].length>200)throw Error('Invalid character choices.');
    // December 2026: Aravinthaya switched doctrine from Mastermind to Vanguard.
    // The doctrine's lore skill (Timescape) became Gamble; Overwatch became Parry.
    if(choices.subclass==='Mastermind'){
      choices.subclass='Vanguard';
      choices.skills=choices.skills.map(v=>v==='Timescape'?'Gamble':v);
      if(!choices.skills.includes('Gamble'))choices.skills.push('Gamble');
      choices.abilities=choices.abilities.map(v=>v==='Overwatch'?'Parry':v);
    }
    if (!Object.hasOwn(KITS, s.kit2)) throw Error("Unknown kit.");
    // Saves made before levels were tracked have no level: they are level 1.
    if (s.level < 1 || s.level > XP_LEVELS.length) throw Error("Invalid level.");
    if (
      !s.conds ||
      Array.isArray(s.conds) ||
      typeof s.conds !== "object" ||
      Object.entries(s.conds).some(
        ([k, v]) =>
          !Object.hasOwn(CONDITIONS, k) || !["eot", "save"].includes(v),
      )
    )
      throw Error("Invalid conditions.");
    for (const [key, texts, nums] of [
      ["projects", ["n"], ["p", "g"]],
      ["items", ["n"], ["c"]],
      ["gear", ["n", "d"], []],
    ]) {
      if (!Array.isArray(s[key]) || s[key].length > 500)
        throw Error("Invalid inventory.");
      for (const row of s[key]) {
        if (!row || typeof row !== "object")
          throw Error("Invalid inventory row.");
        if(key === 'projects' || key === 'items') {
          if(row.d === undefined)row.d='';
          if(typeof row.d!=='string'||row.d.length>20000)throw Error('Invalid item notes.');
        }
        if(key === 'projects') {
          if(row.prerequisites === undefined)row.prerequisites=[];
          if(!Array.isArray(row.prerequisites)||row.prerequisites.length>100||row.prerequisites.some(r=>!r||typeof r.text!=='string'||r.text.length>500||typeof r.met!=='boolean'))throw Error('Invalid project prerequisites.');
          if(row.status === undefined)row.status=row.g>0&&row.p>=row.g?'completed':'active';
          if(!['planned','active','completed'].includes(row.status))throw Error('Invalid project status.');
        }
        for (const k of texts)
          if (typeof row[k] !== "string" || row[k].length > 20000)
            throw Error("Invalid inventory text.");
        for (const k of nums)
          if (!Number.isSafeInteger(row[k]) || row[k] < 0)
            throw Error("Invalid inventory number.");
      }
    }
    for (const item of s.gear) {
      if (item.n === 'Heelcutter' && item.d === 'Campaign heavy weapon; +1 damage included in Mountain numbers.')
        item.d = 'Campaign heavy weapon; +1 rolled damage when wielded with a heavy-weapon kit, such as Panther or Mountain.';
    }
    if (raw.guide) {
      const g = raw.guide;
      if (
        !["rest", "turn", "watch"].includes(g.phase) ||
        !g.used ||
        ["main", "maneuver", "move"].some(
          (k) => typeof g.used[k] !== "boolean",
        ) ||
        typeof g.notes !== "string" ||
        g.notes.length > 20000 ||
        !Array.isArray(g.log) ||
        g.log.some((x) => typeof x !== "string" || x.length > 2000) ||
        !Number.isInteger(g.lesson) ||
        g.lesson < 0 ||
        g.lesson > 5
      )
        throw Error("Invalid guided session.");
      s.guide = {
        phase: g.phase,
        used: clone(g.used),
        notes: g.notes,
        log: g.log.slice(0, 30),
        lesson: g.lesson,
        granted: ["main", "maneuver", "move"].includes(g.granted)
          ? g.granted
          : null,
      };
    } else s.guide.phase = s.inCombat ? "watch" : "rest";
    return normalize(s);
  }
  function normalize(s) {
    const k = vitals(s);
    s.stam = Math.max(-k.wind, Math.min(k.max, s.stam));
    s.rec = Math.max(0, Math.min(TACTICIAN.recoveries, s.rec));
    for (const key of [
      "temp",
      "focus",
      "surge",
      "tok",
      "vict",
      "wealth",
      "renown",
      "xp",
      "projectPoints",
      "round",
    ])
      s[key] = Math.max(0, s[key]);
    if (s.stam <= 0) s.mark = "";
    if (!s.inCombat) s.guide.phase = "rest";
    return s;
  }
  function log(s, text) {
    s.guide.log.unshift(text);
    s.guide.log = s.guide.log.slice(0, 30);
  }
  function abilities(s) {
    const k = KITS[s.kit2],
      v = vitals(s);
    const list = {
      mark: {
        name: "Mark a foe",
        type: "maneuver",
        cost: 0,
        range: "10 squares",
        intent: "help",
        blurb: "Point out the enemy your party should focus on.",
        detail:
          "You and allies within your line of effect gain an edge against this creature while it is also within your line of effect. Mark ends if you mark another target, become dying, or the encounter ends.",
        target: true,
      },
      patient: {
        name: "Patient Shot",
        type: "main",
        cost: 0,
        range: "15 squares",
        intent: "hurt",
        blurb: "A steady bow shot. Stronger when you stay put.",
        detail:
          "If you do not use your move action this turn, add 2 damage. An adjacent enemy gives your ranged strike a bane.",
        damage: [5, 8, 15],
        target: true,
        ranged: true,
      },
      melee: {
        name: s.kit2 === "panther" ? "Devastating Rush" : s.kit2 === "mountain" ? "Pain for Pain" : "Protective Attack",
        type: "main",
        cost: 0,
        range: "Adjacent",
        intent: "hurt",
        blurb:
          s.kit2 === "panther" ? "Move straight toward your target, then strike." : s.kit2 === "mountain"
            ? "Hit back harder at a foe who hurt you."
            : "Strike a foe and make ignoring you costly.",
        detail:
          s.kit2 === "panther" ? "Before the strike, you can move up to 3 squares straight toward the target. Add 1 damage per square moved this way. Includes Heelcutter’s +1. This movement is not shifting; check terrain and opportunity attacks." : s.kit2 === "mountain"
            ? "Includes Heelcutter. Add 2 damage if the target damaged you since the end of your last turn."
            : "The target is taunted by you until the end of its next turn.",
        damage: s.kit2 === "panther" ? [6,9,16] : s.kit2 === "mountain" ? [6, 8, 16] : [7, 10, 13],
        target: true,
      },
      freestrike: {
        name: "Free Strike",
        type: "main",
        cost: 0,
        range: "Adjacent or 15 squares",
        intent: "hurt",
        blurb: "A basic attack. Opportunity attacks and Charge use it too.",
        detail:
          "Melee damage " + k.free.join(" / ") + " with " + k.name + "; bow 4 / 6 / 12 at range 15. These include Might and your kits. When something grants you a free strike outside your turn, it costs no action — just make the roll. On your own turn your signature abilities usually hit harder.",
        damage: k.free,
        target: true,
      },
      mind: {
        name: "Mind Game",
        type: "main",
        cost: 5,
        range: "Adjacent or 15 squares",
        intent: "hurt",
        blurb: "Mark, strike, and try to weaken a dangerous enemy.",
        detail:
          "Marks before the roll. Reason below 0 / 1 / 2 by tier: weakened (save ends). Before your next turn, the first ally to damage any of your Marks may spend one of their own Recoveries, no action required.",
        damage: k.mind,
        target: true,
      },
      strike: {
        name: "Strike Now!",
        type: "main",
        cost: 0,
        range: "10 squares",
        intent: "help",
        blurb: "Give an ally an immediate signature ability.",
        detail:
          "One ally within 10 squares uses a signature ability as a free triggered action. It does not use their turn or their one triggered action for the round. A Dazed ally cannot take it. They resolve their own roll. To use the 5-Focus upgrade for two allies, record this action and subtract 5 Focus directly.",
        target: true,
      },
      squad: {
        name: "Squad! Forward!",
        type: "maneuver",
        cost: 3,
        range: "10 squares",
        intent: "move",
        blurb: "Get yourself and two allies into position.",
        detail:
          "You and two allies each move up to your own speeds. This does not spend their move actions. Check opportunity attacks; this is movement, not shifting.",
      },
      advance: {
        name: "Move",
        type: "move",
        cost: 0,
        range: "Your speed",
        intent: "move",
        blurb: "Move to a better position.",
        detail:
          "Base speed 6. Movement can be split around your other actions. Account for terrain and opportunity attacks. Record the move action once; track individual squares at the table.",
      },
      disengage: {
        name: "Disengage",
        type: "move",
        cost: 0,
        range: "Shift 2",
        intent: "move",
        blurb: "Step away without provoking opportunity attacks.",
        detail:
          "Your kits let you shift up to 2 squares. You cannot shift while slowed.",
      },
      recover: {
        name: "Catch Breath",
        type: "maneuver",
        cost: 0,
        range: "You",
        intent: "protect",
        blurb: "Spend a Recovery to regain " + v.heal + " Stamina.",
        detail:
          "Costs one of your own Recoveries. You cannot Catch Breath while dying in combat.",
      },
      defend: {
        name: "Defend",
        type: "main",
        cost: 0,
        range: "You",
        intent: "protect",
        blurb: "Protect yourself, unless a creature is taunted by you.",
        detail:
          "Until the start of your next turn, ability rolls against you have a double bane. You also gain a double edge on tests to resist environmental effects or a creature’s traits or abilities. You gain no benefit while any creature is taunted by you.",
      },
      creative: {
        name: "Try something else",
        type: "main",
        cost: 0,
        range: "Ask the Director",
        intent: "creative",
        blurb: "Describe your idea. The sheet is not the limit.",
        detail:
          "Ask the Director whether your idea needs a roll and which action it uses. Learn explains Charge, Grab, Aid Attack, Heal and other general actions. This card does not spend an action automatically.",
      },
    };
    if (hasAbility(s, "Squad! On Me!"))
      list.onme = {
        name: "Squad! On Me!",
        type: "maneuver",
        cost: 5,
        range: "1 burst",
        intent: "help",
        blurb: "Pull your squad together: steadier footing and 2 surges each.",
        detail:
          "You and each ally within 1 square. Until the start of your next turn, each of you adds your Might (2) to stability, and each of you gains 2 surges. Recording adds your 2 surges; allies track their own.",
      };
    return list;
  }
  function whyUnavailable(s, id) {
    const a = abilities(s)[id];
    if (!a) return "Unknown action.";
    if (!s.inCombat || s.guide.phase !== "turn")
      return "Begin your turn first.";
    if (s.stam <= -vitals(s).wind)
      return "This hero is dead; check with the Director.";
    if (s.guide.used[a.type])
      return "Your " + a.type + " action is already used.";
    if (
      s.conds.Dazed &&
      s.guide.granted !== a.type &&
      Object.values(s.guide.used).some(Boolean)
    )
      return "Dazed: you can take only one action on your turn.";
    if (s.focus < a.cost)
      return "Needs " + a.cost + " Focus; you have " + s.focus + ".";
    if (
      id === "recover" &&
      (s.stam <= 0 || s.rec <= 0 || s.stam >= vitals(s).max)
    )
      return "You need a Recovery, missing Stamina, and must not be dying.";
    if (
      ["advance", "disengage"].includes(id) &&
      (s.conds.Grabbed || s.conds.Restrained)
    )
      return "Speed 0: resolve your condition first.";
    if (id === "disengage" && s.conds.Slowed)
      return "Slowed: you cannot shift.";
    return "";
  }
  function rollResult(s, id, o) {
    const a = abilities(s)[id];
    if (!a || !a.damage)
      throw Error("This ability does not use your power roll.");
    for (const die of [o.d1, o.d2])
      if (!Number.isInteger(die) || die < 1 || die > 10)
        throw Error("Enter each d10 as a whole number from 1 to 10.");
    for (const v of [o.edges, o.banes])
      if (!Number.isInteger(v) || v < 0 || v > 2)
        throw Error("Choose 0, 1, or 2 edges and banes.");
    if (
      !Number.isInteger(o.surges) ||
      o.surges < 0 ||
      o.surges > 3 ||
      o.surges > s.surge
    )
      throw Error("You do not have that many surges (maximum 3).");
    if (!o.target || !o.target.trim() || !o.confirm)
      throw Error("Confirm a valid target in range and line of effect.");
    const ranged =
        id === "patient" ||
        ((id === "mind" || id === "freestrike") && o.ranged),
      marked =
        id === "mind" ||
        (s.mark && s.mark.toLowerCase() === o.target.trim().toLowerCase());
    const markEdge = Boolean(marked && s.stam > 0 && o.markEffect),
      e = Math.min(2, o.edges + (markEdge ? 1 : 0)),
      b = Math.min(
        2,
        o.banes +
          (ranged && o.adjacent ? 1 : 0) +
          (s.conds.Weakened ? 1 : 0) +
          (s.conds.Prone ? 1 : 0) +
          (s.conds.Restrained ? 1 : 0),
      );
    const net = e - b,
      flat = Math.abs(net) === 1 ? net * 2 : 0,
      natural = o.d1 + o.d2,
      total = natural + 2 + flat,
      crit = natural >= 19;
    const tier = crit
      ? 3
      : Math.max(
          1,
          Math.min(
            3,
            (total <= 11 ? 1 : total <= 16 ? 2 : 3) +
              (Math.abs(net) === 2 ? Math.sign(net) : 0),
          ),
        );
    if (id === "patient" && o.hold && s.guide.used.move)
      throw Error("You already used your move action.");
    const rush = id === 'melee' && s.kit2 === 'panther' ? (o.rush || 0) : 0;
    if (!Number.isInteger(rush) || rush < 0 || rush > 3) throw Error('Choose 0–3 squares for Devastating Rush.');
    if (rush && (s.conds.Grabbed || s.conds.Restrained || (s.conds.Slowed && rush > 2))) throw Error('Your condition prevents that much movement.');
    const bonus =
        rush + (id === "patient" && o.hold ? 2 : 0) +
        (id === "melee" && s.kit2 === "mountain" && o.hurt ? 2 : 0),
      damage =
        (id === "mind" && ranged
          ? [6, 8, 16]
          : id === "freestrike" && ranged
            ? [4, 6, 12]
            : a.damage)[tier - 1] +
        bonus +
        o.surges * 2;
    let rider =
      id === "melee" && s.kit2 === "shining"
        ? " The target is taunted until the end of its next turn."
        : id === "mind"
          ? " Target is marked. If its Reason is below " +
            (tier - 1) +
            ", it is weakened (save ends). Remind the first ally to damage your Mark before your next turn that they may spend a Recovery."
          : "";
    return {
      tier,
      damage,
      crit,
      markEdge,
      math:
        o.d1 +
        " + " +
        o.d2 +
        " + 2 Might" +
        (flat ? " " + (flat > 0 ? "+ " : "− ") + Math.abs(flat) : "") +
        " = " +
        total +
        (Math.abs(net) === 2
          ? " · " + (net > 0 ? "up" : "down") + " one tier"
          : "") +
        (crit ? " · natural " + natural + ": automatic tier 3" : ""),
      say:
        "I use " +
        a.name +
        " on " +
        o.target.trim() +
        " and deal " +
        damage +
        " damage." +
        rider +
        (crit
          ? " Critical hit: I can immediately take an additional action."
          : ""),
    };
  }
  function apply(state, event) {
    const s = clone(state),
      g = s.guide,
      k = vitals(s);
    switch (event.type) {
      case "start":
        if (s.inCombat) throw Error("Combat is already running.");
        s.inCombat = true;
        s.round = 1;
        s.focus = s.vict;
        s.surge = 1;
        s.mark = "";
        s.turnTaken = s.mUsed = s.aUsed = s.trig = false;
        g.used = { main: false, maneuver: false, move: false };
        g.granted = null;
        g.phase = "watch";
        log(
          s,
          "Combat begins. " +
            s.focus +
            " Focus from Victories; 1 ancestry surge.",
        );
        break;
      case "turn":
        if (!s.inCombat || s.turnTaken)
          throw Error(
            "Your turn is already recorded, or combat has not started.",
          );
        s.turnTaken = true;
        s.focus += 2;
        g.phase = "turn";
        g.used = { main: false, maneuver: false, move: false };
        g.granted = null;
        log(s, "My turn begins: +2 Focus.");
        break;
      case "watch":
        if (!s.inCombat) throw Error("No combat is running.");
        g.phase = "watch";
        log(
          s,
          "My turn ends. Resolve EoT effects and save-ends conditions at the table.",
        );
        break;
      case "round":
        if (!s.inCombat) throw Error("No combat is running.");
        s.round++;
        s.turnTaken = s.mUsed = s.aUsed = s.trig = false;
        g.used = { main: false, maneuver: false, move: false };
        g.granted = null;
        g.phase = "watch";
        log(
          s,
          "Round " + s.round + " begins. Round-limited benefits refreshed.",
        );
        break;
      case "end":
        s.inCombat = false;
        s.focus = s.surge = s.temp = 0;
        s.mark = "";
        s.turnTaken = false;
        g.phase = "rest";
        log(
          s,
          "Combat ends. Focus, surges, temporary Stamina and Mark cleared.",
        );
        break;
      case "record": {
        const id = event.id,
          a = abilities(s)[id],
          o = event.options || {},
          why = whyUnavailable(s, id);
        if (why) throw Error(why);
        if (id === "creative")
          throw Error(
            "Agree the action with your Director; adjust trackers manually.",
          );
        if (a.target && (!o.confirm || !o.target?.trim()))
          throw Error("Confirm a valid target.");
        const result = a.damage ? rollResult(s, id, o) : null;
        s.focus -= a.cost;
        g.used[a.type] = true;
        if ((id === "mark" || id === "mind") && s.stam > 0)
          s.mark = o.target.trim();
        if (g.granted === a.type) g.granted = null;
        if (id === "recover") {
          s.rec--;
          s.stam += k.heal;
        }
        if (id === "onme") {
          s.surge += 2;
          log(s, "Squad! On Me!: +2 surges for me. Each ally within 1 square gains 2 surges and +2 stability until the start of my next turn.");
        }
        if (result) {
          s.surge -= o.surges;
          if (id === "patient" && o.hold) g.used.move = true;
          if (
            s.mark.toLowerCase() === o.target.trim().toLowerCase() &&
            !s.mUsed
          ) {
            s.mUsed = true;
            s.focus++;
            log(s, "First damage to my Mark this round: +1 Focus.");
          }
          if (result.crit)
            log(
              s,
              "Critical hit: take an additional action now; use the extra-action control.",
            );
        }
        log(
          s,
          result
            ? result.say
            : a.name +
                " recorded" +
                (o.target ? " · " + o.target.trim() : "") +
                ".",
        );
        break;
      }
      case "extra":
        if (!s.inCombat || g.phase !== "turn")
          throw Error("Begin your turn before correcting its actions.");
        if (!["main", "maneuver", "move"].includes(event.slot))
          throw Error("Choose an action.");
        g.used[event.slot] = false;
        g.granted = event.slot;
        log(
          s,
          "Manual correction / granted extra action: " +
            event.slot +
            " available.",
        );
        break;
      case "trade":
        if (
          !s.inCombat ||
          g.phase !== "turn" ||
          g.used.main ||
          (s.conds.Dazed && Object.values(g.used).some(Boolean)) ||
          !["maneuver", "move"].includes(event.slot)
        )
          throw Error("An available main action is required.");
        g.used.main = true;
        g.used[event.slot] = false;
        g.granted = event.slot;
        log(s, "Traded main action for an extra " + event.slot + ".");
        break;
      case "markHit":
        if (!s.inCombat || !s.mark || s.mUsed)
          throw Error("Needs your Mark and an unused round gain.");
        s.mUsed = true;
        s.focus++;
        log(s, "First damage to my Mark this round: +1 Focus.");
        break;
      case "allyHeroic":
        if (!s.inCombat || s.aUsed)
          throw Error("This round gain is already used.");
        s.aUsed = true;
        s.focus++;
        log(s, "Ally within 10 used a heroic ability: +1 Focus.");
        break;
      case "parry":
        if (!s.inCombat || s.trig || s.conds.Dazed || s.stam <= -k.wind)
          throw Error("Your triggered action is unavailable.");
        if (event.focus && s.focus < 1) throw Error("Needs 1 Focus.");
        if (s.conds.Slowed) throw Error("Slowed: you cannot shift, so Parry cannot move you.");
        s.trig = true;
        if (event.focus) s.focus--;
        log(
          s,
          event.focus
            ? "Parry (1 Focus): reach 3, shift up to 2; the target takes half the damage if you end next to them."
            : "Parry: shift 1; the target takes half the damage if it is you or you end next to them.",
        );
        break;
      case "superiority":
        // Melee Superiority's Mark benefit: a free triggered action, so it
        // does not use the once-per-round triggered action (s.trig).
        if (!hasAbility(s, "Melee Superiority"))
          throw Error("Melee Superiority is a 2nd-level Vanguard feature.");
        if (!s.inCombat || !s.mark || s.focus < 2 || s.conds.Dazed)
          throw Error("Needs your Mark, 2 Focus and no Dazed condition.");
        s.focus -= 2;
        log(
          s,
          "Melee Superiority: spent 2 Focus for a melee free strike against " +
            s.mark +
            " as it tried to move or shift within reach.",
        );
        break;
      case "nodying":
        if (!hasAbility(s, "No Dying on My Watch"))
          throw Error("No Dying on My Watch was not chosen at 2nd level.");
        if (!s.inCombat || s.trig || s.conds.Dazed || s.stam <= -k.wind)
          throw Error("Your triggered action is unavailable.");
        if (s.focus < 5) throw Error("Needs 5 Focus.");
        s.trig = true;
        s.focus -= 5;
        log(
          s,
          "No Dying on My Watch (5 Focus): moved toward the ally, who can spend a Recovery and gains 5 temporary Stamina per enemy I came adjacent to. Might roll: frightened of that ally if Reason is below 0 / 1 / 2.",
        );
        break;
      case "levelUp": {
        const p = progress(s),
          perk = typeof event.perk === "string" ? event.perk.trim() : "";
        if (s.inCombat) throw Error("Level up during a respite, outside combat.");
        if (!p.ready)
          throw Error("Level " + p.next + " needs " + p.needed + " XP; you have " + s.xp + ".");
        if (!p.supported)
          throw Error("This companion can record levels up to " + MAX_SUPPORTED_LEVEL + " so far.");
        if (!perk || perk.length > 200) throw Error("Choose a perk.");
        if (!Object.hasOwn(LEVEL2_ABILITIES, event.ability))
          throw Error("Choose a 2nd-level Vanguard ability.");
        const before = k.max;
        s.level = 2;
        s.stam += vitals(s).max - before;
        s.characterChoices.perks.push(perk);
        for (const name of ["Melee Superiority", event.ability])
          if (!s.characterChoices.abilities.includes(name))
            s.characterChoices.abilities.push(name);
        log(
          s,
          "Reached level 2: +" + TACTICIAN.perLevel + " Stamina, perk " + perk + ", Melee Superiority and " + event.ability + ".",
        );
        break;
      }
      case "perk":
        if (!s.inCombat || !s.mark || s.focus < 1 || s.conds.Dazed)
          throw Error("Needs a Mark, 1 Focus and a free triggered action.");
        s.focus--;
        log(
          s,
          "Mark benefit: spent 1 Focus. Resolve the selected benefit with the attacker.",
        );
        break;
      case "health": {
        const n = event.amount;
        if (!Number.isSafeInteger(n) || n < 1 || n > 9999)
          throw Error("Enter a positive whole number, up to 9999.");
        if (event.kind === "damage") {
          const absorbed = Math.min(s.temp, n);
          s.temp -= absorbed;
          s.stam -= n - absorbed;
        } else if (event.kind === "heal") s.stam += n;
        else if (event.kind === "loss") s.stam -= n;
        else if (event.kind === "temp") s.temp = Math.max(s.temp, n);
        else
          throw Error(
            "Choose damage, healing, direct loss or temporary Stamina.",
          );
        log(s, event.kind + ": " + n + ".");
        break;
      }
      case "respite":
        if (s.inCombat || s.stam <= -k.wind) throw Error("Finish combat before recording a respite. A respite cannot revive a dead hero.");
        s.xp += s.vict;
        s.vict = 0;
        s.stam = k.max;
        s.rec = TACTICIAN.recoveries;
        log(s, "Completed a 24-hour respite: Stamina and Recoveries restored; Victories converted to XP. Kits can now be changed.");
        break;
      case "grantedRecovery":
        if (s.rec < 1 || s.stam >= k.max || s.stam <= -k.wind) throw Error("You need a Recovery and missing Stamina; a Recovery cannot revive a dead hero.");
        s.rec--; s.stam += k.heal;
        log(s, "Ability-granted Recovery: spent 1 and regained up to " + k.heal + " Stamina.");
        break;
      case "recovery":
        if (s.inCombat || s.rec < 1 || s.stam <= -k.wind || s.stam >= k.max)
          throw Error("Cannot spend a Recovery now.");
        s.rec--;
        s.stam += k.heal;
        log(s, "Spent one Recovery; regained up to " + k.heal + " Stamina.");
        break;
      case "condition":
        if (!Object.hasOwn(CONDITIONS, event.name))
          throw Error("Unknown condition.");
        if (event.duration === "clear") delete s.conds[event.name];
        else if (["save", "eot"].includes(event.duration))
          s.conds[event.name] = event.duration;
        else throw Error("Choose a duration.");
        log(s, event.name + ": " + event.duration + ".");
        break;
      case "adjust":
        if (
          !["focus", "surge", "rec", "vict", "tok"].includes(event.key) ||
          !Number.isInteger(event.delta) ||
          Math.abs(event.delta) > 5
        )
          throw Error("Invalid adjustment.");
        s[event.key] += event.delta;
        log(
          s,
          "Adjusted " +
            event.key +
            " " +
            (event.delta > 0 ? "+" : "") +
            event.delta +
            ".",
        );
        break;
      case "set": {
        const limits={stam:[-k.wind,k.max],temp:[0,1000000],focus:[0,1000000],surge:[0,1000000],rec:[0,TACTICIAN.recoveries],tok:[0,1000000],vict:[0,1000000],wealth:[0,1000000],renown:[0,1000000],xp:[0,1000000],projectPoints:[0,1000000]};
        const limit=limits[event.key];
        if(!limit||!Number.isSafeInteger(event.value)||event.value<limit[0]||event.value>limit[1])throw Error('Enter a whole number between '+(limit?limit.join(' and '):'the allowed limits')+'.');
        s[event.key]=event.value;log(s,'Set '+event.key+' to '+event.value+'.');break;
      }
      case 'prerequisite': {
        const project=s.projects[event.index], item=project?.prerequisites?.[event.requirement];
        if(!Number.isInteger(event.index)||!Number.isInteger(event.requirement)||!item||typeof event.met!=='boolean')throw Error('Invalid prerequisite.');
        item.met=event.met;log(s,(event.met?'Met':'Unmet')+' prerequisite: '+item.text);break;
      }
      case 'allocateProject': {
        const project=s.projects[event.index], amount=event.amount;
        if(!Number.isInteger(event.index)||!project||!Number.isSafeInteger(amount)||amount<=0||amount>s.projectPoints)throw Error('Enter an amount within your unspent project points.');
        if(project.g<=0||amount>project.g-project.p||project.status==='completed')throw Error('Set a project goal and allocate no more than its remaining points.');
        project.p+=amount;s.projectPoints-=amount;project.status=project.p>=project.g?'completed':'active';
        log(s,'Allocated '+amount+' project points to '+project.n+'.');break;
      }
      case "list": {
        const schemas={projects:{n:'text',p:'number',g:'number',d:'text',status:'text'},items:{n:'text',c:'number',d:'text'},gear:{n:'text',d:'text'}};
        const schema=schemas[event.key];if(!schema)throw Error('Unknown list.');
        if(event.operation==='add'){if(s[event.key].length>=500)throw Error('List is full.');s[event.key].push(Object.fromEntries(Object.entries(schema).map(([k,type])=>[k,k==='status'?'planned':type==='text'?'':0])));}
        else {if(!Number.isInteger(event.index)||!s[event.key][event.index])throw Error('Unknown row.');
          if(event.operation==='remove')s[event.key].splice(event.index,1);
          else if(event.operation==='save'){const row={...s[event.key][event.index]};for(const [key,type] of Object.entries(schema)){const value=event.row[key] ?? (key==='d'?'':key==='status'?'active':undefined);if(key==='status'&&!['planned','active','completed'].includes(value))throw Error('Invalid project status.');if(type==='text'&&(typeof value!=='string'||value.length>20000))throw Error('Invalid text.');if(type==='number'&&(!Number.isSafeInteger(value)||value<0||value>1000000))throw Error('Use a nonnegative whole number.');row[key]=value;}if(event.key==='projects' && event.row.prerequisitesText !== undefined){
            const text=event.row.prerequisitesText;if(typeof text!=='string')throw Error('Invalid prerequisites.');
            const entries=[...new Set(text.split('\n').map(t=>t.trim()).filter(Boolean))];
            if(entries.length>100||entries.some(t=>t.length>500))throw Error('Use up to 100 prerequisites, each at most 500 characters.');
            row.prerequisites=entries.map(text=>({text,met:(row.prerequisites||[]).find(r=>r.text===text)?.met||false}));
          }s[event.key][event.index]=row;}
          else throw Error('Unknown list operation.');
        }
        log(s,'Updated '+event.key+'.');break;
      }
      case "kit":
        if (s.inCombat || !Object.hasOwn(KITS, event.kit))
          throw Error("Change kits after a respite, outside combat.");
        s.kit2 = event.kit;
        log(s, "Kit selected after respite: " + KITS[event.kit].name + ".");
        break;
      case "notes":
        if (typeof event.text !== "string" || event.text.length > 20000)
          throw Error("Notes are too long.");
        g.notes = event.text;
        break;
      case "lesson":
        g.lesson = Math.min(5, g.lesson + 1);
        break;
      default:
        throw Error("Unknown event.");
    }
    return normalize(s);
  }
  function origin(id,s){
    if(['advance','disengage','recover','defend','creative','freestrike'].includes(id))return {scope:'everyone',label:'Everyone',detail:'A general action. Your stats and kit may change its numbers.'};
    if(id==='patient')return {scope:'hero',label:'Your kit · Sniper',detail:'A signature ability from Sniper. It is not a basic action every hero gets.'};
    if(id==='melee')return {scope:'hero',label:'Your kit · '+KITS[s.kit2].name,detail:'A signature ability from your selected melee kit.'};
    if(id==='onme')return {scope:'hero',label:'Your subclass · Vanguard',detail:'Your 2nd-level Vanguard heroic ability.'};
    return {scope:'hero',label:'Your class · Tactician',detail:'A Tactician feature or ability selected for Aravinthaya.'};
  }
  function breakdown(s,id,ranged=false){
    const mountain=s.kit2==='mountain', panther=s.kit2==='panther', heavy=mountain||panther;
    if(id==='patient')return {base:[3,6,9],stat:[2,2,2],kit:[0,0,4],treasure:[0,0,0],kitName:'Sniper'};
    if(id==='melee')return {base:mountain?[3,5,9]:[3,6,9],stat:[2,2,2],kit:heavy?[0,0,4]:[2,2,2],treasure:heavy?[1,1,1]:[0,0,0],kitName:KITS[s.kit2].name};
    if(id==='mind')return {base:[4,6,10],stat:[2,2,2],kit:ranged?[0,0,4]:heavy?[0,0,4]:[2,2,2],treasure:!ranged&&heavy?[1,1,1]:[0,0,0],kitName:ranged?'Sniper':KITS[s.kit2].name};
    if(id==='freestrike')return ranged?{base:[2,4,6],stat:[2,2,2],kit:[0,0,4],treasure:[0,0,0],kitName:'Sniper'}:{base:[2,5,7],stat:[2,2,2],kit:heavy?[0,0,4]:[2,2,2],treasure:heavy?[1,1,1]:[0,0,0],kitName:KITS[s.kit2].name};
    return null;
  }
  return {
    origin,
    breakdown,
    fresh,
    validate,
    apply,
    abilities,
    whyUnavailable,
    rollResult,
    KITS,
    CONDITIONS,
    vitals,
    levelForXp,
    progress,
    hasAbility,
    XP_LEVELS,
    TACTICIAN,
    MAX_SUPPORTED_LEVEL,
    LEVEL2_ABILITIES,
    PERKS,
    PARTY,
  };
});
