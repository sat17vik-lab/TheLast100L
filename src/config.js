// ============================================================================
// LAST 100 LITRES — data-driven configuration
// Every number that shapes the simulation lives here so designers can tune it.
// ============================================================================

export const WATER = {
  total: 100,          // the reserve delivered by the government
  sealed: 5,           // Protocol 72-5: sealed for the final emergency
  hoursTotal: 72,
  startHour: 7,        // simulation starts 07:00, Day 1
  realSecondsPerHour: 9, // at 1x speed: 72h ~ 11 minutes
};

export const SECTORS = {
  hospital: {
    key: 'hospital', name: 'Hospital', district: 'Hospital District', color: '#ff4b4b',
    demand: 0.6, population: 4200, popLabel: 'patients & staff', trust: 'medical', weight: 0.3,
    lowText: 'Sanitation failing, surgeries postponed, medical risk rising.',
  },
  residential: {
    key: 'residential', name: 'Residential', district: 'Residential District', color: '#ffb547',
    demand: 0.6, population: 186000, popLabel: 'residents', trust: 'residents', weight: 0.3,
    lowText: 'Families without drinking water, dissatisfaction and protests.',
  },
  industry: {
    key: 'industry', name: 'Industries', district: 'Industrial District', color: '#4fb3ff',
    demand: 0.45, population: 38000, popLabel: 'workers', trust: 'workers', weight: 0.2,
    lowText: 'Production slowing, shutdowns, unemployment.',
  },
  public: {
    key: 'public', name: 'Public Facilities', district: 'Public Facilities District', color: '#5fe08a',
    demand: 0.45, population: 52000, popLabel: 'people served', trust: 'services', weight: 0.2,
    lowText: 'Fire response weakened, shelters and municipal services failing.',
  },
};
export const SECTOR_KEYS = ['hospital', 'residential', 'industry', 'public'];

export const TRUST_GROUPS = {
  medical: 'Hospital staff', residents: 'Residents', workers: 'Industrial workers',
  services: 'Public services', government: 'Government',
};

export const THRESHOLDS = { stable: 60, warning: 35 }; // >=60 green, >=35 yellow, else red
export const PHASES = [
  { from: 0, label: 'Anxious but operational', mod: 0 },
  { from: 24, label: 'Dissatisfaction rising', mod: -4 },
  { from: 48, label: 'Serious operational failures', mod: -9 },
];

// ---------------------------------------------------------------------------
// Moral dilemmas — scheduled by hour, they fire as emergency radio calls.
// cost: litres moved. Source of litres is the unallocated pool first, then
// proportional diversion from the sectors named in "from".
// ---------------------------------------------------------------------------
export const DILEMMAS = [
  {
    id: 'choice1', hour: 10, title: 'Hospital or Residential Shelter?',
    desc: 'The hospital urgently needs 20 additional litres to keep its emergency ward open. At the same moment, a residential emergency shelter full of vulnerable families requests the same 20 litres. You cannot satisfy both.',
    npcs: ['menon', 'lakshmi'], litres: 20,
    options: [
      { id: 'hospital', label: 'Save the Hospital', sub: '20 L to the emergency ward', risk: 'Shelter conditions will deteriorate.',
        move: { to: 'hospital', from: ['residential', 'industry', 'public'], litres: 20 },
        stab: { hospital: 10, residential: -10 }, trust: { medical: 14, residents: -14 },
        lead: { medical: 14, compassion: -6 }, flag: 'c1_hospital' },
      { id: 'shelter', label: 'Support the Shelter', sub: '20 L to vulnerable families', risk: 'The emergency ward may fail.',
        move: { to: 'residential', from: ['hospital', 'industry', 'public'], litres: 20 },
        stab: { residential: 10, hospital: -10 }, trust: { residents: 14, medical: -14 },
        lead: { compassion: 14, medical: -6 }, flag: 'c1_shelter' },
    ],
  },
  {
    id: 'choice2', hour: 22, title: 'Factory or Public Water Supply?',
    desc: 'Kapoor Industries offers to keep essential city production running — power, medicines, food packaging — if it receives 12 extra litres. Public water distribution is already insufficient. Is economic stability worth the human cost?',
    npcs: ['kapoor', 'singh'], litres: 12,
    options: [
      { id: 'factory', label: 'Fuel the Factory', sub: '12 L diverted to production', risk: 'Public taps run drier.',
        move: { to: 'industry', from: ['public', 'residential'], litres: 12 },
        stab: { industry: 14, public: -8, residential: -4 }, trust: { workers: 16, services: -10, residents: -6 },
        lead: { economic: 16, compassion: -8 }, flag: 'c2_factory' },
      { id: 'public', label: 'Protect Public Supply', sub: 'Refuse the factory', risk: 'Shifts may be cancelled. Jobs are at stake.',
        move: null,
        stab: { industry: -12, public: 6, residential: 3 }, trust: { workers: -16, services: 8, residents: 6 },
        lead: { publicResp: 14, economic: -10 }, flag: 'c2_public', schedule: [{ in: 3, event: 'factory_shutdown' }] },
    ],
  },
  {
    id: 'choice3', hour: 34, title: 'Fire Station or Hospital?',
    desc: 'Captain Singh reports the fire station emergency reserve is critically low after a warehouse blaze. The hospital needs the same 10 litres for sanitation and surgery. Only one emergency can be prioritised.',
    npcs: ['singh', 'priya'], litres: 10,
    options: [
      { id: 'fire', label: 'Refill the Fire Station', sub: '10 L to emergency services', risk: 'Hospital sanitation will slip.',
        move: { to: 'public', from: ['hospital', 'industry'], litres: 10 },
        stab: { public: 12, hospital: -8 }, trust: { services: 14, medical: -10 },
        lead: { publicResp: 12, crisis: 6, medical: -6 }, flag: 'c3_fire' },
      { id: 'hospital', label: 'Supply the Hospital', sub: '10 L for sanitation', risk: 'Fires may go unanswered.',
        move: { to: 'hospital', from: ['public', 'industry'], litres: 10 },
        stab: { hospital: 10, public: -10 }, trust: { medical: 12, services: -12 },
        lead: { medical: 12, publicResp: -6 }, flag: 'c3_hospital', schedule: [{ in: 5, event: 'fire_unanswered' }] },
    ],
  },
  {
    id: 'choice4', hour: 46, title: 'Corruption or Fair Distribution?',
    desc: 'Deputy Secretary Malhotra privately asks you to divert 8 litres to his gated residential complex. In return: political backing and a crate of emergency repair supplies for the city\'s infrastructure. Nobody needs to know.',
    npcs: ['malhotra'], litres: 8,
    options: [
      { id: 'accept', label: 'Accept the Offer', sub: '8 L to the private complex', risk: 'If the public finds out...',
        move: { to: null, from: ['residential', 'public'], litres: 8 },
        stab: {}, trust: { government: 25 }, infra: 15,
        lead: { honesty: -25, fairness: -20 }, flag: 'c4_accept', schedule: [{ in: 8, event: 'scandal', chanceByTrust: 'residents' }] },
      { id: 'reject', label: 'Reject Quietly', sub: 'Keep distribution fair', risk: 'Government support will cool.',
        move: null, stab: {}, trust: { government: -15 },
        lead: { honesty: 10, fairness: 12 }, flag: 'c4_reject' },
      { id: 'expose', label: 'Expose Publicly', sub: 'Broadcast the request', risk: 'You will make powerful enemies.',
        move: null, stab: { residential: 8, public: 5 }, trust: { government: -35, residents: 18, services: 10 },
        lead: { honesty: 22, fairness: 14, publicResp: 8 }, flag: 'c4_expose', schedule: [{ in: 6, event: 'audit' }] },
    ],
  },
];

export const FINAL = {
  triggerHour: 66, earlyHour: 54, // early trigger if both hospital & residential critical after 54h
  options: [
    { id: 'hospital', label: 'Save the Hospital', sub: 'Allocate the final 5 litres to the emergency ward',
      to: 'hospital', stab: { hospital: 14, residential: -12 }, trust: { medical: 18, residents: -20 },
      lead: { medical: 16, compassion: -4 } },
    { id: 'shelter', label: 'Save the Residential Shelter', sub: 'Allocate the final 5 litres to vulnerable families',
      to: 'residential', stab: { residential: 14, hospital: -12 }, trust: { residents: 18, medical: -20 },
      lead: { compassion: 16, medical: -4 } },
  ],
};

// ---------------------------------------------------------------------------
// Random & conditional events. chance = probability per simulated hour.
// ---------------------------------------------------------------------------
export const EVENTS = {
  pipeline_leak: { title: 'Pipeline Leakage', sector: 'industry', chance: 0.035, cooldown: 14, minHour: 4,
    text: 'A distribution main is leaking in the Industrial District. Water is being lost every hour.',
    resolve: { at: 'pipeline', label: 'Repair the leaking pipeline', hours: 10 }, leak: 0.35 },
  hospital_emergency: { title: 'Hospital Emergency', sector: 'hospital', chance: 0.06, cooldown: 12,
    cond: s => s.sec.hospital.stab < 45,
    text: 'Mass-casualty admission at City General. The emergency ward is overwhelmed.',
    stab: { hospital: -10 }, trust: { medical: -6 } },
  protest: { title: 'Public Protest', sector: 'residential', chance: 0.08, cooldown: 10,
    cond: s => s.trust.residents < 38 || s.sec.residential.stab < 35,
    text: 'Residents are marching on the Command Centre plaza demanding water.',
    stab: { residential: -6, public: -6 }, trust: { government: -5 }, protest: 6,
    resolve: { at: 'protest', label: 'Address the protesters', hours: 6 } },
  factory_shutdown: { title: 'Factory Shutdown', sector: 'industry', chance: 0.06, cooldown: 14,
    cond: s => s.sec.industry.stab < 30,
    text: 'Kapoor Industries has halted production lines. Hundreds of workers sent home.',
    stab: { industry: -12 }, trust: { workers: -10 }, shutdown: 8 },
  tanker_breakdown: { title: 'Water Tanker Breakdown', sector: 'residential', chance: 0.025, cooldown: 20, minHour: 8,
    text: 'The distribution tanker has broken down. Residential deliveries are crippled.',
    efficiency: { residential: 0.6 }, resolve: { at: 'tanker', label: 'Dispatch repair crew to the tanker', hours: 8 } },
  shelter_crisis: { title: 'Emergency Shelter Crisis', sector: 'public', chance: 0.06, cooldown: 12,
    cond: s => s.sec.public.stab < 40,
    text: 'The municipal shelter is overcrowded and out of drinking water.',
    stab: { public: -8, residential: -3 }, trust: { services: -6 } },
  infrastructure_failure: { title: 'Infrastructure Failure', sector: null, chance: 0.05, cooldown: 12,
    cond: s => Math.min(...Object.values(s.sec).map(x => x.infra)) < 32,
    text: 'A pumping station has failed under the strain.', infraWorst: -10, stabWorst: -6 },
  water_discovery: { title: 'Unexpected Water Discovery', sector: 'residential', chance: 0.02, cooldown: 999, minHour: 12, once: true,
    cond: s => s.trust.residents >= 50,
    text: 'Residents report a sealed municipal cistern beneath Gandhi Nagar. Engineers recover 6 litres.', reserve: 6 },
  government_intervention: { title: 'Government Intervention', sector: null, chance: 0.03, cooldown: 999, once: true, minHour: 20,
    cond: s => s.trust.government >= 60,
    text: 'The state sends an emergency bowser. 4 litres added to the reserve.', reserve: 4 },
  distribution_conflict: { title: 'Distribution Conflict', sector: 'residential', chance: 0.06, cooldown: 12,
    cond: s => s.sec.residential.stab < 40 && s.sec.public.stab < 50,
    text: 'Fights have broken out at the Gandhi Nagar distribution point. Police are stretched.',
    stab: { residential: -5, public: -5 }, trust: { residents: -4, services: -4 } },
  // consequence-only events (scheduled by decisions)
  fire_unanswered: { title: 'Fire Unanswered', sector: 'public', chance: 0, scheduledOnly: true,
    text: 'A market fire burned for two hours. The fire station had no water to respond.',
    stab: { public: -10, residential: -5 }, trust: { services: -8, residents: -5 } },
  scandal: { title: 'Corruption Scandal', sector: 'residential', chance: 0, scheduledOnly: true,
    text: 'Residents discovered water flowing to a private gated complex. Outrage spreads across the city.',
    stab: { residential: -14, public: -6 }, trust: { residents: -25, services: -10, government: -10 }, protest: 8 },
  audit: { title: 'Government Retaliation', sector: null, chance: 0, scheduledOnly: true,
    text: 'The Ministry freezes emergency supply shipments to your command pending an "audit".',
    infraAll: -6, trust: { government: -5 } },
  // ---- THE HIDDEN WATER CONSPIRACY (condition-based; never contradict the player's path)
  cx_whistleblower: { title: 'Anonymous Whistleblower', sector: 'industry', chance: 0, scheduledOnly: true, once: true,
    text: 'An anonymous caller on the command frequency: "Ask why Reed Bottling Works still has its lights on. Ask where pipe M-7 goes." The line goes dead.',
    cx: s => { const c = s.cx; c.flags.tipReceived = true; c.unlockLocation('pipeline'); c.unlockLocation('factory'); c.setObjective('Investigate pipe M-7 and Reed Bottling Works in the Industrial District.'); } },
  cx_gov_investigation: { title: 'Government Investigation Begins', sector: 'public', chance: 0.08, once: true, minHour: 6,
    cond: s => s.cx.suspicion >= 55 && s.cx.path !== 'exploit',
    text: 'The Directorate has opened an inquiry into "unauthorised access to restricted infrastructure" by the Water Command.',
    trust: { government: -6 }, cx: s => { s.cx.addSuspicion(5); s.cx.flags.archiveLockUntil = s.hour + 8; s.cx.remember('nolan', 'ordered_inquiry'); } },
  cx_security_search: { title: 'Security Search for Missing Documents', sector: 'public', chance: 0.06, cooldown: 16, minHour: 8,
    cond: s => s.cx.count >= 4 && s.cx.suspicion >= 40 && s.cx.path !== 'exploit' && !s.cx.broadcastDone,
    text: 'Chief Inspector Nolan\'s team is searching government offices for copied archive files.',
    cx: s => { if (s.cx.flags.filesSecured) { s.addTrust('government', 3); s.cx.addNpc('nolan', 6); } else { s.cx.addSuspicion(8); s.addTrust('government', -4); s.cx.addNpc('nolan', -6); } } },
  cx_pipeline_failure: { title: 'Secret Pipeline Failure', sector: 'industry', chance: 0.05, once: true, minHour: 10,
    cond: s => s.cx.has('E01') && !s.cx.res.found,
    text: 'Pipe M-7 has burst behind the factory. Clean water is spraying into the street of a city that was told it had none.',
    cx: s => { s.cx.addAwareness(15); s.cx.flags.pipeBurst = true; } },
  cx_records_destroyed: { title: 'Factory Records Destroyed', sector: 'industry', chance: 0, scheduledOnly: true,
    text: 'Smoke from the office at Reed Bottling Works. Workers say Marcus Reed was "clearing out old paperwork".',
    cx: s => { if (s.cx.destroy('E07')) s.log('Reed Bottling Works usage ledger destroyed before it could be collected.', 'cx'); s.cx.remember('reed', 'burned_ledger'); } },
  cx_interview: { title: 'Journalist Requests an Interview', sector: null, chance: 0.1, once: true, minHour: 6,
    cond: s => s.cx.count >= 3 && s.cx.npc.sarah.trust >= 45 && !s.cx.path,
    text: 'Sarah Miller of City Live wants an on-camera interview about "the water nobody is talking about". She is waiting on the central plaza.',
    cx: s => { s.cx.flags.interviewRequest = true; } },
  cx_pump_malfunction: { title: 'Reservoir Pump Malfunction', sector: 'industry', chance: 0.06, cooldown: 12,
    cond: s => s.cx.res.pump === 'ok' && (s.cx.res.raw + s.cx.res.purified) > 2,
    text: 'Pump P2 at Site R-7 has seized. 1.5 L of untreated water was lost to the drain before the valves closed.',
    cx: s => { const R = s.cx.res; const l = Math.min(1.5, R.raw); R.raw -= l; R.lost += l; R.pump = 'degraded'; R.ledger.push({ h: Math.round(s.hour * 10) / 10, what: `Pump failure: ${l.toFixed(1)} L lost` }); } },
  cx_intercept: { title: 'Government Communications Intercepted', sector: null, chance: 0.12, once: true,
    cond: s => s.cx.has('E06') && (s.cx.npc.voss.met || s.cx.has('E09')),
    text: 'Your radio operator has recorded a call between the Directorate and Reed Bottling Works. It is waiting at the Communications station.',
    cx: s => { s.cx.flags.interceptReady = true; } },
  cx_witness_gone: { title: 'A Witness Disappears', sector: 'industry', chance: 0.06, once: true,
    cond: s => s.cx.suspicion >= 60 && s.cx.has('E04') && s.cx.path !== 'expose' && !s.cx.broadcastDone,
    text: 'Daniel Brooks did not turn up for his shift. His locker has been emptied. Nobody saw him leave.',
    cx: s => { s.cx.npc.brooks.gone = true; s.cx.remember('sarah', 'brooks_gone'); } },
  cx_public_discovers: { title: 'Public Discovers Suspicious Distribution', sector: 'residential', chance: 0.06, once: true,
    cond: s => s.cx.awareness >= 60 && s.cx.path && s.cx.path !== 'expose',
    text: 'Residents have filmed water tankers leaving the industrial district at night, headed for Riverview Enclave.',
    stab: { residential: -6 }, trust: { residents: -12, government: -8 }, protest: 6, cx: s => s.cx.remember('sarah', 'public_knows') },
  cx_truth_emerges: { title: 'The Truth Emerges', sector: null, chance: 0.05, once: true, minHour: 30,
    cond: s => (s.cx.path === 'hide' || s.cx.path === 'exploit' || s.cx.factoryChoice === 'deal') && s.cx.coverupRisk >= 30,
    text: 'A leaked page of the R-7 withdrawal register is all over the city. People want to know who knew.',
    trust: { residents: -15, government: -10, medical: -6 }, cx: s => { s.cx.addAwareness(40); } },
  cx_crackdown: { title: 'Government Crackdown', sector: 'public', chance: 0, scheduledOnly: true,
    text: 'The Directorate orders the Water Command\'s broadcast licence suspended and sends security to the plaza. Crowds gather to protect the bunker.',
    trust: { government: -5 }, infraAll: -4, cx: s => { s.addTrust('residents', s.trust.residents >= 50 ? 4 : -4); s.cx.addNpc('nolan', -8); } },
  cx_public_demands: { title: 'Public Demands the Reserve', sector: 'public', chance: 0, scheduledOnly: true,
    text: 'Thousands outside the Municipal Corporation demand that every litre of R-7 goes to the people.',
    stab: { public: -4 }, protest: 6, cx: s => { s.cx.setObjective('Send R-7\'s purified water to the public reserve to answer the crowds.'); } },
};

// ---------------------------------------------------------------------------
// NPCs. bands: high (>=70) mid (>=45) low (>=25) critical
// ---------------------------------------------------------------------------
export const NPCS = [
  { id: 'menon', name: 'Dr. Arjun Menon', role: 'Senior Doctor, City General', sector: 'hospital', trust: 'medical',
    outfit: 'doctor', skin: '#a8714f', hair: '#1b1410', glasses: true, beard: true,
    lines: {
      high: ['Commander. The ward is holding. For the first time in days I watched a nurse wash her hands properly.', 'We have enough to keep the ICU stable. Whatever you are doing, keep doing it.'],
      mid: ['We are rationing every drop. Surgeries are triaged by the hour now.', 'Commander, we can manage — barely. One more emergency and we tip over.'],
      low: ['Commander, we are running out of water. We cannot keep the emergency ward operational like this.', 'We are reusing gloves. Do you understand what that means in an infection ward?'],
      critical: ['Patients are dying of things we could treat. We need water, not promises.', 'I have stopped counting. Please, Commander. Anything.'],
    },
    react: { c1_hospital: 'You chose us over the shelter. I will not forget that — and neither will they.', c1_shelter: 'I understand the shelter. I just hope you understand what it cost this ward.', c3_hospital: 'The sanitation supply saved two surgical wings. Thank you.', c3_fire: 'The fire station got our water. I pray nothing burns and no one bleeds.' },
    tip: { minTrust: 68, text: 'Commander, our engineers rigged a recycling loop for the dialysis unit. Hospital demand drops for the next day.', effect: { demandCut: { sector: 'hospital', factor: 0.8, hours: 24 } } },
    refuse: 'I have patients, Commander. Talk to the administrator.' },
  { id: 'priya', name: 'Nurse Priya Nair', role: 'Emergency Ward Nurse', sector: 'hospital', trust: 'medical',
    outfit: 'nurse', skin: '#b07a55', hair: '#120c08', female: true,
    lines: {
      high: ['We have clean linen today. That sounds small. It is not.'],
      mid: ['I boil the same water three times before it is too dirty to use.', 'The children\'s ward is calm today. Tomorrow, who knows.'],
      low: ['Families are bringing their own water from home. Some of them have none either.'],
      critical: ['I sent a mother home because we could not wash the bedsheets. She was crying.'],
    },
    react: { c1_shelter: 'Some of the doctors are angry with you. I am just tired.' },
    refuse: 'Not now, sir. Please.' },
  { id: 'lakshmi', name: 'Lakshmi Devi', role: 'Mother of two, Gandhi Nagar', sector: 'residential', trust: 'residents',
    outfit: 'saree', skin: '#9c6a48', hair: '#0f0b08', female: true,
    lines: {
      high: ['The tanker came on time today. My boy laughed again.', 'Thank you, Commander. People here are starting to believe you.'],
      mid: ['We get two cups a day per person. We are managing.', 'My family has been waiting since morning. When will the water arrive?'],
      low: ['My family has been waiting since morning. When will the water arrive?', 'My son keeps asking why the tap makes no sound.'],
      critical: ['We have been waiting for hours. Please, we just need water for our children.', 'Do not look at me like that. Look at them.'],
    },
    react: { c1_shelter: 'You chose the shelter. My children slept there that night. God bless you.', c1_hospital: 'You gave our water to the hospital. I hope the doctors are worth it.', c4_expose: 'You told everyone about Malhotra! People are saying there is one honest man left.', c4_accept: 'They say water went to the rich people\'s towers. Tell me that is a lie.' },
    tip: { minTrust: 62, text: 'Old Mr. Iyer says there was a sealed cistern under the market, from British times. Engineers should check.', effect: { forceEvent: 'water_discovery' } },
    refuse: 'Go away. You have done enough.' },
  { id: 'iyer', name: 'Mr. Venkat Iyer', role: 'Retired engineer, 78', sector: 'residential', trust: 'residents',
    outfit: 'elder', skin: '#8f6446', hair: '#d8d8d8',
    lines: {
      high: ['In 1987 we had a drought too. Nobody managed it this well.'],
      mid: ['I built half the pipes in this city. Most of them are leaking now.', 'Ration the water, yes. But ration the fear too, young man.'],
      low: ['At my age you stop fearing death. But the children... the children.'],
      critical: ['I have given my share to the neighbour\'s baby. Do not tell my wife.'],
    },
    react: { c2_factory: 'Factories before families. My father would have marched against you.', c2_public: 'You chose the public taps. That is what a city is for.' },
    tip: { minTrust: 60, text: 'The Industrial main has a cracked joint near the storage tanks. Fix it before it splits and you will save litres.', effect: { preventLeak: 18 } },
    refuse: 'I am too old to waste words on you.' },
  { id: 'aarav', name: 'Aarav', role: 'Child, age 8', sector: 'residential', trust: 'residents',
    outfit: 'child', skin: '#a3714e', hair: '#120c08', child: true,
    lines: {
      high: ['Are you the water man? Thank you water man!'],
      mid: ['I am carrying the small bucket. The big one is for Papa.'],
      low: ['My bottle is empty. Can you fill it?'],
      critical: ['I am thirsty.'],
    },
    refuse: '...' },
  { id: 'kapoor', name: 'Rajiv Kapoor', role: 'Factory Manager, Kapoor Industries', sector: 'industry', trust: 'workers',
    outfit: 'manager', skin: '#b5835e', hair: '#2a2a2a',
    lines: {
      high: ['Lines are running. Payroll will go out on Friday. You have kept 3,000 families fed.'],
      mid: ['We have cut to a single shift. It is not sustainable, Commander.'],
      low: ['If we shut down production, hundreds of workers will lose their income.', 'My cooling towers are dry. I am one inspection away from closing.'],
      critical: ['It is over. The plant is dark. Go and tell the workers yourself.'],
    },
    react: { c2_factory: 'You backed industry. Mark my words — this city will thank you when it needs medicine and power.', c2_public: 'You chose the public taps. I had to send 900 people home.' },
    refuse: 'I have nothing to discuss until you send water.' },
  { id: 'ravi', name: 'Ravi Kumar', role: 'Machine Operator', sector: 'industry', trust: 'workers',
    outfit: 'worker', skin: '#8a5a3b', hair: '#111111',
    lines: {
      high: ['Overtime again! Never thought I would be happy about that.'],
      mid: ['Half the machines are off. They say we are next.'],
      low: ['No production, no wages. My rent is due.'],
      critical: ['They locked the gates. Twenty years I worked here.'],
    },
    tip: { minTrust: 64, text: 'The pump in Bay 3 is cavitating. If you get it serviced, the whole plant draws less water.', effect: { demandCut: { sector: 'industry', factor: 0.8, hours: 24 } } },
    refuse: 'Move along, sahib.' },
  { id: 'singh', name: 'Captain Harpreet Singh', role: 'Fire Station Chief', sector: 'public', trust: 'services',
    outfit: 'fire', skin: '#a37552', hair: '#1a1a1a', turban: true, beard: true,
    lines: {
      high: ['Tanks are topped up. If anything burns tonight, we will be there.'],
      mid: ['We need water reserves to respond to emergencies.', 'We can answer one fire. Not two.'],
      low: ['We need water reserves to respond to emergencies. Right now we have almost none.'],
      critical: ['If a fire starts tonight, we watch it burn.'],
    },
    react: { c3_fire: 'You refilled us. My crew salutes you, Commander.', c3_hospital: 'The hospital got our water. I hope the market doesn\'t catch.', c2_public: 'Public supply first. Good call.' },
    tip: { minTrust: 64, text: 'Our crews can patrol the mains overnight. Infrastructure across the city will hold better.', effect: { infraAll: 12 } },
    refuse: 'I have a station to run.' },
  { id: 'das', name: 'Inspector Meera Das', role: 'City Police', sector: 'public', trust: 'services',
    outfit: 'police', skin: '#a5734f', hair: '#111111', female: true,
    lines: {
      high: ['Queues are orderly. People trust the system again.'],
      mid: ['We are keeping the peace at the distribution points. For now.'],
      low: ['Fights at three distribution points this morning. My officers are exhausted.'],
      critical: ['I cannot guarantee your safety outside, Commander.'],
    },
    react: { c4_expose: 'Exposing Malhotra took courage. Watch your back.', c4_accept: 'Rumours about Malhotra\'s complex are spreading. I hope they are false.' },
    refuse: 'Step back please, Commander.' },
  { id: 'malhotra', name: 'Dy. Secretary Vikram Malhotra', role: 'Government Official', sector: 'public', trust: 'government',
    outfit: 'suit', skin: '#c08a63', hair: '#3a3a3a',
    lines: {
      high: ['The Ministry is pleased, Commander. Very pleased.'],
      mid: ['Keep the numbers looking good, Commander. Delhi is watching.'],
      low: ['Your stability reports are an embarrassment.'],
      critical: ['There will be an inquiry. I will make sure of it.'],
    },
    react: { c4_accept: 'A wise decision. We will take care of each other.', c4_reject: 'Disappointing. Remember who signs your orders.', c4_expose: 'You will regret this. Mark me.' },
    refuse: 'I have nothing to say to you.' },
  { id: 'rao', name: 'Sunita Rao', role: 'Hospital Administrator', sector: 'hospital', trust: 'medical',
    outfit: 'admin', skin: '#b17d58', hair: '#1a120c', female: true,
    lines: {
      high: ['Our water ledger balances today. I almost cried.'],
      mid: ['I am tracking every litre. We can last perhaps eighteen hours at this rate.'],
      low: ['At current consumption the hospital store fails before tomorrow night.'],
      critical: ['We have begun transferring patients out of the city. Many will not survive the journey.'],
    },
    refuse: 'Please book an appointment through the ministry.' },
];

// Ambient crowd outfits for background NPCs
export const CROWD_OUTFITS = ['casual', 'casual2', 'saree', 'kurta', 'worker', 'elder', 'child', 'casual3'];

export const ENDINGS = {
  F: { title: 'THE PERFECT COMMANDER', color: '#7cf3c0',
    text: 'Against every forecast, every district held. Hospitals stayed open, families drank, the factories breathed and the sirens answered. The city does not know how close it came — and it chose to cooperate with you to the very last drop.' },
  A: { title: 'THE CITY SURVIVES', color: '#5fe08a',
    text: 'The city is scarred, thirsty and exhausted — but it is alive. Critical services held. People still grumble at the tanker queues, but they come back to them, because they trust that the water will come.' },
  B: { title: 'THE HOSPITAL REMEMBERS', color: '#ff6b6b',
    text: 'City General kept its lights on and its wards clean. The doctors will tell the story of the commander who never let them fall. In Gandhi Nagar, they tell a different story — of the night the water went somewhere else.' },
  C: { title: 'THE PEOPLE REMEMBER', color: '#ffb547',
    text: 'The shelters had water when it mattered most. Mothers named you in their prayers. Inside City General, the staff quietly ask how many patients your compassion cost.' },
  D: { title: 'A CITY DIVIDED', color: '#ff4b4b',
    text: 'The districts no longer speak to each other. One side of the city survived by watching the other go dry. The water crisis will end with the monsoon. The resentment will not.' },
  E: { title: 'THE LAST COMMANDER', color: '#9fb8ff',
    text: 'You kept some lights on and let others go dark. You made compromises nobody will thank you for. Saving everyone was never possible — and you knew it from the first litre.' },
};

export const FINAL_MESSAGE = 'You were given 100 litres to save a city. You made it to the final 5. But you were never given enough to save everyone.';
