// Builds the Unit 6 simplified notes packet (student + answer key) as HTML and PDF.
// Usage: node build.js
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

// ---------- small helpers ----------
const fr = (n, d) => `<span class="fr"><span>${n}</span><span>${d}</span></span>`;
const ans = (h) => `<span class="ans">${h}</span>`;
const step = (n, label, math) =>
  `<div class="step"><span class="sn">${n}</span><span class="sl">${label}</span><span class="sm">${math}</span></div>`;

function prob(num, q, a, { h = 110, wide = false } = {}) {
  return `<div class="prob${wide ? ' wide' : ''}" style="min-height:${h}px">
    <div class="pq"><b>${num}.</b> ${q}</div>
    <div class="pa">${ans(a)}</div>
  </div>`;
}

function header(code, title) {
  return `<div class="hdr"><span class="code">${code}</span><span class="ttl">${title}</span></div>`;
}

function rule(big, formula, extra = '') {
  return `<div class="rule"><div class="rbig">${big}</div>${formula ? `<div class="rf">${formula}</div>` : ''}${extra}</div>`;
}

const watch = (inner) => `<div class="watch"><div class="tag">Watch Me</div>${inner}</div>`;
const turn = (inner, cols = 3) => `<div class="turn"><div class="tag">Your Turn</div><div class="grid c${cols}">${inner}</div></div>`;
const result = (h) => `<div class="result">Answer: <span class="boxed">${h}</span></div>`;

// circle-the-choice, with the right one circled in the key
const choices = (opts, correct) =>
  `<span class="choices">${opts.map((o) => `<span class="ch${o === correct ? ' ok' : ''}">${o}</span>`).join(' ')}</span>`;

// ---------- graph (SVG) ----------
function graph({ xmin = -5, xmax = 5, ymin = -1, ymax = 10, w = 230, h = 230, fn = null, pts = [], color = '#1a73e8',
  keyOnly = false, labels = true }) {
  const sx = (x) => ((x - xmin) / (xmax - xmin)) * w;
  const sy = (y) => h - ((y - ymin) / (ymax - ymin)) * h;
  let g = '';
  for (let x = xmin; x <= xmax; x++) g += `<line x1="${sx(x)}" y1="0" x2="${sx(x)}" y2="${h}" class="gl"/>`;
  for (let y = ymin; y <= ymax; y++) g += `<line x1="0" y1="${sy(y)}" x2="${w}" y2="${sy(y)}" class="gl"/>`;
  g += `<line x1="0" y1="${sy(0)}" x2="${w}" y2="${sy(0)}" class="ax"/>`;
  g += `<line x1="${sx(0)}" y1="0" x2="${sx(0)}" y2="${h}" class="ax"/>`;
  if (labels) {
    for (let x = xmin; x <= xmax; x++) if (x !== 0 && x % 2 === 0) g += `<text x="${sx(x)}" y="${sy(0) + 11}" class="tk" text-anchor="middle">${x}</text>`;
    for (let y = ymin; y <= ymax; y++) if (y !== 0 && y % 2 === 0) g += `<text x="${sx(0) - 4}" y="${sy(y) + 3}" class="tk" text-anchor="end">${y}</text>`;
  }
  let curve = '';
  if (fn) {
    let d = '';
    let pen = false;
    for (let i = 0; i <= 400; i++) {
      const x = xmin + ((xmax - xmin) * i) / 400;
      const y = fn(x);
      if (y > ymax + 0.5 || y < ymin - 0.5 || !isFinite(y)) { pen = false; continue; }
      d += `${pen ? 'L' : 'M'}${sx(x).toFixed(1)},${sy(y).toFixed(1)} `;
      pen = true;
    }
    curve += `<path d="${d}" fill="none" stroke="${color}" stroke-width="2.5"/>`;
  }
  for (const [x, y] of pts) curve += `<circle cx="${sx(x)}" cy="${sy(y)}" r="3.5" fill="${color}"/>`;
  return `<svg class="graph" width="${w}" height="${h}" viewBox="-2 -2 ${w + 4} ${h + 4}">${g}<g class="${keyOnly ? 'keyonly' : ''}">${curve}</g></svg>`;
}

// x/y table; ys may be hidden (answers)
function table(xs, ys, { hide = false, notes = null } = {}) {
  const rows = xs.map((x, i) => `<tr><td>${x}</td><td>${hide ? ans(ys[i]) : ys[i]}</td>${notes ? `<td class="nt">${notes[i] ?? ''}</td>` : ''}</tr>`).join('');
  return `<table class="xy"><tr><th>x</th><th>y</th>${notes ? '<th class="nt"></th>' : ''}</tr>${rows}</table>`;
}

// ---------- pages ----------
// mascot: announces each quiz and test
const MASCOT = `data:image/png;base64,${fs.readFileSync(path.join(__dirname, '..', 'mascot.png')).toString('base64')}`;
const quiz = (code, name, kind = 'Quiz') => `<div class="quiz"><img src="${MASCOT}" alt=""><div class="bub"><div class="bt">${kind} time!</div><div class="bn">${code} &nbsp;${name}</div><div>Stop here. Ask your teacher for the ${kind.toLowerCase()}.</div><div class="by">– Larry the Linear Lemur</div></div></div>`;

const pages = [];

// Cover + overview + cheat sheet
pages.push(`
<div class="topline"><span>Foundations Alg 1 Sem 2</span><span>Name: ______________________ &nbsp; Period: ____</span></div>
<div class="cover">
  <div class="unit">Unit 6</div>
  <div class="utitle">Exponents</div>
</div>
<div class="two">
  <div>
    <h3>What's in this unit</h3>
    <table class="toc">
      <tr><td>6.1</td><td>Product, Power &amp; Zero Rules</td><td>p. 2</td></tr>
      <tr><td>6.2</td><td>Mixed Practice</td><td>p. 4</td></tr>
      <tr><td>6.3</td><td>Quotient &amp; Negative Rules</td><td>p. 5</td></tr>
      <tr class="dim"><td>6.4</td><td>Review</td><td></td></tr>
      <tr class="star"><td>6.5</td><td>Unit 6 Quiz</td><td></td></tr>
      <tr><td>6.6</td><td>Linear vs. Exponential</td><td>p. 7</td></tr>
      <tr><td>6.7</td><td>Graphing Growth &amp; Decay</td><td>p. 8</td></tr>
      <tr><td>6.8</td><td>Compound Interest</td><td>p. 9</td></tr>
      <tr><td>6.9</td><td>Scientific Notation</td><td>p. 10</td></tr>
      <tr><td>★</td><td>Unit 6 Summary</td><td>p. 11</td></tr>
      <tr class="dim"><td>6.10</td><td>Review</td><td></td></tr>
      <tr class="star"><td>6.11</td><td>Unit 6 Test</td><td></td></tr>
    </table>
  </div>
  <div>
    <h3>Is my answer simplified?</h3>
    <ul class="check">
      <li>Each variable shows up only <b>once</b></li>
      <li><b>No</b> zero exponents</li>
      <li><b>No</b> negative exponents</li>
      <li>Numbers are multiplied / divided out</li>
    </ul>
    <div class="quiz mini"><img src="${MASCOT}" alt=""><div class="bub"><b>I'm Larry the Linear Lemur!</b><br>See me? It's quiz or test time!</div></div>
  </div>
</div>
<h3 class="cs">Exponent Rules Cheat Sheet</h3>
<div class="cards">
  <div class="card"><div class="cn">Product</div><div class="cw">Multiplying?<br><b>ADD</b> exponents</div><div class="cm">x<sup>2</sup> · x<sup>3</sup> = x<sup>5</sup></div></div>
  <div class="card"><div class="cn">Power</div><div class="cw">Power of a power?<br><b>MULTIPLY</b> exponents</div><div class="cm">(x<sup>2</sup>)<sup>3</sup> = x<sup>6</sup></div></div>
  <div class="card"><div class="cn">Quotient</div><div class="cw">Dividing?<br><b>SUBTRACT</b> exponents</div><div class="cm">${fr('x<sup>5</sup>', 'x<sup>2</sup>')} = x<sup>3</sup></div></div>
  <div class="card"><div class="cn">Zero</div><div class="cw">Power of 0?<br>It's just <b>1</b></div><div class="cm">x<sup>0</sup> = 1</div></div>
  <div class="card"><div class="cn">Negative</div><div class="cw">Cross the line,<br><b>change the sign</b></div><div class="cm">x<sup>−2</sup> = ${fr('1', 'x<sup>2</sup>')}</div></div>
</div>
`);

// 6.1 page A: basics + product rule
pages.push(`
${header('6.1', 'Exponent Basics &amp; the Product Rule')}
<div class="basics">
  <div class="bigex"><span class="lbl lb">base</span><span class="b">2</span><sup class="e">3</sup><span class="lbl le">exponent</span></div>
  <div class="bx">
    <div class="eq">2<sup>3</sup> = 2 · 2 · 2 = 8</div>
    <div class="small">The exponent tells you how many times to multiply the base.</div>
  </div>
</div>
<div class="warn"><b>Watch out!</b> The exponent only touches what it's stuck to — unless there are ( ).
  <div class="vs"><span>4x<sup>3</sup> = 4 · x · x · x</span><span class="or">vs.</span><span>(4x)<sup>3</sup> = 4x · 4x · 4x</span></div>
</div>

${rule('Multiplying the same base? <u>ADD</u> the exponents.', 'x<sup>a</sup> · x<sup>b</sup> = x<sup>a + b</sup>',
  `<div class="why">Why? &nbsp; x<sup>2</sup> · x<sup>3</sup> = (x · x)(x · x · x) = x<sup>5</sup></div>`)}

${watch(`
  <div class="prob-title">5x<sup>3</sup>y<sup>2</sup> · 2xy<sup>4</sup></div>
  ${step(1, 'Multiply the numbers', '5 · 2 = 10')}
  ${step(2, 'Add the x exponents', 'x<sup>3 + 1</sup> = x<sup>4</sup> &nbsp;<span class="hint">(x is really x<sup>1</sup>)</span>')}
  ${step(3, 'Add the y exponents', 'y<sup>2 + 4</sup> = y<sup>6</sup>')}
  ${result('10x<sup>4</sup>y<sup>6</sup>')}
`)}

${turn(`
  ${prob(1, '4<sup>3</sup> · 4<sup>5</sup>', '4<sup>8</sup>', { h: 250 })}
  ${prob(2, '5x<sup>2</sup> · x<sup>3</sup>', '5x<sup>5</sup>', { h: 250 })}
  ${prob(3, 'x<sup>4</sup>y<sup>5</sup> · x<sup>3</sup>y', 'x<sup>7</sup>y<sup>6</sup>', { h: 250 })}
`)}
`);

// 6.1 page B: power + zero
pages.push(`
${header('6.1', 'Power Rule &amp; Zero Rule')}
${rule('Power to a power? <u>MULTIPLY</u> the exponents.', '(x<sup>a</sup>)<sup>b</sup> = x<sup>a · b</sup>',
  `<div class="why">Give the outside exponent to <b>every</b> piece inside the ( ) — numbers too!</div>`)}
${watch(`
  <div class="prob-title">(3x<sup>4</sup>y<sup>3</sup>)<sup>3</sup></div>
  ${step(1, 'Give the 3 to every piece', '3<sup>3</sup> · (x<sup>4</sup>)<sup>3</sup> · (y<sup>3</sup>)<sup>3</sup>')}
  ${step(2, 'Multiply the exponents', '3<sup>3</sup> · x<sup>12</sup> · y<sup>9</sup>')}
  ${step(3, 'Work out the number', '3<sup>3</sup> = 3 · 3 · 3 = 27')}
  ${result('27x<sup>12</sup>y<sup>9</sup>')}
`)}
${turn(`
  ${prob(4, '(x<sup>4</sup>)<sup>5</sup>', 'x<sup>20</sup>', { h: 125 })}
  ${prob(5, '(3x<sup>2</sup>)<sup>3</sup>', '27x<sup>6</sup>', { h: 125 })}
  ${prob(6, '(4x<sup>3</sup>y<sup>5</sup>)<sup>2</sup>', '16x<sup>6</sup>y<sup>10</sup>', { h: 125 })}
`)}

${rule('Anything to the power of 0 is <u>1</u>.', 'x<sup>0</sup> = 1')}
${watch(`
  <div class="vs2">
    <div><div class="prob-title">(2x)<sup>0</sup></div><div class="mini">The whole ( ) is to the 0 &rarr; <b>1</b></div></div>
    <div><div class="prob-title">2x<sup>0</sup></div><div class="mini">Only the x is to the 0 &rarr; 2 · 1 = <b>2</b></div></div>
  </div>
`)}
${turn(`
  ${prob(7, '7x<sup>0</sup>', '7', { h: 105 })}
  ${prob(8, '(7x)<sup>0</sup>', '1', { h: 105 })}
  ${prob(9, '−2z<sup>0</sup>x<sup>2</sup>', '−2x<sup>2</sup>', { h: 105 })}
`)}
`);

// 6.2 mixed practice
pages.push(`
${header('6.2', 'Mixed Practice: Which Rule First?')}
<div class="order">
  <div><span class="on">1</span><b>( ) with an exponent?</b><br>Power Rule first</div>
  <div class="arr">&rarr;</div>
  <div><span class="on">2</span><b>Multiplying?</b><br>Product Rule</div>
  <div class="arr">&rarr;</div>
  <div><span class="on">3</span><b>Power of 0?</b><br>Cross it out (= 1)</div>
</div>
${watch(`
  <div class="prob-title">(5x<sup>3</sup>y<sup>6</sup>)<sup>2</sup> · 2x<sup>2</sup>y</div>
  ${step(1, 'Power Rule on the ( )', '25x<sup>6</sup>y<sup>12</sup> · 2x<sup>2</sup>y')}
  ${step(2, 'Multiply the numbers', '25 · 2 = 50')}
  ${step(3, 'Add the exponents', 'x<sup>6 + 2</sup> &nbsp; y<sup>12 + 1</sup>')}
  ${result('50x<sup>8</sup>y<sup>13</sup>')}
`)}
${turn(`
  ${prob(1, '(4xy<sup>3</sup>z<sup>4</sup>)<sup>2</sup>', '16x<sup>2</sup>y<sup>6</sup>z<sup>8</sup>', { h: 225 })}
  ${prob(2, '(h<sup>5</sup>)<sup>2</sup> · k<sup>4</sup> · k', 'h<sup>10</sup>k<sup>5</sup>', { h: 225 })}
  ${prob(3, '(x<sup>2</sup>y<sup>4</sup>z<sup>0</sup>)(x<sup>4</sup>y<sup>4</sup>z<sup>6</sup>)', 'x<sup>6</sup>y<sup>8</sup>z<sup>6</sup>', { h: 225 })}
  ${prob(4, '(−3m<sup>3</sup>n<sup>2</sup>)<sup>3</sup> · (m<sup>4</sup>n<sup>6</sup>)<sup>2</sup>', '−27m<sup>17</sup>n<sup>18</sup>', { h: 225 })}
`, 2)}
`);

// 6.3 quotient
pages.push(`
${header('6.3', 'Quotient Rule')}
${rule('Dividing the same base? <u>SUBTRACT</u> the exponents.', `${fr('x<sup>a</sup>', 'x<sup>b</sup>')} = x<sup>a − b</sup>`,
  `<div class="why">Always do <b>top − bottom</b>. &nbsp; Why? &nbsp; ${fr('x<sup>5</sup>', 'x<sup>2</sup>')} = ${fr('x · x · x · <s>x</s> · <s>x</s>', '<s>x</s> · <s>x</s>')} = x<sup>3</sup></div>`)}
${watch(`
  <div class="prob-title">${fr('8x<sup>7</sup>', '2x<sup>4</sup>')}</div>
  ${step(1, 'Divide the numbers', '8 ÷ 2 = 4')}
  ${step(2, 'Subtract the exponents (top − bottom)', 'x<sup>7 − 4</sup> = x<sup>3</sup>')}
  ${result('4x<sup>3</sup>')}
`)}
<div class="note">Numbers don't divide evenly? Simplify like a fraction: &nbsp; ${fr('5', '15')} = ${fr('1', '3')}</div>
${turn(`
  ${prob(1, fr('x<sup>5</sup>', 'x'), 'x<sup>4</sup>', { h: 270 })}
  ${prob(2, fr('x<sup>9</sup>y<sup>5</sup>', 'x<sup>4</sup>y<sup>2</sup>'), 'x<sup>5</sup>y<sup>3</sup>', { h: 270 })}
  ${prob(3, fr('5x<sup>4</sup>', '15x<sup>2</sup>'), fr('x<sup>2</sup>', '3'), { h: 270 })}
`)}
`);

// 6.3 negative + put it together
pages.push(`
${header('6.3', 'Negative Rule')}
${rule('Negative exponent? <u>Cross the line, change the sign.</u>', `x<sup>−2</sup> = ${fr('1', 'x<sup>2</sup>')} &nbsp;&nbsp;&nbsp; ${fr('1', 'x<sup>−2</sup>')} = x<sup>2</sup>`,
  `<div class="why">Move it to the other side of the fraction bar and the exponent turns positive. <b>Only</b> the base with the negative moves — numbers in front stay put.</div>`)}
${watch(`
  <div class="vs2">
    <div>
      <div class="prob-title">3<sup>−2</sup></div>
      ${step(1, 'Cross the line', fr('1', '3<sup>2</sup>'))}
      ${step(2, 'Work it out', fr('1', '9'))}
    </div>
    <div>
      <div class="prob-title">${fr('2a<sup>7</sup>', 'a<sup>9</sup>')}</div>
      ${step(1, 'Quotient Rule', '2a<sup>7 − 9</sup> = 2a<sup>−2</sup>')}
      ${step(2, 'Cross the line (2 stays)', fr('2', 'a<sup>2</sup>'))}
    </div>
  </div>
`)}
${turn(`
  ${prob(1, '−2q<sup>−3</sup>', fr('−2', 'q<sup>3</sup>'), { h: 108 })}
  ${prob(2, fr('1', 'y<sup>−5</sup>'), 'y<sup>5</sup>', { h: 108 })}
  ${prob(3, fr('−4b<sup>−3</sup>', 'b<sup>2</sup>'), fr('−4', 'b<sup>5</sup>'), { h: 108 })}
`)}
<h3 class="sub">Put it all together</h3>
${turn(`
  ${prob(4, fr('24x<sup>4</sup>y<sup>5</sup>', '8x<sup>3</sup>y<sup>8</sup>'), fr('3x', 'y<sup>3</sup>'), { h: 138 })}
  ${prob(5, 'x<sup>−2</sup>y<sup>−3</sup>z<sup>5</sup>', fr('z<sup>5</sup>', 'x<sup>2</sup>y<sup>3</sup>'), { h: 138 })}
  ${prob(6, fr('15z<sup>7</sup>x<sup>−4</sup>', '5z<sup>4</sup>x<sup>4</sup>'), fr('3z<sup>3</sup>', 'x<sup>8</sup>'), { h: 138 })}
`)}
${quiz('6.5', 'Unit 6 Quiz')}
`);

// 6.6 linear vs exponential
const idChoices = (c) => choices(['Linear', 'Exponential', 'Neither'], c);
pages.push(`
${header('6.6', 'Linear vs. Exponential')}
<div class="compare">
  <div class="cmp lin">
    <div class="ch1">LINEAR</div>
    <div class="cbig"><b>ADD</b> the same amount</div>
    <div class="cmrow">${table([0, 1, 2, 3, 4], [0, 2, 4, 6, 8], { notes: ['', '+2', '+2', '+2', '+2'] })}
      ${graph({ xmin: -1, xmax: 5, ymin: -1, ymax: 9, w: 110, h: 125, fn: (x) => 2 * x, labels: false, color: '#2e7d32' })}</div>
    <div class="cfoot">Straight line &nbsp;·&nbsp; y = mx + b</div>
  </div>
  <div class="cmp exp">
    <div class="ch1">EXPONENTIAL</div>
    <div class="cbig"><b>MULTIPLY</b> by the same amount</div>
    <div class="cmrow">${table([0, 1, 2, 3, 4], [1, 2, 4, 8, 16], { notes: ['', '×2', '×2', '×2', '×2'] })}
      ${graph({ xmin: -3, xmax: 5, ymin: -1, ymax: 17, w: 110, h: 125, fn: (x) => 2 ** x, labels: false, color: '#1a73e8' })}</div>
    <div class="cfoot">Curve &nbsp;·&nbsp; y = a · b<sup>x</sup></div>
  </div>
</div>
<div class="note center"><b>Neither?</b> No repeating + or × pattern, or a shape that isn't a line or an exponential curve.</div>
<div class="turn"><div class="tag">Your Turn</div>
<div class="small" style="margin:2px 0 8px">Write the pattern next to the table, then circle the answer.</div>
<div class="grid c3">
  <div class="prob idp"><div class="pq"><b>1.</b></div>${table([0, 1, 2, 3, 4], [1, 3, 9, 27, 81], { notes: ['', ans('×3'), ans('×3'), ans('×3'), ans('×3')] })}${idChoices('Exponential')}</div>
  <div class="prob idp"><div class="pq"><b>2.</b></div>${table([0, 1, 2, 3, 4], [0, 3, 6, 9, 12], { notes: ['', ans('+3'), ans('+3'), ans('+3'), ans('+3')] })}${idChoices('Linear')}</div>
  <div class="prob idp"><div class="pq"><b>3.</b></div>${table([0, 1, 2, 3, 4], [0, 1, 2, 3, 6], { notes: ['', ans('+1'), ans('+1'), ans('+1'), ans('+3')] })}${idChoices('Neither')}</div>
  <div class="prob idp"><div class="pq"><b>4.</b></div>${graph({ xmin: -6, xmax: 6, ymin: -6, ymax: 6, w: 120, h: 120, fn: (x) => -1.25 * x + 5, labels: false, color: '#333' })}${idChoices('Linear')}</div>
  <div class="prob idp"><div class="pq"><b>5.</b></div>${graph({ xmin: -3, xmax: 7, ymin: -6, ymax: 4, w: 120, h: 120, fn: (x) => -1.5 * (x - 2) ** 2 + 1, labels: false, color: '#333' })}${idChoices('Neither')}</div>
  <div class="prob idp"><div class="pq"><b>6.</b></div>${graph({ xmin: -4, xmax: 6, ymin: -1, ymax: 9, w: 120, h: 120, fn: (x) => 2.4 * 0.6 ** x, labels: false, color: '#333' })}${idChoices('Exponential')}</div>
</div></div>
`);

// 6.7 growth & decay
const gd = (c) => choices(['Growth', 'Decay'], c);
pages.push(`
${header('6.7', 'Graphing Exponential Growth &amp; Decay')}
${rule('y = a · b<sup>x</sup>', '',
  `<div class="sn-rules"><span><b>a</b> = starting amount</span><span><b>b &gt; 1</b> &rarr; <b>Growth</b> (goes up)</span><span><b>b</b> is a fraction &lt; 1 &rarr; <b>Decay</b> (goes down)</span></div>`)}
<div class="steps3"><span><b>1</b> Make a table: x = −2 to 2</span><span><b>2</b> Plug in each x</span><span><b>3</b> Plot &amp; draw a smooth curve</span></div>
${watch(`
  <div class="wgrid">
    <div>
      <div class="prob-title">y = 3<sup>x</sup> &nbsp; <span class="pill">Growth: 3 &gt; 1</span></div>
      ${table([-2, -1, 0, 1, 2], [fr(1, 9), fr(1, 3), 1, 3, 9], { notes: [`3<sup>−2</sup> = ${fr(1, '3<sup>2</sup>')}`, `3<sup>−1</sup> = ${fr(1, 3)}`, '3<sup>0</sup> = 1', '3<sup>1</sup> = 3', '3<sup>2</sup> = 9'] })}
    </div>
    ${graph({ xmin: -5, xmax: 5, ymin: -1, ymax: 10, w: 180, h: 180, fn: (x) => 3 ** x, pts: [[-2, 1 / 9], [-1, 1 / 3], [0, 1], [1, 3], [2, 9]] })}
  </div>
`)}
<div class="turn"><div class="tag">Your Turn</div>
  <div class="wgrid">
    <div>
      <div class="prob-title"><b>1.</b> y = (${fr(1, 3)})<sup>x</sup></div>
      ${table([-2, -1, 0, 1, 2], [9, 3, 1, fr(1, 3), fr(1, 9)], { hide: true })}
      <div style="margin-top:8px">Circle one: ${gd('Decay')}</div>
    </div>
    ${graph({ xmin: -5, xmax: 5, ymin: -1, ymax: 10, w: 180, h: 180, fn: (x) => (1 / 3) ** x, pts: [[-2, 9], [-1, 3], [0, 1], [1, 1 / 3], [2, 1 / 9]], keyOnly: true })}
  </div>
  <div class="gdq"><b>2.</b> Growth or Decay? Circle one.
    <div class="gdrow">
      <div>y = 4<sup>x</sup><br>${gd('Growth')}</div>
      <div>y = (${fr(1, 4)})<sup>x</sup><br>${gd('Decay')}</div>
      <div>y = 5(0.8)<sup>x</sup><br>${gd('Decay')}</div>
      <div>y = 2(1.5)<sup>x</sup><br>${gd('Growth')}</div>
    </div>
  </div>
</div>
`);

// 6.8 compound interest
function ciProblem(num, text, kind, C, r, t, eq, y) {
  return `<div class="ci">
    <div class="pq"><b>${num}.</b> ${text}</div>
    <div class="cigrid">
      <div class="civars">
        <div>Circle: ${gd(kind)}</div>
        <div>C = <span class="ln">${ans(C)}</span></div>
        <div>r = <span class="ln">${ans(r)}</span></div>
        <div>t = <span class="ln">${ans(t)}</span></div>
      </div>
      <div class="ciwork">
        <div>Plug in: <span class="ln wide">${ans(eq)}</span></div>
        <div>Answer: <span class="ln">${ans(y)}</span></div>
      </div>
    </div>
  </div>`;
}
pages.push(`
${header('6.8', 'Compound Interest')}
<div class="compare">
  <div class="cmp lin">
    <div class="ch1">GROWTH</div>
    <div class="cbig">y = C(1 <b>+</b> r)<sup>t</sup></div>
    <div class="kw">Key words: <i>interest, earns, grows, increases</i></div>
  </div>
  <div class="cmp dec">
    <div class="ch1">DECAY</div>
    <div class="cbig">y = C(1 <b>−</b> r)<sup>t</sup></div>
    <div class="kw">Key words: <i>depreciates, loses, decreases</i></div>
  </div>
</div>
<div class="vars">
  <span><b>y</b> = ending amount</span><span><b>C</b> = starting amount</span><span><b>r</b> = rate as a decimal (% ÷ 100)</span><span><b>t</b> = time</span>
</div>
${watch(`
  <div class="pq">You deposit $500 in an account that <u>pays 4% interest</u> each year. What is the balance after 10 years?</div>
  ${step(1, 'Growth or decay?', '"pays interest" &rarr; <b>Growth</b>: y = C(1 + r)<sup>t</sup>')}
  ${step(2, 'Fill in what you know', 'C = 500 &nbsp;&nbsp; r = 4 ÷ 100 = 0.04 &nbsp;&nbsp; t = 10')}
  ${step(3, 'Plug in', 'y = 500(1 + 0.04)<sup>10</sup>')}
  ${step(4, 'Calculator, then add units', 'y = 740.12')}
  ${result('$740.12')}
`)}
<div class="turn"><div class="tag">Your Turn</div>
  ${ciProblem(1, 'A car costs $33,000. It <u>depreciates</u>, losing 25% of its value every year. What is it worth after 5 years?', 'Decay', '33,000', '0.25', '5', 'y = 33000(1 − 0.25)<sup>5</sup>', '$7,831.05')}
  ${ciProblem(2, 'Charlie deposits $10,000 in an account that <u>pays 6% interest</u>. How much is in the account after 4 years?', 'Growth', '10,000', '0.06', '4', 'y = 10000(1 + 0.06)<sup>4</sup>', '$12,624.77')}
</div>
`);


// 6.9 scientific notation
pages.push(`
${header('6.9', 'Scientific Notation')}
${rule('A short way to write HUGE and tiny numbers.', 'a × 10<sup>b</sup>',
  `<div class="sn-rules"><span><b>a</b> is between 1 and 10</span><span><b>Big</b> number &rarr; <b>b</b> is positive</span><span><b>Tiny</b> number (0.00…) &rarr; <b>b</b> is negative</span></div>`)}
${watch(`
  <div class="vs2">
    <div>
      <div class="mini-h">Normal &rarr; Scientific</div>
      <div class="conv">47,300 &nbsp;&rarr;&nbsp; <b>4.73 × 10<sup>4</sup></b></div>
      <div class="mini">Move the decimal 4 places to get 4.73. Big number, so +4.</div>
      <div class="conv">0.0037 &nbsp;&rarr;&nbsp; <b>3.7 × 10<sup>−3</sup></b></div>
      <div class="mini">Move the decimal 3 places to get 3.7. Tiny number, so −3.</div>
    </div>
    <div>
      <div class="mini-h">Scientific &rarr; Normal</div>
      <div class="conv">2.5 × 10<sup>3</sup> &nbsp;&rarr;&nbsp; <b>2,500</b></div>
      <div class="mini">Positive exponent: move right 3 (make it big).</div>
      <div class="conv">1.2 × 10<sup>−7</sup> &nbsp;&rarr;&nbsp; <b>0.00000012</b></div>
      <div class="mini">Negative exponent: move left 7 (make it tiny).</div>
    </div>
  </div>
`)}
${turn(`
  ${prob(1, '140,000 &rarr; scientific', '1.4 × 10<sup>5</sup>', { h: 120 })}
  ${prob(2, '0.000067 &rarr; scientific', '6.7 × 10<sup>−5</sup>', { h: 120 })}
  ${prob(3, '3.2 × 10<sup>4</sup> &rarr; normal', '32,000', { h: 120 })}
  ${prob(4, '5.1 × 10<sup>−3</sup> &rarr; normal', '0.0051', { h: 120 })}
`, 2)}
<div class="note"><b>Comparing?</b> Look at the exponent first — bigger exponent = bigger number. Same exponent? Compare the front numbers.</div>
<div class="cmpq">
  <div><b>5.</b> 3.7 × 10<sup>5</sup> <span class="blank">${ans('&gt;')}</span> 8.5 × 10<sup>4</sup></div>
  <div><b>6.</b> 9.5 × 10<sup>4</sup> <span class="blank">${ans('&gt;')}</span> 3.7 × 10<sup>4</sup></div>
  <div><b>7.</b> 5 × 10<sup>−1</sup> <span class="blank">${ans('&lt;')}</span> 3.7 × 10<sup>0</sup></div>
</div>
<div class="small center">Fill in each blank with &lt; or &gt;.</div>
`);

// Unit summary
pages.push(`
${header('6', 'Unit 6 Summary')}
<div class="sumgrid">
  <div class="sbox full">
    <div class="sh">Exponent Rules</div>
    <table class="srules">
      <tr><td><b>Product</b></td><td>Multiplying? <b>ADD</b> exponents</td><td>x<sup>2</sup> · x<sup>3</sup> = x<sup>5</sup></td></tr>
      <tr><td><b>Power</b></td><td>Power of a power? <b>MULTIPLY</b> exponents</td><td>(x<sup>2</sup>)<sup>3</sup> = x<sup>6</sup></td></tr>
      <tr><td><b>Quotient</b></td><td>Dividing? <b>SUBTRACT</b> exponents (top − bottom)</td><td>${fr('x<sup>5</sup>', 'x<sup>2</sup>')} = x<sup>3</sup></td></tr>
      <tr><td><b>Zero</b></td><td>Anything to the 0 is <b>1</b></td><td>(5x)<sup>0</sup> = 1</td></tr>
      <tr><td><b>Negative</b></td><td>Cross the line, <b>change the sign</b></td><td>x<sup>−2</sup> = ${fr('1', 'x<sup>2</sup>')}</td></tr>
    </table>
    <div class="sorder"><b>Order:</b> &nbsp;( )<sup>power</sup> first &rarr; multiply / divide &rarr; clean up zeros &amp; negatives</div>
  </div>
  <div class="sbox">
    <div class="sh">Linear vs. Exponential</div>
    <p><b>Linear:</b> <b>add</b> the same amount &rarr; straight line</p>
    <p><b>Exponential:</b> <b>multiply</b> by the same amount &rarr; curve</p>
    <p><b>Neither:</b> no repeating pattern</p>
  </div>
  <div class="sbox">
    <div class="sh">Growth &amp; Decay Graphs</div>
    <p class="sbig">y = a · b<sup>x</sup></p>
    <p><b>b &gt; 1</b> &rarr; <b>Growth</b> (goes up)</p>
    <p><b>b &lt; 1</b> (fraction) &rarr; <b>Decay</b> (goes down)</p>
    <p class="small">Graph it: table x = −2 to 2, plug in, plot.</p>
  </div>
  <div class="sbox">
    <div class="sh">Compound Interest</div>
    <p><b>Growth:</b> y = C(1 + r)<sup>t</sup> <span class="small">interest, earns</span></p>
    <p><b>Decay:</b> y = C(1 − r)<sup>t</sup> <span class="small">depreciates, loses</span></p>
    <p><b>r</b> = % ÷ 100 &nbsp;(4% = 0.04) &nbsp;·&nbsp; add <b>$</b> and round to cents</p>
  </div>
  <div class="sbox">
    <div class="sh">Scientific Notation</div>
    <p class="sbig">a × 10<sup>b</sup> &nbsp;<span class="small">(a is 1 to 10)</span></p>
    <p><b>Big</b> number &rarr; <b>+</b> exponent<br><span style="white-space:nowrap">47,300 = 4.73 × 10<sup>4</sup></span></p>
    <p><b>Tiny</b> number &rarr; <b>−</b> exponent<br><span style="white-space:nowrap">0.0037 = 3.7 × 10<sup>−3</sup></span></p>
  </div>
</div>
${quiz('6.11', 'Unit 6 Test', 'Test')}
`);

// ---------- styles ----------
const css = `
@import url('https://fonts.googleapis.com/css2?family=Lexend:wght@300;400;600;700&family=Patrick+Hand&display=swap');
@page { size: Letter; margin: 0; }
* { box-sizing: border-box; }
body { margin: 0; font-family: 'Lexend', sans-serif; color: #1d1d1f; font-size: 15.5px; line-height: 1.35; }
.page { width: 8.5in; height: 11in; padding: 0.45in 0.55in 0.5in; position: relative; page-break-after: always; overflow: hidden; }
.foot { position: absolute; bottom: 0.25in; left: 0.55in; right: 0.55in; display: flex; justify-content: space-between; font-size: 11.5px; color: #888; align-items: flex-end; }
.foot span:last-child { font-size: 20px; line-height: 1; font-weight: 800; color: #1f3a5f; }
sup { font-size: 0.68em; line-height: 0; }
s { text-decoration-thickness: 1.5px; text-decoration-color: #c62828; }

.hdr { display: flex; align-items: center; gap: 12px; border-bottom: 3px solid #1f3a5f; padding-bottom: 6px; margin-bottom: 12px; }
.hdr .code { background: #1f3a5f; color: #fff; font-weight: 700; padding: 3px 10px; border-radius: 6px; font-size: 18.4px; }
.hdr .ttl { font-size: 25.3px; font-weight: 700; color: #1f3a5f; }

.rule { border: 2.5px solid #1f3a5f; background: #eef3f9; border-radius: 10px; padding: 9px 14px; margin: 10px 0; text-align: center; }
.rbig { font-size: 19.5px; font-weight: 600; }
.rf { font-size: 23.0px; margin-top: 4px; }
.why { font-size: 14.4px; color: #444; margin-top: 5px; }
.rule u { text-decoration-thickness: 2px; }

.watch, .turn { position: relative; border-radius: 10px; padding: 16px 14px 8px; margin: 14px 0 8px; }
.watch { background: #f5f5f5; border: 1.5px solid #ccc; }
.turn { border: 2px dashed #1f3a5f; }
.tag { position: absolute; top: -11px; left: 12px; background: #1f3a5f; color: #fff; font-size: 13.2px; font-weight: 600; padding: 2px 10px; border-radius: 20px; letter-spacing: .5px; text-transform: uppercase; }
.watch .tag { background: #555; }
.prob-title { font-size: 21.8px; font-weight: 600; margin-bottom: 6px; }
.step { display: grid; grid-template-columns: 24px 250px 1fr; align-items: center; gap: 8px; padding: 4px 0; border-bottom: 1px dotted #ccc; }
.sn { width: 20px; height: 20px; border-radius: 50%; background: #1f3a5f; color: #fff; font-size: 12.6px; font-weight: 700; display: flex; align-items: center; justify-content: center; }
.sl { font-size: 14.4px; color: #444; }
.sm { font-size: 18.4px; }
.hint { font-size: 13.2px; color: #777; }
.result { margin-top: 7px; font-size: 16.1px; text-align: right; }
.boxed { display: inline-block; border: 2.5px solid #1f3a5f; border-radius: 6px; padding: 2px 10px; font-size: 20.7px; font-weight: 600; background: #fff; }

.grid { display: grid; gap: 10px; }
.grid.c3 { grid-template-columns: 1fr 1fr 1fr; }
.grid.c2 { grid-template-columns: 1fr 1fr; }
.prob { border: 1px solid #ddd; border-radius: 8px; padding: 6px 9px; position: relative; display: flex; flex-direction: column; justify-content: space-between; }
.pq { font-size: 18.4px; }
.pa { text-align: right; }
.idp { align-items: center; gap: 6px; }
.idp .pq { align-self: flex-start; }

.ans { font-family: 'Patrick Hand', cursive; color: #1565c0; font-size: 24.1px; }
.pa .ans { border: 2px solid #1565c0; border-radius: 6px; padding: 0 8px; display: inline-block; }
.student .ans { visibility: hidden; }
.choices { display: inline-flex; gap: 6px; flex-wrap: wrap; justify-content: center; }
.ch { border: 1px solid #bbb; border-radius: 20px; padding: 1px 7px; font-size: 13.2px; }
.key .ch.ok { border: 2.5px solid #1565c0; color: #1565c0; font-weight: 600; }
.student .keyonly { display: none; }

.fr { display: inline-flex; flex-direction: column; vertical-align: middle; text-align: center; line-height: 1.15; margin: 0 2px; }
.fr > span:first-child { border-bottom: 1.5px solid currentColor; padding: 0 3px 1px; }
.fr > span:last-child { padding-top: 1px; }

.warn { background: #fff7e0; border-left: 5px solid #f2a900; padding: 8px 12px; border-radius: 6px; font-size: 14.9px; }
.vs { display: flex; justify-content: center; gap: 22px; font-size: 18.4px; margin-top: 4px; }
.vs .or { color: #888; }
.vs2 { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
.vs2 .step { grid-template-columns: 24px 150px 1fr; }
.mini { font-size: 14.4px; color: #444; margin-bottom: 6px; }
.mini-h { font-weight: 600; color: #1f3a5f; margin-bottom: 4px; }
.conv { font-size: 18.4px; margin-top: 4px; }
.note { font-size: 14.4px; background: #f0f0f0; border-radius: 6px; padding: 6px 10px; margin: 6px 0; }
.center { text-align: center; }
.small { font-size: 13.8px; color: #555; }
h3.sub { margin: 14px 0 0; font-size: 17.2px; color: #1f3a5f; }

.basics { display: flex; align-items: center; gap: 26px; margin: 4px 0 10px; }
.bigex { position: relative; font-size: 62.1px; font-weight: 600; padding: 18px 60px 4px 50px; }
.bigex .e { font-size: 34.5px; color: #1565c0; }
.bigex .lbl { position: absolute; font-size: 12.6px; font-weight: 600; text-transform: uppercase; letter-spacing: .5px; }
.bigex .lb { left: 0; bottom: 12px; color: #444; }
.bigex .le { right: 0; top: 6px; color: #1565c0; }
.bx .eq { font-size: 25.3px; }

.order { display: flex; align-items: center; justify-content: space-between; gap: 6px; background: #eef3f9; border: 2px solid #1f3a5f; border-radius: 10px; padding: 10px 14px; font-size: 14.9px; text-align: center; }
.order > div:not(.arr) { flex: 1; }
.order .arr { font-size: 25.3px; color: #1f3a5f; }
.on { display: inline-flex; width: 22px; height: 22px; border-radius: 50%; background: #1f3a5f; color: #fff; align-items: center; justify-content: center; font-weight: 700; margin-right: 4px; font-size: 13.8px; }

.compare { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 8px; }
.cmp { border-radius: 10px; padding: 10px 12px; text-align: center; border: 2px solid; }
.cmp.lin { border-color: #2e7d32; background: #f1f8f1; }
.cmp.exp { border-color: #1a73e8; background: #eef4fd; }
.cmp.dec { border-color: #c62828; background: #fdf1f1; }
.ch1 { font-weight: 700; letter-spacing: 1px; font-size: 17.2px; }
.cbig { font-size: 18.4px; margin: 4px 0 6px; }
.cmrow { display: flex; justify-content: center; align-items: center; gap: 14px; }
.cfoot { font-size: 14.9px; margin-top: 4px; font-weight: 600; }
.kw { font-size: 14.4px; color: #444; }
.vars { display: flex; justify-content: space-between; font-size: 14.4px; background: #f5f5f5; border-radius: 6px; padding: 6px 12px; }

table.xy { border-collapse: collapse; font-size: 16.1px; }
table.xy th, table.xy td { border: 1.5px solid #555; padding: 2px 10px; text-align: center; min-width: 34px; height: 26px; }
table.xy th { background: #e8e8e8; }
table.xy .nt { border: none; text-align: left; font-size: 14.4px; color: #1f3a5f; min-width: 30px; }
table.xy .nt .ans { font-size: 19.5px; }
table.xy th.nt { background: none; }

svg.graph .gl { stroke: #d6d6d6; stroke-width: 1; }
svg.graph .ax { stroke: #333; stroke-width: 1.5; }
svg.graph .tk { font-size: 10.3px; fill: #666; font-family: 'Lexend', sans-serif; }

.sn-rules { display: flex; justify-content: center; gap: 22px; font-size: 14.9px; margin-top: 6px; }
.steps3 { display: flex; justify-content: space-between; font-size: 14.9px; background: #f5f5f5; border-radius: 6px; padding: 6px 12px; }
.steps3 b { display: inline-flex; width: 20px; height: 20px; border-radius: 50%; background: #1f3a5f; color: #fff; align-items: center; justify-content: center; font-size: 12.6px; margin-right: 4px; }
.wgrid { display: grid; grid-template-columns: 1fr auto; gap: 16px; align-items: center; }
.pill { font-size: 13.8px; font-weight: 600; background: #e3f0e3; color: #2e7d32; border-radius: 20px; padding: 2px 8px; vertical-align: middle; }
.gdq { margin-top: 10px; font-size: 16.1px; }
.gdrow { display: grid; grid-template-columns: repeat(4, 1fr); text-align: center; gap: 8px; margin-top: 6px; font-size: 18.4px; }
.gdrow .choices { margin-top: 4px; }

.cmpq { display: flex; justify-content: space-around; font-size: 19.5px; margin: 22px 0 8px; }
.blank { display: inline-block; width: 44px; border-bottom: 1.5px solid #333; text-align: center; }

.ci { border: 1px solid #ddd; border-radius: 8px; padding: 6px 12px; margin-bottom: 8px; }
.cigrid { display: grid; grid-template-columns: 210px 1fr; gap: 14px; margin-top: 8px; font-size: 16.1px; }
.civars > div, .ciwork > div { margin-bottom: 7px; }
.ln { display: inline-block; min-width: 110px; border-bottom: 1.5px solid #333; text-align: center; }
.ln.wide { min-width: 250px; }
.ln .ans { font-size: 20.7px; }

.topline { display: flex; justify-content: space-between; font-weight: 600; font-size: 16.1px; }
.cover { text-align: center; margin: 40px 0 26px; }
.unit { font-size: 34.5px; color: #1f3a5f; font-weight: 600; letter-spacing: 2px; text-transform: uppercase; }
.utitle { font-size: 73.6px; font-weight: 700; color: #1f3a5f; line-height: 1.1; }
.two { display: grid; grid-template-columns: 1.4fr 1fr; gap: 24px; }
h3 { color: #1f3a5f; font-size: 18.4px; margin: 0 0 8px; }
table.toc { border-collapse: collapse; width: 100%; font-size: 14.9px; }
table.toc td { padding: 4px 6px; border-bottom: 1px solid #e3e3e3; }
table.toc td:first-child { font-weight: 700; color: #1f3a5f; width: 38px; }
table.toc td:last-child { color: #1f3a5f; font-weight: 700; font-size: 16.5px; text-align: right; white-space: nowrap; }
table.toc tr.dim td { color: #999; }
table.toc tr.star td { font-weight: 700; }
ul.check { list-style: none; padding: 0; margin: 0; font-size: 15.5px; }
ul.check li { padding: 6px 0 6px 28px; position: relative; border-bottom: 1px solid #eee; }
ul.check li:before { content: ''; position: absolute; left: 2px; top: 7px; width: 14px; height: 14px; border: 2px solid #1f3a5f; border-radius: 3px; }
h3.cs { margin-top: 30px; }
.cards { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; }
.card { border: 2px solid #1f3a5f; border-radius: 10px; padding: 8px 6px; text-align: center; display: flex; flex-direction: column; justify-content: space-between; min-height: 140px; }
.cn { font-weight: 700; color: #fff; background: #1f3a5f; border-radius: 6px; padding: 2px 0; font-size: 14.9px; }
.cw { font-size: 13.8px; margin: 8px 0; }
.cm { font-size: 19.5px; }

.sumgrid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.sbox { border: 2px solid #1f3a5f; border-radius: 10px; padding: 10px 14px; }
.sbox.full { grid-column: 1 / -1; }
.sbox .sh { font-weight: 700; color: #fff; background: #1f3a5f; display: inline-block; padding: 2px 12px; border-radius: 6px; margin-bottom: 8px; font-size: 16.1px; }
.sbox p { margin: 6px 0; font-size: 15.5px; }
.sbox .sbig { font-size: 20.7px; }
table.srules { width: 100%; border-collapse: collapse; font-size: 16.1px; }
table.srules td { padding: 7px 8px; border-bottom: 1px solid #e3e3e3; }
table.srules td:last-child { font-size: 19.5px; text-align: right; white-space: nowrap; }
.sorder { margin-top: 8px; font-size: 15.5px; background: #eef3f9; border-radius: 6px; padding: 6px 10px; }
.keybanner { position: absolute; top: 0.18in; right: 0.55in; color: #c62828; font-weight: 700; font-size: 12.6px; letter-spacing: 1px; }
.quiz { display: flex; align-items: center; justify-content: center; gap: 26px; margin-top: 14px; }
.quiz img { width: 126px; height: auto; }
.bub { position: relative; background: #fff; border: 3px solid #c8102e; border-radius: 18px; padding: 12px 22px; font-size: 17px; }
.bub .bt { font-size: 32px; font-weight: 800; color: #c8102e; line-height: 1.15; }
.bub .bn { font-size: 19px; font-weight: 700; margin: 2px 0; }
.bub::before { content: ""; position: absolute; left: -11px; top: 50%; width: 16px; height: 16px; margin-top: -10px; background: #fff; border: solid #c8102e; border-width: 0 0 3px 3px; transform: rotate(45deg); }
.sumgrid + .quiz { margin-top: 8px; }
.sumgrid + .quiz img { width: 118px; }
.bub .by { font-size: 14px; color: #555; margin-top: 3px; }
.quiz.mini { gap: 18px; margin-top: 12px; }
.quiz.mini img { width: 100px; }
.quiz.mini .bub { padding: 8px 12px; font-size: 14.5px; }
`;

function html(mode) {
  const body = pages.map((p, i) => `<section class="page">${mode === 'key' ? '<div class="keybanner">ANSWER KEY</div>' : ''}${p}
    <div class="foot"><span>Foundations Alg 1 Sem 2 · Unit 6 Notes</span><span>${i + 1}</span></div></section>`).join('\n');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Unit 6 Notes${mode === 'key' ? ' — Answer Key' : ''}</title><style>${css}</style></head><body class="${mode}">${body}</body></html>`;
}

(async () => {
  const out = __dirname;
  const browser = await chromium.launch();
  for (const mode of ['student', 'key']) {
    const file = path.join(out, `Unit6_Notes_${mode === 'key' ? 'ANSWER_KEY' : 'Student'}.html`);
    fs.writeFileSync(file, html(mode));
    const page = await browser.newPage();
    await page.goto('file://' + file, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.pdf({ path: file.replace('.html', '.pdf'), format: 'Letter', printBackground: true });
    // overflow check
    const over = await page.evaluate(() => [...document.querySelectorAll('.page')].map((p, i) => [i + 1, p.scrollHeight - p.clientHeight]).filter(([, d]) => d > 0));
    if (over.length) console.log(mode, 'OVERFLOW pages:', JSON.stringify(over));
    await page.close();
  }
  await browser.close();
  console.log('done');
})();
