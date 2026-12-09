# Guided play prototype

Open **guided.html**. The trainer.html address now opens the integrated Learn area. The original sheet remains at index.html for compatibility, without a link from the guided interface.

## Design

The entry point is Play, with My Hero and Learn alongside it. Play has three perspectives: My turn, Other turns, and Between fights. Hero health, Focus, surges, Mark and condition reminders stay nearby. The layout uses a warm paper background, dark ink, steel-blue controls, a small geometric Memonek illustration, serif headings and plain-language sans-serif controls. On narrower screens the sidebar becomes a compact status panel above the action flow.

This is a working vertical slice through a combat round, not a replacement for every option in the full sheet. The first visit starts in practice mode. Live mode is an explicit choice and is remembered on that browser. Practice uses its own storage key; live mode uses the existing play-sheet key. Existing inventory and campaign data are retained. Notes and guided metadata survive opening the full sheet. Use only one tracker actively; the guided prototype detects another tracker changing its data and reloads before accepting a new action. The older sheet does not provide reciprocal conflict detection or track the guided action budget.

## A complete practice round

1. Begin an encounter, then begin your turn to gain 2 Focus.
2. Choose Mark a foe. Name a target and confirm it is valid and in range.
3. Choose Patient Shot. Confirm the target, choose any modifiers, enter two physical dice or roll them digitally.
4. Read the result aloud. The calculation is shown beneath it. Previewing does not spend anything.
5. Record the action. Main action, surges and the first Mark-damage Focus gain update together. Undo reverses the whole operation.
6. Finish your turn. Resolve any saves/EoT effects using the reminder.
7. During other turns, record the ally heroic trigger, a Mark benefit, or Parry when the table confirms their requirements.
8. Start a new round separately from beginning your turn, or end combat and spend a Recovery.

My Hero includes kit selection after a respite, notes, manual resource adjustments and JSON restore. Downloads are available in both modes and labeled as practice or hero backups. Learn contains five scenarios, a searchable rules and ability library, test and attack roll practice, flashcards with saved review intervals, and a 12-question quiz. Rules distinguish Everyone from personal class, ancestry and kit features. Damage tables explain the characteristic, kit and item contributions separately from the power roll. Stamina, Focus and surges are editable inline, with damage/healing shortcuts. My Hero includes editable campaign values, projects, consumables and equipment.

## Intentional limits

- The app does not know enemy defenses, positions, potency resistance or ally resources. Confirm requirements at the table; targets resolve their own damage mitigation, healing and movement.
- Mark, Patient Shot, the active melee signature, basic Strike Now!, This Is What We Planned For (record only: two allies take their turns right after yours), Battle Cry (Reason roll: 1 / 2 / 3 surges for each of three allies), Move, Disengage, Catch Breath and Defend are represented. Other maneuvers, upgraded Strike Now! and potency surges use the integrated rules/manual adjustments.
- Conditions remind and restrict some obvious actions; conditional banes from fear, taunt, grabs and terrain must be entered manually. Saving throws and effect expiration are not automatic. Movement is recorded as an action, not tracked square by square.
- A granted-extra-action/manual-correction control is explicit. It does not grant permission to take extra actions; the table determines that. Main-action trade-down is supported.
- Local preview and the published site have different browser storage. To transfer a live session between addresses, use a JSON backup. No network or account synchronization exists.

## Validation

40 automated tests cover the original companion and prototype. The guided tests include a full round, action costs, pure roll previews, natural 19–20, surge limits, Dazed, extra actions, action trade-down, dying recovery, legacy data, practice isolation, live-mode confirmation, conflict detection, learning feedback and labels/links. Existing tracker tests continue passing.

The browser-control connection reports no available browser despite the ambient open-tab context. Actual visual, touch, and screen-reader checks remain outstanding. The preview is ready for the user to try; no claim of completed visual QA is made.

## Reference-only Learn revision
Learn now opens directly to a searchable, scope-filtered rules reference. Training scenarios, dice exercises, flashcards and quizzes have been removed from the guided interface. Entries use rulebook terminology, identify the source book and label condensed wording; character-specific explanations remain separate. General maneuvers and Charge have individual entries. Legacy learning metadata is preserved for compatibility. The current suite has 39 tests, including reference search and filtering.

## Overall review follow-up

Reviewed guided Play, My Hero and Learn, resource/action calculations, practice/live isolation, JSON data handling, and campaign editing. Cross-checked the supplied Starter Rules respite section and Heroes Tactician/kit ability entries.

Fixed Strike Now!’s manual upgrade instruction (5 Focus, not 2), a stale lesson link, unclear temporary-Stamina feedback, and editing state carrying across character loads. Added explicit completed-respite recording: 24-hour confirmation, full Stamina/Recoveries, Victories converted to XP, and Undo. Kit selection remains available outside combat with an explicit timing reminder; it does not enforce a respite timestamp. Save notifications respect storage errors.

Validation: 41 automated tests pass, including new UI coverage for temporary Stamina and completed respites. Browser discovery still returns “No browser is available.” Visual, touch and screen-reader verification remains outstanding. This is a reviewed companion reference, not a complete rules implementation: positioning, target legality, damage mitigation, saving throws, lasting effects, and respite activities still require table resolution. Strike Now!’s upgrade and Overwatch’s optional spend remain manual adjustments.

## Vanguard doctrine and rulebook links (December 2026)

Aravinthaya switched tactical doctrine from Mastermind to Vanguard. Parry replaces Overwatch under Other turns: it uses the once-per-round triggered action, offers the 1-Focus option (melee 1 + Reason, shift up to Reason), and is unavailable while Dazed. While Slowed it still halves the damage, without the shift. Commanding Presence replaces Studied Commander in Learn. Vanguard's skill is Gamble (interpersonal). To make room, Aravinthaya dropped Society (a Sage career skill) and kept Timescape. Saves from the first Vanguard update, which dropped Timescape instead, get Timescape back in place of Society. Saved heroes and backups recorded as Mastermind are updated to these choices when loaded; the save format is unchanged. The original sheet (index.html) was not updated.

Learn links to the player's private Google Drive copies of Heroes and the Starter Rules. They open only for the Google account that owns them; the PDFs are not part of this repository.

## Levelling up (December 2026)

Saves now store a `level`. Saves and backups without one load as level 1. My Hero has a Level & Experience card. It shows XP against the Heroic Advancement thresholds (Heroes: level 2 at 16 XP, then every 16 XP up to level 10 at 144). Once XP reaches the next threshold outside combat, **Level up** opens a dialog for that level's Tactician (Vanguard) features. It lists what you gain and asks for that level's choices: a perk at 2, 4, 6, 8 and 10, a skill at 4, 7 and 10, and a heroic ability at 2, 3, 5, 6, 8 and 9. Undo reverses the whole level-up. Each choice is stored in `characterChoices.advances`, and the perks, skills and abilities lists are updated too.

Numbers that follow the level:
- **Stamina:** 21 + 9 per level after 1st + the kit's Stamina bonus once per echelon (levels 1–3, 4–6, 7–9, 10). Winded and Recovery value follow it. Shining Armor: 33, 42, 51, 72 … 150 at level 10.
- **Characteristics:** Might and Reason 3 at level 4. Every characteristic +1 (max 4) at level 7. Might and Reason 5 at level 10.
- **What follows Might and Reason:** all damage, the power-roll bonus, surge damage, potencies, and the Mark and Parry numbers.
- **Focus:** +3 per turn at level 7, +4 at level 10. Mark damage gives +2 Focus from level 4.
- **Kit attacks** (Patient Shot, the melee kit signature, free strikes):
  - Level 4: the roller adds an edge.
  - Level 6: it cancels one bane.
  - Level 9: an automatic tier 3.

Features in play:
- **My turn:** the chosen heroic abilities are action cards. Strikes roll with your numbers. Encounter-long effects (the 7-Focus maneuvers, That One Is Mine!) appear under **Lasting effects** in the sidebar. They clear when the encounter ends or you are dying.
- **Other turns:** Out of Position, Melee Superiority, See Your Enemies Driven Before You, No Dying on My Watch, Instant Retaliation and Finish Them! each have an entry. Each entry checks Focus, Mark, Dazed and the triggered action.
- **Sidebar:** Shake It Off (level 5) sits next to Conditions. Command (level 10) has its own counter and grows at each respite.
- **Learn reference only:** features with no tracker effect, such as Seize the Initiative, Tactical Offensive, Shock and Awe and Warmaster, are Learn entries.

Perks you choose are listed under Level & Experience and in Learn. Lie Detector's reminder notes it spends a hero token from the shared pool.

Battle Cry replaced Squad! Forward! as the 3-Focus ability, and This Is What We Planned For replaced Mind Game as the 5-Focus ability, in December 2026. Saves that list the old abilities load with the new ones. The Mind Game card stays in the code for a hero who has it.

Limits: the app records the outcome. Allies' effects, positions and the Director's rulings stay at the table. Command's tier changes are applied by spending it manually. The older legacy sheet does not preserve `level` or the level choices.

## Accuracy pass (December 2026)

Checked against Heroes, the Starter Rules and the player's past decisions. Changes:
- **Defaults:** Mountain + Sniper (30 Stamina) is the default kit. Expert Sage (the Sage career's lore perk) is recorded as a perk, and is added to saves that lack it. Heelcutter's note includes its anti-giant riders again.
- **Kit numbers:** Patient Shot's stand-still bonus and Pain for Pain's retaliation bonus equal Might (or Agility), not a flat 2. Sniper's +10 ranged distance applies to No Dying on My Watch, I'll Open and You'll Close, and That One Is Mine! (ranged 15).
- **Tactician:** Parry works while Slowed (no shift) and its log uses Reason. Shake It Off is limited to your own turn in combat. The Mark card mentions the free re-mark. That One Is Mine! ends when you're dying.
- **Core rules:** conditions can last "until removed" (Prone, Grabbed). Critical hits grant an extra main action. Opportunity attacks trigger when an adjacent enemy moves away. Surges for potency are a separate option. Bleeding from dying lasts until you're no longer dying.
- **Learn:** Defend, Kits, Turns and Stamina follow the selected kit and level.
- **Titles:** `characterChoices.titles` records titles as "Title: Benefit". Aravinthaya has Monster Bane: Beast Bane (earned August 2026; she confirmed Beast Bane in December). Saves without the field get it on load. Titles show in My Hero and Learn. My Hero's ancestry card includes Systematic Mind.
