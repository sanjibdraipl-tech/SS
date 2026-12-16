export interface SapPmProcess {
  part: number;
  code: string;
  title: string;
  trigger: string;
  roles: string;
  tcodes: string[];
  costSettlesTo: string;
  frequency: string;
  exampleRef: string;
  summary: string;
  steps: {
    actor: string;
    action: string;
    tcodeOrStatus: string;
  }[];
  controls: string[];
}

export interface SapOrderStatus {
  code: string;
  label: string;
  triggerStep: string;
  sideStatuses: string[];
  rule: string;
}

export interface ErnScreenStep {
  screen: number;
  title: string;
  actor: string;
  statusAfter: string;
  tcode: string;
  description: string;
  decisionPaths?: { label: string; outcome: string }[];
}

export interface ErpFieldMapping {
  sourceField: string;
  sapObject: string;
  sapTcodeOrApi: string;
  nwayErpModule: string;
  syncFrequency: 'Daily' | 'Per event' | 'Per issue' | 'Per bill' | 'Monthly' | 'Once + on change' | 'Once';
  notes: string;
}

export interface NwayModuleSummary {
  chapter: number;
  title: string;
  menuPath: string;
  purpose: string;
  keyControls: string[];
  formulaOrStatus?: string;
}

export interface MultiProjectAutomationMetric {
  projectCode: string;
  sector: string;
  equipmentLines: number;
  fleetUnits: number;
  runHours: number;
  bdHours: number;
  availabilityPct: number;
  utilizationPct: number;
  dieselLitres: number;
  opCostInrLakhs: number;
  productionSummary: string;
}

export const SAP_ORDER_STATUS_PATH: SapOrderStatus[] = [
  {
    code: 'CRTD',
    label: 'Created',
    triggerStep: 'IW31 / Auto-Call',
    sideStatuses: ['SETC (Settlement Rule)', 'PRC (Pre-costed)', 'MANC', 'NTUP'],
    rule: 'Order header, components (Item Cat L), and PM01/PM03 operations defined; settlement rule required before release.',
  },
  {
    code: 'REL',
    label: 'Released',
    triggerStep: 'IW31 / IW32 Release',
    sideStatuses: ['ILAS (Inspection Lot for PM10)', 'CSER (Missing KP26 price)'],
    rule: 'Activates material reservations, generates PR for PM03 external services, and creates QM lot for PM10 calibration.',
  },
  {
    code: 'GMPS',
    label: 'Goods Moved',
    triggerStep: 'MIGO 261 / IE4N',
    sideStatuses: ['Serialised EINS (IE4N)', 'Material Slip Posted'],
    rule: 'Consumables/HSD/spares issued to order reservation (MvT 261) or serialised tyre/battery installed via IE4N.',
  },
  {
    code: 'CNF',
    label: 'Confirmed',
    triggerStep: 'IW41 Final Conf.',
    sideStatuses: ['PCNF (Partial)', 'JBFI (All Ops Final)'],
    rule: 'Work-centre technician/operator hours posted; Final Confirmation + Clear Open Reservations clears capacity.',
  },
  {
    code: 'TECO',
    label: 'Tech. Complete',
    triggerStep: 'IW32 TECO',
    sideStatuses: ['No further GI/CNF', 'Can cancel for late slips'],
    rule: 'Locks operational postings while keeping order open for period-end cost settlement.',
  },
  {
    code: 'CLSD',
    label: 'Business Closed',
    triggerStep: 'KO88 + IW32 CLSD',
    sideStatuses: ['Zero Order Balance', 'Audit Locked'],
    rule: 'Actual costs settled via KO88 to Project WBS or monthly PM98 order; balance must be zero before CLSD.',
  },
];

export const SAP_PM_PROCESSES: SapPmProcess[] = [
  {
    part: 1,
    code: 'PM05',
    title: 'Arrival & Commissioning',
    trigger: 'New or inter-site transferred machine reaches project site',
    roles: 'PM Planner · Workshop Supervisor · Stores · PM Controller',
    tcodes: ['IW31', 'MIGO 261', 'IW41', 'IW32', 'KO88'],
    costSettlesTo: 'Project Site WBS (100% PER)',
    frequency: 'Once per arrival',
    exampleRef: 'Asset B-7-020 · Site Plant 1138 · Work Centre WSP1138',
    summary:
      'Plans commissioning spares and pre-deployment inspection hours on arrival, settles setup cost to site WBS, and releases the machine into productive service.',
    steps: [
      { actor: 'PM Planner / Site Engineer', action: 'Create PM05 order (Priority 1), verify planner group, work centre, and Item Cat L components.', tcodeOrStatus: 'IW31 -> CRTD' },
      { actor: 'PM Planner', action: 'Add Operation 0010 (PM01), verify automatic WBS settlement rule (100% PER), and release.', tcodeOrStatus: 'IW31 -> REL PRC SETC' },
      { actor: 'Stores', action: 'Issue reserved commissioning spares and consumables against order reservation.', tcodeOrStatus: 'MIGO 261 -> GMPS' },
      { actor: 'Workshop Supervisor', action: 'Post final labour confirmation with No Remaining Work & Clear Open Reservations.', tcodeOrStatus: 'IW41 -> CNF' },
      { actor: 'PM Controller', action: 'Technically complete, run KO88 settlement to WBS, and close order.', tcodeOrStatus: 'IW32 / KO88 -> TECO -> CLSD' },
    ],
    controls: [
      'Every component line automatically creates a reservation against the order.',
      'Release is blocked until a valid 100% WBS settlement rule exists.',
      'TECO blocks further goods issue while still allowing period-end KO88 settlement.',
    ],
  },
  {
    part: 2,
    code: 'M2 -> PM02',
    title: 'Breakdown Repair (Internal)',
    trigger: 'Machine breaks down on site and is repaired by in-house workshop',
    roles: 'Site Engineer · Store Keeper · Workshop · PM/FICO Controller',
    tcodes: ['IW21', 'IW32', 'MIGO 261', 'IW41', 'KO88'],
    costSettlesTo: "Machine's monthly PM98 Consumption Order (ORD)",
    frequency: 'Per breakdown',
    exampleRef: 'Asset EX-01-10 Excavator · Site Plant 1124 · Receiver EX-01-100926',
    summary:
      'Captures breakdown notification (M2) with malfunction start timestamp and routes all internal spares and workshop labour into the machine’s monthly PM98 running-cost order.',
    steps: [
      { actor: 'Site Engineer', action: 'Create Notification M2 with malfunction start and mandatory Breakdown indicator.', tcodeOrStatus: 'IW21 -> Notification' },
      { actor: 'Site Engineer', action: 'Generate PM02 order directly from notification; add Item Cat L spares & PM01 hours.', tcodeOrStatus: 'IW21 / IW32 -> CRTD' },
      { actor: 'PM Supervisor', action: 'Assign Settlement Rule type ORD to same-month PM98 consumption order (100% PER) and release.', tcodeOrStatus: 'IW32 Ctrl+F6 -> SETC · REL' },
      { actor: 'Stores & Workshop', action: 'Issue spares via MIGO 261 and confirm actual workshop hours (PCNF/CNF).', tcodeOrStatus: 'MIGO 261 / IW41 -> GMPS · CNF' },
      { actor: 'PM / FICO Controller', action: 'Compare planned vs actual cost, TECO, settle 100% to PM98 via KO88, and close.', tcodeOrStatus: 'IW32 / KO88 -> CLSD' },
    ],
    controls: [
      'Breakdown checkbox is mandatory on M2 notifications for accurate MTBF/MTTR reporting.',
      'Status CSER indicates missing KP26 work-centre activity rate; escalate to PM/FICO master data.',
      'Partial confirmation (PCNF) tracks multi-shift repairs before final CNF.',
    ],
  },
  {
    part: 3,
    code: 'PM06',
    title: 'Accidental Repair & Insurance',
    trigger: 'Collision, rollover, or external accidental damage',
    roles: 'PM Supervisor · Store Keeper · Workshop In-Charge · Controller',
    tcodes: ['IW31', 'IW32', 'MIGO 261', 'IW41', 'KO88'],
    costSettlesTo: 'Project WBS Element (100% PER)',
    frequency: 'Per accident',
    exampleRef: 'Asset B-1-036 Excavator · Plant 1138 · PMActType 006 · WBS 8004-1-1',
    summary:
      'Isolates accidental damage cost from routine breakdown and preventive metrics so management and insurance claims have clean, auditable single-order cost visibility.',
    steps: [
      { actor: 'PM Supervisor', action: 'Create PM06 order with Priority 1, PMActType 006, and damage scope.', tcodeOrStatus: 'IW31 -> CRTD' },
      { actor: 'PM Supervisor', action: 'Add structural/OEM replacement spares, PM01 hours, and 100% Project WBS rule; release.', tcodeOrStatus: 'IW31 Ctrl+F6 -> SETC · REL' },
      { actor: 'Store Keeper', action: 'Post goods issue against order reservation with material slip.', tcodeOrStatus: 'MIGO 261 -> GMPS' },
      { actor: 'Workshop In-Charge', action: 'Confirm repair hours and mark No Remaining Work on completion.', tcodeOrStatus: 'IW41 -> CNF' },
      { actor: 'PM / FICO Controller', action: 'Set TECO with reference date, run KO88 test & actual settlement, then CLSD.', tcodeOrStatus: 'KO88 / IW32 -> CLSD' },
    ],
    controls: [
      'Separate PM06 order type keeps accident spikes out of normal fleet MTBF KPIs.',
      'Forgot a late slip after TECO? Cancel TECO in IW32, post MIGO/IW41, then re-set TECO.',
      'Business completion (CLSD) is executed strictly after KO88 zeroes the balance.',
    ],
  },
  {
    part: 4,
    code: 'PM02 + PM03',
    title: 'Outside Vendor Repair',
    trigger: 'Specialist repair (engine rebuild, hydraulic pump, alternator rewinding)',
    roles: 'PM Supervisor · Purchase · Vendor · Stores/Accounts · Controller',
    tcodes: ['IW21', 'IW32', 'ME53N', 'ME21N', 'ML81N', 'MIRO', 'KO88'],
    costSettlesTo: 'Project WBS Element',
    frequency: 'Per external repair',
    exampleRef: 'Asset B-1-161 Excavator · Work Centre ZEM_1138 · Service Master 5400001',
    summary:
      'Connects Plant Maintenance directly to Materials Management (MM): releasing an external operation (Control Key PM03) auto-generates a Purchase Requisition, PO, Service Entry Sheet, and Vendor Invoice.',
    steps: [
      { actor: 'Site Engineer', action: 'Raise M2 breakdown notification and create PM02 order on external work centre.', tcodeOrStatus: 'IW21 / IW31 -> CRTD' },
      { actor: 'PM Supervisor', action: 'Add Op 0020 with Control Key PM03, Service 5400001, Mat Group 5003, Purch Org 9001; release.', tcodeOrStatus: 'IW32 -> REL · Auto PR' },
      { actor: 'Purchase Dept', action: 'Review PR in ME53N, convert to standard service PO (Item Cat F), and release PO.', tcodeOrStatus: 'ME21N -> PO Released' },
      { actor: 'Supervisor & Accounts', action: 'Accept vendor work via Service Entry Sheet (ML81N) and post invoice (MIRO).', tcodeOrStatus: 'ML81N / MIRO -> Cost on Order' },
      { actor: 'Controller', action: 'Confirm internal support ops (IW41), TECO, settle via KO88 to WBS, and close.', tcodeOrStatus: 'IW41 / KO88 / IW32 -> CLSD' },
    ],
    controls: [
      'No release, no PR: requisition is generated immediately upon order release & save.',
      'Estimated service price in IW32 is replaced by final negotiated PO rate in ME21N.',
      'Service Entry Sheet acceptance (ML81N) posts actual vendor cost directly onto the PM02 order.',
    ],
  },
  {
    part: 5,
    code: 'PM03',
    title: 'Preventive Maintenance (Hour-Meter)',
    trigger: 'Equipment running counter reaches 250 / 500 / 1000 / 2000 HR package',
    roles: 'PM Master Data · PM Planner · SAP Auto-Scheduler · Workshop · Controller',
    tcodes: ['IP11', 'IA05', 'IA06', 'IP41', 'IP10', 'W0192', 'IK11', 'IW32', 'KO88'],
    costSettlesTo: 'Project WBS Element',
    frequency: 'Every counter call',
    exampleRef: 'Asset B-1-072 Volvo EC210D · Strategy HRBMS · Task List EXCVPM/1 · Plan 4335',
    summary:
      'Counter-based maintenance strategy (HRBMS) eliminates missed services: advancing hour-meter readings in IK11 automatically triggers PM03 orders with pre-mapped filter kits and labour tasks.',
    steps: [
      { actor: 'Master Data Team', action: 'Configure Strategy HRBMS (A=250, B=500, C=1000, D=2000 HR; Hierarchy 1–4).', tcodeOrStatus: 'IP11' },
      { actor: 'PM Planner', action: 'Build General Task List (EXCVPM) with 8 operations, spares (Cat L), and A/B/C/D package matrix.', tcodeOrStatus: 'IA05 / IA06' },
      { actor: 'PM Planner', action: 'Create Single Cycle / Strategy Plan linked to Measuring Counter and schedule start.', tcodeOrStatus: 'IP41 / IP10 -> Call 1' },
      { actor: 'SAP Auto + Planner', action: 'Monitor due calls in W0192; release generated PM03 order, issue kits, confirm hours.', tcodeOrStatus: 'W0192 / MIGO / IW41 -> CNF' },
      { actor: 'Controller', action: 'TECO, verify WBS settlement, KO88 settle & close; next IK11 reading triggers next cycle.', tcodeOrStatus: 'KO88 / IW32 -> CLSD' },
    ],
    controls: [
      'Package hierarchy prevents duplicate checklists: 2000 HR (D) automatically supersedes 250/500/1000 HR.',
      'W0192 Scheduling Overview gives planners a live queue of upcoming and due orders.',
      'IK11 measuring documents drive dynamic schedule dates from real site HMR.',
    ],
  },
  {
    part: 6,
    code: 'PM10 + QM',
    title: 'Calibration & Inspection (QM Lot)',
    trigger: 'Hour-based inspection strategy plan call falls due',
    roles: 'QM/PM Master Data · PM Planner · Quality Inspector · Controller',
    tcodes: ['QS31', 'QS21', 'QDV1', 'IA05', 'IP42', 'IP24', 'QA32', 'QE51N', 'QA11'],
    costSettlesTo: 'Project WBS Element',
    frequency: 'Every inspection call',
    exampleRef: 'Asset B-1-140 · Plan 4336 · Inspection Points 300 · Lot 140000000050',
    summary:
      'Integrates Plant Maintenance with Quality Management (QM): releasing a PM10 order automatically generates a QM inspection lot for OK / NOT-OK characteristic recording and Usage Decision.',
    steps: [
      { actor: 'QM Master Data', action: 'Define Inspection Method (QS31), Characteristics (OILLEVEL, IL, TL, BATTERY, VEHFLUID), Sampling (QDV1).', tcodeOrStatus: 'QS31 / QS21 / QDV1' },
      { actor: 'PM Planner', action: 'Set Task List header Inspection Points = 300, assign characteristics, schedule plan via IP42/IP10.', tcodeOrStatus: 'IA05 / IP42 / IP10' },
      { actor: 'PM Planner', action: 'Review IP24 overview and release PM10 order; SAP automatically generates QM inspection lot.', tcodeOrStatus: 'IW32 -> REL · ILAS' },
      { actor: 'Quality Engineer', action: 'Record OK / NOT-OK results per checkpoint and execute Usage Decision (Accepted / Rejected).', tcodeOrStatus: 'QA32 / QE51N / QA11' },
      { actor: 'Controller', action: 'If Accepted, complete notification & TECO, settle via KO88; if Rejected, trigger breakdown PM02.', tcodeOrStatus: 'IW32 / KO88 -> CLSD' },
    ],
    controls: [
      'Inspection Points = 300 on task list header is mandatory for automatic QM lot generation.',
      'Rejected Usage Decision flags calibration failure and routes directly to corrective PM02 repair.',
      'Usage decision edits post-approval are strictly audit-logged under QA12.',
    ],
  },
  {
    part: 7,
    code: 'PM07',
    title: 'Tyre & Battery Serialised Tracking',
    trigger: 'New, retreaded, or dismantled serialised tyre / battery movement',
    roles: 'Site P&M Engineer · Workshop / Stores · PM Controller',
    tcodes: ['IW31', 'IW32', 'IE4N', 'IE03', 'IW41', 'KO88'],
    costSettlesTo: 'Project WBS Element',
    frequency: 'Per fitment / removal',
    exampleRef: 'Superior Dumper D-9-999 · Serialised Tyre Equipment · Batch NEW',
    summary:
      'Treats every tyre and battery as a serialised sub-equipment inside the parent vehicle structure (IE03), combining MvT 261/262 goods movement and equipment hierarchy update in one IE4N transaction.',
    steps: [
      { actor: 'Site P&M Engineer', action: 'Create PM07 order on superior machine (PMActType INC), add serialised tyre/battery (Batch NEW).', tcodeOrStatus: 'IW31 -> CRTD' },
      { actor: 'Site P&M Engineer', action: 'Verify PM01 operation & 100% Project WBS settlement rule, then release order.', tcodeOrStatus: 'IW32 -> SETC · REL' },
      { actor: 'Workshop / Stores', action: 'Run IE4N Installation (GI 261, status ESTO -> EINS) or separate PM07 Removal (262, EINS -> ESTO).', tcodeOrStatus: 'IE4N -> GMPS · EINS' },
      { actor: 'Workshop', action: 'Confirm fitment labour hours and check IE03 structure hierarchy.', tcodeOrStatus: 'IW41 -> CNF' },
      { actor: 'PM Controller', action: 'Verify GMPS status, TECO, settle cost to WBS via KO88, and close.', tcodeOrStatus: 'IW32 / KO88 -> CLSD' },
    ],
    controls: [
      'Serialised tyres/batteries must always move via IE4N, never a standalone MIGO issue.',
      'IE4N updates vehicle equipment structure (IE03) automatically for exact km/hr tyre life tracking.',
      'Removal uses a dedicated PM07 order with IE4N Equipment Dismantling to stock (262) or scrap.',
    ],
  },
  {
    part: 8,
    code: 'PM98',
    title: 'Own Equipment Monthly Consumption',
    trigger: 'Start of each month for every active company-owned machine',
    roles: 'PM Supervisor · Store Keeper · PM / FICO Controller',
    tcodes: ['IW33', 'IW31', 'IW32', 'MIGO 261', 'IW41', 'KO88'],
    costSettlesTo: 'Project WBS Element (100% PER)',
    frequency: 'Monthly per asset',
    exampleRef: 'Asset B-2-036 · External Order B-2-0360926 (09/2026) · HSD 2101000000',
    summary:
      'Collects 100% of an owned asset’s monthly running cost—HSD diesel issues, lubricants, operator hours, and settled internal PM02 breakdowns—under a deterministic `<EquipmentID><MMYY>` external order.',
    steps: [
      { actor: 'PM Supervisor', action: 'Check IW33 if `<EquipmentID><MMYY>` exists; if not, create PM98 with external numbering.', tcodeOrStatus: 'IW33 / IW31 -> CRTD' },
      { actor: 'PM Supervisor', action: 'Plan HSD component, PM01 operator hours, and Project WBS rule (split % if transferred mid-month); release.', tcodeOrStatus: 'IW32 -> SETC · REL' },
      { actor: 'Store Keeper', action: 'Post every diesel filling against the PM98 order reservation throughout the month.', tcodeOrStatus: 'MIGO 261 -> GMPS' },
      { actor: 'PM Supervisor', action: 'Post partial operator confirmations mid-month and final confirmation + TECO at month-end.', tcodeOrStatus: 'IW41 / IW32 -> CNF · TECO' },
      { actor: 'PM / FICO Controller', action: 'Execute mass KO88 settlement variant to WBS until zero balance, then close.', tcodeOrStatus: 'KO88 / IW32 -> CLSD' },
    ],
    controls: [
      'External numbering `<EquipmentID><MMYY>` prevents duplicate monthly consumption orders.',
      'Internal breakdown orders (PM02) settle into PM98 (receiver ORD) for consolidated machine P&L.',
      'Mid-month inter-site transfers split settlement rules by percentage across project WBS elements.',
    ],
  },
  {
    part: 9,
    code: 'PM99',
    title: 'Hire Equipment Monthly Consumption',
    trigger: 'Start of each month for deployed vendor-hired (`L-` series) machinery',
    roles: 'Site P&M Engineer · Stores / Diesel Team · PM Planner · Controller',
    tcodes: ['IW31', 'IW32', 'MIGO 261', 'IW41', 'KO88'],
    costSettlesTo: 'Project WBS Element (100% PER)',
    frequency: 'Monthly until de-hire',
    exampleRef: 'Hired Asset L-1-013 · External Order L-1-0130926 · 1st–Last Day of Month',
    summary:
      'Tracks company-supplied HSD diesel and consumables issued to hired `L-` series fleet against the Project WBS each month until ERN Screen 7 de-hire deactivates the equipment.',
    steps: [
      { actor: 'Site P&M Engineer', action: 'Verify if monthly order exists; create PM99 with external `<L-ID><MMYY>` and month date range.', tcodeOrStatus: 'IW31 -> CRTD' },
      { actor: 'Site P&M Engineer', action: 'Attach HSD component, Operation 0010 (Hire Consumption), and Project WBS rule; release.', tcodeOrStatus: 'IW31 -> SETC · REL' },
      { actor: 'Stores / Diesel Team', action: 'Record each diesel top-up against the hired machine order.', tcodeOrStatus: 'MIGO 261 -> GMPS' },
      { actor: 'Site P&M Engineer', action: 'Post final confirmation at month-end and verify Costs tab diesel accumulation.', tcodeOrStatus: 'IW41 -> CNF' },
      { actor: 'Controller', action: 'Set TECO, run KO88 settlement to WBS, and CLSD; stop creating orders once ERN Screen 7 de-hires.', tcodeOrStatus: 'KO88 / IW32 -> CLSD' },
    ],
    controls: [
      'Completed monthly PM99 orders are never reused across periods—always open a fresh `<MMYY>` order.',
      'ERN Screen 7 de-hire sets the `L-` equipment inactive, blocking any post-demobilisation HSD issues.',
    ],
  },
  {
    part: 10,
    code: 'ERN App',
    title: 'Equipment Requisition Note (7 Screens)',
    trigger: 'Project site requires owned transfer, vendor hire, or Capex machinery',
    roles: 'Site Requisitioner · Project Manager · Budget Cell · HO P&M Cell · Procurement',
    tcodes: ['ERN Fiori App', 'CJ30–CJ33', 'ME41/ME47', 'ME51N', 'ME21N', 'PM05/PM99'],
    costSettlesTo: 'Hire PR/PO on Project WBS',
    frequency: 'Per site requirement',
    exampleRef: 'Site Plant 1138 · Excavator 20T · Hire PR -> PO -> Hired Asset L-1-013',
    summary:
      'Custom 7-screen SAP Fiori governance workflow enforcing PM technical sign-off, WBS budget availability check, and HO P&M Cell own-idle-first fleet allocation before any external vendor hire or Capex PO is raised.',
    steps: [
      { actor: 'Site Requisitioner', action: 'Screen 1: Raise ERN (equipment type, spec, qty, required dates, WBS) and release to PM.', tcodeOrStatus: 'ERN Screen 1 -> Released to PM' },
      { actor: 'Project Manager & Budget Cell', action: 'Screens 2–3: Validate technical site need and check WBS CapEx/hire budget (CJ30–CJ33).', tcodeOrStatus: 'ERN Screens 2–3 -> Budget Approved' },
      { actor: 'HO P&M Cell', action: 'Screen 4: Check cross-site idle own fleet -> Allocate Own, Purchase Capex, Hire, or Hold.', tcodeOrStatus: 'ERN Screen 4 -> HO Decision' },
      { actor: 'HO Cell & Procurement', action: 'Screens 5–6: Auto-create Hire PR (ME51N), run RFQ/PO (ME21N), assign rate & L- ID mobilisation.', tcodeOrStatus: 'ME51N / ME21N -> Hired - Deployed' },
      { actor: 'Site Requisitioner / HO Cell', action: 'Screen 7: Record De-hire billing cut-off date; deactivate L- ID or return own machine to pool.', tcodeOrStatus: 'ERN Screen 7 -> De-hired / Closed' },
    ],
    controls: [
      'Enforces "Own Idle Fleet First" across all active sites before approving third-party hire spend.',
      'De-hire date in Screen 7 acts as hard billing cut-off for vendor invoice verification.',
    ],
  },
];

export const ERN_SEVEN_SCREENS: ErnScreenStep[] = [
  {
    screen: 1,
    title: 'Site Demand Creation',
    actor: 'Site Requisitioner',
    statusAfter: 'Draft -> Released to PM',
    tcode: 'ERN Fiori Screen 1',
    description: 'Raise one ERN per equipment type with technical specification, quantity, required-from date, project WBS, and justification.',
  },
  {
    screen: 2,
    title: 'PM Technical Validation',
    actor: 'Project Manager',
    statusAfter: 'Approved / Returned / Rejected',
    tcode: 'ERN Fiori Screen 2',
    description: 'Project Manager validates genuine site workload before financial or HO processing. Returned ERNs go back to site for correction.',
  },
  {
    screen: 3,
    title: 'WBS Budget Control',
    actor: 'Budget Cell',
    statusAfter: 'Budget Approved / Cancelled',
    tcode: 'ERN Screen 3 · CJ30–CJ33',
    description: 'Verifies approved project WBS budget availability prior to fleet allocation or hire procurement.',
  },
  {
    screen: 4,
    title: 'HO P&M Fleet Allocation',
    actor: 'HO P&M Cell',
    statusAfter: 'Own / Buy / Hire / Hold',
    tcode: 'ERN Fiori Screen 4',
    description: 'Central P&M Cell checks live cross-site idle own-fleet availability before authorizing external rental or Capex purchase.',
    decisionPaths: [
      { label: 'Allocate Own', outcome: 'Inter-site plant transfer -> PM05 Arrival & Commissioning' },
      { label: 'Purchase (Capex)', outcome: 'Capex procurement -> New Asset Master -> PM05 Commissioning' },
      { label: 'Hire from Vendor', outcome: 'Proceeds to Screen 5 Hire PR creation (ME51N)' },
      { label: 'Hold', outcome: 'Paused with scheduled review date for re-evaluation' },
    ],
  },
  {
    screen: 5,
    title: 'Hire PR Generation',
    actor: 'HO P&M / Procurement',
    statusAfter: 'PR Created',
    tcode: 'ERN Screen 5 · ME51N',
    description: 'Generates Hire Purchase Requisition directly from ERN carrying WBS, site plant code, and hire period.',
  },
  {
    screen: 6,
    title: 'PO & L-Series Deployment',
    actor: 'Procurement & Site P&M',
    statusAfter: 'Hired – Deployed',
    tcode: 'ERN Screen 6 · ME41/ME47 · ME21N',
    description: 'Converts PR to supplier PO, links vendor hire rate, assigns L-series equipment ID, logs mobilisation date, and unlocks monthly PM99 HSD orders.',
  },
  {
    screen: 7,
    title: 'De-Hire & Billing Cut-Off',
    actor: 'Site & HO P&M Cell',
    statusAfter: 'De-hired · L- Inactive',
    tcode: 'ERN Fiori Screen 7',
    description: 'Locks vendor rental billing cut-off date, stops further PM99 fuel bookings, and returns own equipment to central pool.',
  },
];

export const NWAY_ERP_MODULES: NwayModuleSummary[] = [
  {
    chapter: 1,
    title: 'Equipment Master Creation',
    menuPath: 'Machinery & Vehicle -> Masters -> Equipment / Machine Master',
    purpose: 'Create one permanent unique equipment code (e.g., EXC-HO-001) across owned & hired assets with statutory expiry alerts.',
    keyControls: ['Duplicate serial/chassis/reg check', 'No transactions on unapproved codes', '30 / 15 / 7-day statutory alerts'],
  },
  {
    chapter: 2,
    title: 'Deployment & Inter-Site Transfer',
    menuPath: 'Machinery & Vehicle -> Deployment / Transfer',
    purpose: 'Track site custody, HMR/fuel at dispatch & receipt, accessories, and open job cards during handover.',
    keyControls: ['Stays "In Transit" until receiving site accepts', '4-side photo & meter verification', 'Open PM/job cards declared on handover'],
  },
  {
    chapter: 3,
    title: 'Daily Working Hours & HMR',
    menuPath: 'Machinery & Vehicle -> Daily Log Sheet',
    purpose: 'Capture true working, idle, breakdown, PM hours, and work quantity by 10:00 AM next day.',
    keyControls: ['Opening HMR must match previous Closing HMR', 'Blocks negative readings & >24h/day; flags >20h', 'Idle hours with engine on tracked separately'],
    formulaOrStatus: 'HMR Run Hours = Closing HMR − Opening HMR',
  },
  {
    chapter: 4,
    title: 'Preventive Maintenance (PM)',
    menuPath: 'Machinery & Vehicle -> Maintenance -> PM Schedule',
    purpose: 'Service assets on time by HMR or calendar (Daily, 250h, 500h, 1000h, 2000h OEM intervals).',
    keyControls: ['±25h compliance window on 250h service', 'Overdue PM requires written HO deferral approval', 'LOTO & old filter disposal verification'],
    formulaOrStatus: 'PM Compliance = (PM done in window ÷ PM due) × 100 (Target ≥ 95%)',
  },
  {
    chapter: 5,
    title: 'Breakdown Maintenance & Priority',
    menuPath: 'Machinery & Vehicle -> Maintenance -> Breakdown Entry',
    purpose: 'Log breakdowns within 30 minutes, classify P1/P2/P3 response SLAs, and run 5-Why RCA on repeat failures.',
    keyControls: ['P1 Critical: 1h response · P2 Reduced: 4h · P3 Minor: 3 days', 'Repeat failure within 30 days flagged automatically', 'Downtime includes spare waiting'],
  },
  {
    chapter: 6,
    title: 'Job Card Creation & Closure',
    menuPath: 'Machinery & Vehicle -> Maintenance -> Job Card',
    purpose: 'Consolidate complaint, cause, labour hours, MR/MIN spares, outside vendor bills, and test-run acceptance.',
    keyControls: ['Cannot close with pending MIN, return, or vendor bill', 'Weekly review of job cards open >7 days', 'Closed cards are audit-locked'],
    formulaOrStatus: 'Open -> Approved -> In Progress -> Waiting for Parts -> Completed -> Closed',
  },
  {
    chapter: 7,
    title: 'Material Requisition (MR) & Issue (MIN)',
    menuPath: 'Inventory / Purchase -> Material Requisition & Material Issue',
    purpose: 'Enforce 100% job-card traceability for every spare part leaving site stores via FIFO/FEFO picking.',
    keyControls: ['No repair MR without equipment & job card link', 'Issued qty cannot exceed approved MR balance', 'Old part return mandatory against new issue'],
  },
  {
    chapter: 8,
    title: 'ABC/VED Spares & Reorder Control',
    menuPath: 'Inventory -> Item Master / Stock Reports',
    purpose: 'Maintain critical spares uptime while eliminating dead stock (no-issue >180 days) through site redeployment.',
    keyControls: ['Weekly cycle count & yearly full audit', 'ABC (value) × VED (criticality) stocking', 'Bin card reconciliation with ERP stock'],
    formulaOrStatus: 'Reorder Level = (Avg Daily Use × Lead Time Days) + Safety Stock',
  },
  {
    chapter: 9,
    title: 'Fuel Receipt, Issue & Variance',
    menuPath: 'Inventory / Machinery -> Fuel Receipt and Issue',
    purpose: 'Account for every diesel litre from tanker dip/density verification to bowser flow-meter equipment issues.',
    keyControls: ['Alert when L/h exceeds norm by >10%', 'Alert when dip vs book stock variance >0.5%', 'No fuel issue without asset code & HMR'],
    formulaOrStatus: 'Stock Variance = Physical Stock − (Opening + Receipts − Issues)',
  },
  {
    chapter: 10,
    title: 'Machinery Monthly P&L & Costing',
    menuPath: 'Machinery -> Reports -> Equipment Cost / P&L',
    purpose: 'Calculate true monthly profitability per asset (Internal Hire Revenue vs Diesel, Lubes, Spares, Labour, Depreciation).',
    keyControls: ['Month freeze only after fuel, MIN, payroll & bills post', 'Repair-vs-Replace review on upward cost trend', 'All costs tagged to Equipment Code'],
    formulaOrStatus: 'Example: ₹3,96,000 Internal Hire − ₹3,78,840 Cost (₹2,105/h) = +₹17,160 Net',
  },
  {
    chapter: 11,
    title: 'MTBF, MTTR & KPI Governance',
    menuPath: 'Machinery -> Reports / KPI Dashboard',
    purpose: 'Standardize Availability ≥90%, Utilization ≥75%, Planned Work ≥70%, Repeat Failures ≤5%, and Fuel Variance ≤10%.',
    keyControls: ['Idle codes: No work front, No operator, Weather, Client hold', 'Daily 10:00 AM / Weekly Mon / Monthly 5th MIS cadence', '3-tier financial approval (<₹25k, ₹25k–₹2L, >₹2L)'],
    formulaOrStatus: 'Availability = (Sched − BD − PM) ÷ Sched · Utilization = Work ÷ Avail',
  },
];

export const ERP_FIELD_MAPPINGS: ErpFieldMapping[] = [
  {
    sourceField: 'Asset ID',
    sapObject: 'Equipment Master (EQUNR)',
    sapTcodeOrApi: 'IE01 / IE02 · API_EQUIPMENT',
    nwayErpModule: 'Machine Code (e.g., EXC-HO-001)',
    syncFrequency: 'Once + on change',
    notes: '1:1 dimensional key linking Daily_Log (tblLog) to Master_Fleet (tblFleet).',
  },
  {
    sourceField: 'Start / Close Meter (HMR / KM)',
    sapObject: 'Measuring Point & Measurement Doc',
    sapTcodeOrApi: 'IK11 / IK31 · API_MEASUREMENTDOCUMENT',
    nwayErpModule: 'Daily Log Sheet · Meter Reading',
    syncFrequency: 'Daily',
    notes: 'Drives automated PM03/PM10 hour-meter calls and true HMR run hours.',
  },
  {
    sourceField: 'BD Hrs, BD Type, Date',
    sapObject: 'Maintenance Notification (Breakdown M2)',
    sapTcodeOrApi: 'IW21 / IW22 · API_MAINTNOTIFICATION',
    nwayErpModule: 'Breakdown Register & Job Card',
    syncFrequency: 'Per event',
    notes: 'Mandatory Breakdown flag feeds Availability % and MTBF/MTTR calculations.',
  },
  {
    sourceField: 'Diesel (L)',
    sapObject: 'Goods Issue to Order / Cost Centre / WBS',
    sapTcodeOrApi: 'MIGO MvT 261 / 201 · API_MATERIAL_DOCUMENT',
    nwayErpModule: 'Stores Issue – Fuel & Bowser Log',
    syncFrequency: 'Daily',
    notes: 'Charged to monthly PM98 (own) or PM99 (hired) order; triggers >10% variance alert.',
  },
  {
    sourceField: 'Lube Cost & Spares Cost',
    sapObject: 'Goods Issue to Maintenance Order',
    sapTcodeOrApi: 'MIGO 261 against IW31 / IW32',
    nwayErpModule: 'Stores Issue – Spares (MR -> MIN)',
    syncFrequency: 'Per issue',
    notes: 'Item Category L reservations convert into order actuals upon store issue.',
  },
  {
    sourceField: 'Outside Repair Cost',
    sapObject: 'Purchase Order & Service Entry Sheet',
    sapTcodeOrApi: 'ME21N · ML81N (Control Key PM03)',
    nwayErpModule: 'External Work Order / Subcontractor PO',
    syncFrequency: 'Per bill',
    notes: 'ML81N acceptance posts specialist vendor repair cost directly onto PM02 order.',
  },
  {
    sourceField: 'Project / Cost Location',
    sapObject: 'WBS Element / Cost Centre',
    sapTcodeOrApi: 'CJ20N / KS01 · Project Systems',
    nwayErpModule: 'Project / Site Code',
    syncFrequency: 'Once',
    notes: 'Target cost receiver for KO88 period-end settlement across all PM orders.',
  },
  {
    sourceField: 'Prod Qty & Prod Unit',
    sapObject: 'Progress / Production Confirmation (PS)',
    sapTcodeOrApi: 'CN25 / Custom DPR Table',
    nwayErpModule: 'Progress / DPR Entry',
    syncFrequency: 'Daily',
    notes: 'Supports unit-cost benchmarks (DBM ₹/Ton, BC ₹/Ton, RMC ₹/Cum, Piling Rm/hr).',
  },
  {
    sourceField: 'Run Hrs & Utilization %',
    sapObject: 'Derived in Power BI Analytics Layer',
    sapTcodeOrApi: 'DAX Measure from IK11 Docs',
    nwayErpModule: 'MIS Utilization Report (Read-Only)',
    syncFrequency: 'Monthly',
    notes: 'Eliminates manual Excel formula drift; audited against 24h ceiling rules.',
  },
];

export const MULTI_PROJECT_BENCHMARKS: MultiProjectAutomationMetric[] = [
  {
    projectCode: 'NHAI-Road',
    sector: 'Expressway & Black-Top Corridor',
    equipmentLines: 8,
    fleetUnits: 22,
    runHours: 8286.4,
    bdHours: 123,
    availabilityPct: 99.1,
    utilizationPct: 58.7,
    dieselLitres: 461082,
    opCostInrLakhs: 432.3,
    productionSummary: '161,104 Ton HMA/WMM · 71,698 Cum Earthwork',
  },
  {
    projectCode: 'Metro-Viaduct',
    sector: 'Elevated Urban Transit & Piling',
    equipmentLines: 8,
    fleetUnits: 13,
    runHours: 4495.6,
    bdHours: 249,
    availabilityPct: 97.1,
    utilizationPct: 51.5,
    dieselLitres: 34446,
    opCostInrLakhs: 40.1,
    productionSummary: '15,652 Cum Structural RMC & Piling',
  },
  {
    projectCode: 'Bridge-Project',
    sector: 'Major River Crossing & Pier Works',
    equipmentLines: 8,
    fleetUnits: 11,
    runHours: 4084.9,
    bdHours: 290,
    availabilityPct: 96.1,
    utilizationPct: 55.3,
    dieselLitres: 36803,
    opCostInrLakhs: 44.1,
    productionSummary: '52,411 Cum Excavation & Foundation Works',
  },
];

export const AUTOMATION_ROLLOUT_STEPS = [
  {
    step: '01',
    title: 'Standardized Daily Log Capture',
    detail: 'Power Apps / ERP Daily_Log table enforces HMR continuity, idle reason codes, and breakdown categories.',
  },
  {
    step: '02',
    title: 'Zero-Drift Formula Layer',
    detail: 'Centralized Master_Fleet (82–90 groups, 120 catalog entries) drives normalized norms across ₹140.71 Cr fleet scope.',
  },
  {
    step: '03',
    title: 'Power BI Star Schema Sync',
    detail: 'Daily_Log fact connects to Master_Fleet, Project, and Calendar dimensions via SharePoint / OData refresh.',
  },
  {
    step: '04',
    title: 'SAP S/4HANA RISE & Nway Sync',
    detail: 'Bi-directional master, MIGO 261 fuel/spares, IK11 meter docs, IW21 notifications, and KO88 WBS settlement.',
  },
  {
    step: '05',
    title: 'Power Automate Exception Alerts',
    detail: 'Automated triggers when BD Hrs > 8h or Diesel burn variance > 10% route directly to WhatsApp & Email.',
  },
];

export const CORE_DAX_MEASURES = [
  { name: 'Fleet Utilization %', formula: 'DIVIDE([Run Hrs], [Available Hrs])', snapshot: '55.8% (Owned) · 71.2% (Hired)' },
  { name: 'Fleet Availability %', formula: 'DIVIDE([Available Hrs] - [BD Hrs], [Available Hrs])', snapshot: '97.8% across 30,240 Avail Hrs' },
  { name: 'Blended Cost / Run Hr', formula: 'DIVIDE([Total Op Cost], [Run Hrs])', snapshot: '₹3,063/hr (Owned) · ₹1,733/hr (Hired)' },
  { name: 'DBM Unit Production Cost', formula: 'DIVIDE([Plant + DG + Diesel Cost], [DBM Ton])', snapshot: '₹552.23/Ton @ 5.98 L/Ton' },
];

export const NWAY_APPROVAL_MATRIX = [
  { transaction: 'Equipment Master Activation', initiator: 'P&M Executive', approver: 'AGM P&M' },
  { transaction: 'Inter-Site Machine Transfer', initiator: 'Site / HO P&M', approver: 'AGM P&M + Receiving PM' },
  { transaction: 'MR / Job Card (≤ ₹25,000)', initiator: 'Site Engineer', approver: 'Project Manager' },
  { transaction: 'MR / Job Card (₹25,001 – ₹2,00,000)', initiator: 'Site Engineer', approver: 'PM + HO P&M Manager' },
  { transaction: 'MR / Job Card (> ₹2,00,000)', initiator: 'Site Engineer', approver: 'PM + AGM P&M + Director' },
  { transaction: 'PM Deferral / Meter Change / Scrap', initiator: 'Site / HO P&M', approver: 'HO P&M / AGM + Accounts / Mgmt' },
];
