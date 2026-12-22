import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';

// PEA pole attachment rules from BE 2570: no contribution fee, 40 baht per pole once, and 2.80 baht per mm of cable diameter per pole per year. The 2-core drop cable (Drop OFC 2C) pays the yearly fee only.
const diameters = {'ADSS 144C': 15, 'ARSS 12C': 11, 'ARSS 24C': 11, 'ARSS 60C': 12, 'ARSS 144C': 17, 'ARSS 216C': 17, 'Drop OFC 2C': 6.5};
const number = text => Number(text.replace(/[^0-9.]/g, ''));

async function openPage(storage = {}) {
  let html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  html = html.replace(/<script type="module" src="\.\/estimator-central-auth\.mjs"><\/script>/, '');
  const match = html.match(/<script type="module">([\s\S]*?)<\/script>/);
  html = html.replace(match[0], '').replace('</body>', `<script>${match[1]}</script></body>`);
  const dom = new JSDOM(html, {
    url: 'https://estimator.example.test/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(window) {
      for (const [key, value] of Object.entries(storage)) window.localStorage.setItem(key, value);
      window.estimatorCentralBoot = async () => ({sub: 'u'});
      window.fetch = async () => Response.json({items: [], truncated: false});
      window.estimatorApiFetch = window.fetch;
    },
  });
  await new Promise(resolve => setTimeout(resolve, 80));
  dom.window.document.getElementById('expandAll').dispatchEvent(new dom.window.MouseEvent('click', {bubbles: true}));
  return dom;
}

test('PEA fee follows the 2570 rules for every cable size that can take a permission fee', async () => {
  const dom = await openPage(), d = dom.window.document;
  const selects = [...d.querySelectorAll('select[data-permission-provider]')];
  assert.ok(selects.length > 0);
  for (const select of selects) {
    const index = select.dataset.permissionProvider, name = select.title, diameter = diameters[name];
    assert.ok(diameter, 'unknown cable ' + name);
    const qty = d.querySelector(`[data-qty="${index}"]`);
    qty.value = '95'; qty.dispatchEvent(new dom.window.Event('input', {bubbles: true}));
    select.value = 'PEA'; select.dispatchEvent(new dom.window.Event('change', {bubbles: true}));
    const spans = 4, free = name === 'Drop OFC 2C', yearly = 2.8 * diameter * spans, install = free ? 0 : 40 * spans;
    assert.ok(Math.abs(number(d.getElementById('permissionTotal').textContent) - (install + yearly)) < 0.01, name + ' first year');
    assert.ok(Math.abs(number(d.getElementById('permissionMetricNote').textContent.split('ปีถัดไป')[1]) - yearly) < 0.01, name + ' next year');
    select.value = ''; select.dispatchEvent(new dom.window.Event('change', {bubbles: true}));
  }
});

test('the PEA settings show the 2570 rates, and rates saved by the old formula are not reused', async () => {
  const old = JSON.stringify({PEA: {spanMeters: 30, cableRate: 900, installRate: 40, annualRate: 55}, MEA: {spanMeters: 25, fixedRate: 46, diameterRate: 4.5}});
  const dom = await openPage({'fiber-estimator-permission-settings-v1': old}), d = dom.window.document;
  const value = key => d.querySelector(`[data-permission-setting="${key}"]`).value;
  assert.deepEqual(['PEA.cableRate', 'PEA.installRate', 'PEA.annualRate'].map(value), ['0', '40', '2.8']);
  assert.match(d.getElementById('peaFormulaText').textContent, /เส้นผ่านศูนย์กลาง × 2\.8/);
  assert.match(d.getElementById('peaFormulaText').textContent, /Drop OFC 2C ไม่คิดค่าดำเนินการ คิดเฉพาะค่ารายปี/);
  assert.equal(d.getElementById('meaFormulaText').textContent.includes('4.5'), true);
});
