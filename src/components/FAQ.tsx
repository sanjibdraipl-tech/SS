import { useState } from 'react';
import { FAQS_DATA } from '../data/portfolioData';
import { ChevronDown, HelpCircle, Search } from 'lucide-react';

export default function FAQ() {
  const [openId, setOpenId] = useState<string | null>('faq-1');
  const [searchTerm, setSearchTerm] = useState('');

  const filteredFaqs = FAQS_DATA.filter(
    (faq) =>
      faq.question.toLowerCase().includes(searchTerm.toLowerCase()) ||
      faq.answer.toLowerCase().includes(searchTerm.toLowerCase()) ||
      faq.category.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const toggleAccordion = (id: string) => {
    setOpenId(openId === id ? null : id);
  };

  return (
    <section id="faq" className="py-5 md:py-7 bg-slate-50 relative border-b border-slate-200">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header (Selected h2 preserved at section#faq > div > div > h2) */}
        <div className="text-center mb-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 text-[#1267D3] text-xs font-bold uppercase tracking-wider mb-1.5">
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Quick Answers</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mb-1.5 font-english">
            Frequently Asked Questions
          </h2>
          <p className="text-xs sm:text-sm text-slate-600">
            Key answers on fleet reliability, SAP S/4HANA RISE, Nway ERP, Power BI &amp; P&amp;M advisory.
          </p>
        </div>

        {/* Compact Filter + Unified Single-Card Accordion Box */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
          {/* Compact Search Header */}
          <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-200/80 flex items-center gap-2">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              placeholder="Filter questions (e.g. MTBF, SAP RISE, Nway, Power BI)..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              aria-label="Filter frequently asked questions"
              className="w-full bg-transparent text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 shrink-0 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {/* Unified Compact List */}
          <div className="divide-y divide-slate-100">
            {filteredFaqs.length > 0 ? (
              filteredFaqs.map((faq, idx) => {
                const isOpen = openId === faq.id;
                return (
                  <div key={faq.id}>
                    <button
                      type="button"
                      onClick={() => toggleAccordion(faq.id)}
                      className="w-full px-4 py-3 text-left flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50/80 focus:outline-none focus:bg-slate-50 transition-colors"
                      aria-expanded={isOpen}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-6 h-6 rounded-md bg-blue-50 text-[#1267D3] font-bold text-[11px] flex items-center justify-center shrink-0 tabular-nums">
                          0{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-xs sm:text-sm font-bold text-slate-900 leading-snug">
                            {faq.question}
                          </h3>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="hidden sm:inline-block text-[10px] font-semibold text-slate-400 uppercase tracking-wide">
                          {faq.category}
                        </span>
                        <div
                          className={`w-6 h-6 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 transition-transform duration-200 ${
                            isOpen ? 'rotate-180 bg-blue-50 text-[#1267D3]' : ''
                          }`}
                        >
                          <ChevronDown className="w-3.5 h-3.5" />
                        </div>
                      </div>
                    </button>

                    {isOpen && (
                      <div className="px-4 pb-3.5 pl-13 text-xs sm:text-sm text-slate-600 leading-relaxed bg-slate-50/40">
                        <p>{faq.answer}</p>
                      </div>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="p-5 text-center">
                <p className="text-xs sm:text-sm text-slate-500">No FAQs found matching "{searchTerm}".</p>
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="mt-1.5 text-xs font-bold text-[#1267D3] hover:underline cursor-pointer"
                >
                  Reset Search
                </button>
              </div>
            )}
          </div>
        </div>

      </div>
    </section>
  );
}
