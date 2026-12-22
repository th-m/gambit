// Run after bun build.ts. Exercise the same deal and link projection as the guide.
'use strict';
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {roles, makeGame, cfgFor, gRun, V2Catalog, presetsFor} = require('./engine-check.cjs');
const factory = new Function('roles', 'V2Catalog', 'gRun',
  ['specific.js','intel.js', 'map-links.js'].map(file => readFileSync(file, 'utf8')).join('\n') +
  '\nreturn {buildIntel,gLineupLinks}');
function map(cfg, book = roles) {
  const before = structuredClone(cfg);
  const {buildIntel, gLineupLinks} = factory(book, V2Catalog, (game, seed, opt) => gRun(game, seed, {...opt, roles:book}));
  const deal = buildIntel(cfg);
  const edges = gLineupLinks(cfg, deal, book);
  assert.deepEqual(cfg, before, 'Drawing a map changed the lineup');
  const find = (from, to, title) => edges.find(e => e.from === from && e.to === to && e.title === title);
  const must = (from, to, title) => {
    const e = find(from, to, title);
    assert.ok(e, 'Missing ' + title + ' ' + from + ' → ' + to);
    return e;
  };
  const sources = (to, title) => [...new Set(edges.filter(e => e.to === to && e.title === title)
    .map(e => e.from))].sort((a,b) => a-b);
  return {deal, edges, must, find, sources};
}

// Check seed parity, all presets, duplicates, source references and metadata.
let checked = 0;
for (let n = 5; n <= 10; n++) for (const preset of presetsFor(n)) {
  const cfg = makeGame(n, preset, 17);
  assert.equal(cfg.preset,preset);
  checked++;
  const {deal, edges} = map(cfg);
  const dealt = gRun(cfg, cfg.seed, {dealOnly:true}).players;
  assert.deepEqual(deal.map(x => [x.name, x.leader, x.clues]), dealt.map(x => [x.name, x.leader, x.knowledge]));
  assert.equal(new Set(edges.map(e => JSON.stringify(e))).size, edges.length);
  for (const e of edges) {
    assert.ok(deal[e.from] && deal[e.to] && e.from !== e.to);
    assert.doesNotMatch(e.title + ' ' + e.why, /undefined|\[object Object\]/);
    for (const ref of [e.source, e.response].filter(Boolean)) {
      const seat = cfg.seats[ref.seat];
      assert.ok([seat.r, seat.office, seat.extra, seat.objective].filter(Number.isInteger).includes(ref.r));
      if (ref.slot != null) assert.ok(roles[ref.r].definition.powers[ref.slot]);
    }
  }
}
{
  const {must, sources, deal} = map(makeGame(8, 'mystery', 4));
  assert.deepEqual(sources(1, 'Visible as Evil'), [6,7]);
  assert.equal(must(5,1,'Hidden from the scan').kind, 'counter');
  assert.ok(must(6,0,'Decoy candidate').actual);
  assert.ok(must(1,0,'Possible Seer').why.includes(deal[0].clues[0]));
  const ten = map(makeGame(10, 'starter', 39));
  assert.deepEqual(ten.sources(6,'Known Evil ally'), [7,8,9]);
  for (const i of [8,9]) assert.deepEqual(ten.sources(i,'Known Evil ally'), []);
  for (const i of [4,5]) assert.ok(ten.must(2,i,'Tracking signal'));
}
for (let seed = 1; seed <= 12; seed++) {
  const cfg = cfgFor([0,1,20,20,20,27,31,31],3);
  cfg.seed = seed;
  const {deal, sources} = map(cfg);
  const pair = sources(0,'One Good, one Evil');
  assert.equal(pair.length, 2);
  assert.notEqual(cfg.seats[pair[0]].side, cfg.seats[pair[1]].side);
  assert.ok(pair.every(i => deal[0].clues.some(c => c.includes(deal[i].name))));
  for (const i of [1,5]) {
    const leader = deal.findIndex((p,j) => p.leader && cfg.seats[i].side === cfg.seats[j].side);
    assert.deepEqual(sources(i,'Leader identified'), leader === i ? [] : [leader]);
  }
  cfg.leaders = {good:0, evil:31};
  assert.ok(!map(cfg).edges.some(e => e.title === 'Leader identified'));
}
console.log('Interaction map · '+checked+' lineups, repeatable roles, seeded clues, hidden players and decoys passed.');

// An office must react on the correct seat. Branches retain their provenance.
{
  const cfg = cfgFor([7,9,10,16,13,28,43,31],3);
  cfg.seats[7].office = 49; // Coroner
  const {must, edges} = map(cfg);
  assert.equal(must(0,2,'Unblocked mission hit').source.branch, 'Strike');
  assert.equal(must(0,3,'On the target’s death').kind,'trigger');
  assert.equal(must(1,0,'Prevent elimination').kind,'counter');
  assert.equal(must(5,7,'Witness an elimination').response.r, 49);
  assert.ok(!edges.some(e => e.from === 5 && e.to === 7 && e.source?.slot === 1 && e.kind === 'trigger'));
  cfg.assassin = 'final';
  const final = map(cfg);
  assert.ok(final.must(5,3,'Final shot'));
  assert.ok(!final.find(5,2,'Unblocked mission hit'));
  assert.ok(!final.find(1,5,'Prevent elimination'));
  assert.ok(final.must(0,2,'Unblocked mission hit'));
}
{
  const cfg = cfgFor([4,12,25,14,20,36,40,31],3);
  const {sources, must} = map(cfg);
  assert.deepEqual(sources(6,'First direct scan'), [0,2]);
  assert.equal(must(5,0,'Invert a reading').kind,'counter');
  assert.equal(must(1,2,'Secure a reading').kind,'counter');
  const book = structuredClone(roles);
  book[4].definition.powers[0].steps.find(x => x.op === 'report').truth = 'accurate';
  const trueScan = map(cfg, book);
  assert.ok(!trueScan.find(5,0,'Invert a reading'));
  assert.ok(trueScan.must(0,6,'First direct scan'));
}
{
  const cfg = cfgFor([20,46,47,55,20,42,27,31],3);
  cfg.seats[0].office = 45; // Judge
  const {must, sources} = map(cfg);
  assert.deepEqual(sources(0,'Anonymous tip'), [5]); // Bookmaker, never Chamberlain or Double Agent
  assert.equal(must(5,0,'Anonymous tip').response.r, 45);
  assert.equal(must(0,1,'Trial opens').source.r, 45);
  assert.ok(must(0,2,'Trial reaches a vote'));
  assert.ok(must(2,0,'Prevent elimination'));
  const book = structuredClone(roles);
  const report = book[42].definition.powers[0].steps.find(s => s.op === 'report');
  report.truth = 'possibly_inverted';
  assert.deepEqual(map(cfg, book).sources(0,'Anonymous tip'), []);
  report.truth = 'accurate';
  report.purpose = 'nominate';
  assert.deepEqual(map(cfg, book).sources(0,'Anonymous tip'), []);
  cfg.seats[0].office = null;
  assert.ok(!map(cfg).edges.some(e => e.title === 'Trial opens' || e.title === 'Trial reaches a vote'));
}
{
  // A forged warning still proves receipt. Only the recipient can testify to that fact.
  const {must, sources} = map(cfgFor([45,20,20,34,31]));
  assert.ok(must(3,0,'Direct evidence'));
  assert.deepEqual(sources(0,'Anonymous tip'), [1,2,4]);
  assert.equal(must(2,0,'Anonymous tip').source.seat, 3);
}
// Explicit custom role recipient, visible response, nested branches and a delayed signal.
{
  const {step, newPower} = V2Catalog;
  const cfg = cfgFor([20,9,10,26,28]);
  cfg.seats[1].office = 45;
  const book = structuredClone(roles);
  const power = {...newPower(), steps:[step('decision', {
    audience:'role', role:'judge', visibility:'owner', yesLabel:'Send', noLabel:'Wait',
    yes:[step('notify',{audience:'evil',when:'round',round:4,message:'A signal'})],
    no:[step('notify',{audience:'role',role:'guardian',message:'Stand down'})]
  })]};
  book[20].definition.powers = [power];
  const {must, find} = map(cfg,book);
  assert.ok(must(0,1,'Decision requested'));
  assert.ok(must(1,0,'Private answer'));
  assert.equal(must(0,1,'Message').source.branch, 'Wait');
  assert.ok(!find(0,2,'Message'));
  for (const i of [3,4]) {
    const e = must(0,i,'Message');
    assert.equal(e.source.branch, 'Send');
    assert.match(e.source.when, /4/);
  }
}
{
  const {sources} = map(cfgFor([21,12,4,14,52,26,42,40],3));
  // Detective and Spy observe opposing actions even when cast from off the team.
  assert.deepEqual(sources(4,'Activity check'), [6]);
  assert.deepEqual(sources(5,'Activity check'), [0,1,2,3]);
  // Lookout and Bookmaker count only mission members, never off-team powers.
  assert.deepEqual(sources(0,'Activity check'), [2,3]);
  assert.deepEqual(sources(6,'Wager clue'), [2,3]);
}
{
  const {must,find}=map(cfgFor([18,14,12,28,31]));
  // A Glassblower can watch the Tracker on a mission. The Locksmith acts off it.
  assert.equal(must(1,0,'Activity changes a branch').kind,'trigger');
  assert.ok(!find(2,0,'Activity changes a branch'));
  assert.ok(!find(4,0,'Activity changes a branch'));
  assert.match(must(0,1,'Message').why,/Someone in this group chose a power/);
}
console.log('Interaction map · strikes, scans, counters, offices, evidence, custom decisions and activity scopes passed.');

// Project only enabled mechanics and reflect this deal's actual seeded duties.
{
  const index = id => roles.findIndex(r => r.id === id);
  const cfg = cfgFor(['seer','guardian','vigilante','villager','villager','assassin','usurper','minion'].map(index),3);
  cfg.seats[3].office=index('judge');
  cfg.rules={health:'wounds',medic:true,hunt:true,scan:true,nightGuard:true,nightRescue:true,healerStrike:true,marshal:'public',
    witness:true,assassinCurve:[100,80,60,40,20],usurper:'crew'};
  const projected=map(cfg);
  const duty=key=>projected.deal.findIndex(p=>p.clues.some(c=>c.startsWith(key+' · ')));
  projected.must(5,duty('Witness'),'Identify the shooter');
  projected.must(5,3,'Attempt opens a trial');
  projected.must(5,duty('Investigator'),'Investigate each mission');
  projected.must(6,5,'Known pack member');
  projected.must(6,1,'Pack strike');
  projected.must(duty('Night guard'),5,'Night guard');
  projected.must(duty('Night healer'),5,'Healer strike');
  projected.must(duty('Medic'),5,'Field treatment');
  projected.must(3,6,'Crew ratified');
  assert.equal(projected.must(2,1,'Public Marshal').actual,true);
  assert.ok(!projected.find(5,3,'Final shot'));
  assert.ok(!projected.find(3,6,'Captain elected'));
  cfg.rules={marshal:'hidden',usurper:'deputy'};
  const changed=map(cfg);
  changed.must(3,6,'Deputy elected');
  changed.must(2,1,'Marshal nomination');
  changed.must(5,3,'Final shot');
  for(const stale of ['Public Marshal','Pack strike','Identify the shooter','Night guard','Field treatment','Crew ratified'])
    assert.ok(!changed.edges.some(e=>e.title===stale),stale);
}
console.log('Interaction map · active table rules, assignments, hidden roles and reset passed.');
