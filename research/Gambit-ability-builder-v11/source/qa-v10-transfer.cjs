'use strict'
// Back up and restore synthetic v9 data using isolated browser contexts.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright')
const { pathToFileURL } = require('node:url')
const { resolve } = require('node:path')
const assert = require('node:assert/strict')
const { readFile } = require('node:fs/promises')
const url = file => pathToFileURL(resolve(file)).href + '#formats'
const old = url(process.env.V9_GUIDE || '../../Gambit-ability-builder-v9/gambit-characters.html')
const current = url(process.env.GUIDE || 'dist/gambit-characters.html')
const field = (p, id) => p.locator('[data-vfield="' + id + '"]')
const click = (p, cmd) => p.locator('[data-vcmd="' + cmd + '"]').first().click()
const backups = async page => {
  await click(page, 'tab:files')
  await page.locator('#v9 summary:has-text("Local data and backups")').click()
}
const errors = []
;(async () => {
  const browser = await chromium.launch({channel:'chrome'})
  async function isolated(href) {
    const page = await browser.newPage({ offline:true, acceptDownloads:true })
    page.setDefaultTimeout(6000)
    page.on('dialog', d => d.accept())
    page.on('pageerror', e => errors.push(e.message))
    await page.goto(href)
    await page.waitForSelector('#v9[open]')
    return page
  }
  try {
    const previous = await isolated(old)
    await field(previous, 'format').selectOption('election')
    await field(previous, 'fallback').selectOption('survivors')
    await click(previous, 'tab:files')
    await field(previous, 'newName').fill('Saved cabinet')
    await click(previous, 'save')
    await click(previous, 'tab:simulate')
    await click(previous, 'direct')
    await click(previous, 'suggest')
    await click(previous, 'keep')
    await click(previous, 'exit')
    await backups(previous)
    const pending = previous.waitForEvent('download')
    await click(previous, 'backup')
    const data = await readFile(await (await pending).path())
    const formats = JSON.parse(data).items['gambit.formats.v1']
    assert.equal(JSON.parse(formats).copies[0].config.title, 'Saved cabinet')
    const p = await isolated(current)
    await backups(p)
    const upload = p.waitForEvent('filechooser')
    await click(p, 'restore')
    const reloaded = p.waitForEvent('load')
    await (await upload).setFiles({name:'gambit-local.json',mimeType:'application/json',buffer:data})
    await reloaded
    const db = page => page.evaluate(() => JSON.parse(localStorage['gambit.formats.v1']))
    assert.deepEqual(await db(p), JSON.parse(formats))
    await click(p, 'tab:files')
    await click(p, 'resume:0')
    // Classic rules are frozen, so an older recording replays choice by choice.
    await p.getByText(/ decisions$/).first().waitFor()
    await click(p, 'exit')
    await click(p, 'tab:files')
    await click(p, 'open:0')
    assert.equal(await field(p, 'format').inputValue(), 'election')
    assert.equal(await field(p, 'fallback').inputValue(), 'survivors')
    await click(p, 'tab:roles')
    await click(p, 'upgrade')
    assert.equal((await db(p)).drafts["election-8"].catalog, 1)
    assert.deepEqual((await db(p)).copies, JSON.parse(formats).copies)
    assert.deepEqual(await db(previous), JSON.parse(formats))
    assert.deepEqual(errors, [])
    console.log('v9 backup restored. Named copy preserved, legacy replay resumed, v10 draft upgraded in isolation.')
  } finally {
    await browser.close()
  }
})().catch(e => { console.error(e); process.exitCode=1 })
