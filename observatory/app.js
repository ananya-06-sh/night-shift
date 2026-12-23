import { brief, clock, duration, explainRound, inspect, pad, seconds } from './evidence.js';

import { journey, pages } from './journey.js';

// Build DOM nodes without interpreting execution data as HTML.
function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  node.append(...children.flat(Infinity).map(value => value instanceof Node ? value : String(value)));
  return node;
}
function svg(tag, attrs, ...children) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  node.append(...children);
  return node;
}

const $ = selector => document.querySelector(selector);
const stages = [...document.querySelectorAll('#stages button')];
const names = ['Detect', 'Repair', 'Verify'];
const date = time => new Date(time).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
const success = () => h("span", {class:"ok"}, "✓ Verified");
const titles = { ...pages, report: 'Morning Brief', overview: 'Morning overview', timeline: 'Overnight timeline', replay: 'Repair Studio', agents: 'Agent evidence', trust: 'Trust Center' };

// One turn represents the scheduled window. Every sixth spoke marks an hour.
function nightClock({ rows, start, end }, choose) {
  const dial = $('#dial');
  const angle = r => 360 * (r.from - start) / (end - start);
  $('#ticks').replaceChildren(...rows.map((r,i) => {
    const a = angle(r);
    const group = svg('g', {transform:`rotate(${a})`}, svg('path', {d:`M0-201V${i % 6 ? -180 : -159}`, stroke:'var(--paper)', 'stroke-width':i % 6 ? 3 : 6}));
    if (!(i % 6)) group.append(svg('text', {transform:`translate(0 -137) rotate(${-a})`, y:5, 'text-anchor':'middle'}, clock(r.from).slice(0,5)));
    return group;
  }));
  function point(event) {
    const rect = dial.getBoundingClientRect();
    const x = event.clientX - rect.left - rect.width / 2;
    const y = event.clientY - rect.top - rect.height / 2;
    if (Math.hypot(x, y) < rect.width * .12) return;
    const turn = Math.atan2(x, -y) / (2 * Math.PI);
    const slot = Math.round((turn + 1) * rows.length) % rows.length;
    if (slot + 1 !== Number(dial.ariaValueNow)) choose(slot);
  }
  dial.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return;
    dial.setPointerCapture(e.pointerId);
    point(e);
  };
  dial.onpointermove = e => { if (dial.hasPointerCapture(e.pointerId)) point(e); };
  dial.onkeydown = e => {
    const i = Number(dial.ariaValueNow) - 1;
    const keys = { ArrowRight: i + 1, ArrowUp: i + 1, ArrowLeft: i - 1, ArrowDown: i - 1, Home: 0, End: rows.length - 1 };
    if (!Object.hasOwn(keys, e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    choose(keys[e.key]);
  };
  return (r, i) => {
    dial.ariaValueNow = String(r.round);
    dial.ariaValueText = `Round ${r.round}, ${clock(r.from)} UTC, ${seconds(r.ms)}, verified`;
    $('#faceTime').textContent = clock(r.from).slice(0, 8);
    $('#faceRound').textContent = `UTC / ROUND ${pad(r.round)}`;
    const hand = $('#hand');
    const next = angle(r);
    // Rotate across midnight by the shorter arc rather than rewinding a full turn.
    const previous = Number(hand.dataset.angle || 0);
    const target = next + 360 * Math.round((previous - next) / 360);
    hand.dataset.angle = String(target);
    hand.style.transform = `rotate(${target}deg)`;
    const phase = next * Math.PI / 180;
    $('#satellite').style.transform = `translate(${112 * Math.cos(phase)}px, ${25 * Math.sin(phase)}px)`;
    $('#earlier').disabled = i === 0;
    $('#later').disabled = i === rows.length - 1;
  };
}

const version = new URLSearchParams(location.search).get('archive') === 'v1' ? 1 : 2;
const v2 = version === 2;
const archiveFile = v2 ? 'overnight-v2.json' : 'overnight.json';
const roundKey = `archiveRound-v${version}`;
async function load() {
  const response = await fetch(archiveFile);
  if (!response.ok) throw new Error('Missing archive');
  const run = inspect(await response.json());
  if (run.version !== version) throw new Error('Unexpected archive version');
  return run;
}

load().then(mount).catch(() => {
  $('#app').hidden = true;
  $('#loading').hidden = false;
  $('#loading').textContent = `Unable to display verified evidence. Check the local server and submission/${archiveFile}.`;
});

function walkthrough({ rows, cases }, openReplay) {
  const r = rows[1];
  const [price, units, fee, discount] = cases[0];
  const base = price * units + r.round * fee;
  const before = r.before[0], after = r.after[0], expected = r.expected[0];
  const steps = [
    ['The checkout overcharges.', `${units} items at ${price} each, plus a fee of ${r.round * fee} and a discount of ${discount}. The total should be ${expected}. The shop returned ${before}.`, 'Actual / Expected', `${before} ≠ ${expected}`],
    ['Follow the discount.', `The subtotal is ${base}. Adding ${discount} gives ${before}; subtracting it gives ${expected}. That sign error explains all five recorded results.`, 'Observed pattern', `${base} + ${discount} = ${before}`],
    ['Take the discount off.', `Tirion proposed a change to the calculation. The repaired shop returned ${after}. The equation shows the required behavior, not a recovered source patch.`, 'Correct calculation', `${base} − ${discount} = ${after}`],
    ['Check a different order.', `Case 03 has no items, a fee of ${r.round * cases[2][2]} and a discount of ${cases[2][3]}. It went from ${r.before[2]} to ${r.after[2]}, matching the expected ${r.expected[2]}.`, 'Case 03 / Before → After', `${r.before[2]} → ${r.after[2]}`],
    ['Run all five checks.', `A separate Node process tested the same five orders. ${r.beforeCount} matched before the change; all ${r.afterCount} matched afterward. This was not a blind test.`, 'Verified checks', `${r.afterCount} / ${cases.length}`],
  ];
  if (v2) {
    $('#intro').textContent = 'We introduce controlled failures in disposable applications, not live customer software. Follow one checkout from the completed v2 run.';
    $('#guideNote').textContent = 'Five recorded Omega stages. Explanations use the measured values; private worker conversations are omitted.';
    steps[1][1] += ` Detective cited case ${pad(r.detective.failingCase + 1)}.`;
    steps[2][1] = `Surgeon proposed ${r.surgeon.expression}. The saved shop uses this expression. The corrected checkout returned ${after}.`;
    steps[3] = ['Test another boundary.', `Guardian approved the proposal and supplied a new order: [${r.guardian.additionalTest.join(', ')}]. It was not among the original five.`, 'Guardian / Expected', String(r.guardian.expected)];
    steps[4] = ['Run all six checks.', `The independent process matched all five original orders plus Guardian’s case. The extra order returned ${r.guardian.actual}, as expected.`, 'Verified checks', '6 / 6'];
  }
  let current = 0;
  const chapters = [...document.querySelectorAll('#chapters button')];
  function show(i) {
    current = i;
    const [title, body, label, result] = steps[i];
    chapters.forEach((button, j) => button.setAttribute('aria-pressed', i === j));
    $('#scene').replaceChildren(h('div',{class:'mono'},label),h('strong',{},result),h('div',{class:'frames'},steps.map((_,j)=>h('i',{class:j<=i?'lit':''}))));
    $('#storyText').replaceChildren(h('div',{class:'mono'},`Step ${i+1} of 5`),h('h3',{},title),h('p',{},body));
    $('#prior').disabled = !i;
    $('#advance').textContent = i === 4 ? 'Open round 02 in Studio →' : `Next: ${chapters[i + 1].textContent} →`;
  }
  chapters.forEach((button, i) => button.onclick = () => show(i));
  $('#prior').onclick = () => show(current - 1);
  $('#advance').onclick = () => current === 4 ? openReplay(1) : show(current + 1);
  $('#tour').onclick = () => {
    show(0);
    $('#how').focus({ preventScroll: true });
    $('#guide').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  };
  show(0);
}

function morningReport(run, openReplay) {
  const { m, rows, cases, total, start, end } = run;
  $('#print').onclick = () => window.print();
  $('#markdown').href = URL.createObjectURL(new Blob([brief(run)], { type: 'text/markdown;charset=utf-8' }));
  $('#headline').textContent = `${m.passed} repairs verified. ${m.failedBefore} mismatches resolved.`;
  $('#overviewText').textContent = `Every ten minutes for ${(end - start) / 3600000} hours, the system tackled a controlled checkout failure in a disposable shop application. The rounds took ${duration(m.roundTimeMs)} in total, excluding scheduled gaps.`;
  $('#results').replaceChildren(...[[m.firstAttemptPasses,'First-attempt passes'],[m.failed,'Failed rounds'],[m.missed,'Missed rounds']].map(([n,label])=>h('div',{},h('strong',{},n),label)));
  const groups = new Map();
  for (const r of rows) {
    const { label } = explainRound(r, cases);
    if (!groups.has(label)) groups.set(label, { example: r.round, count: 0, fixed: 0 });
    const group = groups.get(label);
    group.count++;
    group.fixed += r.afterCount - r.beforeCount;
  }
  $('#groups').replaceChildren(...[...groups].map(([label,g])=>h('div',{},h('b',{},label),h('span',{},`${g.count} rounds · ${g.fixed} corrections`),h('button',{'data-round':g.example},`Round ${pad(g.example)} ↗`))));
  $('#groups').onclick = e => {
    const button = e.target.closest('button');
    if (button) openReplay(Number(button.dataset.round) - 1);
  };
  $('#outstanding').textContent = `${m.failedAfter} failed checks remained. ${v2 ? 'Guardian added one case per round after the proposal. ' : ''}This controlled exercise did not establish production reliability or test crash recovery.`;
  $('#proof').replaceChildren(...[['Before',m.passedBefore],['After',m.passedAfter]].map(([label,n])=>h('div',{},h('b',{},label),h('span',{},h('i',{style:`width:${100*n/total}%`})),h('code',{},`${n} / ${total}`))));
}

function mount(run) {
  const { m, rows, cases, total, start, end } = run;
  let index = 0, step = 2, selected = 0, timer, view;
  const archiveDate = `${date(start)} — ${date(end)} UTC`;
  $('.archive').lastChild.textContent = ` v${version}`;
  $('#timelineInfo').textContent = `v${version} · ${archiveDate}`;
  $('#markdown').download = `rehearsal-v${version}-morning-brief.md`;
  document.querySelectorAll('a[href="overnight.json"]').forEach(link => link.href = archiveFile);
  if (v2) {
    $('#roleNote').textContent = 'Recorded contributions for the selected round. Stage times are Omega wall times, not model billing durations.';
    $('#agentSummary').textContent = `${rows.length} Detective citations, ${rows.length} applied Surgeon proposals and ${m.guardianPassed} Guardian approvals with additional tests. All ${run.verifiedChecks} verification checks passed.`;
    $('#proof + p').textContent = 'The chart compares only the five original orders. Each round also passed one new Guardian test. Expected total = price × units + round × fee − discount.';
    $('#report section code:not(#proof code)').textContent = `Source: submission/${archiveFile}`;
    $('#trust details p').textContent = 'Each round has a distinct execution ID, five timed stages, a failing citation, a checked formula, an approval and six matching outputs. The viewer recalculates expectations and reconciles the summary.';
    $('#trust h2:last-of-type + p').textContent = `Source: submission/${archiveFile}. The offline audit compared agent handovers, applied formulas, checkpoints, journal transitions and test results. This viewer checks the export; it does not execute archived code.`;
    $('#trust p:last-child').textContent = 'Only validated arithmetic, case references, verdicts, stage timings and execution metadata are published. Agent prose and raw runtime records stay private.';
  }
  const live = journey(cases, archiveDate, version);
  function openReplay(i) {
    step = 2;
    choose(i);
    location.hash = 'replay';
  }
  walkthrough(run, openReplay);
  const updateClock = nightClock(run, choose);
  $('#earlier').onclick = () => choose(index - 1);
  $('#later').onclick = () => choose(index + 1);
  const stats = [
    [m.passed, 'Verified repairs'],
    [m.passedAfter - m.passedBefore, 'Corrected assertions'],
    [`${(end - start) / 3600000}-hour`, 'Scheduled autonomous run'],
  ];
  $('.edition').textContent = `Morning edition / ${date(end).split(',')[0]} / v${version} archive`;
  morningReport(run, openReplay);
  $('#brief').hidden = false;
  $('#summary').replaceChildren(...stats.map(([value,label])=>h('div',{},h('strong',{},value),' '+label)));
  $('#timeline .caption > span').textContent = `${run.verifiedChecks}/${run.verifiedChecks} checks passed · ${duration(m.roundTimeMs)} active · 10 min intervals · UTC`;
  $('#audit').replaceChildren(...[
    ['Distinct Omega executions', `${rows.length} / ${rows.length}`], ['First-attempt passes', `${m.firstAttemptPasses} / ${rows.length}`],
    ['Failed / missed rounds', `${m.failed} / ${m.missed}`], ['Checks before → after', `${m.passedBefore} → ${m.passedAfter} of ${total}`],
    ...(v2 ? [['Guardian additions', `${m.guardianPassed} / ${rows.length}`]] : []), ['Expected totals recomputed', `${run.verifiedChecks} / ${run.verifiedChecks}`], ['Summed round durations', seconds(m.roundTimeMs)],
  ].map(([k,v])=>h('div',{class:'row'},h('span',{},k),h('code',{},v))));

  const handovers = [
    ['Broken sample + five cases', 'Root cause and a failing case index', 'Surgeon'],
    ['Evidence + Detective diagnosis', 'Constrained return expression', 'Guardian'],
    ['Evidence + expression, no diagnosis', 'Verdict, regression risk and a boundary test', 'Independent verification or veto'],
  ];
  const roles = [...document.querySelectorAll('.roles button')];
  let roleIndex = 0;
  function showRole(i) {
    roleIndex = i;
    const r = rows[index];
    const evidence = v2 ? [
      `Cited case ${pad(r.detective.failingCase + 1)}: ${r.before[r.detective.failingCase]} instead of ${r.expected[r.detective.failingCase]}`,
      `Applied: ${r.surgeon.expression}`,
      `Approved · extra order [${r.guardian.additionalTest.join(', ')}] → ${r.guardian.actual} (expected ${r.guardian.expected})`,
    ] : [];
    roles.forEach((button, j) => button.setAttribute('aria-pressed', i === j));
    $('#handover').replaceChildren(...handovers[i].map((text,j)=>h('div',{},h('b',{},v2 && j===1?'Recorded contribution':['Receives','Returns','Next'][j]),v2 && j===1?evidence[i]:text)));
  }
  roles.forEach((button, i) => button.onclick = () => showRole(i));
  showRole(0);

  const max = Math.max(...rows.map(r => r.ms));
  $('#times').replaceChildren(...Array.from({length:7},(_,i)=>h('span',{},clock(start+i*3600000).slice(0,5))));
  $('#marks').replaceChildren(...rows.map(r=>h('button',{style:`left:${100*(r.from-start)/(end-start)}%;--height:${100*r.ms/max}%;--width:${100*r.ms/600000}%`,'aria-label':`Round ${r.round}, ${clock(r.from)} UTC, ${seconds(r.ms)}, verified`},h('i'))));
  $('#roundSelect').replaceChildren(...rows.map((r,i)=>h('option',{value:i},`${pad(r.round)} · ${clock(r.from)} UTC`)));
  $('#log').replaceChildren(...rows.map(r=>h('tr',{},h('td',{},h('button',{},`Round ${pad(r.round)}`)),...[clock(r.from),clock(r.to),seconds(r.ms),r.tries,`${r.beforeCount} → ${r.afterCount} / 5${v2?' + 1 extra':''}`].map(v=>h('td',{},v)),h('td',{},success()))));
  const marks = [...document.querySelectorAll('#marks button')];
  const log = [...document.querySelectorAll('#log tr')];
  function readout(r) {
    $('#readout').replaceChildren(h('b',{},`Round ${pad(r.round)}`),h('span',{},`${clock(r.from)} – ${clock(r.to)}`),h('span',{},seconds(r.ms)),success());
  }
  marks.forEach((mark, i) => {
    mark.onfocus = () => readout(rows[i]);
    mark.onpointermove = e => {
      if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) readout(rows[i]);
    };
    mark.onmouseleave = mark.onblur = () => readout(rows[index]);
    mark.onclick = () => choose(i);
    log[i].querySelector('button').onclick = () => { choose(i); location.hash = 'replay'; };
  });
  function centerRound() {
    const plot = $('#plot');
    plot.scrollLeft = marks[index].offsetLeft - plot.clientWidth / 2;
  }
  window.addEventListener('resize', centerRound);
  function choose(i) {
    if (!rows[i]) return;
    stop();
    index = i;
    sessionStorage.setItem(roundKey, String(i));
    const r = rows[i];
    updateClock(r, i);
    selected = Math.max(0, r.before.findIndex((v, j) => v !== r.expected[j]));
    marks.forEach((mark, j) => {
      mark.setAttribute('aria-pressed', j === i);
      mark.tabIndex = j === i ? 0 : -1;
      log[j].classList.toggle('current', j === i);
    });
    $('#roundSelect').value = String(index);
    $('#number').textContent = `Round ${pad(r.round)} / ${rows.length}`;
    $('#prev').disabled = i === 0;
    $('#next').disabled = i === rows.length - 1;
    readout(r);
    render();
    centerRound();
    showRole(roleIndex);
    const record = [h('p',{class:'mono'},r.omegaExecutionId),h('p',{},`${clock(r.from)} – ${clock(r.to)} UTC · ${seconds(r.ms)} · Attempts: ${r.tries} · Omega: ${r.omegaStatus}`)];
    if (v2) {
      $('#record').replaceChildren(...record,...r.stages.map(s=>h('div',{class:'row stageTime'},h('b',{},s.name),h('span',{},`${clock(s.startedUtc)} – ${clock(s.endedUtc)} UTC`),h('code',{},seconds(Date.parse(s.endedUtc)-Date.parse(s.startedUtc))))),h('p',{class:'ok'},'Verified · Five original orders and Guardian’s additional order passed.'));
      return;
    }
    $('#record').replaceChildren(...record,
      h('details',{open:''},h('summary',{},`Detect · ${cases.length-r.beforeCount} mismatches`),h('p',{},'Expected: ',h('code',{},r.expected.join(' / ')),h('br'),'Observed: ',h('code',{},r.before.join(' / ')))),
      h('details',{},h('summary',{},'Repair · Tirion'),h('p',{},'One arithmetic expression was proposed for the controlled shop sample. The archive records results, not the expression, prompt or worker reasoning.')),
      h('details',{},h('summary',{},`Verify · ${r.afterCount} of 5 passed`),h('p',{},'Recorded after repair: ',h('code',{},r.after.join(' / ')),'. A separate Node process checked the same five inputs.')));
  }

  function detail() {
    const r = rows[index], [p, u, f, d] = cases[selected] ?? r.guardian.additionalTest;
    if (v2 && selected === 5) {
      $('#caseNumber').textContent = '06 / 06';
      $('#repairStory').replaceChildren(h('div',{},h('h3',{},'Guardian’s additional order'),h('p',{},'Guardian proposed this case after reviewing the correction. There is no before value.')),h('div',{},h('b',{},'Independent check'),h('p',{},`Expected ${r.guardian.expected}. The separate process returned ${r.guardian.actual}.`)));
      $('#detail').replaceChildren(h('p',{},`Price ${p} · Units ${u} · Fee ${f} · Discount ${d}`),h('div',{class:'formula'},`${p} × ${u} + ${r.round} × ${f} − ${d} = ${r.guardian.expected}`),h('div',{class:'row'},'After repair ',h('code',{class:'ok'},r.guardian.actual)));
      return;
    }
    const expected = r.expected[selected], before = r.before[selected], delta = before - expected;
    const pattern = explainRound(r, cases);
    const failure = delta ? `The shop returned ${before} instead of ${expected} (${Math.abs(delta)} too ${delta > 0 ? 'high' : 'low'}).` : `This case already matched ${expected}. Other orders exposed the error.`;
    const change = delta ? `The total changed from ${before} to ${r.after[selected]}.` : `The total stayed at ${expected}.`;
    $('#repairStory').replaceChildren(h('div',{},h('div',{class:'mono'},`Disposable shop / Case ${pad(selected+1)}`),h('h3',{},pattern.label),h('p',{},`${failure} ${pattern.reason}`)),
      h('div',{},h('b',{},['Pricing rule','What changed','How it was verified'][step]),h('p',{},`${step ? change : 'Multiply price by units, add the scaled fee once per order and subtract the discount once.'} ${step === 2 ? (v2 ? 'A separate Node process checked five original orders and one Guardian test. All six matched.' : 'A separate Node process checked the original orders. All five matched.') : step === 1 && !v2 ? 'The archive contains outputs, not a source diff.' : ''}`)),
      h('small',{},'Explanation inferred from recorded outputs, not an agent transcript. Select a case below to inspect the numbers.'));
    $('#caseNumber').textContent = `${pad(selected + 1)} / ${v2 && step === 2 ? '06' : '05'}`;
    $('#detail').replaceChildren(h('div',{class:'inputs'},['Price','Units','Fee','Discount'].map((label,i)=>h('div',{},label,h('strong',{},cases[selected][i])))),
      h('div',{class:'formula'},`${p} × ${u} + ${r.round} × ${f} − ${d} = ${expected}`),
      h('div',{class:'row'},'Expected ',h('code',{},expected)),h('div',{class:'row'},'Before repair ',h('code',{class:delta?'bad':''},before)),
      h('div',{class:'row'},step?'After repair ':'Difference ',h('code',{class:step===2?'ok':''},step?r.after[selected]:delta)));
  }

  function render() {
    const r = rows[index];
    stages.forEach((button, i) => button.setAttribute('aria-pressed', step === i));
    $('#scrub').value = step;
    $('#scrub').setAttribute('aria-valuetext', names[step]);
    $('#back').disabled = step === 0;
    $('#forward').disabled = step === 2;
    $('#play').textContent = timer ? 'Ⅱ　Pause' : '▶　Play';
    if (selected === 5 && step !== 2) selected = r.detective.failingCase;
    $('#sixth').hidden = !v2;
    if (v2) $('#sixth').textContent = `Detective cited case ${pad(r.detective.failingCase + 1)}${step ? ` · Surgeon: ${r.surgeon.expression}` : ''}${step === 2 ? ' · Guardian approved and added case 06' : ''}`;
    $('#checks tbody').replaceChildren(...r.expected.map((expected,i)=>{
      const bad = r.before[i] !== expected;
      const result = step===2?success():step?(bad?'Changed':'Unchanged'):(bad?h('span',{class:'bad'},'Mismatch'):'Matched');
      return h('tr',{class:selected===i?'current':''},h('td',{},h('button',{'aria-label':`Inspect case ${i+1}`,'aria-pressed':selected===i},pad(i+1))),h('td',{},expected),h('td',{class:bad?'bad':''},r.before[i]),h('td',{},step?r.after[i]:'—'),h('td',{},result));
    }));
    $('#message').textContent = [`${5 - r.beforeCount} of 5 checks failed before repair`, 'Recorded changes · Source patch not exported', `${r.afterCount} of 5 verified · ${5 - r.beforeCount} mismatches resolved`][step];
    if (v2 && step === 2) {
      $('#checks tbody').append(h('tr',{class:selected===5?'current':''},h('td',{},h('button',{'aria-label':'Inspect Guardian case 6','aria-pressed':selected===5},'06')),h('td',{},r.guardian.expected),h('td',{},'—'),h('td',{},r.guardian.actual),h('td',{},success())));
      $('#message').textContent = `6 of 6 verified · ${5 - r.beforeCount} mismatches resolved · 1 extra case`;
    } else if (v2 && step === 1) $('#message').textContent = 'Recorded Surgeon proposal · matched the applied shop expression';
    detail();
  }

  function stop() {
    clearInterval(timer);
    timer = undefined;
  }
  function seek(value) {
    stop();
    step = Math.max(0, Math.min(2, value));
    render();
  }
  function toggle() {
    if (timer) return seek(step);
    if (step === 2) step = 0;
    timer = setInterval(() => {
      if (++step === 2) stop();
      render();
    }, 2300);
    render();
  }
  $('#play').onclick = toggle;
  $('#restart').onclick = () => seek(0);
  $('#back').onclick = () => seek(step - 1);
  $('#forward').onclick = () => seek(step + 1);
  $('#scrub').oninput = e => seek(Number(e.target.value));
  stages.forEach((button, i) => button.onclick = () => seek(i));
  $('#prev').onclick = () => choose(index - 1);
  $('#next').onclick = () => choose(index + 1);
  $('#roundSelect').onchange = e => choose(Number(e.target.value));
  $('#checks tbody').onclick = e => {
    const row = e.target.closest('tr');
    if (!row) return;
    selected = row.sectionRowIndex;
    for (const item of row.parentElement.rows) {
      item.classList.toggle('current', item === row);
      item.querySelector('button').setAttribute('aria-pressed', item === row);
    }
    detail();
  };
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.target.matches('input,select') || e.target.closest('#guide')) return;
    const direction = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (direction && e.target.closest('#marks')) {
      e.preventDefault();
      choose(index + direction);
      marks[index].focus();
    } else if (!$('#replay').hidden) {
      if (direction) {
        e.preventDefault();
        seek(step + direction);
      } else if (e.code === 'Space' && !e.target.closest('button,a')) {
        e.preventDefault();
        toggle();
      }
    }
  });
  function route() {
    const key = location.hash.slice(1);
    view = Object.hasOwn(titles, key) ? key : 'overview';
    stop();
    live.route(view);
    $('#report').hidden = view !== 'report';
    $('#guide').hidden = view !== 'overview';
    $('#opening').hidden = view !== 'overview';
    $('#app').dataset.view = view;
    $('#title').textContent = titles[view];
    $('#timeline h2').textContent = view === 'overview' ? 'Execution timeline' : 'Six hours in detail';
    $('#replay h2').textContent = view === 'overview' ? 'Repair Studio' : 'Failure replay';
    document.title = `${titles[view]} · REHEARSAL`;
    for (const link of document.querySelectorAll('nav a')) {
      if (link.hash === `#${view}`) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    for (const id of ['timeline','replay','agents','trust']) {
      $(`#${id}`).hidden = view !== id && !(view === 'overview' && ['timeline','replay'].includes(id));
    }
    $('#expand').hidden = view === 'timeline';
    $('#ledger').hidden = view !== 'timeline';
    $('#summary').hidden = view !== 'overview';
    render();
    centerRound();
    readout(rows[index]);
    if (view !== 'overview') $('#title').focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  $('#loading').hidden = true;
  $('#app').hidden = false;
  const savedRound = Number(sessionStorage.getItem(roundKey));
  choose(rows[savedRound] ? savedRound : 0);
  route();
  window.addEventListener('hashchange', route);
}
