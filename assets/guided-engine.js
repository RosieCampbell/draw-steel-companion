(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.DrawSteel = factory();
})(typeof window !== "undefined" ? window : this, function () {
  "use strict";
  const clone = (x) => JSON.parse(JSON.stringify(x));
  // Kit Stamina bonuses are per echelon (Heroes, Kits). Max Stamina, winded
  // and Recovery value come from vitals(); damage comes from breakdown().
  const KITS = {
    shining: { name: "Shining Armor", bonus: 12, stability: 1 },
    panther: { name: "Panther", bonus: 6, stability: 1 },
    mountain: { name: "Mountain", bonus: 9, stability: 2 },
  };
  // Heroes, Tactician Basics: 21 Stamina at 1st level, +9 per level after.
  const TACTICIAN = { stamina: 21, perLevel: 9, recoveries: 10 };
  // Heroes, Heroic Advancement table: total XP needed for levels 1–10.
  const XP_LEVELS = [0, 16, 32, 48, 64, 80, 96, 112, 128, 144];
  const MAX_SUPPORTED_LEVEL = 10;
  // Aravinthaya's characteristics at 1st level.
  const BASE_CHARACTERISTICS = { Might: 2, Agility: -1, Reason: 2, Intuition: -1, Presence: 2 };
  // Heroes, Perks: every perk by type.
  const PERKS = {
    Crafting: ["Area of Expertise", "Expert Artisan", "Handy", "Improvisation Creation", "Inspired Artisan", "Traveling Artisan"],
    Exploration: ["Brawny", "Camouflage Hunter", "Danger Sense", "Friend Catapult", "I’ve Got You!", "Monster Whisperer", "Put Your Back Into It!", "Team Leader", "Teamwork", "Wood Wise"],
    Interpersonal: ["Charming Liar", "Dazzler", "Engrossing Monologue", "Harmonizer", "Lie Detector", "Open Book", "Pardon My Friend", "Power Player", "So Tell Me …", "Spot the Tell"],
    Intrigue: ["Criminal Contacts", "Forgettable Face", "Gum Up the Works", "Lucky Dog", "Master of Disguise", "Slipped Lead"],
    Lore: ["But I Know Who Does", "Eidetic Memory", "Expert Sage", "I’ve Read About This Place", "Linguist", "Polymath", "Specialist", "Traveling Sage"],
    Supernatural: ["Arcane Trick", "Creature Sense", "Familiar", "Invisible Force", "Psychic Whisper", "Ritualist", "Thingspeaker"],
  };
  // Heelcutter, as first recorded from the player's treasure card (September 2026).
  const HEELCUTTER = "Campaign heavy-weapon axe: +1 rolled damage when wielded with a heavy-weapon kit (Mountain or Panther). Against giants: a tier 3 outcome knocks them prone, and you escape their grabs automatically.";
  // One-line reminders for perks the player has chosen (Heroes, Perks;
  // condensed). Other perks point to the book.
  const PERK_NOTES = {
    "Expert Sage": "From your Sage career. On a crafting or research project test that uses a lore skill, roll twice and use either roll.",
    "Lie Detector": "When another creature tells you something, spend 1 hero token (the party’s shared pool) to learn whether it told any knowing lies. If it did, you learn which parts were lies, but not what the truth is.",
  };
  // Titles (Heroes, Titles; condensed), stored as "Title: Benefit".
  const TITLE_NOTES = {
    "Monster Bane: Beast Bane": "Creatures with the Animal keyword take a bane on strikes against you. Earned by defeating a leader or solo creature with Reason −2 or lower.",
  };
  function titleNote(name) {
    return TITLE_NOTES[name] || "See Heroes, Titles.";
  }
  function perkGroup(name) {
    return Object.keys(PERKS).find((g) => PERKS[g].includes(name)) || "";
  }
  function perkNote(name) {
    return PERK_NOTES[name] || "See Heroes, Chapter 7: Perks.";
  }
  // Heroes, Tests: every skill by group.
  const SKILLS = {
    Crafting: ["Alchemy", "Architecture", "Blacksmithing", "Carpentry", "Cooking", "Fletching", "Forgery", "Jewelry", "Mechanics", "Tailoring"],
    Exploration: ["Climb", "Drive", "Endurance", "Gymnastics", "Heal", "Jump", "Lift", "Navigate", "Ride", "Swim"],
    Interpersonal: ["Brag", "Empathize", "Flirt", "Gamble", "Handle Animals", "Interrogate", "Intimidate", "Lead", "Lie", "Music", "Perform", "Persuade", "Read Person"],
    Intrigue: ["Alertness", "Conceal Object", "Disguise", "Eavesdrop", "Escape Artist", "Hide", "Pick Lock", "Pick Pocket", "Sabotage", "Search", "Sneak", "Track"],
    Lore: ["Criminal Underworld", "Culture", "History", "Magic", "Monsters", "Nature", "Psionics", "Religion", "Rumors", "Society", "Strategy", "Timescape"],
  };
  const ANY_PERK = Object.keys(PERKS),
    EII_PERK = ["Exploration", "Interpersonal", "Intrigue"];
  // Heroes, Tactician advancement table with the Vanguard doctrine.
  const LEVELS = {
    2: { grants: ["Melee Superiority"], perk: EII_PERK, abilities: ["No Dying on My Watch", "Squad! On Me!"], choice: "2nd-level Vanguard ability" },
    3: { grants: ["Out of Position"], abilities: ["Frontal Assault", "Hit ’Em Hard!", "Rout", "Stay Strong and Focus!"], choice: "7-Focus ability" },
    4: { grants: ["Focus on Their Weaknesses", "Improved Field Arsenal"], perk: ANY_PERK, skill: true, note: "Might and Reason increase to 3. Your kit’s Stamina bonus applies twice (2nd echelon)." },
    5: { grants: ["Shake It Off", "Tactical Offensive"], abilities: ["Squad! Gear Check!", "Squad! Remember Your Training!", "Win This Day!", "You’ve Still Got Something Left"], choice: "9-Focus ability" },
    6: { grants: ["Master of Arms"], perk: EII_PERK, abilities: ["Instant Retaliation", "To Me Squad!"], choice: "6th-level Vanguard ability" },
    7: { grants: ["Heightened Focus", "Seize the Initiative", "Shock and Awe"], skill: true, note: "Each characteristic increases by 1, to a maximum of 4. Your kit’s Stamina bonus applies three times (3rd echelon)." },
    8: { grants: ["See Your Enemies Driven Before You"], perk: ANY_PERK, abilities: ["Go Now and Speed Well", "Finish Them!", "Floodgates Open", "I’ll Open and You’ll Close"], choice: "11-Focus ability" },
    9: { grants: ["Grandmaster of Arms"], abilities: ["No Escape", "That One Is Mine!"], choice: "9th-level Vanguard ability" },
    10: { grants: ["Command", "True Focus", "Warmaster"], perk: EII_PERK, skill: true, note: "Might and Reason increase to 5. Your kit’s Stamina bonus applies four times (4th echelon)." },
  };
  // Level features and abilities, condensed from Heroes in this project's
  // own words. `card` = a My turn action card; `trigger` = an Other turns entry.
  const FEATURES = {
    "Melee Superiority": { level: 2, from: "Vanguard", trigger: "superiority", text: (c) => "Your opportunity attacks drop the target’s speed to 0 until the end of the current turn. Mark benefit: when a creature marked by you tries to move or shift within reach of your melee free strike, use a free triggered action and spend 2 Focus to make a melee free strike against it." },
    "No Dying on My Watch": { level: 2, from: "Vanguard", trigger: "nodying", text: (c, p) => "Triggered · 5 Focus · ranged 15 (5 + Sniper’s 10) · one enemy who just damaged an ally. Move up to your speed toward that ally. They can spend a Recovery and gain 5 temporary Stamina per enemy you came adjacent to. Then a Might power roll: the target is frightened of that ally (save ends) if its Reason is below " + p.join(" / ") + " by tier." },
    "Squad! On Me!": { level: 2, from: "Vanguard", card: "onme", text: (c) => "Maneuver · 5 Focus · 1 burst · you and each ally in it. Until the start of your next turn each target adds your Might (" + c.Might + ") to stability, and each target gains 2 surges." },
    "Out of Position": { level: 3, from: "Tactician", trigger: "outOfPosition", text: () => "When an encounter starts, even if you are surprised, use a free triggered action to Mark one enemy in your line of effect. Then slide it up to 3 squares, ignoring stability. The slide can’t harm it, leave it dying or give it a condition or other negative effect." },
    "Frontal Assault": { level: 3, from: "Tactician", card: "frontal", text: () => "Maneuver · 7 Focus · self. Until the encounter ends or you are dying: the first time on a turn that you or an ally damages your Mark, the attacker can push it up to 2 squares and then shift up to 2. An ally who Charges your Mark can use a melee strike signature or heroic ability instead of a melee free strike." },
    "Hit ’Em Hard!": { level: 3, from: "Tactician", card: "hitem", text: () => "Maneuver · 7 Focus · self. Until the encounter ends or you are dying: whenever you or an ally damages your Mark, the attacker gains 2 surges they can use at once." },
    "Rout": { level: 3, from: "Tactician", card: "rout", text: (c, p) => "Maneuver · 7 Focus · self. Until the encounter ends or you are dying: whenever you or an ally damages your Mark and its Reason is below " + p[1] + " (average potency), it is frightened of the attacker (save ends)." },
    "Stay Strong and Focus!": { level: 3, from: "Tactician", card: "staystrong", text: () => "Maneuver · 7 Focus · self. Until the encounter ends or you are dying: whenever you or an ally damages your Mark, the attacker can spend a Recovery." },
    "Focus on Their Weaknesses": { level: 4, from: "Tactician", text: () => "The first time each round that you or an ally damages your Mark, you gain 2 Focus instead of 1." },
    "Improved Field Arsenal": { level: 4, from: "Tactician", text: () => "Your kit signature abilities (Patient Shot and your melee kit’s signature) and free strikes with your kit weapons gain an edge. The roller adds it for you." },
    "Shake It Off": { level: 5, from: "Vanguard", trigger: "shake", text: () => "Free maneuver: lose 1d6 Stamina to ignore a consequence of a test, or to end one effect on you that ends on a save or at the end of your turn. Each adjacent ally can do the same for themselves as a free maneuver." },
    "Tactical Offensive": { level: 5, from: "Vanguard", text: () => "When you use Charge against a creature marked by you, you can use a signature or heroic ability with the Melee and Strike keywords instead of a melee free strike." },
    "Squad! Gear Check!": { level: 5, from: "Tactician", card: "gearcheck", text: (c) => "Main action · 9 Focus · melee 1 · one creature. Might power roll: 9 / 13 / 18 + Might (" + c.Might + ") damage, plus your kit bonus. You and each ally adjacent to the target gain 10 temporary Stamina." },
    "Squad! Remember Your Training!": { level: 5, from: "Tactician", card: "training", text: () => "Main action · 9 Focus · ranged 10 · you and two allies. Each target gains 1 surge and can use a signature ability with a double edge." },
    "Win This Day!": { level: 5, from: "Tactician", card: "windays", text: () => "Main action · 9 Focus · 3 burst · you and each ally in it. Each target gains 2 surges, and can spend a Recovery, end every condition and effect on themselves, and stand up if prone." },
    "You’ve Still Got Something Left": { level: 5, from: "Tactician", card: "stillgot", text: (c) => "Main action · 9 Focus · ranged 10 · one ally. They use a heroic ability with the Strike keyword as a free triggered action. It deals " + c.Reason + " extra damage (your Reason) and costs " + (1 + c.Reason) + " less of their Heroic Resource (minimum 0)." },
    "Master of Arms": { level: 6, from: "Tactician", text: () => "With your kit signature abilities and kit-weapon free strikes, you can cancel one bane, or turn a double bane into a single bane. The roller applies it for you." },
    "Instant Retaliation": { level: 6, from: "Vanguard", trigger: "instant", text: (c, p) => "Free triggered · 9 Focus · melee 1 · one ally. Trigger: a creature damages the ally. The ally takes half the damage. Then a Might power roll against the attacker: dazed (save ends) if its Agility is below " + p.join(" / ") + " by tier." },
    "To Me Squad!": { level: 6, from: "Vanguard", card: "tomesquad", text: (c, p) => "Main action · 9 Focus · Charge, melee 1, one creature. Might power roll: 6 / 9 / 13 + Might (" + c.Might + ") damage, plus your kit bonus. Tier 1: one ally within 10 can Charge as a free triggered action, using a melee strike signature ability instead of a free strike. Tier 2: the same, and their ability gains an edge. Tier 3: two allies can, with the edge. If the target takes two or more of these strikes and its Reason is below " + p[2] + ", it is dazed (save ends)." },
    "Heightened Focus": { level: 7, from: "Tactician", text: () => "You gain 3 Focus at the start of each of your combat turns instead of 2." },
    "Seize the Initiative": { level: 7, from: "Tactician", text: () => "If you aren’t surprised when combat begins, your side goes first. If an enemy has an ability that also lets their side go first, roll as usual." },
    "Shock and Awe": { level: 7, from: "Vanguard", text: () => "Once in each montage test or negotiation, you can automatically succeed on a test that uses an interpersonal skill. You can also persuade a group of people to help with a crafting project: if they are present at a respite, make a crafting project roll as well as another respite activity." },
    "See Your Enemies Driven Before You": { level: 8, from: "Vanguard", trigger: "driven", text: (c) => "Mark benefit: when you or an ally makes a melee strike against your Mark, spend 2 Focus. The attacker can push the target up to " + c.Reason + " squares (your Reason), then shift up to " + c.Reason + ", ending adjacent to it." },
    "Go Now and Speed Well": { level: 8, from: "Tactician", card: "gonow", text: () => "Main action · 11 Focus · ranged 10 · you or one ally. The target gains 2 surges and uses a signature or heroic ability as a free triggered action. It has a double edge, ignores damage immunity, and its potencies are 1 higher." },
    "Finish Them!": { level: 8, from: "Tactician", trigger: "finish", text: () => "Free triggered · 11 Focus · ranged 10 · one creature. Trigger: a creature that isn’t a leader or solo becomes winded. It is killed, and whoever made it winded can spend a Recovery." },
    "Floodgates Open": { level: 8, from: "Tactician", card: "floodgates", text: () => "Main action · 11 Focus · ranged 10 · three allies. Each gains 1 surge and uses a signature ability as a free triggered action, with an edge and potencies 1 higher." },
    "I’ll Open and You’ll Close": { level: 8, from: "Tactician", card: "illopen", text: (c) => "Main action · 11 Focus · melee 1 or ranged 15 (5 + Sniper’s 10) · one creature. Might power roll: 6 / 10 / 14 + Might (" + c.Might + ") damage, plus your kit bonus. Then one ally within 10 can use a heroic ability against the target as a free triggered action without spending Heroic Resource, if they have enough to pay for it. If the target drops to 0 Stamina first, they can choose another target." },
    "Grandmaster of Arms": { level: 9, from: "Tactician", text: () => "Your kit signature abilities and kit-weapon free strikes automatically get a tier 3 outcome. Still roll: a natural 19–20 is a critical hit." },
    "No Escape": { level: 9, from: "Vanguard", card: "noescape", text: (c) => "Main action · 11 Focus · Charge, melee 1, one creature. Mark the target, then a Might power roll: 11 / 16 / 21 + Might (" + c.Might + ") damage, plus your kit bonus. As part of Charge, enemies’ spaces aren’t difficult terrain for you, and you can slide each creature you move through 1 square out of your path." },
    "That One Is Mine!": { level: 9, from: "Vanguard", card: "thatone", text: (c) => "Main action · 11 Focus · melee 1 or ranged 15 (5 + Sniper’s 10) · one creature. Mark the target, then a Might power roll: 8 / 13 / 17 + Might (" + c.Might + ") damage, plus your kit bonus. Until the encounter ends or you are dying, you can use a signature or heroic ability instead of a free strike against any creature marked by you." },
    "Command": { level: 10, from: "Tactician", text: () => "An epic resource. Each time you finish a respite, gain Command equal to the XP you gained. Spend it on your abilities as if it were Focus. When you or an ally deals rolled damage to your Mark, spend 1 Command as a free triggered action to raise the outcome one tier. When your Mark makes an ability roll, spend 1 to lower its outcome one tier. Command lasts until spent." },
    "True Focus": { level: 10, from: "Tactician", text: () => "You gain 4 Focus at the start of each of your combat turns instead of 3." },
    "Warmaster": { level: 10, from: "Tactician", text: () => "Whenever you or an ally makes an ability roll against your Mark, they roll three dice and choose two. An ally’s heroic ability that targets your Mark costs 2 less Heroic Resource (minimum 1)." },
  };
  // Other turns entries for features that react to the table.
  const TRIGGERS = {
    outOfPosition: { feature: "Out of Position", cost: 0, free: true, target: true, when: "The encounter has just started" },
    superiority: { feature: "Melee Superiority", cost: 2, free: true, mark: true, when: "Your Mark tries to move or shift within your melee reach" },
    driven: { feature: "See Your Enemies Driven Before You", cost: 2, mark: true, when: "You or an ally makes a melee strike against your Mark" },
    nodying: { feature: "No Dying on My Watch", cost: 5, trig: true, when: "An enemy within 15 squares damages an ally" },
    instant: { feature: "Instant Retaliation", cost: 9, free: true, when: "A creature damages an adjacent ally" },
    finish: { feature: "Finish Them!", cost: 11, free: true, when: "A creature that isn’t a leader or solo becomes winded" },
  };
  // Base damage of abilities that use a weapon; Might and kit bonuses are added.
  const DAMAGE = {
    patient: { base: [3, 6, 9], reach: "ranged" },
    melee: { base: (s) => (s.kit2 === "mountain" ? [3, 5, 9] : [3, 6, 9]), reach: "melee" },
    mind: { base: [4, 6, 10], reach: "either" },
    freestrike: { base: [2, 5, 7], rangedBase: [2, 4, 6], reach: "either" },
    gearcheck: { base: [9, 13, 18], reach: "melee" },
    tomesquad: { base: [6, 9, 13], reach: "melee" },
    illopen: { base: [6, 10, 14], reach: "either" },
    noescape: { base: [11, 16, 21], reach: "melee" },
    thatone: { base: [8, 13, 17], reach: "either" },
  };
  const KIT_ABILITIES = ["patient", "melee", "freestrike"];
  function echelon(level) {
    return level >= 10 ? 4 : level >= 7 ? 3 : level >= 4 ? 2 : 1;
  }
  function characteristics(s) {
    const level = s.level || 1,
      c = { ...BASE_CHARACTERISTICS };
    if (level >= 4) c.Might = Math.max(c.Might, 3), (c.Reason = Math.max(c.Reason, 3));
    if (level >= 7) for (const k of Object.keys(c)) c[k] = Math.min(4, c[k] + 1);
    if (level >= 10) c.Might = Math.max(c.Might, 5), (c.Reason = Math.max(c.Reason, 5));
    return c;
  }
  // Tactician potencies use Reason: weak R − 2, average R − 1, strong R.
  function potency(s) {
    const r = characteristics(s).Reason;
    return [r - 2, r - 1, r];
  }
  // Patient Shot and Pain for Pain add extra damage equal to your Might or
  // Agility (your choice), so use the higher.
  function kitExtra(s) {
    const c = characteristics(s);
    return Math.max(c.Might, c.Agility);
  }
  function surgeDamage(s) {
    return Math.max(...Object.values(characteristics(s)));
  }
  function vitals(s) {
    const level = s.level || 1,
      max = TACTICIAN.stamina + TACTICIAN.perLevel * (level - 1) + KITS[s.kit2].bonus * echelon(level);
    return { max, wind: Math.floor(max / 2), heal: Math.floor(max / 3), level };
  }
  function turnFocus(s) {
    return hasAbility(s, "True Focus") ? 4 : hasAbility(s, "Heightened Focus") ? 3 : 2;
  }
  function markFocus(s) {
    return hasAbility(s, "Focus on Their Weaknesses") ? 2 : 1;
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
  // A level feature counts only once it is recorded and the level is reached.
  function hasAbility(s, name) {
    const f = FEATURES[name];
    return (s.level || 1) >= (f ? f.level : 1) && s.characterChoices.abilities.includes(name);
  }
  function featureText(s, name) {
    return FEATURES[name].text(characteristics(s), potency(s));
  }
  function weapon(s, ranged) {
    const heavy = s.kit2 === "mountain" || s.kit2 === "panther";
    return ranged
      ? { kit: [0, 0, 4], treasure: [0, 0, 0], kitName: "Sniper" }
      : { kit: heavy ? [0, 0, 4] : [2, 2, 2], treasure: heavy ? [1, 1, 1] : [0, 0, 0], kitName: KITS[s.kit2].name };
  }
  function breakdown(s, id, ranged = false) {
    const d = DAMAGE[id];
    if (!d) return null;
    const r = d.reach === "ranged" || (d.reach === "either" && ranged),
      base = typeof d.base === "function" ? d.base(s) : r && d.rangedBase ? d.rangedBase : d.base,
      m = characteristics(s).Might,
      w = weapon(s, r);
    return { base, stat: [m, m, m], kit: w.kit, treasure: w.treasure, kitName: w.kitName };
  }
  function damage(s, id, ranged = false) {
    const b = breakdown(s, id, ranged);
    return b ? b.base.map((n, i) => n + b.stat[i] + b.kit[i] + b.treasure[i]) : null;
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
      stam: 30,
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
      command: 0,
      projectPoints: 195,
      characterChoices: {perks:['Expert Sage'],titles:['Monster Bane: Beast Bane'],advances:[],skills:['Strategy','Timescape','Gamble','Rumors','Lead','Flirt','Navigate','Gymnastics','Alertness'],languages:['Axiomatic','Caelian','Zaliac'],abilities:['Mark','Strike Now!','Parry','Battle Cry','This Is What We Planned For'],ancestry:'Memonek',career:'Sage',subclass:'Vanguard',culture:{environment:'Nomadic',organization:'Communal',upbringing:'Academic'}},
      conds: {},
      projects: [],
      items: [],
      gear: [
        {
          n: "Heelcutter",
          d: HEELCUTTER,
        },
      ],
      kit2: "mountain",
      inCombat: false,
      round: 0,
      turnTaken: false,
      mUsed: false,
      aUsed: false,
      trig: false,
      mark: "",
      lasting: [],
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
    // Aravinthaya earned Monster Bane in August 2026 and took Beast Bane.
    if(choices.titles===undefined)choices.titles=['Monster Bane: Beast Bane'];
    // The Sage career's lore perk (Expert Sage) was missing from early saves.
    if(choices.career==='Sage'&&!choices.perks.includes('Expert Sage')&&!choices.perks.some(p=>PERKS.Lore.includes(p)&&!choices.advances.some(r=>r.perk===p)))choices.perks.unshift('Expert Sage');
    if(choices.advances===undefined)choices.advances=[];
    if(!Array.isArray(choices.advances)||choices.advances.length>10||choices.advances.some(r=>!r||typeof r!=='object'||!Number.isInteger(r.level)||r.level<2||r.level>10||['perk','skill','ability'].some(k=>r[k]!==undefined&&(typeof r[k]!=='string'||r[k].length>200))))throw Error('Invalid character choices.');
    if(!Array.isArray(s.lasting)||s.lasting.length>20||s.lasting.some(v=>typeof v!=='string'||v.length>200))throw Error('Invalid lasting effects.');
    for(const key of ['perks','titles','skills','languages','abilities']) if(!Array.isArray(choices[key])||choices[key].length>100||choices[key].some(v=>typeof v!=='string'||v.length>200))throw Error('Invalid character choices.');
    for(const key of ['ancestry','career','subclass'])if(typeof choices[key]!=='string'||choices[key].length>200)throw Error('Invalid character choices.');
    // December 2026: culture recorded from the original character sheet.
    if(!choices.culture||typeof choices.culture!=='object'||Array.isArray(choices.culture))choices.culture={environment:'Nomadic',organization:'Communal',upbringing:'Academic'};
    for(const key of ['environment','organization','upbringing'])if(typeof choices.culture[key]!=='string'||choices.culture[key].length>200)throw Error('Invalid character choices.');
    // December 2026: Aravinthaya switched doctrine from Mastermind to Vanguard.
    // Vanguard's interpersonal skill is Gamble. Aravinthaya kept Timescape and
    // dropped Society (a Sage career skill) to make room; Overwatch became Parry.
    // December 2026: the 3-Focus ability changed from Squad! Forward! to Battle Cry.
    choices.abilities=choices.abilities.map(v=>v==='Squad! Forward!'?'Battle Cry':v);
    // December 2026: the 5-Focus ability changed from Mind Game to This Is What We Planned For.
    choices.abilities=choices.abilities.map(v=>v==='Mind Game'?'This Is What We Planned For':v);
    if(choices.subclass==='Mastermind'){
      choices.subclass='Vanguard';
      choices.skills=choices.skills.map(v=>v==='Society'?'Gamble':v);
      if(!choices.skills.includes('Gamble'))choices.skills.push('Gamble');
    }else if(choices.subclass==='Vanguard'&&choices.skills.includes('Society')&&choices.skills.includes('Gamble')&&!choices.skills.includes('Timescape')&&!choices.advances.some(r=>r.skill==='Society')){
      // Saves from the first Vanguard update dropped Timescape instead of Society.
      choices.skills=choices.skills.map(v=>v==='Society'?'Timescape':v);
    }
    if(choices.subclass==='Vanguard'){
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
          !Object.hasOwn(CONDITIONS, k) || !["eot", "save", "until"].includes(v),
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
      if (item.n === 'Heelcutter' && (item.d === 'Campaign heavy weapon; +1 damage included in Mountain numbers.' || item.d === 'Campaign heavy weapon; +1 rolled damage when wielded with a heavy-weapon kit, such as Panther or Mountain.'))
        item.d = HEELCUTTER;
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
      "command",
      "projectPoints",
      "round",
    ])
      s[key] = Math.max(0, s[key]);
    // Mark and "until you are dying" effects end when you are dying.
    if (s.stam <= 0) (s.mark = ""), (s.lasting = []);
    if (!s.inCombat) s.guide.phase = "rest";
    return s;
  }
  function log(s, text) {
    const d = new Date(),
      pad = (n) => String(n).padStart(2, "0"),
      stamp =
        d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) +
        " " + d.getHours() + ":" + pad(d.getMinutes());
    s.guide.log.unshift(stamp + " · " + text);
    s.guide.log = s.guide.log.slice(0, 30);
  }
  function abilities(s) {
    const v = vitals(s),
      c = characteristics(s),
      p = potency(s),
      free = damage(s, "freestrike"),
      bow = damage(s, "freestrike", true);
    const list = {
      mark: {
        name: "Mark a foe",
        type: "maneuver",
        cost: 0,
        range: "10 squares",
        intent: "help",
        blurb: "Point out the enemy your party should focus on.",
        detail:
          "You and allies within your line of effect gain an edge against this creature while it is also within your line of effect. Mark ends if you mark another target, become dying, or the encounter ends. When your Mark drops to 0 Stamina, you can mark a new target within 10 as a free triggered action.",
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
          "If you do not use your move action this turn, add " + kitExtra(s) + " damage (your Might). An adjacent enemy gives your ranged strike a bane.",
        target: true,
        reach: "ranged",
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
            ? "Includes Heelcutter. Add " + kitExtra(s) + " damage (your Might) if the target damaged you since the end of your last turn."
            : "The target is taunted by you until the end of its next turn.",
        target: true,
        reach: "melee",
      },
      freestrike: {
        name: "Free Strike",
        type: "main",
        cost: 0,
        range: "Adjacent or 15 squares",
        intent: "hurt",
        blurb: "A basic attack. Opportunity attacks and Charge use it too.",
        detail:
          "Melee damage " + free.join(" / ") + " with " + KITS[s.kit2].name + "; bow " + bow.join(" / ") + " at range 15. These include Might and your kits. An opportunity attack is a free triggered action: it doesn’t use your one triggered action, but Dazed prevents it. On your own turn your signature abilities usually hit harder.",
        target: true,
        reach: "either",
      },
      mind: {
        name: "Mind Game",
        type: "main",
        cost: 5,
        range: "Adjacent or 15 squares",
        intent: "hurt",
        blurb: "Mark, strike, and try to weaken a dangerous enemy.",
        detail:
          "Marks before the roll. Reason below " + p.join(" / ") + " by tier: weakened (save ends). Before your next turn, the first ally to damage any of your Marks may spend one of their own Recoveries, no action required.",
        target: true,
        reach: "either",
        marks: true,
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
      battlecry: {
        name: "Battle Cry",
        type: "maneuver",
        cost: 3,
        range: "10 squares",
        intent: "help",
        blurb: "Rally three allies: each gains 1–3 surges.",
        detail:
          "Three allies within 10 squares. Reason power roll: each target gains 1 / 2 / 3 surges by tier. No damage. The allies track their own surges.",
        target: true,
        roll: "Reason",
        targetLabel: "Which three allies?",
      },
      planned: {
        name: "This Is What We Planned For",
        type: "maneuver",
        cost: 5,
        range: "10 squares",
        intent: "help",
        blurb: "Two allies who haven’t acted take their turns right after yours.",
        detail:
          "Two allies within 10 squares. Each one who hasn’t acted yet this round can take their turn immediately after yours, in any order. No roll.",
        target: true,
        targetLabel: "Which two allies?",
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
    // Heroic abilities chosen when levelling up.
    // Chosen heroic abilities appear only if they are in the saved choices.
    for (const [id, name] of [["battlecry", "Battle Cry"], ["mind", "Mind Game"], ["planned", "This Is What We Planned For"]])
      if (!s.characterChoices.abilities.includes(name)) delete list[id];
    const LEVEL_CARDS = {
      onme: { type: "maneuver", cost: 5, range: "1 burst", intent: "help", blurb: "Pull your squad together: steadier footing and 2 surges each.", after: "Recording adds your 2 surges; allies track their own." },
      frontal: { type: "maneuver", cost: 7, range: "Self", intent: "help", blurb: "Your Mark gets shoved around and allies charge it with their best strikes.", after: "Recording adds it to your lasting effects until the encounter ends or you are dying." },
      hitem: { type: "maneuver", cost: 7, range: "Self", intent: "help", blurb: "Everyone who damages your Mark gains 2 surges.", after: "Recording adds it to your lasting effects until the encounter ends or you are dying." },
      rout: { type: "maneuver", cost: 7, range: "Self", intent: "help", blurb: "Damaging your Mark can frighten it.", after: "Recording adds it to your lasting effects until the encounter ends or you are dying." },
      staystrong: { type: "maneuver", cost: 7, range: "Self", intent: "protect", blurb: "Damaging your Mark lets the attacker spend a Recovery.", after: "Recording adds it to your lasting effects until the encounter ends or you are dying." },
      gearcheck: { type: "main", cost: 9, range: "Adjacent", intent: "protect", blurb: "Strike, and you and nearby allies gain 10 temporary Stamina.", target: true, reach: "melee", after: "Recording gives you 10 temporary Stamina (it replaces a smaller amount)." },
      training: { type: "main", cost: 9, range: "10 squares", intent: "help", blurb: "You and two allies gain a surge and a double-edged signature ability.", after: "Recording adds your 1 surge. Use your own signature ability next with a double edge (choose 2 edges)." },
      windays: { type: "main", cost: 9, range: "3 burst", intent: "protect", blurb: "Everyone nearby gains 2 surges, can heal and shakes off conditions.", after: "Recording adds your 2 surges and clears your conditions. Spend your Recovery with “Spend via an ability”." },
      stillgot: { type: "main", cost: 9, range: "10 squares", intent: "help", blurb: "An ally uses a heroic strike right now, cheaper and harder-hitting.", target: true },
      tomesquad: { type: "main", cost: 9, range: "Charge · adjacent", intent: "hurt", blurb: "Charge in and bring your allies charging behind you.", target: true, reach: "melee", after: "This is a Charge: move in a straight line first. Check terrain and opportunity attacks." },
      gonow: { type: "main", cost: 11, range: "10 squares", intent: "help", blurb: "You or an ally act now with a double edge and stronger potencies.", target: true, after: "If you target yourself, add your 2 surges with the Surges + button." },
      floodgates: { type: "main", cost: 11, range: "10 squares", intent: "help", blurb: "Three allies strike at once with an edge.", target: true },
      illopen: { type: "main", cost: 11, range: "Adjacent or 15 squares", intent: "hurt", blurb: "Strike, then an ally follows up with a free heroic ability.", target: true, reach: "either", rangedRange: 15 },
      noescape: { type: "main", cost: 11, range: "Charge · adjacent", intent: "hurt", blurb: "Charge through anything to Mark and smash your foe.", target: true, reach: "melee", marks: true, after: "This is a Charge: move in a straight line first." },
      thatone: { type: "main", cost: 11, range: "Adjacent or 15 squares", intent: "hurt", blurb: "Mark and strike; your strong attacks replace free strikes against Marks.", target: true, reach: "either", marks: true, rangedRange: 5, after: "Recording adds it to your lasting effects until the encounter ends or you are dying." },
    };
    for (const [name, f] of Object.entries(FEATURES))
      if (f.card && hasAbility(s, name))
        list[f.card] = { name, ...LEVEL_CARDS[f.card], detail: featureText(s, name) + (LEVEL_CARDS[f.card].after ? " " + LEVEL_CARDS[f.card].after : "") };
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
    if (id === "recover") {
      if (s.stam <= 0) return "Not while dying.";
      if (s.rec <= 0) return "No Recoveries left.";
      if (s.stam >= vitals(s).max) return "You’re at full Stamina.";
    }
    if (
      ["advance", "disengage"].includes(id) &&
      (s.conds.Grabbed || s.conds.Restrained)
    )
      return "Speed 0: resolve your condition first.";
    if (id === "disengage" && s.conds.Slowed)
      return "Slowed: you cannot shift.";
    return "";
  }
  // A power roll that isn't a strike (Battle Cry): no damage, Mark edge,
  // kit features, surges or critical hit. Prone only affects strikes.
  function supportRoll(s, a, o) {
    if (o.surges) throw Error("Surges add damage; this ability deals none.");
    const bonus = characteristics(s)[a.roll],
      e = o.edges,
      b = Math.min(2, o.banes + (s.conds.Weakened ? 1 : 0) + (s.conds.Restrained ? 1 : 0)),
      net = e - b,
      flat = Math.abs(net) === 1 ? net * 2 : 0,
      natural = o.d1 + o.d2,
      total = natural + bonus + flat,
      tier = natural >= 19 ? 3 : Math.max(1, Math.min(3, (total <= 11 ? 1 : total <= 16 ? 2 : 3) + (Math.abs(net) === 2 ? Math.sign(net) : 0)));
    return {
      tier,
      damage: null,
      surges: tier,
      crit: false,
      markEdge: false,
      math:
        o.d1 + " + " + o.d2 + " + " + bonus + " " + a.roll +
        (flat ? " " + (flat > 0 ? "+ " : "− ") + Math.abs(flat) : "") +
        " = " + total +
        (Math.abs(net) === 2 ? " · " + (net > 0 ? "up" : "down") + " one tier" : "") +
        (natural >= 19 ? " · natural " + natural + ": tier 3" : ""),
      say: "I use " + a.name + " on " + o.target.trim() + ": each of you gains " + tier + " surge" + (tier > 1 ? "s" : "") + ".",
    };
  }
  function rollResult(s, id, o) {
    const a = abilities(s)[id];
    if (!a || (!DAMAGE[id] && !a.roll))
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
    if (a.roll) return supportRoll(s, a, o);
    const c = characteristics(s),
      p = potency(s),
      ranged = a.reach === "ranged" || (a.reach === "either" && Boolean(o.ranged)),
      marked =
        a.marks ||
        (s.mark && s.mark.toLowerCase() === o.target.trim().toLowerCase());
    const kitAbility = KIT_ABILITIES.includes(id),
      arsenal = kitAbility && hasAbility(s, "Improved Field Arsenal"),
      masterArms = kitAbility && hasAbility(s, "Master of Arms"),
      grandmaster = kitAbility && hasAbility(s, "Grandmaster of Arms");
    const markEdge = Boolean(marked && s.stam > 0 && o.markEffect),
      e = Math.min(2, o.edges + (markEdge ? 1 : 0) + (arsenal ? 1 : 0)),
      rawBanes = Math.min(
        2,
        o.banes +
          (ranged && o.adjacent ? 1 : 0) +
          (s.conds.Weakened ? 1 : 0) +
          (s.conds.Prone ? 1 : 0) +
          (s.conds.Restrained ? 1 : 0),
      ),
      b = masterArms ? Math.max(0, rawBanes - 1) : rawBanes;
    const net = e - b,
      flat = Math.abs(net) === 1 ? net * 2 : 0,
      natural = o.d1 + o.d2,
      total = natural + c.Might + flat,
      crit = natural >= 19;
    const tier = crit || grandmaster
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
        rush + (id === "patient" && o.hold ? kitExtra(s) : 0) +
        (id === "melee" && s.kit2 === "mountain" && o.hurt ? kitExtra(s) : 0),
      dealt = damage(s, id, ranged)[tier - 1] + bonus + o.surges * surgeDamage(s);
    const riders = {
      mind: " Target is marked. If its Reason is below " + p[tier - 1] + ", it is weakened (save ends). Remind the first ally to damage your Mark before your next turn that they may spend a Recovery.",
      gearcheck: " I and each ally adjacent to the target gain 10 temporary Stamina.",
      tomesquad: [
        " One ally within 10 can Charge as a free triggered action and use a melee strike signature ability instead of a free strike.",
        " One ally within 10 can Charge as a free triggered action and use a melee strike signature ability, with an edge, instead of a free strike.",
        " Two allies within 10 can Charge as a free triggered action and each use a melee strike signature ability, with an edge, instead of a free strike.",
      ][tier - 1] + " If it takes two or more of these strikes and its Reason is below " + p[2] + ", it is dazed (save ends).",
      illopen: " One ally within 10 can now use a heroic ability against it as a free triggered action without spending Heroic Resource, if they can afford it.",
      noescape: " Target is marked.",
      thatone: " Target is marked. Until the encounter ends or I am dying, I can use a signature or heroic ability instead of a free strike against my Marks.",
    };
    const rider =
      id === "melee" && s.kit2 === "shining"
        ? " The target is taunted until the end of its next turn."
        : riders[id] || "";
    const extras = [
      arsenal ? "Improved Field Arsenal edge included" : "",
      masterArms && rawBanes ? "Master of Arms cancelled a bane" : "",
      grandmaster ? "Grandmaster of Arms: automatic tier 3" : "",
    ].filter(Boolean);
    return {
      tier,
      damage: dealt,
      crit,
      markEdge,
      math:
        o.d1 +
        " + " +
        o.d2 +
        " + " +
        c.Might +
        " Might" +
        (flat ? " " + (flat > 0 ? "+ " : "− ") + Math.abs(flat) : "") +
        " = " +
        total +
        (Math.abs(net) === 2 && !grandmaster
          ? " · " + (net > 0 ? "up" : "down") + " one tier"
          : "") +
        (crit ? " · natural " + natural + ": automatic tier 3" : "") +
        (extras.length ? " · " + extras.join(" · ") : ""),
      say:
        "I use " +
        a.name +
        " on " +
        o.target.trim() +
        " and deal " +
        dealt +
        " damage." +
        rider +
        (crit
          ? " Critical hit: I can immediately take an additional action."
          : ""),
    };
  }
  function triggerUnavailable(s, id) {
    const t = TRIGGERS[id];
    if (!hasAbility(s, t.feature)) return t.feature + " isn’t one of your features.";
    if (!s.inCombat) return "Begin an encounter first.";
    if (s.stam <= -vitals(s).wind) return "This hero is dead.";
    if (s.conds.Dazed) return "Dazed: no triggered actions, including free ones.";
    if (t.trig && s.trig) return "Your triggered action is already used this round.";
    if (t.mark && !s.mark) return "Mark a creature first.";
    if (id === "outOfPosition" && (s.round !== 1 || s.turnTaken || s.mark))
      return "Only as the encounter starts, before you have a Mark or a turn.";
    if (s.focus < t.cost) return "Needs " + t.cost + " Focus.";
    return "";
  }
  function useTrigger(s, event, k) {
    const id = event.type,
      t = TRIGGERS[id],
      why = triggerUnavailable(s, id),
      target = typeof event.target === "string" ? event.target.trim() : "";
    if (why) throw Error(why);
    if (t.target && (!target || target.length > 120)) throw Error("Name the enemy you mark.");
    s.focus -= t.cost;
    if (t.trig) s.trig = true;
    if (id === "outOfPosition" && s.stam > 0) s.mark = target;
    const r = characteristics(s).Reason,
      p = potency(s);
    log(s, {
      outOfPosition: "Out of Position: marked " + target + " and may slide it up to 3 squares, ignoring stability.",
      superiority: "Melee Superiority: spent 2 Focus for a melee free strike against " + s.mark + " as it tried to move or shift within reach.",
      driven: "See Your Enemies Driven Before You: spent 2 Focus. The attacker pushes " + s.mark + " up to " + r + " squares, then shifts up to " + r + ", ending adjacent.",
      nodying: "No Dying on My Watch (5 Focus): moved toward the ally, who can spend a Recovery and gains 5 temporary Stamina per enemy I came adjacent to. Might roll: frightened of that ally if Reason is below " + p.join(" / ") + ".",
      instant: "Instant Retaliation (9 Focus): the ally takes half the damage. Might roll against the attacker: dazed (save ends) if Agility is below " + p.join(" / ") + ".",
      finish: "Finish Them! (11 Focus): the newly winded creature is killed; whoever winded it can spend a Recovery.",
    }[id]);
  }
  function apply(state, event) {
    const s = clone(state),
      g = s.guide,
      k = vitals(s);
    if (Object.hasOwn(TRIGGERS, event.type)) {
      useTrigger(s, event, k);
      return normalize(s);
    }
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
        s.focus += turnFocus(s);
        g.phase = "turn";
        g.used = { main: false, maneuver: false, move: false };
        g.granted = null;
        log(s, "My turn begins: +" + turnFocus(s) + " Focus.");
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
        s.lasting = [];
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
        const result = DAMAGE[id] || a.roll ? rollResult(s, id, o) : null;
        s.focus -= a.cost;
        g.used[a.type] = true;
        if ((id === "mark" || a.marks) && s.stam > 0)
          s.mark = o.target.trim();
        if (g.granted === a.type) g.granted = null;
        if (id === "recover") {
          s.rec--;
          s.stam += k.heal;
        }
        if (id === "onme") {
          s.surge += 2;
          log(s, "Squad! On Me!: +2 surges for me. Each ally within 1 square gains 2 surges and +" + characteristics(s).Might + " stability until the start of my next turn.");
        }
        if (id === "training") s.surge += 1;
        if (id === "windays") {
          s.surge += 2;
          s.conds = {};
        }
        if (id === "gearcheck") s.temp = Math.max(s.temp, 10);
        if (["frontal", "hitem", "rout", "staystrong", "thatone"].includes(id) && !s.lasting.includes(a.name))
          s.lasting.push(a.name);
        if (result && result.damage === null) {
          // Battle Cry: no damage, so no Mark Focus gain
        } else if (result) {
          s.surge -= o.surges;
          if (id === "patient" && o.hold) g.used.move = true;
          if (
            s.mark.toLowerCase() === o.target.trim().toLowerCase() &&
            !s.mUsed
          ) {
            s.mUsed = true;
            s.focus += markFocus(s);
            log(s, "First damage to my Mark this round: +" + markFocus(s) + " Focus.");
          }
          if (result.crit)
            log(
              s,
              "Critical hit: take an additional main action now; use the extra-action control.",
            );
        }
        log(
          s,
          result
            ? result.say
            : id === "planned"
              ? "I use This Is What We Planned For on " + o.target.trim() + ": each of you who hasn’t acted this round takes your turn right after mine, in any order."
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
        s.focus += markFocus(s);
        log(s, "First damage to my Mark this round: +" + markFocus(s) + " Focus.");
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
        s.trig = true;
        if (event.focus) s.focus--;
        log(
          s,
          (event.focus
            ? "Parry (1 Focus): reach " + (1 + characteristics(s).Reason) + (s.conds.Slowed ? ", no shift (Slowed)" : ", shift up to " + characteristics(s).Reason)
            : "Parry: " + (s.conds.Slowed ? "no shift (Slowed)" : "shift 1")) +
            "; the target takes half the damage if it is you or you end next to them.",
        );
        break;
      case "shake": {
        if (!hasAbility(s, "Shake It Off")) throw Error("Shake It Off is a 5th-level Vanguard feature.");
        if (s.conds.Dazed) throw Error("Dazed: you cannot take free maneuvers.");
        if (s.inCombat && s.guide.phase !== "turn") throw Error("Shake It Off is a free maneuver: use it on your own turn.");
        if (!Number.isInteger(event.roll) || event.roll < 1 || event.roll > 6) throw Error("Enter the d6 roll, 1 to 6.");
        if (event.condition && !Object.hasOwn(s.conds, event.condition)) throw Error("That condition is not on you.");
        if (s.stam <= -k.wind) throw Error("This hero is dead.");
        s.stam -= event.roll;
        if (event.condition) delete s.conds[event.condition];
        log(s, "Shake It Off: lost " + event.roll + " Stamina to " + (event.condition ? "end " + event.condition : "ignore a test consequence") + ".");
        break;
      }
      case "levelUp": {
        const p = progress(s),
          def = LEVELS[p.next],
          perk = typeof event.perk === "string" ? event.perk.trim() : "",
          skill = typeof event.skill === "string" ? event.skill.trim() : "";
        if (s.inCombat) throw Error("Level up during a respite, outside combat.");
        if (!p.next) throw Error("You are already level " + p.level + ".");
        if (!p.ready)
          throw Error("Level " + p.next + " needs " + p.needed + " XP; you have " + s.xp + ".");
        if (def.perk && !def.perk.some((group) => PERKS[group].includes(perk)))
          throw Error("Choose a perk (" + def.perk.join(", ").toLowerCase() + ").");
        if (def.perk && s.characterChoices.perks.includes(perk)) throw Error("You already have " + perk + ".");
        if (def.skill && (!skill || skill.length > 100)) throw Error("Choose a skill.");
        if (def.skill && s.characterChoices.skills.includes(skill)) throw Error("You already have the " + skill + " skill.");
        if (def.abilities && !def.abilities.includes(event.ability)) throw Error("Choose your " + def.choice + ".");
        const before = k.max;
        s.level = p.next;
        s.stam += vitals(s).max - before;
        const record = { level: p.next };
        if (def.perk) s.characterChoices.perks.push((record.perk = perk));
        if (def.skill) s.characterChoices.skills.push((record.skill = skill));
        if (def.abilities) record.ability = event.ability;
        for (const name of [...def.grants, ...(def.abilities ? [event.ability] : [])])
          if (!s.characterChoices.abilities.includes(name)) s.characterChoices.abilities.push(name);
        s.characterChoices.advances = s.characterChoices.advances.filter((r) => r.level !== p.next).concat(record);
        log(
          s,
          "Reached level " + p.next + ": +" + (vitals(s).max - before) + " max Stamina; " +
            [...def.grants, record.ability, record.perk && "perk " + record.perk, record.skill && "skill " + record.skill].filter(Boolean).join(", ") + ".",
        );
        break;
      }
      case "perk":
        if (!s.inCombat || !s.mark || s.focus < 1 || s.conds.Dazed)
          throw Error("Needs a Mark, 1 Focus and a free triggered action.");
        s.focus--;
        log(
          s,
          event.benefit === "damage" && Number.isInteger(event.amount)
            ? "Mark benefit: spent 1 Focus for +" + event.amount + " damage."
            : "Mark benefit: spent 1 Focus. Resolve the selected benefit with the attacker.",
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
        if (hasAbility(s, "Command")) s.command += s.vict;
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
        else if (["save", "eot", "until"].includes(event.duration))
          s.conds[event.name] = event.duration;
        else throw Error("Choose a duration.");
        log(s, event.name + ": " + event.duration + ".");
        break;
      case "adjust":
        if (
          !["focus", "surge", "rec", "vict", "tok", "command"].includes(event.key) ||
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
        const limits={stam:[-k.wind,k.max],temp:[0,1000000],focus:[0,1000000],surge:[0,1000000],rec:[0,TACTICIAN.recoveries],tok:[0,1000000],vict:[0,1000000],wealth:[0,1000000],renown:[0,1000000],xp:[0,1000000],command:[0,1000000],projectPoints:[0,1000000]};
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
    const feature=Object.entries(FEATURES).find(([,f])=>f.card===id);
    if(feature)return {scope:'hero',label:feature[1].from==='Vanguard'?'Your subclass · Vanguard':'Your class · Tactician',detail:'A level '+feature[1].level+' ability you chose.'};
    return {scope:'hero',label:'Your class · Tactician',detail:'A Tactician feature or ability selected for Aravinthaya.'};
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
    characteristics,
    potency,
    surgeDamage,
    echelon,
    turnFocus,
    markFocus,
    damage,
    levelForXp,
    progress,
    hasAbility,
    featureText,
    triggerUnavailable,
    XP_LEVELS,
    TACTICIAN,
    MAX_SUPPORTED_LEVEL,
    LEVELS,
    FEATURES,
    TRIGGERS,
    PERKS,
    SKILLS,
    perkGroup,
    perkNote,
    titleNote,
    PARTY,
  };
});
