// Lead routing demo: website form to HubSpot.
// A sample CRM lives in this page. Each step shows the HubSpot API call it would make.
// Nothing is sent anywhere.
(() => {
  'use strict'
  const $ = (s, r = document) => r.querySelector(s)
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s))
  const el = (tag, cls, text) => {
    const n = document.createElement(tag)
    if (cls) n.className = cls
    if (text != null) n.textContent = text
    return n
  }

  /* ---------------- Tabs ---------------- */
  const tabs = $$('[role="tab"]')
  function showTab(id, focus) {
    if (!document.getElementById('p-' + id)) id = 'live'
    tabs.forEach((b) => {
      const on = b.dataset.tab === id
      b.setAttribute('aria-selected', String(on))
      b.tabIndex = on ? 0 : -1
      if (on && focus) b.focus()
    })
    $$('.tabpanel').forEach((p) => { p.hidden = p.id !== 'p-' + id })
    if (location.hash !== '#' + id) history.replaceState(null, '', '#' + id)
  }
  tabs.forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)))
  $('.tabs').addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    const i = tabs.findIndex((b) => b.getAttribute('aria-selected') === 'true')
    showTab(tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length].dataset.tab, true)
  })
  window.addEventListener('hashchange', () => showTab((location.hash || '#live').slice(1)))

  /* ---------------- Sample CRM and rules ---------------- */
  const API = '/crm/objects/2026-09'
  const OWNERS = {
    priya: { id: '61200301', name: 'Priya Shah' },
    marcus: { id: '61200302', name: 'Marcus Webb' },
    hannah: { id: '61200303', name: 'Hannah Clarke' },
    arjun: { id: '61200304', name: 'Arjun Mehta' },
    mei: { id: '61200305', name: 'Mei Tan' },
    dana: { id: '61200306', name: 'Dana Brooks' },
  }
  const ROUND_ROBIN = [OWNERS.arjun, OWNERS.mei]
  const ownerById = (id) => Object.values(OWNERS).find((o) => o.id === id) || null
  const first = (name) => name.split(' ')[0]
  const REGION = { us_east: 'US East', us_west: 'US West', uk_eu: 'UK and Europe', apac: 'India and APAC' }
  const TIMELINE = { this_month: 'this month', '1_3_months': 'in 1 to 3 months', researching: 'just researching' }
  const FLEET = { '1-9': '1 to 9 vehicles', '10-49': '10 to 49 vehicles', '50-199': '50 to 199 vehicles', '200+': '200+ vehicles' }
  const STAGE_ORDER = ['subscriber', 'lead', 'marketingqualifiedlead', 'salesqualifiedlead', 'opportunity', 'customer', 'evangelist']
  const STAGE = {
    subscriber: 'Subscriber', lead: 'Lead', marketingqualifiedlead: 'Marketing qualified lead',
    salesqualifiedlead: 'Sales qualified lead', opportunity: 'Opportunity', customer: 'Customer', evangelist: 'Evangelist',
  }
  const DEAL_AMOUNT = { '1-9': 1200, '10-49': 4800, '50-199': 14400, '200+': 36000 }
  const FREE = ['gmail.com', 'googlemail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'live.com', 'icloud.com', 'aol.com', 'proton.me']
  const money = (n) => '$' + n.toLocaleString('en-US')

  let crm, nextContact, nextDeal, rr, processed, lastSubmission
  function resetCrm() {
    crm = [
      { id: '70110021', openDeal: 'Bluepeak Logistics - Fleet tracking', properties: { email: 'sofia.alvarez@bluepeak-logistics.example', firstname: 'Sofia', lastname: 'Alvarez', company: 'Bluepeak Logistics', lifecyclestage: 'salesqualifiedlead', hubspot_owner_id: OWNERS.priya.id } },
      { id: '70110022', openDeal: null, properties: { email: 'tom.reyes@cedarline.example', firstname: 'Tom', lastname: 'Reyes', company: 'Cedarline Transport', lifecyclestage: 'customer', hubspot_owner_id: OWNERS.marcus.id } },
      { id: '70110023', openDeal: null, properties: { email: 'aisha.khan@rivermouth-transport.example', firstname: 'Aisha', lastname: 'Khan', company: 'Rivermouth Transport', lifecyclestage: 'lead', hubspot_owner_id: '' } },
    ]
    nextContact = 70110100
    nextDeal = 41880200
    rr = 0
    processed = new Set()
    lastSubmission = null
  }

  function normalise(p) {
    const cap = (s) => s.trim().toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase())
    const email = p.email.trim().toLowerCase()
    const domain = email.split('@')[1] || ''
    const digits = p.phone.replace(/\D/g, '')
    let phone = ''
    if (digits) phone = p.phone.trim().startsWith('+') ? '+' + digits : digits.length === 10 ? '+1' + digits : '+' + digits
    return {
      firstname: cap(p.first_name), lastname: cap(p.last_name), email, domain, phone,
      company: p.company.trim().replace(/\s+/g, ' '), fleet: p.fleet_size, role: p.role, region: p.region,
      timeline: p.timeline, pricing: p.visited_pricing, freeEmail: FREE.includes(domain),
    }
  }

  function score(l) {
    const parts = []
    parts.push([FLEET[l.fleet], { '1-9': 5, '10-49': 15, '50-199': 25, '200+': 30 }[l.fleet]])
    parts.push([l.role, { 'Owner or founder': 20, 'Operations manager': 15, 'Fleet manager': 15, Other: 5 }[l.role]])
    parts.push(['Timeline ' + TIMELINE[l.timeline], { this_month: 25, '1_3_months': 15, researching: 0 }[l.timeline]])
    if (l.pricing) parts.push(['Pricing page', 10])
    parts.push(l.freeEmail ? ['Free email', -10] : ['Work email', 10])
    if (l.phone) parts.push(['Phone given', 5])
    const total = Math.max(0, Math.min(100, parts.reduce((s, p) => s + p[1], 0)))
    const stage = total >= 60 ? 'salesqualifiedlead' : total >= 35 ? 'marketingqualifiedlead' : 'lead'
    return { total, parts, stage }
  }

  function pickOwner(lead, found, s) {
    const current = found && ownerById(found.properties.hubspot_owner_id)
    if (current) return { owner: current, why: 'Already owned, so the owner stays' }
    if (s.total < 35) return { owner: null, why: 'Score under 35, so no sales owner yet' }
    if (lead.fleet === '200+') return { owner: OWNERS.dana, why: 'Fleet of 200+ goes to the enterprise rep' }
    if (lead.region === 'apac') {
      const o = ROUND_ROBIN[rr % ROUND_ROBIN.length]
      rr++
      return { owner: o, why: `India and APAC round robin. Next APAC lead goes to ${first(ROUND_ROBIN[rr % ROUND_ROBIN.length].name)}` }
    }
    const o = { us_east: OWNERS.priya, us_west: OWNERS.marcus, uk_eu: OWNERS.hannah }[lead.region]
    return { owner: o, why: `Region ${REGION[lead.region]}` }
  }

  // HubSpot only lets the lifecycle stage move forward unless it is cleared first.
  function forwardStage(current, wanted) {
    if (!current) return { value: wanted, changed: true }
    return STAGE_ORDER.indexOf(wanted) > STAGE_ORDER.indexOf(current) ? { value: wanted, changed: true } : { value: current, changed: false }
  }

  /* ---------------- Run log ---------------- */
  const stepsEl = $('#steps')
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const pause = (ms = 300) => new Promise((r) => setTimeout(r, reduce ? 0 : ms))
  let running = false

  function codeBlock({ label, method, path, body, response, status }) {
    const d = el('details', 'api')
    const s = el('summary', null, label || 'HubSpot API call')
    s.append(el('code', null, `${method} ${path}`))
    d.append(s)
    if (body) d.append(el('span', 'lbl', 'Request body'), el('pre', null, JSON.stringify(body, null, 2)))
    if (response) d.append(el('span', 'lbl', `Response ${status || 200}`), el('pre', null, JSON.stringify(response, null, 2)))
    return d
  }

  function addStep(kind, title, sub, text, extra = {}) {
    const li = el('li', 'step ' + kind)
    const ico = el('span', 'ico', kind === 'ok' ? '✓' : kind === 'skip' ? '–' : '!')
    ico.setAttribute('aria-hidden', 'true')
    const body = el('div')
    const h = el('h3', null, title)
    if (sub) h.append(el('small', null, sub))
    body.append(h)
    if (text) body.append(el('p', null, text))
    if (extra.list && extra.list.length) {
      const ul = el('ul')
      extra.list.forEach((t) => ul.append(el('li', null, t)))
      body.append(ul)
    }
    if (extra.code) body.append(codeBlock(extra.code))
    li.append(ico, body)
    stepsEl.append(li)
  }

  function showSummary(r) {
    const box = $('#summary')
    box.textContent = ''
    const sc = el('div', 'score')
    if (r.duplicate) {
      sc.append(el('b', null, '0'), el('span', null, 'changes made'))
      const dl = el('dl', 'facts')
      dl.append(el('dt', null, 'Result'), el('dd', null, 'Duplicate stopped before any HubSpot call'))
      box.append(sc, dl)
      box.hidden = false
      return
    }
    sc.append(el('b', null, String(r.score)), el('span', null, 'lead score'))
    const meter = el('div', 'meter')
    meter.setAttribute('role', 'img')
    meter.setAttribute('aria-label', `Score ${r.score} of 100. Marks at 35 and 60.`)
    const fill = el('i')
    fill.style.width = r.score + '%'
    const t1 = el('u'); t1.style.left = '35%'
    const t2 = el('u'); t2.style.left = '60%'
    meter.append(fill, t1, t2)
    sc.append(meter)
    const dl = el('dl', 'facts')
    const row = (k, v) => dl.append(el('dt', null, k), el('dd', null, v))
    row('Contact', r.contact)
    row('Stage', r.stage)
    row('Owner', r.owner)
    row('Deal', r.deal)
    row('Next', r.next)
    row('HubSpot calls', String(r.calls))
    box.append(sc, dl)
    if (r.message) {
      const m = el('div', 'msg')
      m.append(el('small', null, 'Message in #sales-leads'), document.createTextNode(r.message))
      box.append(m)
    }
    box.hidden = false
  }

  function showThanks(title, text, link) {
    $('#thanksTitle').textContent = title
    $('#thanksText').textContent = text
    const a = $('#thanksLink')
    if (link) {
      a.textContent = link.label
      a.href = '#'
      a.hidden = false
    } else a.hidden = true
    $('#thanks').hidden = false
  }

  async function run(sub) {
    if (running) return
    running = true
    $('#replay').hidden = true
    $('#summary').hidden = true
    stepsEl.textContent = ''
    const p = sub.payload
    const now = new Date().toISOString()

    addStep('ok', 'Form received', null, 'The website posts the form as JSON to the workflow.', {
      code: { label: 'Webhook', method: 'POST', path: '/webhook/demo-request', body: p },
    })
    await pause()

    if (processed.has(p.submission_id)) {
      addStep('stop', 'Duplicate check', 'Stopped', 'This submission_id was already processed. The run ends here, so a retry or a double click never creates a second contact or deal.')
      showSummary({ duplicate: true })
      $('#replay').hidden = false
      running = false
      return
    }
    processed.add(p.submission_id)
    addStep('ok', 'Duplicate check', null, 'New submission_id, so carry on.')
    await pause()

    const lead = normalise(p)
    const fixes = []
    const rawName = `${p.first_name.trim()} ${p.last_name.trim()}`
    if (rawName !== `${lead.firstname} ${lead.lastname}`) fixes.push(`Name "${rawName}" becomes "${lead.firstname} ${lead.lastname}"`)
    if (p.email.trim() !== lead.email) fixes.push(`Email lowercased to ${lead.email}`)
    if (lead.phone && p.phone.trim() !== lead.phone) fixes.push(`Phone "${p.phone.trim()}" becomes ${lead.phone}`)
    if (lead.freeEmail) fixes.push(`Free email domain (${lead.domain}) flagged`)
    addStep('ok', 'Clean the data', null, fixes.length ? null : 'Nothing needed fixing.', { list: fixes })
    await pause()

    const s = score(lead)
    addStep('ok', 'Score the lead', `${s.total} of 100`,
      s.parts.map(([k, v]) => `${k} ${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}`).join(', ') + `. That makes a ${STAGE[s.stage].toLowerCase()}.`)
    await pause()

    const found = crm.find((c) => c.properties.email === lead.email) || null
    const searchProps = ['email', 'firstname', 'lastname', 'lifecyclestage', 'hubspot_owner_id']
    const pick = (o) => Object.fromEntries(searchProps.map((k) => [k, o[k] ?? null]))
    addStep('ok', 'Find the contact in HubSpot', found ? 'Found' : 'Not found',
      found ? `${found.properties.firstname} ${found.properties.lastname} is already contact ${found.id}, stage ${STAGE[found.properties.lifecyclestage]}.` : 'No contact with this email yet, so a new one will be created.', {
        code: {
          method: 'POST', path: `${API}/contacts/search`,
          body: { filterGroups: [{ filters: [{ propertyName: 'email', operator: 'EQ', value: lead.email }] }], properties: searchProps, limit: 1 },
          response: found ? { total: 1, results: [{ id: found.id, properties: pick(found.properties), archived: false }] } : { total: 0, results: [] },
        },
      })
    await pause()

    const route = pickOwner(lead, found, s)
    addStep(route.owner ? 'ok' : 'skip', 'Pick the owner', route.owner ? route.owner.name : 'No owner', route.why + '.')
    await pause()

    const stage = forwardStage(found && found.properties.lifecyclestage, s.stage)
    const props = {
      email: lead.email, firstname: lead.firstname, lastname: lead.lastname, company: lead.company, jobtitle: lead.role,
      fleet_size: lead.fleet, sales_region: REGION[lead.region], demo_timeline: lead.timeline, lead_fit_score: String(s.total),
      utm_source: p.utm_source, utm_medium: p.utm_medium, utm_campaign: p.utm_campaign,
    }
    if (lead.phone) props.phone = lead.phone
    if (stage.changed) props.lifecyclestage = stage.value
    if (route.owner && !(found && found.properties.hubspot_owner_id)) props.hubspot_owner_id = route.owner.id
    let record
    let created
    if (found) {
      record = found
      created = false
      Object.assign(found.properties, props)
      addStep('ok', 'Update the contact', '#' + found.id,
        stage.changed ? `Stage moves forward to ${STAGE[stage.value].toLowerCase()}.` : `Stage stays ${STAGE[stage.value].toLowerCase()}. HubSpot never moves a lifecycle stage backward, and neither does this workflow.`, {
          code: {
            method: 'PATCH', path: `${API}/contacts/${found.id}`, body: { properties: props },
            response: { id: found.id, properties: { ...pick(found.properties), lead_fit_score: props.lead_fit_score, lastmodifieddate: now }, updatedAt: now, archived: false },
          },
        })
    } else {
      created = true
      record = { id: String(nextContact++), openDeal: null, properties: { ...props } }
      crm.push(record)
      addStep('ok', 'Create the contact', '#' + record.id,
        `New contact, stage ${STAGE[stage.value].toLowerCase()}${props.hubspot_owner_id ? `, owned by ${route.owner.name}` : ', no owner'}.`, {
          code: {
            method: 'POST', path: `${API}/contacts`, body: { properties: props }, status: 201,
            response: { id: record.id, properties: { ...pick(record.properties), hs_object_id: record.id, createdate: now }, createdAt: now, updatedAt: now, archived: false },
          },
        })
    }
    await pause()

    const owner = ownerById(record.properties.hubspot_owner_id)
    let calls = 2
    let dealText
    if (s.total >= 60 && !record.openDeal) {
      const dealId = String(nextDeal++)
      const body = {
        properties: {
          dealname: `${lead.company} - Fleet tracking`, pipeline: 'default', dealstage: 'appointmentscheduled',
          amount: String(DEAL_AMOUNT[lead.fleet]), hubspot_owner_id: owner ? owner.id : '',
        },
        associations: [{ to: { id: record.id }, types: [{ associationCategory: 'HUBSPOT_DEFINED', associationTypeId: 3 }] }],
      }
      record.openDeal = body.properties.dealname
      calls++
      dealText = `${body.properties.dealname}, ${money(DEAL_AMOUNT[lead.fleet])} a year`
      addStep('ok', 'Create the deal', '#' + dealId,
        `${body.properties.dealname} in the sales pipeline at "Appointment scheduled", ${money(DEAL_AMOUNT[lead.fleet])} a year, linked to contact ${record.id}.`, {
          code: {
            method: 'POST', path: `${API}/deals`, body, status: 201,
            response: { id: dealId, properties: { dealname: body.properties.dealname, dealstage: 'appointmentscheduled', pipeline: 'default', amount: body.properties.amount, hs_object_id: dealId, createdate: now }, createdAt: now, updatedAt: now, archived: false },
          },
        })
    } else {
      const why = record.openDeal
        ? `There is already an open deal: ${record.openDeal}.`
        : 'Score under 60, so no deal yet. Sales sees it when the score rises.'
      dealText = record.openDeal ? 'Open deal already exists' : 'None yet'
      addStep('skip', 'Create the deal', 'Skipped', why)
    }
    await pause()

    const who = `${lead.firstname} ${lead.lastname}`
    let next
    let message = null
    let thanks
    if (!created && owner) {
      next = `Owner told: returning contact`
      message = `@${first(owner.name)} ${who} from ${lead.company} asked for a demo again. Score ${s.total}, ${FLEET[lead.fleet]}, ${TIMELINE[lead.timeline]}. ${record.openDeal ? 'Open deal: ' + record.openDeal + '.' : ''}`.trim()
      thanks = [`Thanks, ${lead.firstname}!`, `${first(owner.name)} already looks after your account and will be in touch today.`, null]
      addStep('ok', 'Tell the owner', owner.name, 'A returning contact, so the owner gets a heads-up instead of a new lead alert.')
    } else if (s.stage === 'salesqualifiedlead' && owner) {
      next = 'Owner alerted with a booking link'
      message = `@${first(owner.name)} New demo request: ${who}, ${lead.role} at ${lead.company}. ${FLEET[lead.fleet]}, needs it ${TIMELINE[lead.timeline]}. Score ${s.total}. Deal created in HubSpot.`
      thanks = [`Thanks, ${lead.firstname}!`, `${first(owner.name)} will run your demo. Pick a time that suits you.`, { label: `Pick a time with ${first(owner.name)}` }]
      addStep('ok', 'Alert the owner', owner.name, 'Message in the sales channel, and the form shows the owner’s booking link.')
    } else if (s.stage === 'marketingqualifiedlead') {
      next = 'Nurture emails'
      thanks = [`Thanks, ${lead.firstname}!`, 'We will email you a short video tour and some times to talk.', null]
      addStep('ok', 'Start nurture', null, 'HubSpot’s follow-up workflow picks the contact up from its score. No extra API call.')
    } else {
      next = 'Newsletter list'
      thanks = [`Thanks, ${lead.firstname}!`, 'We will send you our monthly fleet tips. You can book a demo any time.', null]
      addStep('ok', 'Add to newsletter', null, 'An active list on the score adds the contact automatically. No sales alert for low-fit leads.')
    }
    await pause()

    addStep('ok', 'Answer the form', '200 OK', 'The visitor sees the right next step.')
    showThanks(...thanks)
    showSummary({
      score: s.total,
      contact: `${created ? 'Created' : 'Updated'} #${record.id}`,
      stage: STAGE[record.properties.lifecyclestage],
      owner: owner ? owner.name : 'None',
      deal: dealText,
      next,
      calls,
      message,
    })
    lastSubmission = sub
    $('#replay').hidden = false
    running = false
  }

  /* ---------------- Form ---------------- */
  const PRESETS = {
    high: { first: 'Elena', last: 'Novak', email: 'Elena.Novak@tallgrass-haulage.example', phone: '(555) 014-3301', company: 'Tallgrass Haulage', fleet: '50-199', role: 'Operations manager', region: 'us_east', timeline: 'this_month', pricing: true },
    existing: { first: 'sofia', last: 'alvarez', email: 'Sofia.Alvarez@Bluepeak-Logistics.example', phone: '', company: 'Bluepeak Logistics', fleet: '10-49', role: 'Fleet manager', region: 'us_east', timeline: '1_3_months', pricing: false },
    apac: { first: 'Ravi', last: 'Iyer', email: 'ravi.iyer@sundaram-movers.example', phone: '', company: 'Sundaram  Movers', fleet: '10-49', role: 'Fleet manager', region: 'apac', timeline: '1_3_months', pricing: true },
    low: { first: 'Sam', last: 'Okoro', email: 'sam.okoro@gmail.com', phone: '', company: 'Okoro Deliveries', fleet: '1-9', role: 'Owner or founder', region: 'uk_eu', timeline: 'researching', pricing: false },
  }
  const F = { first: '#f-first', last: '#f-last', email: '#f-email', phone: '#f-phone', company: '#f-company', fleet: '#f-fleet', role: '#f-role', region: '#f-region', timeline: '#f-timeline' }
  $$('[data-preset]').forEach((b) => b.addEventListener('click', () => {
    const v = PRESETS[b.dataset.preset]
    Object.entries(F).forEach(([k, sel]) => { $(sel).value = v[k] })
    $('#f-pricing').checked = v.pricing
    $$('[data-preset]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)))
    $('#ferr').hidden = true
    $('#thanks').hidden = true
  }))

  const uuid = () => (window.crypto && crypto.randomUUID ? crypto.randomUUID() : 'sub-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8))

  $('#leadform').addEventListener('submit', (e) => {
    e.preventDefault()
    if (running) return
    const val = (k) => $(F[k]).value
    const missing = []
    if (!val('first').trim() || !val('last').trim()) missing.push('your name')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val('email').trim())) missing.push('a valid work email')
    if (!val('company').trim()) missing.push('your company')
    if (!val('fleet') || !val('role') || !val('region') || !val('timeline')) missing.push('the four choices')
    const err = $('#ferr')
    if (missing.length) {
      err.textContent = 'Please add ' + missing.join(', ') + '.'
      err.hidden = false
      return
    }
    err.hidden = true
    run({
      payload: {
        submission_id: uuid(),
        submitted_at: new Date().toISOString(),
        first_name: val('first'), last_name: val('last'), email: val('email'), phone: val('phone'), company: val('company'),
        fleet_size: val('fleet'), role: val('role'), region: val('region'), timeline: val('timeline'),
        visited_pricing: $('#f-pricing').checked,
        page: '/demo', utm_source: 'google', utm_medium: 'cpc', utm_campaign: 'fleet-tracking',
      },
    })
  })
  $('#thanksLink').addEventListener('click', (e) => e.preventDefault())
  $('#again').addEventListener('click', () => {
    $('#thanks').hidden = true
    $('#leadform').reset()
    $$('[data-preset]').forEach((x) => x.setAttribute('aria-pressed', 'false'))
  })
  $('#replay').addEventListener('click', () => { if (lastSubmission) run(lastSubmission) })
  $('#resetCrm').addEventListener('click', () => {
    if (running) return
    resetCrm()
    stepsEl.textContent = ''
    stepsEl.append(el('li', 'empty', 'Sample CRM reset to its three starting contacts.'))
    $('#summary').hidden = true
    $('#replay').hidden = true
    $('#thanks').hidden = true
  })

  resetCrm()
  showTab((location.hash || '#live').slice(1))
})()
