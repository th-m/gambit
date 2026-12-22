// Run against a built guide in a disposable, offline browser context.
// Usage: node qa-flows.cjs [path/to/gambit-characters.html]
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {resolve} = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const guide = resolve(process.argv[2] || 'dist/gambit-characters.html');
const load = suffix => JSON.parse(readFileSync(resolve(__dirname, 'dist/gambit-characters' + suffix), 'utf8'));
const {characters} = load('.json');
const operations = load('.schema.json').definitions.step.oneOf.map(x => x.properties.op.const);
const walkthroughs = ['architecture', 'data-flow', 'model', 'crosswind', 'warrant', 'simulation'];
const flatten = steps => steps.flatMap(s => [s.op, ...flatten(s.yes || []), ...flatten(s.no || [])]);
const opList = root => root.locator('[data-flow-op]').evaluateAll(nodes => nodes.map(n => n.dataset.flowOp));
const expectCrosswind = async (root, count, delayed = false) => {
  const step = op => root.locator('[data-flow-op="' + op + '"]').first().textContent();
  assert.match(await step('choose'), new RegExp(count + '\\s+other living players', 'i'));
  assert.match(await step('observe'), /next/i);
  if (delayed) assert.match(await step('report'), /round\s*4/i);
};

(async () => {
  const browser = await chromium.launch({channel: 'chrome', headless: true});
  try {
    const page = await browser.newPage({offline: true, viewport: {width: 1280, height: 900}});
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => {
      if (/^https?:/.test(r.url())) errors.push('Unexpected network request ' + r.url().slice(0, 120));
    });
    const dialog = page.locator('#flow-dialog');
    const topic = dialog.locator('[data-flow-topic]');
    const role = dialog.locator('[data-flow-role]');
    const close = dialog.locator('[data-flow-close]');
    const cardButton = page.locator('[data-flow-current]:visible').first();
    const preview = page.locator('#st-live [data-flow-preview]');
    const set = (id, value) => page.selectOption('#' + id, String(value));
    const fit = async width => {
      await page.setViewportSize({width, height: 810});
      const clipped = await page.evaluate(() => {
        const els = [document.documentElement, ...document.querySelectorAll(
          'dialog[open], #st-live, .gf-toolbar, .gf-scroll, .gf-graph'
        )];
        return els.filter(x => x.clientWidth && x.scrollWidth > x.clientWidth + 1).map(x => x.id || x.tagName);
      });
      assert.deepEqual(clipped, [], 'Horizontal overflow at ' + width + 'px');
    };

    const url = pathToFileURL(guide).href;
    await page.goto(url);
    await page.focus('#flow-open');
    await page.keyboard.press('Enter');
    await dialog.waitFor();
    assert.ok(await dialog.evaluate(d => d.open && d.contains(document.activeElement)));
    assert.equal(await page.getByRole('dialog', {name: /\S/}).count(), 1);
    assert.equal(await topic.inputValue(), 'architecture');
    const diagrams = new Set();
    for (const id of walkthroughs) {
      await topic.selectOption(id);
      const svg = dialog.locator('svg[role="img"]:visible').first();
      await svg.waitFor();
      assert.ok(await role.isHidden(), id + ' should not show the character picker');
      const names = await svg.evaluate(el => (el.getAttribute('aria-labelledby') || '').split(/\s+/)
        .map(ref => el.querySelector('#' + CSS.escape(ref))?.textContent?.trim()));
      assert.ok(names.length === 2 && names.every(Boolean), id + ' needs a title and description');
      diagrams.add(names[0]);
      await fit(320);
      const example = {crosswind: 'crosswind', warrant: 'writ-bearer'}[id];
      if (example) {
        await dialog.locator('[data-flow-example]').click();
        assert.equal(await topic.inputValue(), 'character');
        assert.equal(await role.inputValue(), example);
      }
    }
    assert.equal(diagrams.size, walkthroughs.length);
    for (const field of [topic, close]) assert.match(await field.ariaSnapshot(), /(?:combobox|button) "[^"]+/);
    await page.keyboard.press('Escape');
    await dialog.waitFor({state: 'hidden'});
    assert.ok(await page.locator('#flow-open').evaluate(b => document.activeElement === b));
    await page.click('#flow-open');
    await topic.selectOption('character');
    assert.match(await role.ariaSnapshot(), /combobox "[^"]+/);
    console.log('Six distinct named diagrams, keyboard access and narrow-screen navigation passed.');

    const seen = new Set();
    let powers = 0;
    for (const def of characters) {
      await role.selectOption(def.id);
      assert.equal(await dialog.locator('.gf-bio h3').textContent(), def.name);
      assert.equal(await dialog.locator('[data-flow-power]').count(), def.powers.length, def.name);
      assert.equal(await dialog.locator('[data-flow-trigger]').count(), def.powers.length, def.name);
      const expected = def.powers.flatMap(p => flatten(p.steps));
      assert.deepEqual(await opList(dialog), expected, def.name + ' step order');
      assert.equal(await dialog.locator('[data-flow-op]:visible').count(), expected.length, def.name);
      for (const op of expected) seen.add(op);
      powers += def.powers.length;
      const labels = await dialog.locator('.gf-role-view').innerText();
      assert.doesNotMatch(labels, /\bundefined\b|\[object Object\]/, def.name);
      if (!def.powers.length) assert.match(labels, /ballot|pass|fail/i, def.name);
      if (def.id === 'writ-bearer') {
        assert.match(labels, /pardon/i);
        assert.match(labels, /if everyone abstains, the branch ends/i);
      }
      if (def.id === 'crosswind') await expectCrosswind(dialog, 2);
    }
    // Treatment is also available through a custom power. Check that node below.
    assert.deepEqual([...seen].sort(), operations.filter(op=>op!=='heal').sort());
    console.log(characters.length + ' characters, ' + powers + ' powers and all ' + seen.size + ' step types match the catalog.');

    await role.selectOption('writ-bearer');
    for (const w of [320, 390, 768, 896, 1280]) await fit(w);
    await dialog.locator('[data-power-link="1"]').click();
    assert.ok(await dialog.locator('[data-flow-power="1"]').evaluate(node => node === document.activeElement));
    await dialog.getByRole('button', {name: 'Next character'}).click();
    assert.notEqual(await role.inputValue(), 'writ-bearer');
    await dialog.getByRole('button', {name: 'Previous character'}).click();
    assert.equal(await role.inputValue(), 'writ-bearer');
    await close.click();
    const index = characters.findIndex(r => r.id === 'crosswind');
    await fit(390);
    await page.click('#role-' + index);
    await cardButton.click();
    assert.equal(await role.inputValue(), 'crosswind');
    await expectCrosswind(dialog, 2);
    await page.keyboard.press('Escape');
    await dialog.waitFor({state: 'hidden'});
    assert.ok(await cardButton.isVisible(), 'Closing a diagram should preserve the mobile case file');
    await page.click('#closefile');
    await fit(1280);
    await page.click('#role-' + index);
    await page.click('[data-definition="' + index + '"]');
    await page.click('#modal [data-flow-current="' + index + '"]');
    await expectCrosswind(dialog, 2);
    await close.click();
    assert.ok(await page.isVisible('#modal[open]'), 'Closing a diagram should preserve schema comparison');
    await page.click('#close-modal');
    await page.locator('[data-st-clone="' + index + '"]:visible').first().click();

    await page.fill('#st-name', 'Flow test');
    await expectCrosswind(preview, 2);
    await preview.locator('[data-flow-op="observe"]').click();
    assert.equal(await page.evaluate(() => document.activeElement.id), 'ga-r0-1-type');
    await set('ga-r0-0-count', 4);
    await expectCrosswind(preview, 4);
    await page.click('#st-undo');
    await expectCrosswind(preview, 2);
    await page.click('#st-redo');
    await set('ga-r0-2-when', 'round');
    await expectCrosswind(preview, 4, true);
    // Deliberately leave each branch incomplete for an edit, then configure both outcomes.
    await set('ga-r0-add', 'condition');
    assert.ok(await page.isDisabled('#st-save'));
    assert.ok((await opList(preview)).includes('condition'));
    await set('ga-r0-3-yes-add', 'decision');
    await set('ga-r0-3-yes-0-yes-add', 'notify');
    await set('ga-r0-3-yes-0-no-add', 'prevent');
    await set('ga-r0-3-no-add', 'strike');
    await set('ga-r0-3-yes-add','heal');
    const heal = preview.locator('[data-flow-op="heal"]');
    assert.match(await heal.textContent(), /Treat one injury/);
    assert.match(await heal.textContent(), /Wounds only/);
    for (const op of await opList(preview)) seen.add(op);
    assert.deepEqual([...seen].sort(), operations.sort());
    const prompt = 'Open <b>case</b> & decide?';
    await page.fill('#ga-r0-3-yes-0-prompt', prompt);
    assert.equal(await page.textContent('#st-error'), '');
    const edited = JSON.parse(await page.textContent('#st-live pre'));
    const expected = flatten(edited.powers[0].steps);
    assert.deepEqual(await opList(preview), expected);
    await page.locator('#studio [data-flow-draft]:visible').first().click();
    await expectCrosswind(dialog, 4, true);
    assert.deepEqual(await opList(dialog), expected);
    assert.ok((await dialog.textContent()).includes(prompt), 'Show the question literally');
    assert.ok(!(await dialog.innerHTML()).includes('<b>case</b>'), 'Question markup must stay inert');
    for (const w of [320, 390, 896, 1280]) await fit(w);
    await page.keyboard.press('Escape');
    await dialog.waitFor({state: 'hidden'});
    assert.ok(await page.locator('#studio').isVisible(), 'Escape should leave the editor open');
    await page.click('#st-save');
    await page.locator('#studio').waitFor({state: 'hidden'});
    await page.reload();
    await page.click('#st-mine');
    await page.click('#role-' + characters.length);
    await cardButton.click();
    assert.equal(await role.inputValue(), edited.id);
    assert.deepEqual(await opList(dialog), expected);
    await expectCrosswind(dialog, 4, true);
    await close.click();
    await page.locator('[data-st-edit]:visible').first().click();
    await set('ga-r0-0-count', 3);
    await expectCrosswind(preview, 3, true);
    await page.click('#st-save');
    await cardButton.click();
    assert.equal(await role.inputValue(), edited.id);
    await expectCrosswind(dialog, 3, true);
    await role.selectOption('crosswind');
    await expectCrosswind(dialog, 2);
    await close.click();
    // Fresh navigations exercise the same bookmarks as a file opened from a link.
    for (const hash of ['diagrams', 'flow-crosswind', 'flow-' + edited.id]) {
      await page.goto('about:blank');
      await page.goto(url + '#' + hash);
      await dialog.waitFor();
      if (hash === 'diagrams') assert.equal(await topic.inputValue(), 'architecture');
      else await expectCrosswind(dialog, hash === 'flow-crosswind' ? 2 : 3);
    }
    await page.goto(url + '#flow-writ-bearer');
    await page.waitForFunction(() => document.querySelector('[data-flow-role]').value === 'writ-bearer');
    await page.goto(url + '#diagrams');
    await page.waitForFunction(() => document.querySelector('[data-flow-topic]').value === 'architecture');
    await page.goBack();
    await page.waitForFunction(() => document.querySelector('[data-flow-role]').value === 'writ-bearer');
    assert.deepEqual(errors, []);
    console.log('Role details, live editing, undo, delayed reports, nested decisions, saved copies and preset isolation passed offline.');
  } finally {
    await browser.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
