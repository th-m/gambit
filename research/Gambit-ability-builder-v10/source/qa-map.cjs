// Exercise the file as a user in an isolated, offline browser profile.
// Usage: node qa-map.cjs [path/to/gambit-characters.html]
const assert = require('node:assert/strict');
const {resolve} = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const guide = resolve(process.argv[2] || 'dist/gambit-characters.html');

(async () => {
  const browser = await chromium.launch({channel: 'chrome', headless: true});
  try {
    const page = await browser.newPage({offline: true, viewport: {width: 1280, height: 900}});
    const errors = [];
    page.setDefaultTimeout(5000);
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', req => {
      if (/^https?:/.test(req.url())) errors.push('Unexpected network request ' + req.url().slice(0, 120));
    });
    await page.goto(pathToFileURL(guide).href + '#builder');
    const map = page.locator('#gm-map');
    const dialog = page.locator('#gm-dialog');
    const detail = map.locator('[data-gm-detail]');
    const pair = key => map.locator('[data-gm-pair="' + key + '"]');
    const filter = id => map.locator('[data-gm-filter="' + id + '"]').click();
    const links = async () => {
      await page.click('#b-tabs [data-tab="links"]');
      await map.waitFor();
    };
    const load = async id => {
      await page.selectOption('#b-preset', id);
      assert.ok(await page.isEnabled('#b-simulate'), 'Unexpected deal blocker for ' + id);
      await links();
    };
    // External source of truth is the current lineup, including duplicate roles
    // and offices held by the same player. Player names change on redeal.
    const checkSeats = async (size, label) => {
      const {seats, nodes, pairs} = await page.evaluate(() => {
        const seats = Array.from(document.querySelectorAll('#b-teams [data-holder]'), row => [
          row.querySelector('.b-seattop').firstChild.textContent.trim(),
          row.querySelector('.cond').textContent,
          ...Array.from(row.querySelectorAll('small'),node=>node.textContent.replace(/^(\+|Goal ·)\s*/, ''))
        ].filter(Boolean));
        const graph = document.querySelector('#gm-map');
        const nodes = Array.from(graph.querySelectorAll('[data-gm-seat]'), b => ({
          id: +b.dataset.gmSeat, label: [b.textContent, b.ariaLabel, b.title].join(' ')
        }));
        const pairs = Array.from(graph.querySelectorAll('[data-gm-pair]'), b => b.dataset.gmPair);
        return {seats, nodes, pairs};
      });
      assert.equal(seats.length, size, label);
      assert.deepEqual(nodes.map(n => n.id).sort((a, b) => a - b), seats.map((_, i) => i), label);
      for (const {id, label: text} of nodes) {
        for (const name of seats[id]) assert.ok(text.includes(name), label + ' missing ' + name + ' in ' + text);
      }
      assert.ok(pairs.length && pairs.length <= size * size, label + ' needs a populated matrix');
      assert.equal(new Set(pairs).size, pairs.length, label + ' duplicate cell');
      for (const key of pairs) {
        assert.match(key, /^\d+:\d+$/);
        assert.ok(key.split(':').every(i => Number(i) < size), label + ' stale cell ' + key);
      }
      return seats;
    };

    const expanded=['hidden-court','last-election','crossfire','black-market'];
    for (let n = 5; n <= 10; n++) {
      await page.click('#b-sizes [data-size="' + n + '"]');
      const presets = await page.locator('#b-preset option').evaluateAll(opts => opts.map(o => o.value));
      const variants=require('./v7-picker.json').results.filter(r=>r.size===n).map(r=>r.preset);
      assert.deepEqual(presets.filter(id=>id.startsWith('v7-')),variants);
      assert.equal(presets.length, (n===8 ? 14 : 10)+variants.length);
      assert.deepEqual(presets.filter(id=>expanded.includes(id)),n===8 ? expanded : []);
      for (const id of presets) {
        await load(id);
        await checkSeats(n, n + ' players · ' + id);
      }
    }
    console.log('All 64 originals and '+require('./v7-picker.json').results.length+' tested variations match the game builder, including secondary characters, objectives and duplicate roles.');

    await page.click('[data-size="8"]');
    await load('hidden-court');
    await filter('intel');
    assert.ok(await pair('6:5').isHidden(), 'The Sleeper should not appear on the Assassin’s ally list');
    await filter('counter');
    await pair('6:5').click();
    assert.match(await detail.textContent(), /Hidden from allies/);
    await load('last-election');
    await filter('trigger');
    await pair('1:5').click();
    assert.match(await detail.textContent(), /Captain elected[\s\S]*2 failed missions/);
    await filter('effect');
    await pair('6:0').click();
    assert.match(await detail.textContent(), /Recast a ballot/);
    await load('crossfire');
    await filter('goal');
    await pair('5:6').click();
    assert.match(await detail.textContent(), /Sole survivor/);
    await map.locator('[data-gm-seat="6"]').click();
    await detail.locator('[data-gm-rule]').filter({hasText:'Goal only · Last Witness'}).click();
    assert.equal(await page.locator('[data-flow-role]').inputValue(),'last-witness');
    await page.keyboard.press('Escape');
    await filter('trigger');
    await pair('5:1').click();
    assert.match(await detail.textContent(), /Inherit a power/);
    await load('black-market');
    await filter('counter');
    await pair('5:0').click();
    assert.match(await detail.textContent(), /Steal a power/);
    await filter('effect');
    await pair('0:5').click();
    assert.match(await detail.textContent(), /Give charges/);
    await filter('all');
    console.log('All four expansion tables expose working role, election, goal and resource links.');

    await load('mystery');
    await filter('intel');
    // The Oracle receives two candidates. The Saboteur hides from the Seer.
    assert.ok(await pair('1:0').isVisible(), 'Seer candidate');
    assert.ok(await pair('6:0').isVisible(), 'Phantom decoy');
    assert.ok(await pair('5:1').isHidden(), 'Hidden Saboteur appeared as a known Evil player');
    await pair('6:0').focus();
    await page.keyboard.press('Enter');
    assert.ok(await detail.locator('[data-gm-edge]').count());
    assert.match(await detail.textContent(), /Phantom/i);
    assert.match(await detail.textContent(), /Oracle/i);
    await filter('counter');
    assert.ok(await pair('5:1').isVisible(), 'Saboteur counters the Seer');
    await filter('all');
    await load('trial');
    await filter('trigger');
    await pair('1:5').click();
    assert.match(await detail.textContent(), /trial/i, 'Judge opens a trial where Pardoner can act');
    await filter('effect');
    assert.ok(await map.locator('[data-gm-pair]:visible').count());
    await filter('all');
    await map.locator('[data-gm-seat="2"]').click();
    assert.match(await detail.textContent(), /Tracker/);
    await page.click('#b-compare');
    assert.equal(await page.locator('#b-recaps [data-inspect]:visible').count(), 8);
    await page.click('#b-buzz');
    assert.match(await page.innerText('#b-pairing'), /tracked/i);
    console.log('Directed intel, decoys, counters, trial triggers, seat selection and Tracker demo passed.');

    await load('starter');
    const initial = await checkSeats(8, 'before redeal');
    await page.click('#b-redeal');
    assert.notDeepEqual(await checkSeats(8, 'after redeal'), initial);
    await page.click('#b-undo');
    assert.deepEqual(await checkSeats(8, 'restored deal'), initial);
    // Remove the fixed leader. Invalid lineups must not expose a stale map.
    await page.click('[data-swap="0"]');
    await page.click('[data-assign="20"]');
    assert.ok(await page.isDisabled('#b-simulate'));
    assert.ok(await page.isDisabled('#b-map'));
    assert.ok(await map.isHidden());
    await page.click('#b-undo');
    await links();
    assert.deepEqual(await checkSeats(8, 'restored leader'), initial);

    // Build a real notify step addressed only to the character in seat 2.
    await page.click('#b-switch');
    await page.click('#st-new');
    await page.fill('#st-name', 'Field contact');
    await page.click('#ga-powers');
    await page.click('#st-add-power');
    await page.fill('#ga-label', 'Signal Tracker');
    await page.selectOption('#ga-r0-add', 'notify');
    await page.selectOption('#ga-r0-0-audience', 'role');
    await page.selectOption('#ga-r0-0-role', 'tracker');
    await page.fill('#ga-r0-0-message', 'Message for Tracker');
    assert.equal(await page.textContent('#st-error'), '');
    await page.click('#st-save');
    await page.click('#b-switch');
    await page.click('[data-swap="4"]');
    await page.selectOption('#b-group', 'My characters');
    await page.click('#b-options [data-assign]');
    await page.reload();
    await links();
    const custom = await checkSeats(8, 'saved custom character');
    assert.equal(custom[4][1], 'Field contact');
    await pair('4:2').click();
    assert.match(await detail.textContent(), /Message for Tracker/i);
    await page.click('[data-swap="2"]');
    await page.click('[data-assign="20"]');
    await links();
    assert.ok(await pair('4:2').isHidden(), 'Named Tracker recipient is no longer seated');
    await page.click('#b-undo');
    await links();
    assert.ok(await pair('4:2').isVisible());
    console.log('Redeal, undo, blocking, custom recipient changes and reload passed.');

    await page.click('[data-size="10"]');
    await load('starter');
    const expand = map.locator('[data-gm-expand]');
    const fit = async width => {
      const overflow = await page.evaluate(() => [document.documentElement,
        ...document.querySelectorAll('#b-panel, #gm-map, #gm-dialog[open]')
      ].filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 1).map(el => el.id || el.tagName));
      assert.deepEqual(overflow, [], 'Overflow at ' + width + 'px outside the matrix');
    };
    for (const width of [1280, 896, 390, 320]) {
      await page.setViewportSize({width, height: 810});
      await links();
      await fit(width);
      await expand.focus();
      await page.keyboard.press('Enter');
      await dialog.waitFor();
      assert.ok(await dialog.evaluate(el => el.open && el.contains(document.activeElement)));
      assert.equal(await dialog.locator('[data-gm-seat]').count(), 10);
      await dialog.locator('[data-gm-seat="9"]').click();
      await fit(width);
      await page.keyboard.press('Escape');
      await dialog.waitFor({state: 'hidden'});
      assert.ok(await map.isVisible());
    }
    await page.setViewportSize({width: 1280, height: 900});
    await page.click('#b-map');
    await dialog.waitFor();
    await page.keyboard.press('Escape');
    await dialog.waitFor({state: 'hidden'});
    await page.click('[data-size="8"]');
    await load('tips');
    await page.goto(pathToFileURL(guide).href+'#interactions');
    await dialog.waitFor();
    await dialog.locator('[data-gm-view="paths"]').click();
    await dialog.locator('[data-gm-hub]').selectOption('2');
    await dialog.locator('[data-gm-via="5:2"]').click();
    const trace=dialog.locator('[data-gm-detail]');
    assert.match(await trace.locator('.gm-path').textContent(), /Bookmaker/);
    assert.match(await trace.locator('.gm-path').textContent(), /Anonymous tip/);
    assert.match(await trace.locator('.gm-path').textContent(), /Judge/);
    const prev=await trace.locator('.gm-events').textContent();
    await trace.locator('[data-gm-step="1"]').click();
    assert.notEqual(await trace.locator('.gm-events').textContent(),prev);
    await trace.locator('[data-gm-step="-1"]').click();
    assert.equal(await trace.locator('.gm-events').textContent(),prev);
    await trace.locator('[data-gm-rule]').first().click();
    await page.locator('#flow-dialog').waitFor();
    assert.equal(await page.locator('[data-flow-role]').inputValue(),'bookmaker');
    await page.keyboard.press('Escape');
    await page.locator('#flow-dialog').waitFor({state:'hidden'});
    assert.ok(await dialog.isVisible());
    await dialog.locator('[data-gm-deal]').check();
    assert.ok(await dialog.locator('[data-gm-via="5:2"]').isHidden() ||
      !(await trace.locator('.gm-events').textContent()).includes('Anonymous tip'));
    for(const width of [1280,978,768,390,320]){
      await page.setViewportSize({width,height:810});
      await fit(width);
    }
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
    await page.goto('about:blank');
    await page.goto(pathToFileURL(guide).href+'#interactions');
    await dialog.waitFor();
    console.log('Player paths, opening deal, nested flowcharts, changes of link and direct bookmarks passed.');
    assert.deepEqual(errors, []);
    console.log('Inline and expanded diagrams, keyboard navigation and 320–1280px widths passed offline.');
  } finally {
    await browser.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
