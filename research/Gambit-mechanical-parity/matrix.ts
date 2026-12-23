// Rebuild matrix.csv from the frozen reference notes and the dispositions below.
// Run: bun matrix.ts. The original reference-audit.csv has shifted columns and is left alone.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const root = join(import.meta.dir, "../..");
const refs = ["council", "night", "west"].flatMap((f) =>
  JSON.parse(readFileSync(join(root, `research/Gambit-parity-study/references/${f}.json`), "utf8")));
const allowed = ["matches", "fixed", "intentional adaptation", "unsupported", "provisional"];
const T = "backend/variants/tests/parity_";
const file: Record<string, string> = { Avalon: "avalon", "Secret Hitler": "hitler", Werewolf: "werewolf", Salem: "salem", "BANG!": "bang" };
type Row = [disposition: string, now: string, test: string];
const own = "Keeps its Gambit power. Pairing it with the reference role is thematic, so no copy is intended.";
const everyone = "play:all_characters_play_in_all_formats";
// key: game/id or game//analog for a rule with no character
const rows: Record<string, Row> = {
  "Avalon/seer": ["fixed", "Learns every Evil player except the Saboteur. Can only be attacked by the guess after three passes.", "knowledge_matches_the_reference"],
  "Avalon/oracle": ["fixed", "Sees the Seer and the Phantom unmarked. Without a Seer, no Good player stands in.", "an_oracle_without_a_seer_learns_no_good_player"],
  "Avalon/villager": ["matches", "No information and no power.", "knowledge_matches_the_reference"],
  "Avalon/assassin": ["fixed", "Never shoots during a mission. Names the Seer once, after three passed missions.", "three_passes_leave_one_guess_at_the_seer"],
  "Avalon/saboteur": ["fixed", "Hidden from the Seer. The extra Fail is a Gambit house rule and is off by default.", "knowledge_matches_the_reference"],
  "Avalon/minion": ["fixed", "Evil players know one another, apart from the Sleeper.", "knowledge_matches_the_reference"],
  "Avalon/phantom": ["fixed", "Appears beside the Seer to the Oracle. Without an Oracle, an ordinary Evil player.", "a_phantom_without_an_oracle_is_an_ordinary_evil_player"],
  "Avalon/sleeper": ["matches", "Unknown to other Evil players, and does not know them.", "knowledge_matches_the_reference"],
  "Avalon/insider": ["matches", "Knows its allies, like any ordinary Evil player.", "knowledge_matches_the_reference"],
  "Avalon/tracker": ["intentional adaptation", "Keeps its Gambit power. The reference token is now the optional Lantern, which any seat can hold.", "the_lantern_passes_after_the_second_mission"],
  "Secret Hitler/villager": ["matches", "No information. Votes and serves in office.", "parties_and_the_deck_match_the_published_counts"],
  "Secret Hitler/usurper": ["fixed", "Wins when elected deputy after three Quiet orders. Loses the game when executed. Knows allies only at five and six seats.", "the_usurper_must_be_elected_deputy_after_three_quiet_orders"],
  "Secret Hitler/minion": ["fixed", "Knows the Usurper and the rest of Evil.", "the_usurper_knows_allies_only_at_small_tables"],
  "Secret Hitler/insider": ["fixed", "Knows the Usurper and the rest of Evil.", "the_usurper_knows_allies_only_at_small_tables"],
  "Werewolf/wolf": ["fixed", "All living Wolves agree on one victim. Any of them can die without stopping the hunt.", "the_kill_survives_the_death_of_any_wolf"],
  "Werewolf/villager": ["fixed", "Votes only. Roles are now revealed on death.", "deaths_reveal_roles_and_the_hunter_fires_last"],
  "Werewolf/seer": ["fixed", "Learns a side in Ultimate and sees the card in Miller’s Hollow. A Minion reads as Good.", "the_millers_seer_is_shown_the_card_and_the_ultimate_seer_only_a_side"],
  "Werewolf/hunter": ["fixed", "May take one player along on death, before victory is checked.", "a_hunter_can_turn_parity_into_a_village_win"],
  "Werewolf/minion": ["fixed", "Knows the Wolves and never hunts. Dealt as a role, which is the printed alternate, or recruited by the Wolves on the first night as an Ultimate option. A recruit keeps their role and reads as Good.", "wolves_recruit_a_minion_who_keeps_their_role"],
  "Werewolf/guardian": ["fixed", "Never protects the same player twice in a row. May protect themself in Miller’s Hollow only.", "only_the_millers_guardian_may_protect_themself"],
  "Werewolf//Cupid and Lovers": ["fixed", "A dealt supporting role that links two players on the first night. Deaths are linked, a mixed couple wins alone, and Miller’s Lovers may not vote against each other.", "lovers_die_together_and_a_mixed_couple_wins_alone"],
  "Werewolf//Sheriff": ["fixed", "Optional rule. Counts twice when eliminating. Ultimate elects by nomination, second and more than half, and holds a new election after a death. In Miller’s Hollow the most votes elect, and a dying Sheriff names an heir.", "the_ultimate_sheriff_needs_a_second_and_more_than_half"],
  "Werewolf//Thief": ["fixed", "Played by the new Changeling, in Miller’s Hollow only. Two Villagers join the deck, two cards are set aside, and two spare Wolves force the swap. Gambit’s own Thief is unrelated.", "the_changeling_may_keep_their_card_or_become_a_spare"],
  "Werewolf//Little Girl": ["unsupported", "Left out by decision. The role depends on physically peeking, so an online version would be a new design.", ""],
  "Salem/nightbinder": ["fixed", "Every current Witch votes on one shared night kill. Allegiance follows hidden trial cards, so this seat holds no fixed office.", "the_night_kill_survives_the_death_of_one_witch"],
  "Salem/watch-captain": ["intentional adaptation", "Keeps its Gambit guard. The Constable is now a hidden trial card that can move, be revealed or be held by a Witch.", "witches_must_agree_and_the_constable_saves_their_target"],
  "Salem/guardian": ["intentional adaptation", "Keeps its Gambit guard. The Constable is now a hidden trial card.", "witches_must_agree_and_the_constable_saves_their_target"],
  "Salem/barrister": ["fixed", "Sworn evidence against them counts as one.", "accusation_thresholds_follow_each_character"],
  "Salem/stonewall": ["fixed", "Needs eight accusations, or sixteen with Piety’s equivalent.", "accusation_thresholds_follow_each_character"],
  "Salem/estate-keeper": ["fixed", "Takes up to three cards from a dead hand, taking turns with the Echo when both qualify.", "the_estate_keeper_and_echo_take_turns"],
  "Salem/echo": ["fixed", "Uses the power of the nearest living player on the right.", "bound_fates_fall_together_and_the_echo_copies_its_right"],
  "Salem/unbound": ["fixed", "Ignores the Black Cat and survives a linked death. The partner still dies with them.", "the_unbound_outlives_a_partner_who_cannot_outlive_them"],
  "Salem/magistrate": ["fixed", "Needs one accusation fewer, only when playing an accusation.", "the_magistrates_discount_needs_an_accusation"],
  "Salem/augur": ["fixed", "Reads the whole deck once and may put it in any order, Night and Conspiracy included.", "the_augur_may_put_the_whole_deck_in_any_order"],
  "Salem/deflector": ["fixed", "A reveal also clears the accusations against them.", "reveals_trigger_the_deflector_and_the_gallery_clerk"],
  "Salem/inkreader": ["provisional", "Follows the Deluxe card: one extra card for each of their own revealed trial cards. The older standard card instead draws two before a trial they trigger.", "drawing_powers_add_the_right_number_of_cards"],
  "Salem/twin-scribe": ["fixed", "Two accusations in one draw earn a third card. The bonus is automatic.", "drawing_powers_add_the_right_number_of_cards"],
  "Salem/gallery-clerk": ["fixed", "Draws when accusations reveal someone else’s trial card.", "reveals_trigger_the_deflector_and_the_gallery_clerk"],
  "Salem/recycler": ["fixed", "Twice per game, takes two cards from the discards.", "the_recycler_can_take_two_cards_of_one_name"],
  "Salem/salvager": ["provisional", "Follows the Deluxe card: loses half a hand to a Bonfire, at random. The older standard card instead ignores both Bonfire and Forced gift.", "the_estate_keeper_inherits_and_the_salvager_keeps_half"],
  "Salem/examiner": ["fixed", "May play an Alibi as seven accusations.", "accusation_thresholds_follow_each_character"],
  "Salem/sanctuary": ["fixed", "Confesses once without revealing a card.", "sanctuary_survives_the_night_without_showing_a_card"],
  "Salem//Not a Witch": ["fixed", "Every seat holds separate trial cards. A safe card proves nothing about the others.", "seven_accusations_reveal_one_card_and_only_the_last_witch_card_kills"],
  "BANG!/marshal": ["fixed", "Public, starts first, with one extra health.", "identities_health_and_hands_follow_the_published_table"],
  "BANG!/deputy": ["fixed", "Revealed on death. The Marshal discards everything for killing one.", "killing_pays_a_bounty_and_the_marshal_is_punished_for_a_deputy"],
  "BANG!/outlaw": ["fixed", "Wins when the Marshal falls, unless one Renegade is left alone. Pays a three-card bounty.", "killing_pays_a_bounty_and_the_marshal_is_punished_for_a_deputy"],
  "BANG!/renegade": ["fixed", "Wins only as the last player standing. The law cannot win while one lives.", "a_renegade_wins_only_as_the_last_player_standing"],
  "BANG!//Second Renegade (Dodge City)": ["fixed", "Two Renegades compete at eight seats. Only the survivor wins.", "two_renegades_compete_and_only_the_survivor_wins"],
  "BANG!/martyr": ["fixed", "Draws for each health lost, including a life a rescue gives back.", "a_rescued_life_still_counts_as_lost"],
  "BANG!/pickpocket": ["fixed", "Takes a card per health lost to someone else’s card. Losing their own duel takes nothing.", "losing_your_own_duel_credits_nobody"],
  "BANG!/survivor": ["fixed", "Trades two cards for a health on any turn, including just before someone takes a card from their hand.", "a_survivor_may_recover_before_a_card_leaves_their_hand"],
};
const badge: Record<string, string> = {
  executioner: "characters_keep_their_reference_powers", gunslinger: "characters_keep_their_reference_powers", turncoat: "characters_change_distance_cover_and_attacks",
  soldier: "characters_change_distance_cover_and_attacks", recluse: "characters_change_distance_cover_and_attacks", sniper: "characters_change_distance_cover_and_attacks",
  gambler: "characters_change_how_their_turn_begins", strategist: "characters_change_how_their_turn_begins", scavenger: "characters_change_how_their_turn_begins", "fortune-teller": "characters_change_how_their_turn_begins",
  thief: "a_survivor_may_recover_before_a_thief_or_pickpocket_takes_a_card", inheritor: "characters_gain_cards_when_a_hand_empties_or_a_player_falls",
};
for (const [id, test] of Object.entries(badge)) rows["BANG!/" + id] = ["fixed", "Runs the reference power directly.", test];
rows["BANG!/improviser"] = ["fixed", "Draws when their hand empties, once the exchange has ended.", "characters_gain_cards_when_a_hand_empties_or_a_player_falls"];
const office: Record<string, string> = {
  lamplighter: "powers_follow_the_table_size", cartographer: "an_investigation_is_private_and_never_repeats", detective: "an_investigation_is_private_and_never_repeats",
  inspector: "an_investigation_is_private_and_never_repeats", opportunist: "an_investigation_is_private_and_never_repeats", archivist: "powers_follow_the_table_size",
  herald: "powers_follow_the_table_size", assassin: "executing_the_usurper_wins_for_good", judge: "executing_the_usurper_wins_for_good", coroner: "executing_the_usurper_wins_for_good",
  "special-prosecutor": "executing_the_usurper_wins_for_good", advocate: "a_veto_needs_five_quiet_orders_and_both_officials", pardoner: "a_veto_needs_five_quiet_orders_and_both_officials",
  censor: "a_veto_needs_five_quiet_orders_and_both_officials", kingmaker: "a_special_election_returns_to_the_regular_rotation", chancellor: "the_usurper_must_be_elected_deputy_after_three_quiet_orders",
  "night-clerk": "drawn_orders_are_private_to_the_two_officials", dissenter: "a_third_failed_government_enacts_the_top_order_without_a_power",
};
for (const [id, test] of Object.entries(office))
  rows["Secret Hitler/" + id] = ["intentional adaptation", "Keeps its Gambit power. The reference puts this on an elected office, and the table now runs that office itself.", test];

const cite = (game: string, test: string) => !test ? "" : test.startsWith("play:") ? `${T}play.rs::${test.slice(5)}` : `${T}${file[game]}.rs::${test}`;
const table: string[][] = [["kind", "game", "gambit id", "reference role or rule", "edition or source", "reference behavior", "gambit classic", "reference rules now", "disposition", "regression test"]];
const used = new Set<string>();
for (const r of refs) {
  const key = r.id ? `${r.game}/${r.id}` : `${r.game}//${r.analog}`;
  const [disposition, now, test] = rows[key] ?? ["intentional adaptation", own, everyone];
  used.add(key);
  table.push(["association", r.game, r.id, r.analog, r.url, r.reference, `${r.actual} ${r.gap}`, now, disposition, cite(r.game, test)]);
}
for (const key of Object.keys(rows)) if (!used.has(key)) throw Error("No such comparison: " + key);
const url = (game: string) => refs.find((r) => r.game === game).url.split("#")[0];
const rule = (game: string, name: string, reference: string, classic: string, now: string, disposition: string, test: string, source = url(game)) =>
  table.push(["format rule", game, "", name, source, reference, classic, now, disposition, cite(game, test)]);
const pact = "Miller’s Hollow rulebook, publisher PDF";
const ultimate = "Ultimate Werewolf: Ultimate Edition rulebook";
const F = "fixed";
rule("Avalon", "Proposal and vote", "The leader names the whole team, then everyone votes in public.", "The vote approved a captain, who picked the crew afterwards.", "Whole crew first, then a public vote. A tie rejects.", F, "the_captain_proposes_a_whole_crew_before_anyone_votes");
rule("Avalon", "Five rejections", "Evil wins after five rejections in a row.", "Three rejections gave Evil a point and skipped the mission.", "Evil wins.", F, "a_tie_rejects_and_five_rejections_give_evil_the_game");
rule("Avalon", "Team sizes and sides", "Published table for 5–10 players.", "The same table, though deaths shrank later crews.", "Published table. Nobody dies in the default setup.", "matches", "crew_sizes_match_the_published_table");
rule("Avalon", "Fourth quest", "Two Fails needed with seven or more players.", "Two Fails, though one Saboteur could supply both.", "Two Fails from two players.", "matches", "mission_four_needs_two_fails_from_seven_seats");
rule("Avalon", "Fail cards", "Only Evil may play Fail.", "The Saboteur could add one.", "Only Evil may play Fail.", F, "only_evil_may_fail_and_the_assassin_cannot_shoot_on_a_mission");
rule("Avalon", "Ending", "Three failures, or three passes and a wrong guess at Merlin.", "Leader deaths and trials could end the game.", "Reference endings only.", F, "three_passes_leave_one_guess_at_the_seer");
rule("Avalon", "Lady of the Lake", "Optional. Checks one allegiance after quests two to four.", "Absent.", "Optional Lantern.", F, "the_lantern_passes_after_the_second_mission");
rule("Avalon", "Targeting variant", "Optional. The leader may take quests in any order, with the fifth after two passes.", "Absent.", "Optional. Reference behavior.", F, "the_captain_may_attempt_missions_in_any_order");
rule("Avalon", "Any mix of optional characters", "Percival and Morgana may be used without their counterparts, and then have nothing to learn or hide from.", "Percival looked for a Good leader. Morgana could send a message.", "Reference behavior.", F, "an_oracle_without_a_seer_learns_no_good_player");
rule("Avalon", "Leader token", "Passes on after the quest.", "Passed at the vote.", "The captain keeps the title until the crew returns.", F, "the_captain_keeps_the_title_until_the_crew_returns");
rule("Secret Hitler", "Deck", "6 Liberal and 11 Fascist policies, reshuffled below three.", "Each order was an independent draw.", "One finite deck of 6 Open and 11 Quiet.", F, "orders_come_from_one_finite_deck");
rule("Secret Hitler", "Targets", "5 Liberal or 6 Fascist policies.", "Four of either.", "5 Open or 6 Quiet.", F, "parties_and_the_deck_match_the_published_counts");
rule("Secret Hitler", "Parties at nine seats", "Four Fascists.", "Three Evil.", "Four Evil.", F, "parties_and_the_deck_match_the_published_counts");
rule("Secret Hitler", "Hitler elected", "Checked as Chancellor after three Fascist policies.", "Checked as captain after two.", "Checked as deputy after three.", F, "the_usurper_must_be_elected_deputy_after_three_quiet_orders");
rule("Secret Hitler", "Term limits", "The last elected pair cannot be Chancellor. Only the last Chancellor with five left.", "None.", "Reference limits.", F, "term_limits_follow_the_last_elected_government");
rule("Secret Hitler", "Election tracker", "Third failure enacts the top policy, without a power, and clears limits.", "Absent.", "Reference behavior.", F, "a_third_failed_government_enacts_the_top_order_without_a_power");
rule("Secret Hitler", "Presidential powers", "By table size.", "Only through characters.", "Reference table for each size.", F, "powers_follow_the_table_size");
rule("Secret Hitler", "Veto", "After five Fascist policies, if both officials agree.", "Absent.", "Reference behavior.", F, "a_veto_needs_five_quiet_orders_and_both_officials");
rule("Secret Hitler", "Discard privacy", "Discards are never revealed.", "Not modeled.", "Seen only by the two officials.", F, "drawn_orders_are_private_to_the_two_officials");
rule("Werewolf", "Wolf count · Ultimate", "By table size.", "One Wolf at five seats, two at 6–8 and three at 9–10.", "One Wolf at 5–8 seats and two at 9–10.", F, "each_edition_deals_its_own_number_of_wolves", ultimate);
rule("Werewolf", "Wolf count · Miller’s Hollow", "Two Wolves at 8–11 players.", "No such edition.", "Two at 8–10 seats. One at 5–7, which the booklet does not list.", "provisional", "each_edition_deals_its_own_number_of_wolves", pact);
rule("Werewolf", "First night", "Ultimate has no kill. Miller’s Hollow does.", "Always a kill.", "Follows the edition.", F, "ultimate_starts_with_a_quiet_night_and_millers_does_not");
rule("Werewolf", "Day vote · Ultimate", "A nomination, a second, then more than half. Nominations continue after an acquittal.", "Single absolute majority vote.", "Reference behavior. Each player may nominate once a day, in place of the printed time limit. Simultaneous nominations are an option.", F, "a_nominee_needs_a_second_and_more_than_half", ultimate);
rule("Werewolf", "Day vote · Miller’s Hollow", "Most votes. A tie spares everyone.", "Single absolute majority vote.", "Reference behavior.", F, "a_tied_plurality_spares_everyone_in_millers", pact);
rule("Werewolf", "Wolf victory", "Ultimate at parity after any death. Miller’s Hollow when nobody else is left.", "Parity only after a day vote.", "Follows the edition.", F, "parity_ends_ultimate_but_not_millers");
rule("Werewolf", "Witch’s two potions", "One healing and one poison potion per game.", "Absent. The Writ Bearer is only a loose match.", "Played by the new Hedge Witch, who learns the victim each night. Both potions may be used on one night, as Ultimate prints.", F, "the_hedge_witch_may_save_herself_and_poison_on_the_same_night", pact);
rule("Werewolf", "Role reveal", "On death.", "Hidden.", "Revealed.", F, "deaths_reveal_roles_and_the_hunter_fires_last");
rule("Werewolf", "Deaths in one night", "Every victim is revealed together, then death powers resolve.", "Not modeled.", "The Hunter and a dying Sheriff wait for the whole night, so neither can pick someone already poisoned.", F, "a_hunter_cannot_shoot_someone_poisoned_the_same_night");
rule("Werewolf", "Saved from an attack", "Nobody is told why nobody died.", "The table heard that protection worked.", "The dawn only says who died.", F, "nobody_hears_that_a_guardian_saved_someone");
rule("Salem", "Confession before the kill", "Confessions are settled first.", "Not modeled.", "A confession that ends the game does so before the kill.", F, "witches_win_the_moment_a_confession_removes_the_last_townsperson");
rule("Salem", "Safe house and Stocks", "One stops a night kill. The other costs a turn.", "Absent.", "Reference behavior.", F, "a_safe_house_stops_the_night_kill");
rule("Salem", "Dead end after the Nightbinder dies", "Any living witch can choose the night victim.", "Seed 894520007 could never finish.", "Finishes. The kill belongs to all current Witches.", F, "the_reported_dead_end_now_reaches_a_result");
rule("Salem", "Trial cards", "3 to 5 hidden cards each, by table size.", "Fixed Good or Evil roles.", "Reference counts.", F, "trial_cards_follow_the_published_counts");
rule("Salem", "Accusations", "Seven points reveal one trial card.", "A vote needed evidence from a strike.", "Reference behavior.", F, "seven_accusations_reveal_one_card_and_only_the_last_witch_card_kills");
rule("Salem", "Conspiracy", "Exposes the Black Cat holder, then everyone passes a card.", "Absent.", "Allegiance and the Constable move with the cards.", F, "the_conspiracy_moves_allegiance_and_the_constable");
rule("Salem", "Night order", "Witches, Constable, public token, confessions, result.", "One attacker and character guards.", "Reference order. The protected player is named before confessions.", F, "the_protected_player_is_named_before_anyone_confesses");
rule("Salem", "Victory", "Town reveals every Witch card. Witches win when nobody else is left.", "Three strikes also won.", "Reference endings only.", F, "witches_win_only_when_no_townsperson_remains");
rule("Salem", "Totals after a death", "Losing a borrowed protection counts at once.", "Not modeled.", "Checked before the next choice. The rulebook names nobody to turn the card, so the current player does.", "intentional adaptation", "accusations_are_counted_again_when_a_shield_dies");
rule("Salem", "Witches who cannot agree", "No rule given.", "Not modeled.", "They vote twice. If still split, one of their choices is drawn.", "intentional adaptation", "witches_must_agree_and_the_constable_saves_their_target");
table.push(["format rule", "Werewolf and Salem", "", "Secret night actions", pact, "Everyone closes their eyes, so nobody sees who acts.", "Public counters moved with each hidden action.", "Every living player answers each secret step, and group votes always take two rounds.", F, `${T}privacy.rs::a_secret_step_asks_every_living_player`]);
rule("Salem", "Deck composition", "59 town cards.", "No deck.", "59 cards, with the standard edition’s count of each.", F, "the_town_deck_matches_the_standard_edition");
rule("Salem", "Piety", "Older standard: no red cards may be played on the holder. Deluxe: twice the accusations are needed.", "Absent.", "Follows Deluxe. The edition is not decided.", "provisional", "accusation_thresholds_follow_each_character");
rule("Salem", "Character deal", "Shuffled from the whole set.", "Fixed list.", "Random unless the host chooses.", F, "");
rule("BANG!", "Round cap", "None.", "Seeds 894520001 at seven and eight seats ended in draws.", "Both reach a winner. A 100-round safety stop is reported as stalled.", F, "reported_round_cap_draws_now_reach_a_result");
rule("BANG!", "Identities at 5–8 seats", "Published table. Six players have three Outlaws and one Deputy.", "Two of each at six.", "Published table.", F, "identities_health_and_hands_follow_the_published_table");
rule("BANG!", "Identities at 9–10 seats", "No published game.", "Custom.", "Extends the same ratio.", "intentional adaptation", "identities_health_and_hands_follow_the_published_table");
rule("BANG!", "Turn", "Draw two, play any number with one BANG!, discard to health.", "One draw and one card.", "Reference behavior.", F, "one_ordinary_attack_per_turn_and_any_number_of_other_cards");
rule("BANG!", "Health and last-life Beer", "Three to five bullets. Beer can save, except with two left.", "One wound.", "Reference behavior.", F, "a_last_life_beer_saves_except_with_two_players_left");
rule("BANG!", "Range and weapons", "Seat distance, weapons, Mustang and Scope.", "Simple range.", "Reference behavior.", F, "distance_and_weapons_limit_attacks");
rule("BANG!", "Barrel check", "The target may draw.", "Not modeled.", "The target is asked.", F, "a_barrel_check_can_be_declined");
rule("BANG!", "Playing a Beer that cannot heal", "Allowed.", "Not modeled.", "Allowed, with no effect.", F, "a_beer_may_be_played_even_when_it_heals_nothing");
rule("BANG!", "Empty draw pile", "Reshuffled at once.", "Not modeled.", "Reshuffled at once.", F, "the_discards_return_as_soon_as_the_draw_pile_is_empty");
rule("BANG!", "Duel losses", "Losing your own duel is nobody else’s doing.", "Not modeled.", "No steal, bounty or penalty.", F, "losing_your_own_duel_credits_nobody");
rule("BANG!", "Character deal", "Shuffled from all 16.", "Fixed list.", "Random unless the host chooses.", F, "characters_are_dealt_at_random_from_the_whole_set");
rule("BANG!", "Deck composition", "80 cards.", "38 cards.", "80 cards. Every count, suit and value matches the publisher’s card list.", F, "all_eighty_cards_match_the_published_list");
const salemDeal = table.find((r) => r[1] === "Salem" && r[3] === "Character deal")!;
salemDeal[9] = `${T}bang.rs::characters_are_dealt_at_random_from_the_whole_set`;

// Every cited test must exist, and every row needs a legal disposition.
for (const r of table.slice(1)) {
  if (!allowed.includes(r[8])) throw Error("Bad disposition " + r);
  if (r[9]) {
    const [path, name] = r[9].split("::");
    if (!readFileSync(join(root, path), "utf8").includes(`fn ${name}()`)) throw Error("Missing test " + r[9]);
  } else if (r[8] !== "unsupported") throw Error("No test for " + r);
}
if (table.filter((r) => r[0] === "association").length !== 125) throw Error("Expected 125 associations");
writeFileSync(join(import.meta.dir, "matrix.csv"), table.map((r) => r.map((v) => /[",\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v).join(",")).join("\n") + "\n");
for (const kind of ["association", "format rule"]) {
  const count: Record<string, number> = {};
  for (const r of table) if (r[0] === kind) count[r[8]] = (count[r[8]] ?? 0) + 1;
  console.log(kind, table.filter((r) => r[0] === kind).length, count);
}
