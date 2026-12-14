// ============================================================================
// THE HIDDEN WATER CONSPIRACY — data definitions (data-driven & expandable)
// "100 litres were all the city was given. But someone knew where the other water was."
// ============================================================================

export const CX_TAGLINE = '100 litres were all the city was given. But someone knew where the other water was.';

export const CX_CATEGORIES = {
  physical: 'Physical Evidence', document: 'Government Documents', digital: 'Digital Records',
  testimony: 'NPC Testimonies', infrastructure: 'Infrastructure Evidence', usage: 'Water Usage Records',
};

export const CX_DISCOVERIES = {
  d1: 'The Secret Pipeline Network', d2: 'Government Classified Documents', d3: 'Illegal Factory Water Consumption',
  d4: 'The Official Who Knew', d5: 'The Secret Underground Reservoir',
};

// Every evidence item: id, name, desc, location, category, related NPCs, related discoveries, importance (1-3)
export const EVIDENCE = [
  { id: 'E01', key: 'pipeline', name: 'Unauthorized Pipeline', cat: 'physical', loc: 'Industrial District · behind the M-7 hatch', npcs: ['brooks'], disc: ['d1'], imp: 3,
    desc: 'A freshly painted, unmarked 300 mm main running east out of the industrial district. Through the inspection window, clean water is moving — while the city is told the network is dry. Stencilled tag: "M-7 → RV".' },
  { id: 'E02', key: 'meter', name: 'Suspicious Water Meter', cat: 'infrastructure', loc: 'Industrial District · M-7 meter box', npcs: ['brooks'], disc: ['d1'], imp: 2,
    desc: 'A bulk flow meter officially logged as "DECOMMISSIONED 2041". The counter is still turning: roughly 2 litres-equivalent of city water per hour leaving the public system.' },
  { id: 'E03', key: 'maintlog', name: 'M-7 Maintenance Log', cat: 'physical', loc: 'Industrial District · crate by the hatch', npcs: ['brooks', 'voss'], disc: ['d1', 'd2'], imp: 2,
    desc: 'A clipboard of maintenance sign-offs: "Flow on M-7 to be maintained per Directorate order DWI/41/77. Do NOT enter in public logs."' },
  { id: 'E04', key: 'brooks', name: 'Testimony: Daniel Brooks', cat: 'testimony', loc: 'Industrial District', npcs: ['brooks'], disc: ['d1'], imp: 2,
    desc: 'Brooks admits he was paid overtime to keep pipe M-7 running at night. "The orders came from the Directorate. Nobody said where it goes — but the trucks come back from Riverview Enclave."' },
  { id: 'E05', key: 'tunnelterm', name: 'Transfer Terminal Readout', cat: 'digital', loc: 'Maintenance Tunnel M-7 · inspection terminal', npcs: ['elena'], disc: ['d1', 'd5'], imp: 3,
    desc: 'Live readout: DESTINATION RIVERVIEW ENCLAVE (PRIVATE) · BRANCH B: REED BOTTLING WORKS · SOURCE: R-7 RESERVE, OUTPUT VALVE 12 %. The water is not coming from the public network at all.' },
  { id: 'E06', key: 'factanks', name: 'Full Factory Storage Tanks', cat: 'physical', loc: 'Reed Bottling Works · tank farm', npcs: ['reed'], disc: ['d3'], imp: 2,
    desc: 'Three storage tanks at Reed Bottling Works read 88–94 % full. The production line is running at full capacity during a declared water emergency.' },
  { id: 'E07', key: 'facrecords', name: 'Factory Water Usage Records', cat: 'usage', loc: 'Reed Bottling Works · office ledger', npcs: ['reed', 'voss'], disc: ['d3', 'd1'], imp: 3,
    desc: 'Ledger entries since January: "Intake — M-7 branch B, 4.1 L-eq/day. Contract ref DWI/41/77. Invoice: Directorate (Special Account)." The factory is being fed from the hidden network.' },
  { id: 'E08', key: 'drought', name: 'Classified Drought Assessment', cat: 'document', loc: 'Government Records Archive', npcs: ['voss'], disc: ['d2', 'd4'], imp: 2,
    desc: 'Hydrology Department assessment, March 2041: total depletion of the municipal reservoirs projected for mid-2042. Recommendation: immediate public warning. Status: "Withheld".' },
  { id: 'E09', key: 'transfers', name: 'Secret Transfer Orders DWI/41/77', cat: 'document', loc: 'Government Records Archive', npcs: ['voss', 'reed'], disc: ['d2', 'd1', 'd3'], imp: 3,
    desc: 'Directorate orders authorising continuous transfers from "Site R-7" to Riverview Enclave and Reed Bottling Works, signed A. Voss.' },
  { id: 'E10', key: 'reservedoc', name: 'Emergency Reserve Status: Site R-7', cat: 'document', loc: 'Government Records Archive', npcs: ['voss', 'elena'], disc: ['d2', 'd5'], imp: 3,
    desc: 'Engineering Division status of underground Site R-7: ~30 L-equivalent held. Purification offline. Pump P2 degraded. Access code held by the Director and the site engineer.' },
  { id: 'E11', key: 'vossmemo', name: 'Voss Memo: Disclosure Deferred', cat: 'document', loc: 'Government Records Archive', npcs: ['voss'], disc: ['d4', 'd2'], imp: 3,
    desc: 'Director Voss to the Minister: "Disclosure of R-7 would trigger panic and a run on the network. Recommend silence until the monsoon. Priority consumers to be maintained."' },
  { id: 'E12', key: 'intercept', name: 'Intercepted Call: Voss → Reed', cat: 'digital', loc: 'Command Centre · communications station', npcs: ['voss', 'reed'], disc: ['d4', 'd3'], imp: 2,
    desc: 'Radio intercept: "Marcus, the Commander has been asking about M-7. Clean up your ledgers. Tonight." — "And if he finds the tanks?" — "Then he finds tanks."' },
  { id: 'E13', key: 'vossadmit', name: 'Testimony: Director Voss', cat: 'testimony', loc: 'Municipal Corporation', npcs: ['voss'], disc: ['d4'], imp: 3,
    desc: 'Voss admits he knew about the crisis months early and that R-7 exists. He insists that silence prevented panic and protected the last of the infrastructure.' },
  { id: 'E14', key: 'reslocation', name: 'Underground Reservoir Location', cat: 'infrastructure', loc: 'Beneath the Industrial District', npcs: ['elena', 'voss'], disc: ['d5'], imp: 3,
    desc: 'Site R-7 lies beyond the blast door at the end of Maintenance Tunnel M-7. Access is restricted to the Director and the site engineer.' },
  { id: 'E15', key: 'quality', name: 'Reservoir Water Quality Report', cat: 'infrastructure', loc: 'Site R-7 · quality monitor', npcs: ['elena'], disc: ['d5'], imp: 2,
    desc: 'Turbidity 38 NTU, coliform positive. The reserve is real — but it is contaminated and must be purified before anyone can drink it.' },
  { id: 'E16', key: 'storage', name: 'Government Storage Records', cat: 'usage', loc: 'Site R-7 · records cabinet', npcs: ['voss', 'elena'], disc: ['d5', 'd4'], imp: 3,
    desc: 'Withdrawal register for R-7: 41 units released to Riverview Enclave and Reed Bottling Works since January. Remaining: 30 units. Every page countersigned by the Director.' },
];
export const EVIDENCE_BY_ID = Object.fromEntries(EVIDENCE.map(e => [e.id, e]));

// The player must CONNECT evidence on the board to unlock new investigations.
// any: alternative pairs, each pair works.
export const LINKS = [
  { id: 'L1', title: 'The hidden network feeds the factory', pairs: [['E01', 'E07'], ['E05', 'E06'], ['E02', 'E07']],
    reveal: 'Pipe M-7 carries water to Reed Bottling Works and a private enclave. Somebody authorised it: order DWI/41/77.',
    unlock: { locations: ['archive'], objective: 'Find who signed transfer order DWI/41/77 — the Government Records Archive (Municipal Corporation annex).' } },
  { id: 'L2', title: 'The Director knew', pairs: [['E08', 'E11'], ['E09', 'E12'], ['E11', 'E03']],
    reveal: 'Director Adrian Voss was warned in 2041, kept quiet, and signed the transfers himself.',
    unlock: { flags: ['vossConfront'], objective: 'Confront Director Adrian Voss at the Municipal Corporation.' } },
  { id: 'L3', title: 'Where the other water is', pairs: [['E10', 'E05'], ['E10', 'E11'], ['E13', 'E05']],
    reveal: 'The water comes from Site R-7, a sealed reserve beneath the industrial district. The access code is held by Voss and the site engineer, Elena Thomas.',
    unlock: { evidence: ['E14'], locations: ['reservoir'], objective: 'Get through the R-7 blast door: Director Voss or engineer Elena Thomas can open it.' } },
];

// Classified documents — revealed progressively in the archive
export const DOCUMENTS = [
  { id: 'DOC1', evidence: 'E08', title: 'Drought Assessment Q1-2041', cls: 'CLASSIFIED', dept: 'Hydrology Department', author: 'Dr. S. Kulkarni', date: '14 March 2041',
    req: () => true,
    body: ['Projected inflow to municipal reservoirs: −61 % against the 10-year average.', 'At current abstraction, total depletion of public storage is expected between May and July 2042.', 'RECOMMENDATION: Immediate public warning, mandatory rationing, emergency reserve audit.', 'Director\'s note (handwritten): "Hold. Not for circulation. — A.V."'] },
  { id: 'DOC2', evidence: 'E09', title: 'Transfer Order DWI/41/77', cls: 'SECRET', dept: 'Directorate of Water Infrastructure', author: 'Director A. Voss', date: '2 November 2041',
    req: cx => cx.linked('L1') || cx.has('E03'),
    body: ['Authorises continuous transfer from Site R-7 via main M-7.', 'Branch A: Riverview Enclave (private residential estate) — priority consumer.', 'Branch B: Reed Bottling Works — "strategic supply contract".', 'Transfers are exempt from public flow reporting.'] },
  { id: 'DOC3', evidence: 'E10', title: 'Emergency Reserve Status: Site R-7', cls: 'TOP SECRET', dept: 'Engineering Division', author: 'E. Thomas, Site Engineer', date: '20 January 2042',
    req: cx => cx.read.DOC2 && (cx.has('E05') || cx.has('E04')),
    body: ['Volume held: approx. 30 L-equivalent (municipal emergency units).', 'Purification train: OFFLINE since December. Water is not potable without treatment.', 'Pump P2: degraded. Single-pump transfer only.', 'Access: blast door code held by the Director and the Site Engineer only.'] },
  { id: 'DOC4', evidence: 'E11', title: 'Memo: Disclosure Deferred', cls: 'TOP SECRET', dept: 'Office of the Director', author: 'Director A. Voss → Minister', date: '3 February 2042',
    req: cx => cx.read.DOC1 && cx.read.DOC3,
    body: ['Minister,', 'Disclosure of R-7 would trigger panic, looting of the distribution network and a collapse of remaining pressure.', 'I recommend silence until the monsoon. Priority consumers will be maintained to secure cooperation of key stakeholders.', 'When the 100-litre emergency allocation is announced, the public will understand it as the last of the water. That is the point.'] },
];

// The six new conspiracy NPCs (individual trust, personality, knowledge, motivation)
export const CX_NPCS = [
  { id: 'voss', name: 'Director Adrian Voss', role: 'Government Water Infrastructure Director', outfit: 'suit', skin: '#c49a78', hair: '#3a3a3a', glasses: true, trust0: 45,
    personality: 'Intelligent, calm under pressure, politically influential, extremely manipulative.',
    knows: ['E08', 'E09', 'E10', 'E11', 'E14', 'E16'], motive: 'Believes silence prevented panic and protected the last infrastructure — and his position.' },
  { id: 'reed', name: 'Marcus Reed', role: 'Manager, Reed Bottling Works', outfit: 'manager', skin: '#b98c6a', hair: '#2a1a10', beard: true, trust0: 45,
    personality: 'Smooth, defensive, pragmatic.', knows: ['E06', 'E07', 'E09'], motive: 'Keep 400 jobs and his contracts alive.' },
  { id: 'elena', name: 'Elena Thomas', role: 'Underground Facility Engineer, Site R-7', outfit: 'worker', female: true, skin: '#a87a5a', hair: '#1a1008', trust0: 50,
    personality: 'Precise, guilt-ridden, brave once she trusts you.', knows: ['E10', 'E14', 'E15', 'E16'], motive: 'Was locked out of R-7 after she objected to the transfers.' },
  { id: 'brooks', name: 'Daniel Brooks', role: 'Maintenance Worker, Pipe M-7', outfit: 'worker', skin: '#8a5a3a', hair: '#0e0a08', trust0: 42,
    personality: 'Tired, frightened, honest underneath.', knows: ['E01', 'E02', 'E03', 'E04'], motive: 'Needs the overtime; his family lives in Gandhi Nagar.' },
  { id: 'sarah', name: 'Sarah Miller', role: 'Investigative Journalist', outfit: 'casual2', female: true, skin: '#d2a07c', hair: '#5a3418', trust0: 50,
    personality: 'Relentless, sceptical of power, fair.', knows: [], motive: 'Wants the truth on air before the city tears itself apart.' },
  { id: 'nolan', name: 'Chief Inspector Nolan', role: 'Government Security Officer', outfit: 'police', skin: '#b28462', hair: '#1a1a1a', trust0: 40,
    personality: 'By-the-book, loyal to the office — not necessarily to the man.', knows: ['E08'], motive: 'Protect the archive and his career.' },
];
export const CX_NPC_BY_ID = Object.fromEntries(CX_NPCS.map(n => [n.id, n]));

// Hidden reservoir — finite and tracked independently of the original 100 litres
export const RESERVOIR = { total: 30, purifyRate: 2, pumpRate: 3, batchMax: 5, repairHours: 4 };

// Factory decision (Discovery 3)
export const FACTORY_CHOICE = {
  title: 'Reed Bottling Works',
  desc: 'Marcus Reed\'s factory has been drinking from the hidden network while the city rations cups. He says 400 jobs depend on it, and that the Directorate signed every contract.',
  options: [
    { id: 'expose', label: 'Expose the factory', sub: 'Shut the branch line and tell the public. Workers lose confidence; production may collapse; public trust rises; the Directorate turns hostile.' },
    { id: 'deal', label: 'Accept Reed\'s deal', sub: 'He hands 4 L from his tanks to the city reserve and puts in a good word with the Directorate. If the truth emerges, the public will not forgive it.' },
    { id: 'leverage', label: 'Secretly use the information', sub: 'Keep quiet in exchange for 2 L and cooperation. Reed becomes dependent on you — and corruption suspicion grows.' },
  ],
};

// Central conspiracy decision (after the reservoir is found)
export const PATHS = {
  expose: { label: 'Expose the truth', sub: 'Release the classified documents on the emergency broadcast system. Public trust may rise, the government will turn on you, and the reservoir becomes public water.' },
  exploit: { label: 'Secretly exploit the information', sub: 'Negotiate privately with Voss. Secure reservoir water for a district of your choice and political backing — and become part of the system.' },
  hide: { label: 'Hide the truth', sub: 'Lock the files away and keep R-7 secret. Use the reserve quietly to prevent infrastructure failures. The truth may surface anyway.' },
};

export const CX_ENDINGS = {
  G: { title: 'THE PRICE OF POWER', color: '#c9a2ff',
    text: 'The city made it through, and so did you — with a seat at the table that caused the crisis. Director Voss calls you a partner now. Riverview Enclave never ran dry. When the monsoon comes, nobody will ask where the other water went, because you made sure there is no one left to ask.' },
  H: { title: 'THE SILENT COMMANDER', color: '#8fb3c9',
    text: 'You found the other water and you kept the secret. The pumps you quietly repaired kept the lights on; the files sit in a locked drawer. The city survived — or most of it did — and it believes the crisis was nature\'s doing. Only you know what it cost to be silent.' },
  I: { title: 'THE TRUTH WILL PREVAIL', color: '#ffe066',
    text: 'You put the truth on every screen in the city and held it together through the storm that followed. The Directorate fell, the enclave\'s pipes were cut, and R-7\'s last litres went to the people who had been told there was nothing left. The city is thirsty, angry — and free.' },
};
