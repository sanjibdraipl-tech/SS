import { useState, useMemo } from 'react';
import {
  Search,
  CheckCircle2,
  ArrowRight,
  Database,
  Layers,
  ShieldCheck,
  Workflow,
  FileSpreadsheet,
  SlidersHorizontal,
} from 'lucide-react';
import {
  SAP_ORDER_STATUS_PATH,
  SAP_PM_PROCESSES,
  ERN_SEVEN_SCREENS,
  NWAY_ERP_MODULES,
  ERP_FIELD_MAPPINGS,
  AUTOMATION_ROLLOUT_STEPS,
  CORE_DAX_MEASURES,
  NWAY_APPROVAL_MATRIX,
  MULTI_PROJECT_BENCHMARKS,
} from '../data/erpPmData';

type HubTab = 'sap_pm' | 'nway_erp' | 'field_map' | 'ern_flow';

export default function ErpIntegrationHub() {
  const [activeTab, setActiveTab] = useState<HubTab>('sap_pm');
  const [selectedProcessPart, setSelectedProcessPart] = useState<number>(1);
  const [selectedStatusCode, setSelectedStatusCode] = useState<string>('REL');
  const [selectedNwayChapter, setSelectedNwayChapter] = useState<number>(1);
  const [selectedErnScreen, setSelectedErnScreen] = useState<number>(4);
  const [selectedHoDecision, setSelectedHoDecision] = useState<number>(0);
  const [mapQuery, setMapQuery] = useState<string>('');
  const [freqFilter, setFreqFilter] = useState<string>('All');

  const activeProcess = useMemo(
    () => SAP_PM_PROCESSES.find((p) => p.part === selectedProcessPart) || SAP_PM_PROCESSES[0],
    [selectedProcessPart]
  );

  const activeStatus = useMemo(
    () => SAP_ORDER_STATUS_PATH.find((s) => s.code === selectedStatusCode) || SAP_ORDER_STATUS_PATH[0],
    [selectedStatusCode]
  );

  const activeNway = useMemo(
    () => NWAY_ERP_MODULES.find((m) => m.chapter === selectedNwayChapter) || NWAY_ERP_MODULES[0],
    [selectedNwayChapter]
  );

  const activeErn = useMemo(
    () => ERN_SEVEN_SCREENS.find((e) => e.screen === selectedErnScreen) || ERN_SEVEN_SCREENS[0],
    [selectedErnScreen]
  );

  const filteredMappings = useMemo(() => {
    const q = mapQuery.trim().toLowerCase();
    return ERP_FIELD_MAPPINGS.filter((row) => {
      const matchesFreq = freqFilter === 'All' || row.syncFrequency === freqFilter;
      const matchesQuery =
        !q ||
        row.sourceField.toLowerCase().includes(q) ||
        row.sapObject.toLowerCase().includes(q) ||
        row.sapTcodeOrApi.toLowerCase().includes(q) ||
        row.nwayErpModule.toLowerCase().includes(q);
      return matchesFreq && matchesQuery;
    });
  }, [mapQuery, freqFilter]);

  const hubTabs: { id: HubTab; label: string; icon: typeof Database }[] = [
    { id: 'sap_pm', label: 'SAP S/4HANA & RISE (10 PM)', icon: Database },
    { id: 'nway_erp', label: 'Nway ERP (P&M SOP)', icon: Layers },
    { id: 'field_map', label: 'SAP RISE & Nway Field Map', icon: Workflow },
    { id: 'ern_flow', label: 'ERN 7-Stage Governance', icon: ShieldCheck },
  ];

  const frequencyOptions = ['All', 'Daily', 'Per event', 'Per issue', 'Per bill', 'Monthly', 'Once + on change', 'Once'];

  return (
    <div id="erp-architecture" className="mt-6 pt-5 border-t border-slate-800">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-4">
        <div>
          <p className="text-xs font-semibold text-amber-300 tracking-wide mb-1">
            Enterprise Asset Management &middot; SAP S/4HANA RISE &middot; Nway ERP
          </p>
          <h3 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight font-english text-balance">
            SAP S/4HANA (RISE) &amp; Nway ERP P&amp;M Process Architecture
          </h3>
          <p className="text-xs sm:text-sm text-slate-300 mt-1.5 max-w-3xl leading-relaxed">
            End-to-end Plant Maintenance workflows spanning 10 SAP S/4HANA order types (PM02–PM99), 7-screen Equipment Requisition governance, Nway ERP job-card and fuel controls, and bi-directional Power BI telemetry across NHAI Road, Metro Viaduct, and Major Bridge fleets.
          </p>
        </div>

        <div className="flex items-center gap-5 text-xs text-slate-300 shrink-0 tabular-nums font-mono">
          <div>
            <span className="text-slate-400 block">Fleet Catalog Scope</span>
            <span className="text-base font-bold text-white">₹140.71 Cr · 90 Groups</span>
          </div>
          <div className="h-8 w-px bg-slate-700" aria-hidden="true" />
          <div>
            <span className="text-slate-400 block">28-Day Benchmark</span>
            <span className="text-base font-bold text-emerald-400">97.8% Avail · 16,867 Hrs</span>
          </div>
        </div>
      </div>

      {/* Primary Segmented Control Tabs */}
      <div
        role="tablist"
        aria-label="ERP Architecture Modules"
        className="flex items-center gap-1.5 p-1 bg-slate-950/80 border border-slate-800 rounded-xl overflow-x-auto mb-4"
      >
        {hubTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#1267D3] text-white'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ================================================================= */}
      {/* TAB 1: SAP S/4HANA & RISE (10 PM PROCESSES + ORDER STATUS PATH)    */}
      {/* ================================================================= */}
      {activeTab === 'sap_pm' && (
        <div className="space-y-4">
          {/* Order Status Path Bar */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <div>
                <h4 className="text-base font-bold text-white">SAP PM Order System Status Lifecycle</h4>
                <p className="text-xs text-slate-400">
                  Select any status stage to inspect trigger transactions, side statuses, and settlement controls.
                </p>
              </div>
              <span className="text-xs font-mono text-amber-300 tabular-nums">
                CRTD &rarr; REL &rarr; GMPS &rarr; CNF &rarr; TECO &rarr; CLSD
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 mb-3">
              {SAP_ORDER_STATUS_PATH.map((st) => {
                const selected = st.code === selectedStatusCode;
                return (
                  <button
                    key={st.code}
                    type="button"
                    onClick={() => setSelectedStatusCode(st.code)}
                    className={`text-left p-2.5 rounded-xl border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#1267D3]/20 border-[#1267D3] text-white'
                        : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono font-bold text-sm text-amber-300">{st.code}</span>
                      <span className="text-[11px] text-slate-400 truncate">{st.label}</span>
                    </div>
                    <span className="text-[11px] text-slate-400 block mt-0.5 truncate">{st.triggerStep}</span>
                  </button>
                );
              })}
            </div>

            <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
              <div className="space-y-1">
                <p className="text-white font-semibold">
                  {activeStatus.code} ({activeStatus.label}) &middot; {activeStatus.triggerStep}
                </p>
                <p className="text-slate-300 leading-relaxed">{activeStatus.rule}</p>
              </div>
              <div className="text-slate-400 shrink-0">
                <span className="block text-[11px] text-slate-500">Observed Side Statuses</span>
                <span className="font-mono text-slate-200">{activeStatus.sideStatuses.join(' · ')}</span>
              </div>
            </div>
          </div>

          {/* 10 Processes Selector + Detailed Swimlane Inspector */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left Process List */}
            <div className="lg:col-span-5 bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-1.5">
              <div className="px-2 pb-2 mb-2 border-b border-slate-800 flex items-center justify-between">
                <h4 className="text-sm font-bold text-white">10 End-to-End SAP PM Workflows</h4>
                <span className="text-xs font-mono text-slate-400 tabular-nums">PM02–PM99 + ERN</span>
              </div>
              {SAP_PM_PROCESSES.map((proc) => {
                const isSelected = proc.part === activeProcess.part;
                return (
                  <button
                    key={proc.part}
                    type="button"
                    onClick={() => setSelectedProcessPart(proc.part)}
                    className={`w-full text-left px-3.5 py-3 rounded-xl border transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                      isSelected
                        ? 'bg-[#1267D3] border-[#1267D3] text-white'
                        : 'bg-slate-950/40 border-slate-800/80 text-slate-300 hover:bg-slate-800/70 hover:text-white'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <span className={`font-mono font-bold tabular-nums ${isSelected ? 'text-amber-300' : 'text-blue-300'}`}>
                          {String(proc.part).padStart(2, '0')}. {proc.code}
                        </span>
                        <span aria-hidden="true">&middot;</span>
                        <span className={isSelected ? 'text-blue-100' : 'text-slate-400'}>{proc.frequency}</span>
                      </div>
                      <p className="text-sm font-semibold truncate mt-0.5">{proc.title}</p>
                    </div>
                    <ArrowRight className={`w-4 h-4 shrink-0 ${isSelected ? 'text-white' : 'text-slate-500'}`} />
                  </button>
                );
              })}
            </div>

            {/* Right Process Swimlane Detail */}
            <div className="lg:col-span-7 bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="pb-3 border-b border-slate-800">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mb-1.5">
                  <span className="font-mono font-bold text-amber-300">Process {activeProcess.part}</span>
                  <span aria-hidden="true">&middot;</span>
                  <span className="font-mono text-blue-300">{activeProcess.code}</span>
                  <span aria-hidden="true">&middot;</span>
                  <span>{activeProcess.frequency}</span>
                </div>
                <h4 className="text-xl font-bold text-white">{activeProcess.title}</h4>
                <p className="text-sm text-slate-300 mt-2 leading-relaxed">{activeProcess.summary}</p>
              </div>

              {/* Metadata Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3.5">
                  <span className="text-slate-400 block mb-1">Trigger Event</span>
                  <span className="text-slate-100 font-medium">{activeProcess.trigger}</span>
                </div>
                <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3.5">
                  <span className="text-slate-400 block mb-1">Cost Settlement Target</span>
                  <span className="text-emerald-300 font-medium">{activeProcess.costSettlesTo}</span>
                </div>
                <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3.5">
                  <span className="text-slate-400 block mb-1">Participating Roles</span>
                  <span className="text-slate-200">{activeProcess.roles}</span>
                </div>
                <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3.5">
                  <span className="text-slate-400 block mb-1">Key SAP T-Codes / Fiori</span>
                  <span className="font-mono text-amber-300">{activeProcess.tcodes.join(' · ')}</span>
                </div>
              </div>

              {/* Swimlane Steps */}
              <div>
                <h5 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-3">
                  Execution Flow &amp; Status Transitions
                </h5>
                <div className="space-y-2.5">
                  {activeProcess.steps.map((s, idx) => (
                    <div
                      key={idx}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 rounded-xl bg-slate-950/60 border border-slate-800"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-blue-300 mb-0.5">
                          Step {idx + 1} &middot; {s.actor}
                        </div>
                        <p className="text-xs sm:text-sm text-slate-200">{s.action}</p>
                      </div>
                      <span className="font-mono text-xs font-semibold text-amber-300 whitespace-nowrap shrink-0">
                        {s.tcodeOrStatus}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Audit Controls & Reference */}
              <div className="pt-4 border-t border-slate-800 space-y-2">
                <div className="text-xs text-slate-400 font-mono">
                  Reference Scenario: <span className="text-slate-200">{activeProcess.exampleRef}</span>
                </div>
                <div className="space-y-1.5 pt-1">
                  {activeProcess.controls.map((ctrl, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs text-slate-300">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <span>{ctrl}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: NWAY ERP (CONSTRUCTION P&M SOP MANUAL)                     */}
      {/* ================================================================= */}
      {activeTab === 'nway_erp' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Module Selector */}
            <div className="lg:col-span-5 bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 space-y-1">
              <div className="px-2 pb-2 mb-1.5 border-b border-slate-800 flex items-center justify-between">
                <h4 className="text-sm font-bold text-white">Nway ERP P&amp;M Process Modules</h4>
                <span className="text-xs font-mono text-slate-400 tabular-nums">PM-SOP-001</span>
              </div>
              {NWAY_ERP_MODULES.map((mod) => {
                const isSelected = mod.chapter === activeNway.chapter;
                return (
                  <button
                    key={mod.chapter}
                    type="button"
                    onClick={() => setSelectedNwayChapter(mod.chapter)}
                    className={`w-full text-left px-3 py-2 rounded-xl border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'bg-[#1267D3] border-[#1267D3] text-white'
                        : 'bg-slate-950/40 border-slate-800/80 text-slate-300 hover:bg-slate-800/70 hover:text-white'
                    }`}
                  >
                    <span className="text-xs sm:text-sm font-semibold truncate">
                      <span className={`font-mono mr-2 tabular-nums ${isSelected ? 'text-amber-300' : 'text-blue-300'}`}>
                        {String(mod.chapter).padStart(2, '0')}.
                      </span>
                      {mod.title}
                    </span>
                    <ArrowRight className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-white' : 'text-slate-500'}`} />
                  </button>
                );
              })}
            </div>

            {/* Active Module Detail + Approval Matrix */}
            <div className="lg:col-span-7 space-y-4">
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3.5">
                <div className="pb-3 border-b border-slate-800">
                  <div className="text-xs font-mono text-amber-300 mb-1">
                    Chapter {String(activeNway.chapter).padStart(2, '0')} &middot; {activeNway.menuPath}
                  </div>
                  <h4 className="text-xl font-bold text-white">{activeNway.title}</h4>
                  <p className="text-sm text-slate-300 mt-2 leading-relaxed">{activeNway.purpose}</p>
                </div>

                {activeNway.formulaOrStatus && (
                  <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 text-xs font-mono text-blue-300">
                    {activeNway.formulaOrStatus}
                  </div>
                )}

                <div className="space-y-2">
                  <h5 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                    Mandatory ERP Controls &amp; Validations
                  </h5>
                  {activeNway.keyControls.map((ctrl, idx) => (
                    <div key={idx} className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-200">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span>{ctrl}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Financial & Operational Approval Matrix */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5">
                <h4 className="text-base font-bold text-white mb-1">
                  Nway ERP P&amp;M Approval Authority Matrix
                </h4>
                <p className="text-xs text-slate-400 mb-3">
                  Segregation of duties: initiator cannot self-approve; pending entries &gt;24h auto-escalate.
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-950 text-slate-300 border-b border-slate-800">
                      <tr>
                        <th className="py-2.5 px-3 font-semibold">Transaction</th>
                        <th className="py-2.5 px-3 font-semibold">Initiator</th>
                        <th className="py-2.5 px-3 font-semibold">Approval Authority</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800 text-slate-300 tabular-nums">
                      {NWAY_APPROVAL_MATRIX.map((row, idx) => (
                        <tr key={idx} className="hover:bg-slate-800/40">
                          <td className="py-2.5 px-3 font-medium text-white">{row.transaction}</td>
                          <td className="py-2.5 px-3">{row.initiator}</td>
                          <td className="py-2.5 px-3 text-amber-300 font-medium">{row.approver}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: SAP S/4HANA RISE <-> NWAY ERP <-> POWER BI FIELD MAPPING   */}
      {/* ================================================================= */}
      {activeTab === 'field_map' && (
        <div className="space-y-4">
          {/* Search & Frequency Filter Bar */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h4 className="text-lg font-bold text-white">
                  Cross-System Field Mapping: Daily_Log &harr; SAP S/4HANA (RISE) &harr; Nway ERP
                </h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  Star schema ETL architecture connecting site logbooks to SAP T-codes, OData APIs, Nway modules, and Power BI DAX measures.
                </p>
              </div>

              <div className="relative w-full lg:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={mapQuery}
                  onChange={(e) => setMapQuery(e.target.value)}
                  placeholder="Filter by field, T-code, or Nway..."
                  aria-label="Filter ERP field mapping"
                  className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:outline-hidden focus:border-[#1267D3]"
                />
              </div>
            </div>

            {/* Frequency Filter Buttons */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400 mr-1 shrink-0" />
              {frequencyOptions.map((freq) => (
                <button
                  key={freq}
                  type="button"
                  onClick={() => setFreqFilter(freq)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    freqFilter === freq
                      ? 'bg-[#1267D3] text-white'
                      : 'bg-slate-950 text-slate-300 border border-slate-800 hover:text-white'
                  }`}
                >
                  {freq}
                </button>
              ))}
            </div>

            {/* Mapping Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-950 text-slate-300 border-b border-slate-800">
                  <tr>
                    <th className="py-3 px-3 font-semibold">Automation Field</th>
                    <th className="py-3 px-3 font-semibold">SAP S/4HANA (RISE) Object</th>
                    <th className="py-3 px-3 font-semibold">T-Code / OData API</th>
                    <th className="py-3 px-3 font-semibold">Nway ERP Module</th>
                    <th className="py-3 px-3 font-semibold">Sync</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 text-slate-300">
                  {filteredMappings.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        No fields match your filter.{' '}
                        <button
                          type="button"
                          onClick={() => {
                            setMapQuery('');
                            setFreqFilter('All');
                          }}
                          className="text-blue-400 underline ml-1 cursor-pointer"
                        >
                          Reset filters
                        </button>
                      </td>
                    </tr>
                  ) : (
                    filteredMappings.map((row) => (
                      <tr key={row.sourceField} className="hover:bg-slate-800/40">
                        <td className="py-3 px-3">
                          <span className="font-semibold text-white block">{row.sourceField}</span>
                          <span className="text-[11px] text-slate-400">{row.notes}</span>
                        </td>
                        <td className="py-3 px-3 text-slate-200">{row.sapObject}</td>
                        <td className="py-3 px-3 font-mono text-amber-300">{row.sapTcodeOrApi}</td>
                        <td className="py-3 px-3 text-blue-300">{row.nwayErpModule}</td>
                        <td className="py-3 px-3 font-mono whitespace-nowrap text-emerald-300">{row.syncFrequency}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Core DAX Measures + Multi-Site Automation Benchmark */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-amber-300" />
                <h4 className="text-base font-bold text-white">Power BI Star Schema &amp; DAX Measures</h4>
              </div>
              <div className="space-y-2.5">
                {CORE_DAX_MEASURES.map((dax) => (
                  <div key={dax.name} className="bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                    <div className="flex items-center justify-between gap-2 text-xs mb-1">
                      <span className="font-bold text-white">{dax.name}</span>
                      <span className="font-mono text-emerald-400 tabular-nums">{dax.snapshot}</span>
                    </div>
                    <code className="text-[11px] font-mono text-blue-300 block">{dax.formula}</code>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7 bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
              <div>
                <h4 className="text-base font-bold text-white">Multi-Project 28-Day Fleet Automation Snapshot</h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  Consolidated 46 active machines (16,866.9 Run Hrs &middot; 97.8% Avail &middot; 55.8% Util &middot; ₹5.17 Cr OpEx).
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-950 text-slate-300 border-b border-slate-800">
                    <tr>
                      <th className="py-2.5 px-3 font-semibold">Project Package</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Units</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Run Hrs</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Avail %</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Util %</th>
                      <th className="py-2.5 px-3 font-semibold text-right">OpEx (₹ L)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-slate-200 tabular-nums font-mono">
                    {MULTI_PROJECT_BENCHMARKS.map((proj) => (
                      <tr key={proj.projectCode} className="hover:bg-slate-800/40">
                        <td className="py-2.5 px-3 font-sans">
                          <span className="font-semibold text-white block">{proj.projectCode}</span>
                          <span className="text-[11px] text-slate-400">{proj.productionSummary}</span>
                        </td>
                        <td className="py-2.5 px-3 text-right">{proj.fleetUnits}</td>
                        <td className="py-2.5 px-3 text-right">{proj.runHours.toLocaleString('en-IN')}</td>
                        <td className="py-2.5 px-3 text-right text-emerald-400">{proj.availabilityPct}%</td>
                        <td className="py-2.5 px-3 text-right text-blue-300">{proj.utilizationPct}%</td>
                        <td className="py-2.5 px-3 text-right text-amber-300">₹{proj.opCostInrLakhs}L</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* 5-Step Automation Rollout */}
              <div className="pt-3 border-t border-slate-800">
                <h5 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-3">
                  5-Step P&amp;M Automation Rollout Architecture
                </h5>
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                  {AUTOMATION_ROLLOUT_STEPS.map((st) => (
                    <div key={st.step} className="bg-slate-950/60 border border-slate-800 rounded-xl p-3">
                      <span className="font-mono text-xs font-bold text-amber-300">{st.step}.</span>
                      <p className="text-xs font-semibold text-white mt-0.5 leading-snug">{st.title}</p>
                      <p className="text-[11px] text-slate-400 mt-1 leading-snug">{st.detail}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: ERN 7-STAGE GOVERNANCE WORKFLOW                            */}
      {/* ================================================================= */}
      {activeTab === 'ern_flow' && (
        <div className="space-y-4">
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5">
            <div className="mb-3.5">
              <h4 className="text-lg font-bold text-white">
                Equipment Requisition Note (ERN) &mdash; 7-Screen SAP Fiori Governance
              </h4>
              <p className="text-xs text-slate-400 mt-1">
                Every site demand passes through PM validation, WBS budget check (CJ30–CJ33), and HO P&amp;M idle-fleet verification before external hire or Capex purchase.
              </p>
            </div>

            {/* 7-Screen Stepper Buttons */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 mb-4">
              {ERN_SEVEN_SCREENS.map((scr) => {
                const isSelected = scr.screen === activeErn.screen;
                return (
                  <button
                    key={scr.screen}
                    type="button"
                    onClick={() => setSelectedErnScreen(scr.screen)}
                    className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#1267D3] border-[#1267D3] text-white'
                        : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <span className={`font-mono text-xs font-bold block ${isSelected ? 'text-amber-300' : 'text-blue-300'}`}>
                      Screen {scr.screen}
                    </span>
                    <span className="text-xs font-semibold block mt-0.5 leading-tight">{scr.title}</span>
                  </button>
                );
              })}
            </div>

            {/* Selected Screen Detail Card */}
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
                <div>
                  <span className="text-xs font-mono text-amber-300">
                    Screen {activeErn.screen} &middot; {activeErn.actor} &middot; {activeErn.tcode}
                  </span>
                  <h5 className="text-lg font-bold text-white mt-0.5">{activeErn.title}</h5>
                </div>
                <span className="font-mono text-xs font-semibold text-emerald-400">
                  Status: {activeErn.statusAfter}
                </span>
              </div>

              <p className="text-sm text-slate-300 leading-relaxed">{activeErn.description}</p>

              {/* Interactive 4-Way Decision Matrix on Screen 4 */}
              {activeErn.decisionPaths && (
                <div className="pt-2 space-y-3">
                  <p className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                    HO P&amp;M Cell 4-Way Allocation Decision (Click to Inspect Downstream Path)
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {activeErn.decisionPaths.map((dp, idx) => (
                      <button
                        key={dp.label}
                        type="button"
                        onClick={() => setSelectedHoDecision(idx)}
                        className={`px-3 py-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer text-left ${
                          selectedHoDecision === idx
                            ? 'bg-amber-400 text-slate-950 border-amber-300'
                            : 'bg-slate-900 text-slate-200 border-slate-700 hover:border-slate-500'
                        }`}
                      >
                        {dp.label}
                      </button>
                    ))}
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-200">
                    <span className="font-bold text-amber-300">
                      {activeErn.decisionPaths[selectedHoDecision]?.label}:{' '}
                    </span>
                    {activeErn.decisionPaths[selectedHoDecision]?.outcome}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
