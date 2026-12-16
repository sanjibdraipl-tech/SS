import { ArrowRight, MessageCircle, ShieldCheck } from 'lucide-react';
import { CONTACT_INFO } from '../data/portfolioData';

export default function FinalCTA() {
  return (
    <section className="py-6 md:py-8 bg-gradient-to-br from-slate-900 via-slate-900 to-[#0B132B] text-white relative overflow-hidden border-b border-slate-800">
      
      {/* Decorative Blur Circles */}
      <div className="absolute top-0 left-1/4 w-72 h-72 bg-blue-500/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-72 h-72 bg-amber-400/15 rounded-full blur-3xl pointer-events-none" />

      <div className="relative max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
        
        {/* Eyebrow */}
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md text-amber-300 text-xs font-bold uppercase tracking-wider mb-3 border border-white/15">
          <ShieldCheck className="w-4 h-4" />
          <span>Strategic P&amp;M Leadership</span>
        </div>

        {/* H2 Title */}
        <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-white tracking-tight leading-tight mb-3 font-english">
          Need Higher Machinery Uptime <br className="hidden sm:inline" />
          and Smarter Digital P&amp;M Operations?
        </h2>

        {/* Supporting Copy */}
        <p className="text-sm sm:text-base text-slate-300 max-w-3xl mx-auto leading-relaxed mb-5">
          Combine proven heavy-fleet execution with SAP S/4HANA (RISE), Nway ERP, Power BI dashboards, and AI diagnostics for higher availability and lower operating cost per hour.
        </p>

        {/* CTA Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <a
            href="#contact"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm sm:text-base font-bold text-slate-950 bg-[#E8B735] hover:bg-amber-400 active:scale-95 shadow-xl shadow-amber-500/20 hover:shadow-2xl transition-all"
          >
            <span>Discuss Your Requirement</span>
            <ArrowRight className="w-5 h-5" />
          </a>

          <a
            href={CONTACT_INFO.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm sm:text-base font-semibold text-white bg-white/10 hover:bg-white/20 border border-white/20 transition-all"
          >
            <MessageCircle className="w-5 h-5 text-emerald-400" />
            <span>Instant WhatsApp Chat</span>
          </a>
        </div>

        {/* Direct Contact info */}
        <div className="mt-5 pt-4 border-t border-white/15 flex flex-wrap items-center justify-center gap-5 text-xs text-slate-300">
          <span>Kolkata, West Bengal - 700102</span>
          <span>Phone: {CONTACT_INFO.phone}</span>
          <span>Email: {CONTACT_INFO.primaryEmail}</span>
        </div>

      </div>
    </section>
  );
}
