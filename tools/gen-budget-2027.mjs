// Budget 2027 page: /taxcalc/budget-2027/
// PRE mode (now): today's FY 2026-27 rules + calculator + what to watch + history.
// POST mode (Budget day): set BUDGET.status = 'post' and fill BUDGET.fy2728 from the Budget speech /
// Finance Bill, then run:  node taxcalc/tools/gen-budget-2027.mjs && python3 nxtcraft.github.io/tools/section-bar.py
// The script self-checks its tax formula against taxcalc/js/tax.js before writing.
import fs from 'fs'; import vm from 'vm'; import path from 'path';
const ROOT = process.env.HOME + '/vscode-code';
const SITE = 'https://nxtcraft.github.io';

// ======================= EDIT ON BUDGET DAY =======================
const BUDGET = {
  status: 'pre',                       // 'pre' until the speech, then 'post'
  expectedDate: 'Monday, 1 February 2027',
  checked: '28 November 2026',
  fy2728: null,
  // fy2728 example shape (fill from the official documents on Budget day):
  // { slabs: [{min:0,max:400000,rate:0}, ...], stdDed: 75000, rebateLimit: 1200000, rebateMax: 60000,
  //   oldRegimeChanged: false, notes: ['…plain-language change…'], source: 'Budget speech 2027-28, Part B', sourceUrl: 'https://www.indiabudget.gov.in/' }
};
// ==================================================================
// Test hook (never used for the live site): NC_TEST_POST=1 NC_OUT=/tmp/x.html renders POST mode with dummy numbers.
if (process.env.NC_TEST_POST) { BUDGET.status = 'post'; BUDGET.fy2728 = { slabs: [{min:0,max:500000,rate:0},{min:500000,max:900000,rate:5},{min:900000,max:1300000,rate:10},{min:1300000,max:1700000,rate:15},{min:1700000,max:2100000,rate:20},{min:2100000,max:2500000,rate:25},{min:2500000,max:null,rate:30}], stdDed: 100000, rebateLimit: 1300000, rebateMax: 70000, oldRegimeChanged: false, notes: ['TEST DATA ONLY'], source: 'TEST', sourceUrl: 'https://example.com/' }; }

const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(ROOT + '/taxcalc/js/tax.js', 'utf8') + ';this.T=taxOnTaxable;this.S=calcTaxOnSlabs;this.SC=calcSurcharge;this.N=NEW_SLABS_2526;', ctx);
const inr = n => '₹' + Math.round(n).toLocaleString('en-IN');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const L = n => n >= 1e7 ? `${+(n / 1e7).toFixed(2)} crore` : `${+(n / 1e5).toFixed(2)} lakh`;

// Generic new-regime tax with parameters (same steps as tax.js taxOnTaxable for the new regime).
// This exact function text is also embedded in the page for the live calculator.
const TAXFN = `function taxNewP(ti,P){ti=Math.max(0,ti);var r=calcTaxOnSlabs(ti,P.slabs),tax=r.tax;
if(ti<=P.rebateLimit){tax-=Math.min(tax,P.rebateMax);}else if(tax>ti-P.rebateLimit){tax=ti-P.rebateLimit;}
var sur=calcSurcharge(tax,ti,'new');var T=[50000000,20000000,10000000,5000000].find(function(t){return ti>t});
if(T&&sur>0){var tt=calcTaxOnSlabs(T,P.slabs).tax,cap=tt+calcSurcharge(tt,T,'new')+(ti-T);if(tax+sur>cap)sur=Math.max(0,cap-tax);}
return (tax+sur)*1.04;}`;
vm.runInContext(TAXFN + ';this.TP=taxNewP;', ctx);
const CUR = { slabs: ctx.N, stdDed: 75000, rebateLimit: 1200000, rebateMax: 60000 };
// Self-check: parameterised formula must equal tax.js for FY 2026-27 at every income band.
for (let ti = 0; ti <= 60000000; ti += ti < 3000000 ? 1000 : 50000) {
  const a = ctx.T(ti, 'new', '2627').totalTax, b = ctx.TP(ti, CUR);
  if (Math.abs(a - b) > 0.5) { console.error('SELF-CHECK FAILED at', ti, a, b); process.exit(1); }
}
const P = BUDGET.status === 'post' && BUDGET.fy2728 ? BUDGET.fy2728 : null;
if (BUDGET.status === 'post' && !P) { console.error('status=post needs fy2728'); process.exit(1); }

const SAL = [800000, 1000000, 1200000, 1275000, 1500000, 1800000, 2000000, 2500000, 3000000, 4000000, 5000000, 10000000];
const salSlug = g => g >= 1e7 ? `${g / 1e7}-crore` : `${String(+(g / 1e5).toFixed(2)).replace('.', '-')}-lakh`;
const nowTax = g => ctx.T(Math.max(0, g - 75000), 'new', '2627').totalTax;
const newTax = g => ctx.TP(Math.max(0, g - P.stdDed), { ...P, slabs: P.slabs.map(x => ({ ...x, max: x.max == null ? Infinity : x.max })) });
const slabRows = sl => sl.map(s => `<tr><td>${s.max === Infinity || s.max == null ? 'Above ' + inr(s.min) : inr(s.min) + ' – ' + inr(s.max)}</td><td class="n">${s.rate === 0 ? 'Nil' : s.rate + '%'}</td></tr>`).join('');

const url = '/taxcalc/budget-2027/';
const title = P ? `Budget 2027 Income Tax Calculator — New Slabs for FY 2027-28` : 'Budget 2027 Income Tax Calculator: How Your Tax Could Change';
const desc = P ? 'Budget 2027 income tax changes: new slabs for FY 2027-28 and how much more or less tax you pay at every salary. Free calculator.'
  : 'Budget 2027 is expected on 1 February 2027. See your tax under today\'s FY 2026-27 rules, what to watch, and the changes on Budget day. Free calculator.';

const status = P
  ? `<div class="banner post"><strong>Budget 2027 has been presented.</strong> The tables below compare the new rules for FY 2027-28 with FY 2026-27. Changes apply once the Finance Bill is passed, normally from 1 April 2027.</div>`
  : `<div class="banner"><strong>Budget 2027 is expected on ${BUDGET.expectedDate}.</strong> Until then this page shows the rules in force for FY 2026-27. On Budget day it will show the new slabs and how your tax changes.</div>`;

const calc = `<div class="calc"><label for="g">Your annual salary (₹)</label><input id="g" inputmode="numeric" value="1500000">
<div class="out"><div><div class="k">Tax now (FY 2026-27, new regime)</div><div class="v" id="t1">—</div></div>${P ? `<div><div class="k">Tax after Budget 2027 (FY 2027-28)</div><div class="v" id="t2">—</div></div><div class="wide"><div class="k">Change</div><div class="v" id="t3">—</div></div>` : `<div><div class="k">After Budget 2027</div><div class="v soon">Shown on Budget day</div></div>`}</div>
<p class="note">Salaried, below 60, new regime, standard deduction applied, including 87A rebate, marginal relief, surcharge and 4% cess. <a href="/taxcalc/">Full calculator with HRA and old regime →</a></p></div>`;

const cmpTable = P ? `<h2>Who Gains: Tax Before and After Budget 2027</h2>
<div class="tw"><table><tr><th>Salary</th><th class="n">FY 2026-27</th><th class="n">FY 2027-28</th><th class="n">Change</th></tr>
${SAL.map(g => { const a = nowTax(g), b = newTax(g), d = b - a; return `<tr><td><a href="/taxcalc/salary/${salSlug(g)}/">${inr(g)}</a></td><td class="n">${inr(a)}</td><td class="n">${inr(b)}</td><td class="n ${d < 0 ? 'win' : d > 0 ? 'lose' : ''}">${d === 0 ? 'No change' : (d < 0 ? 'Save ' : 'Pay ') + inr(Math.abs(d))}</td></tr>`; }).join('\n')}</table></div>
<h2>New Regime Slabs for FY 2027-28</h2><div class="tw"><table><tr><th>Taxable income</th><th class="n">Rate</th></tr>${slabRows(P.slabs)}</table></div>
<p>Standard deduction: <strong>${inr(P.stdDed)}</strong>. Section 87A rebate: no tax on taxable income up to <strong>${inr(P.rebateLimit)}</strong>.${P.oldRegimeChanged ? '' : ' The old regime is unchanged.'}</p>
${P.notes && P.notes.length ? `<h2>Other Changes for Individuals</h2><ul>${P.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
<div class="src"><strong>Source:</strong> <a href="${P.sourceUrl}" target="_blank" rel="noopener">${esc(P.source)}</a></div>` : '';

const nowTable = `<h2>Your Tax Today at Common Salaries (FY 2026-27)</h2>
<div class="tw"><table><tr><th>Salary</th><th class="n">Tax, new regime</th><th class="n">Effective rate</th></tr>
${SAL.map(g => { const a = nowTax(g); return `<tr><td><a href="/taxcalc/salary/${salSlug(g)}/">${inr(g)}</a></td><td class="n">${inr(a)}</td><td class="n">${(a / g * 100).toFixed(1)}%</td></tr>`; }).join('\n')}</table></div>
<p>Salary up to <strong>₹12.75 lakh</strong> pays no tax in the new regime: ₹12 lakh of taxable income after the ₹75,000 standard deduction is covered by the Section 87A rebate. <a href="/taxcalc/salary/">Tax at every salary from ₹5 lakh to ₹1 crore →</a></p>`;

const rules = `<h2>Income Tax Rules in Force Now (FY 2026-27)</h2>
<div class="two"><div><h3>New regime (default)</h3><div class="tw"><table><tr><th>Taxable income</th><th class="n">Rate</th></tr>${slabRows(ctx.N)}</table></div>
<p class="note">Standard deduction ₹75,000. Rebate up to ₹60,000 makes taxable income up to ₹12 lakh tax-free. Top surcharge 25%.</p></div>
<div><h3>Old regime</h3><div class="tw"><table><tr><th>Taxable income</th><th class="n">Rate</th></tr>
<tr><td>Up to ₹2,50,000</td><td class="n">Nil</td></tr><tr><td>₹2,50,000 – ₹5,00,000</td><td class="n">5%</td></tr><tr><td>₹5,00,000 – ₹10,00,000</td><td class="n">20%</td></tr><tr><td>Above ₹10,00,000</td><td class="n">30%</td></tr></table></div>
<p class="note">Below 60 years. Standard deduction ₹50,000; deductions such as 80C, 80D, HRA and home-loan interest allowed. <a href="/taxcalc/regime/">Which regime suits you? →</a></p></div></div>`;

const watch = `<h2>What to Watch in Budget 2027</h2>
<p>These are the numbers that decide your tax. If the Budget changes any of them, this page and our calculators will show the effect on your salary.</p>
<ul>
<li><strong>Tax-free limit:</strong> taxable income up to ₹12 lakh (₹12.75 lakh salary) is tax-free today through the Section 87A rebate.</li>
<li><strong>Standard deduction:</strong> ₹75,000 in the new regime, ₹50,000 in the old regime.</li>
<li><strong>Slab widths:</strong> the new regime moves up in ₹4 lakh steps, from 5% above ₹4 lakh to 30% above ₹24 lakh.</li>
<li><strong>The old regime:</strong> its slabs, and deductions such as 80C (₹1.5 lakh) and home-loan interest (₹2 lakh), still apply to people who choose it.</li>
<li><strong>Surcharge:</strong> capped at 25% in the new regime for incomes above ₹2 crore.</li>
</ul>`;

const history = `<h2>How the New Regime Changed in Recent Budgets</h2>
<div class="tw"><table><tr><th>Budget</th><th>Main change for salaried taxpayers</th></tr>
<tr><td>Budget 2023 (FY 2023-24)</td><td>New regime became the default; rebate raised so taxable income up to ₹7 lakh paid no tax; ₹50,000 standard deduction added to the new regime.</td></tr>
<tr><td>Budget 2024 (FY 2024-25)</td><td>Standard deduction raised to ₹75,000 in the new regime; slabs widened (5% from ₹3 lakh to ₹7 lakh).</td></tr>
<tr><td>Budget 2025 (FY 2025-26)</td><td>Slabs rebuilt in ₹4 lakh steps up to ₹24 lakh; rebate raised so taxable income up to ₹12 lakh pays no tax.</td></tr>
<tr><td>Budget 2026 (FY 2026-27)</td><td>Slabs, standard deduction and rebate unchanged. The new Income-tax Act, 2025 came into force from 1 April 2026.</td></tr>
</table></div>`;

const faqs = P ? [
  ['What are the new income tax slabs in Budget 2027?', `For FY 2027-28 the new regime slabs are: ${P.slabs.map(s => `${s.max == null || s.max === Infinity ? 'above ' + inr(s.min) : inr(s.min) + '–' + inr(s.max)} ${s.rate}%`).join(', ')}. Standard deduction ${inr(P.stdDed)}; taxable income up to ${inr(P.rebateLimit)} is tax-free.`],
  ['From when do the Budget 2027 changes apply?', 'Income tax slab changes normally apply from 1 April 2027 (FY 2027-28), once Parliament passes the Finance Bill.'],
] : [
  ['When is Budget 2027?', `Budget 2027-28 is expected to be presented on ${BUDGET.expectedDate}, following the usual practice of presenting the Union Budget on 1 February.`],
  ['Will Budget 2027 change my tax for this year?', 'Income tax slab changes normally apply from the next financial year, FY 2027-28, starting 1 April 2027. Some changes, such as capital gains rates, have occasionally applied from Budget day itself.'],
  ['Is income up to ₹12 lakh tax-free now?', 'Yes. For FY 2026-27, taxable income up to ₹12 lakh pays no tax in the new regime because of the Section 87A rebate. For salaried people that means a salary up to ₹12.75 lakh, after the ₹75,000 standard deduction.'],
  ['Did Budget 2026 change income tax slabs?', 'No. Budget 2026 kept the new-regime slabs, the ₹75,000 standard deduction and the ₹12 lakh tax-free limit unchanged for FY 2026-27.'],
];

const CSS = `*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
:root{--bg:#f8fafc;--card:#fff;--text:#1e293b;--muted:#64748b;--body:#374151;--line:#e2e8f0;--soft:#f1f5f9;--accent:#d97706;--hl:#fef3c7;--good:#16a34a;--bad:#dc2626}
[data-theme="dark"]{--bg:#0f172a;--card:#1e293b;--text:#e2e8f0;--muted:#94a3b8;--body:#cbd5e1;--line:#334155;--soft:#1e293b;--hl:#422006;--good:#4ade80;--bad:#f87171}
body{background:var(--bg);color:var(--text);font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;line-height:1.7}
.top{background:var(--accent);color:#fff;padding:.75rem 1.25rem;display:flex;align-items:center;gap:1rem;flex-wrap:wrap}.brand{font-weight:800;text-decoration:none;color:#fff}.nav-links a{color:rgba(255,255,255,.9);font-size:.85rem;text-decoration:none;margin-left:1rem}
main{max-width:860px;margin:0 auto;padding:1.5rem 16px 2rem}.breadcrumb{font-size:.8rem;color:var(--muted);margin-bottom:1.25rem}.breadcrumb a{color:var(--muted);text-decoration:none}
h1{font-size:1.65rem;font-weight:800;margin-bottom:.5rem;line-height:1.3}.sub{color:var(--muted);margin-bottom:1.25rem}h2{font-size:1.2rem;font-weight:700;margin:2rem 0 .75rem}h3{font-size:1rem;margin:.5rem 0}
p{margin-bottom:1rem;color:var(--body)}ul{padding-left:1.4rem;margin-bottom:1rem}li{margin-bottom:.4rem;color:var(--body)}a{color:var(--accent)}
.banner{background:var(--hl);border:1px solid var(--accent);border-radius:12px;padding:.9rem 1rem;margin-bottom:1rem;color:var(--body)}
.calc{background:var(--card);border:2px solid var(--accent);border-radius:14px;padding:1rem 1.1rem;margin-bottom:1rem}.calc label{font-size:.85rem;color:var(--muted)}.calc input{width:100%;padding:.6rem .75rem;border:1px solid var(--line);border-radius:8px;font-size:1.05rem;background:var(--soft);color:var(--text);margin:.3rem 0 .8rem}
.out{display:grid;grid-template-columns:1fr 1fr;gap:.8rem}.out .wide{grid-column:1/-1}.k{font-size:.75rem;color:var(--muted);text-transform:uppercase;letter-spacing:.03em}.v{font-size:1.45rem;font-weight:800;font-variant-numeric:tabular-nums}.v.soon{font-size:1rem;color:var(--muted);font-weight:600}
.note{font-size:.85rem;color:var(--muted)}.two{display:grid;grid-template-columns:1fr 1fr;gap:1rem}@media(max-width:700px){.two{grid-template-columns:1fr}}
.tw{overflow-x:auto;margin-bottom:1rem}table{width:100%;border-collapse:collapse;font-size:.9rem;background:var(--card)}th,td{padding:.5rem .65rem;border:1px solid var(--line);text-align:left}th{background:var(--soft)}td.n,th.n{text-align:right;font-variant-numeric:tabular-nums}
.win{color:var(--good);font-weight:700}.lose{color:var(--bad);font-weight:700}.src{font-size:.85rem;color:var(--muted);background:var(--card);border:1px solid var(--line);border-radius:10px;padding:.75rem 1rem}
.faq-item{border-bottom:1px solid var(--line);padding:.9rem 0}.faq-q{font-weight:700;margin-bottom:.3rem}
footer{text-align:center;padding:2rem 16px;color:var(--muted);font-size:.8rem;border-top:1px solid var(--line);margin-top:2.5rem}`;

const crumbs = [['Home', '/'], ['TaxCalc', '/taxcalc/'], ['Budget 2027', url]];
const ld = [
  { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: crumbs.map(([n, u], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: SITE + u })) },
  { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
].map(o => `<script type="application/ld+json">${JSON.stringify(o)}</script>`).join('\n');

const html = `<!DOCTYPE html>
<html lang="en-IN">
<head>
<script>!function(){try{var t=localStorage.getItem('nc_theme')||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light');document.documentElement.setAttribute('data-theme',t)}catch(e){}}()</script>
<script async src="https://www.googletagmanager.com/gtag/js?id=G-R9EW10BJGW"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','G-R9EW10BJGW');</script>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${SITE}${url}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="article"><meta property="og:url" content="${SITE}${url}"><meta property="og:image" content="${SITE}/og-image.png"><meta name="twitter:card" content="summary_large_image">
${ld}
<style>${CSS}</style>
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-9027849237070207" crossorigin="anonymous"></script>
</head>
<body>
<div class="top"><a class="brand" href="/taxcalc/">Tax<span style="font-weight:300">Calc</span></a><div class="nav-links"><a href="/taxcalc/">Tax calculator</a><a href="/taxcalc/salary/">Tax by salary</a></div></div>
<main>
<div class="breadcrumb">${crumbs.map(([n, u], i) => i < crumbs.length - 1 ? `<a href="${u}">${esc(n)}</a>` : esc(n)).join(' › ')}</div>
<h1>${P ? 'Budget 2027 Income Tax Calculator: New Slabs and Your Tax' : 'Budget 2027 Income Tax Calculator'}</h1>
<p class="sub">${P ? 'See how Budget 2027 changes the tax on your salary for FY 2027-28.' : 'Your tax under today\'s rules, what Budget 2027 could change, and the new numbers on Budget day.'}</p>
${status}
${calc}
${cmpTable}
${P ? '' : nowTable}
${P ? '' : watch}
${rules.replace('Income Tax Rules in Force Now (FY 2026-27)', P ? 'Previous Rules (FY 2026-27)' : 'Income Tax Rules in Force Now (FY 2026-27)')}
${history}
<p class="note">${P ? '' : `Facts checked on ${BUDGET.checked}. `}Estimates for guidance; not tax advice. See also: <a href="/taxcalc/guide/">old vs new regime guide</a> · <a href="/taxcalc/take-home/">in-hand salary</a> · <a href="/embed/#taxcalc">add a tax calculator to your website</a>.</p>
<h2>Frequently Asked Questions</h2>
${faqs.map(([q, a]) => `<div class="faq-item"><div class="faq-q">${esc(q)}</div><p>${esc(a)}</p></div>`).join('\n')}
</main>
<footer><p>© 2026 <a href="/">NxtCraft</a> — Free Online Tools. <a href="/about/">About</a> · <a href="/privacy/">Privacy</a> · <a href="/terms/">Terms</a> · <a href="/contact/">Contact</a></p></footer>
<script src="/taxcalc/js/tax.js"></script>
<script>
${TAXFN}
var P=${P ? JSON.stringify({ ...P, slabs: P.slabs.map(s => ({ ...s, max: s.max === Infinity || s.max == null ? 1e15 : s.max })) }) : 'null'};
function inr(x){return '₹'+Math.round(x).toLocaleString('en-IN')}
function upd(){var g=parseFloat(String(document.getElementById('g').value).replace(/,/g,''))||0;
var a=taxOnTaxable(Math.max(0,g-75000),'new','2627').totalTax;document.getElementById('t1').textContent=inr(a);
if(P){var b=taxNewP(Math.max(0,g-P.stdDed),P),d=b-a;document.getElementById('t2').textContent=inr(b);var e=document.getElementById('t3');e.textContent=d===0?'No change':(d<0?'You save ':'You pay ')+inr(Math.abs(d))+' more'.slice(d<0?5:0);e.className='v '+(d<0?'win':d>0?'lose':'');}}
document.getElementById('g').addEventListener('input',upd);upd();
</script>
<script src="/assets/nc-theme.js" defer></script>
</body></html>
`;
const f = process.env.NC_OUT || path.join(ROOT, 'taxcalc', 'budget-2027', 'index.html');
fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, html);
console.log(`budget page written (${P ? 'POST' : 'PRE'} mode); self-check passed`);
