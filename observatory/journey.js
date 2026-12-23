// Build DOM nodes without interpreting execution data as HTML.
function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  node.append(...children.flat(Infinity).map(value => value instanceof Node ? value : String(value)));
  return node;
}
const $ = selector => document.querySelector(selector);
export const pages = { configure:'Configure sample', confirm:'Before you run', running:'Live rehearsal', history:'Previous results', review:'Repair review', brief:'Morning Brief' };
const faults = ['Inputs added together','Discount added instead of subtracted','One unit missing','Order fee charged per unit','Order fee omitted','Discount multiplied with fee'];
const stages = ['Reproduce the fault','Detective · identify a failing order','Surgeon · propose a correction','Guardian · review the proposal','Validate the review and check independently'];
const outcomes = {
  running:'In progress', verified:'Verified', rejected:'Guardian rejected the proposal. No correction was applied.',
  provider:'AI worker unavailable. Check local sign-in, quota, rate limits and the trusted Tirion installation before starting another sample.',
  failed:'No verified repair. A worker response or engine step did not complete successfully.',
  unverified:'The engine could not verify the correction. Do not use this proposal.',
  interrupted:'Execution interrupted or timed out. Verification was not confirmed.',
};
const title = run => faults[run.fault - 1];
const stamp = ms => new Date(ms).toISOString().replace('T',' ').slice(0,19) + ' UTC';
const isActive = run => run?.status === 'running';
const verdict = run => run.status === 'verified' ? 'Verified' : isActive(run) ? 'Running' : 'Not verified';
const resultPath = run => isActive(run) ? '#running' : '#review';

async function request(path, input) {
  const response = await fetch('/api/' + path, {
    method:input ? 'POST' : 'GET', headers:{ 'X-Rehearsal':'sample-v2', 'Content-Type':'application/json' },
    body:input ? JSON.stringify(input) : undefined, signal:AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

function describe(run) {
  const { before = [], after = [], cited, expression, verdict: decision, extra } = run.evidence;
  const errors = before.filter(c => c.actual !== c.expected);
  const passed = after.filter(c => c.actual === c.expected).length;
  const example = errors[0];
  const explanation = example ? `${errors.length} of ${before.length} orders failed. For inputs ${example.inputs.join(', ')}, the shop returned ${example.actual} instead of ${example.expected}.` : 'No completed reproduction available.';
  const agents = [
    ['Detective', cited === undefined ? 'No validated diagnosis recorded.' : `Cited order ${cited + 1}: expected ${before[cited].expected}, observed ${before[cited].actual}.`],
    ['Surgeon', expression ? `Proposed: ${expression}` : 'No validated proposal recorded.'],
    ['Guardian', decision ? `${decision === 'approve' ? 'Approved' : 'Rejected'} · extra order: ${extra.join(', ')}.` : 'No validated review recorded.'],
  ];
  const checks = (after.length ? after : before).map((row, i) => [i + 1, row.inputs.join(', '), row.expected, before[i]?.actual ?? '—', after[i]?.actual ?? '—']);
  const proof = after.length ? `${passed} of ${after.length} orders matched in the separate Node process.` : 'No independent test results recorded.';
  return { explanation, agents, checks, proof };
}

export function sampleBrief(run) {
  const { explanation, agents, checks, proof } = describe(run);
  return [`# Morning Brief — ${title(run)}`, `${stamp(run.started)} · Controlled disposable shop · ${verdict(run)}`, '',
    explanation, ...agents.map(([name,text]) => `- ${name}: ${text}`), '', proof, outcomes[run.status], '',
    '| Case | Price, units, fee, discount | Expected | Before | After |','|---|---|---|---|---|',
    ...checks.map(row => `| ${row.join(' | ')} |`), '', 'Scope: controlled shop only. Not evidence about a production application.'].join('\n');
}

// Offline single-page A4 copy. Restrict the PDF content stream to printable
// ASCII so string lengths and cross-reference offsets are byte offsets.
export function samplePDF(run) {
  const { explanation, agents, checks, proof } = describe(run);
  const lines = ['0.98 0.95 0.87 rg 0 0 595 842 re f', '1 .28 .15 rg 42 791 12 12 re f'];
  let y = 794;
  function text(value, size = 11, font = 'F1', x = 42) {
    const ascii = String(value).replaceAll('×','x').replaceAll('—','-').replaceAll('·','/').replace(/[^ -~]/g,' ');
    const width = Math.floor((553 - x) / (size * .62));
    for (let offset = 0; offset < ascii.length;) {
      let end = Math.min(offset + width, ascii.length);
      const space = ascii.lastIndexOf(' ', end);
      if (end < ascii.length && space > offset) end = space;
      const literal = ascii.slice(offset, end).replace(/[()\\]/g, '\\$&');
      offset = end + Number(ascii[end] === ' ');
      lines.push(`BT ${font === 'F2' ? '.12 .24 .9' : '.08 .08 .07'} rg /${font} ${size} Tf ${x} ${y} Td (${literal}) Tj ET`);
      y -= size + 6;
    }
  }
  function section(name) { y -= 12; text(name, 15, 'F2'); }
  text('REHEARSAL / CONTROLLED SHOP / V2', 11, 'F1', 65);
  y -= 26;
  text('Morning Brief', 36, 'F2');
  text(`${stamp(run.started)} / ${verdict(run)}`);
  section(title(run));
  text(explanation);
  section('Agent contributions');
  for (const [agent, note] of agents) text(`${agent}: ${note}`);
  section('Independent verification');
  text(proof);
  text('Case   Price, units, fee, discount         Expected      Before       After',10);
  for (const [i, input, expected, before, after] of checks) {
    text(`${String(i).padEnd(7)}${input.padEnd(35)}${String(expected).padEnd(14)}${String(before).padEnd(13)}${after}`,10);
  }
  section('Outcome and limitations');
  text(outcomes[run.status]);
  text('Only the disposable shop was tested. No production application was evaluated.');
  const stream = lines.join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n', xref = 'xref\n0 7\n0000000000 65535 f \n';
  objects.forEach((obj,i) => {
    xref += String(pdf.length).padStart(10,'0') + ' 00000 n \n';
    pdf += `${i+1} 0 obj\n${obj}\nendobj\n`;
  });
  return `${pdf}${xref}trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n${pdf.length}\n%%EOF\n`;
}

function table(headers, rows) {
  return h('div',{class:'scroll'},h('table',{},h('thead',{},h('tr',{},headers.map(v=>h('th',{},v)))),h('tbody',{},rows.map(row=>h('tr',{},row.map(v=>h('td',{},v)))))));
}

function displayResult(run, report) {
  const { explanation, agents, checks, proof } = describe(run);
  const verified = run.status === 'verified';
  const time = `${((run.ended - run.started) / 1000).toFixed(1)} seconds`;
  $('#sampleBody').replaceChildren(h('div',{class:'edition'},`${report?'Executive summary':'Controlled shop'} / ${time}`),
    h('h2',{},title(run)),h('p',{class:verified?'ok':''},`${verdict(run)} · ${proof}`),h('h3',{},'What failed'),h('p',{},`${explanation} The correct total is price × units + ${run.fault} × fee − discount.`),
    h('h3',{},'Agent contributions'),h('dl',{},agents.flatMap(([name,text])=>[h('dt',{},name),h('dd',{},text)])),
    h('h3',{},'Independent verification'),h('p',{},`${proof} Order six, when present, is Guardian’s additional test.`),
    ...(checks.length?[table(['Order','Price, units, fee, discount','Expected','Before','After'],checks)]:[]),
    h('h3',{},'Outstanding issues'),h('p',{},`${verified?'No failed checks remain in this sample.':outcomes[run.status]} This is a disposable shop, not a test of production software.`));
  $('#sampleActions').replaceChildren(...(report?[h('a',{href:'#review'},'← Back to review'),h('button',{id:'printSample',class:'primary'},'Print / Save as PDF'),h('a',{id:'pdfFile',download:'sample-brief.pdf'},'Save PDF ↓'),h('a',{id:'sampleFile',download:'sample-brief.md'},'Download Markdown ↓')]:[h('a',{href:'#history'},'← Back to results'),h('a',{href:'#brief',class:'cta'},'Next: Morning Brief →'),h('a',{href:'#configure'},'Configure another sample')]));
  if (report) {
    $('#pdfFile').href = URL.createObjectURL(new Blob([samplePDF(run)], { type:'application/pdf' }));
    $('#printSample').onclick = () => window.print();
    $('#sampleFile').href = URL.createObjectURL(new Blob([sampleBrief(run)], { type:'text/markdown' }));
  }
}

export function journey(cases, archiveDate, version) {
  let view, pending, busy = false, poll, revision = 0;
  window.addEventListener('beforeprint', () => {
    if (view === 'brief') notice('Print requested. If no dialog appears, use Save PDF below.');
  });
  const setRun = id => sessionStorage.setItem('selectedSample', id);
  const selected = () => sessionStorage.getItem('selectedSample');
  const archive = [...$('.archive').childNodes].map(node=>node.cloneNode(true));
  const notice = text => { $('#notice').textContent = text; };
  const fault = () => Number($('#fault').value);
  const faultSelect = $('#fault');
  faultSelect.replaceChildren(...faults.map((name,i)=>h('option',{value:i+1},name)));
  faultSelect.value = sessionStorage.getItem('sampleFault') || '2';
  if (!fault()) faultSelect.value = '2';
  faultSelect.onchange = () => {
    const k = fault();
    sessionStorage.setItem('sampleFault', String(k));
    $('#faultInfo').textContent = `Correct rule: price × units + ${k} × fee − discount. Five fixed orders cover ordinary purchases, zeros, zero units, many units and a zero fee.`;
    $('#testPlan').replaceChildren(table(['Price','Units','Fee','Discount','Expected'],cases.map(([p,u,f,d])=>[p,u,f,d,p*u+k*f-d])));
  };
  faultSelect.onchange();
  function failure(error) {
    notice(({ 409:'A sample is already running. Open Previous results to follow it.', 503:'Set TIRION_EXECUTABLE to the trusted native CLI path and restart the local viewer.', 400:'Confirmation expired or changed. Return to configuration to confirm again.' })[error.message] || 'Unable to confirm execution status. Check Previous results before trying again.');
  }
  $('#prepare').onclick = async () => {
    if (busy) return;
    busy = true;
    $('#prepare').disabled = faultSelect.disabled = true;
    try {
      pending = await request('prepare', { fault:fault() });
      if (view === 'configure') location.hash = 'confirm';
    } catch (e) { failure(e); }
    finally { busy = false; $('#prepare').disabled = faultSelect.disabled = false; }
  };
  $('#consent').onchange = () => { $('#launch').disabled = busy || !$('#consent').checked || !pending; };
  $('#launch').onclick = async () => {
    if (busy || !pending || !$('#consent').checked) return;
    busy = true;
    $('#launch').disabled = true;
    const { token, fault } = pending;
    pending = undefined;
    try {
      const run = await request('start', { token, fault, confirm:true });
      setRun(run.id);
      if (view === 'confirm') location.replace('#running');
    } catch (e) { failure(e); }
    finally { busy = false; }
  };

  async function refresh(version) {
    try {
      const { history, configured } = await request('runs');
      if (version !== revision) return;
      const active = history.find(isActive);
      if (view === 'history') {
        $('#saved').replaceChildren(...history.map((run,i)=>h('button',{class:'historyLink','data-index':i},`${title(run)} · ${stamp(run.started)} `,h('span',{},`${verdict(run)} →`))));
        $('#saved').onclick = e => {
          const button = e.target.closest('button');
          if (!button) return;
          const run = history[Number(button.dataset.index)];
          setRun(run.id);
          location.hash = resultPath(run);
        };
        if (active) poll = setTimeout(() => { void refresh(version); }, 2500);
        return;
      }
      if (view === 'configure') {
        $('#prepare').disabled = !configured || !!active || busy;
        if (!configured || active) failure(Error(active ? '409' : '503'));
        return;
      }
      const run = history.find(item => item.id === selected());
      if (!run) {
        sessionStorage.removeItem('selectedSample');
        notice('This result is no longer in memory. Choose an available execution from Previous results.');
        return;
      }
      $('#dates').textContent = stamp(run.started);
      if (isActive(run)) {
        if (view !== 'running') { location.replace('#running'); return; }
        notice('');
        $('#progressTitle').textContent = title(run);
        $('#steps').replaceChildren(...stages.map((name,i)=>h('li',{class:run.stage===i?'now':''},name,h('b',{},i<run.stage?(i===3?'Returned':'Complete'):i===run.stage?'In progress':'Pending'))));
        poll = setTimeout(() => { void refresh(version); }, 900);
      } else if (view === 'running') location.replace('#review');
      else displayResult(run, view === 'brief');
    } catch (error) {
      if (version !== revision) return;
      failure(error);
      if (view === 'running') poll = setTimeout(() => { void refresh(version); }, 4000);
    }
  }
  function route(next) {
    clearTimeout(poll);
    revision++;
    view = next;
    const sample = Object.hasOwn(pages, view);
    $('#journey').hidden = !sample;
    $('#dates').textContent = sample ? 'Controlled checkout · Local session' : archiveDate;
    $('.archive').replaceChildren(...(!sample?archive.map(node=>node.cloneNode(true)):[view==='history'?'Samples + both archives':'Sample / v2']));
    const chosen = selected() && ['review','brief'].includes(view);
    $('#brief').href = chosen ? '#brief' : '#report';
    $('#brief').title = chosen ? 'Morning Brief for the selected sample' : `Morning Brief for the v${version} archive`;
    $('#brief').hidden = ['confirm','running','configure'].includes(view);
    if (!sample) return;
    notice('');
    const link = $('#journeyBack');
    link.hidden = view === 'history';
    for (const id of ['history','configure','confirm','running']) $(`#${id}`).hidden = view !== id;
    $('#cost').hidden = !['configure','confirm'].includes(view);
    $('#sampleResult').hidden = !['review','brief'].includes(view);
    for (const a of document.querySelectorAll('#sampleActions a[download]')) URL.revokeObjectURL(a.href);
    $('#sampleBody').replaceChildren();
    $('#sampleActions').replaceChildren();
    $('.rail').hidden = view === 'history';
    [...$('.rail').children].forEach((node,i) => node.classList.toggle('now', i === ['configure','running','review','brief'].indexOf(view === 'confirm' ? 'configure' : view)));
    if (view === 'confirm') {
      if (!pending) { location.replace('#configure'); return; }
      $('#consent').checked = false;
      $('#launch').disabled = true;
      $('#confirmChoice').textContent = `Selected sample: ${faults[pending.fault - 1]}. Confirmation valid for two minutes.`;
    } else {
      pending = undefined;
      void refresh(revision);
    }
  }
  return { route };
}
