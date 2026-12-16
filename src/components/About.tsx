import { useRef, ChangeEvent } from 'react';
import { Check, ArrowRight, Award, ShieldCheck, Briefcase, Camera } from 'lucide-react';
import { CONTACT_INFO } from '../data/portfolioData';
import EngineeringLogo from './EngineeringLogo';

const SANJIB_PORTRAIT_DEFAULT = '/assets/aistudio/Sanjib_Sarkar_ba7512e2.png';

interface AboutProps {
  onOpenCvModal?: () => void;
  userPhoto?: string;
  onPhotoUpload?: (newPhotoUrl: string) => void;
}

export default function About({ onOpenCvModal, userPhoto, onPhotoUpload }: AboutProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const currentPhoto = userPhoto || SANJIB_PORTRAIT_DEFAULT;

  const handleImageChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result && onPhotoUpload) {
          onPhotoUpload(event.target.result as string);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <section id="about" className="py-6 md:py-8 bg-slate-50 relative border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header Tag */}
        <div className="flex flex-col items-start mb-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-blue-50 text-[#1267D3] text-xs font-bold uppercase tracking-wider mb-1.5 border border-blue-100">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Executive Profile &amp; Background</span>
          </div>
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight font-english">
            About Me — <span className="text-[#1267D3]">Senior Construction Plant &amp; Machinery Professional</span>
          </h2>
        </div>

        <div className="relative bg-gradient-to-br from-slate-900 via-slate-800 to-[#1267D3] rounded-3xl p-5 sm:p-6 lg:p-7 text-white shadow-xl overflow-hidden border border-slate-700/60">
          {/* Background Ambient Glow */}
          <div className="absolute -right-12 -bottom-12 w-64 h-64 bg-[#4B2E9B]/40 rounded-full blur-3xl pointer-events-none" />

          <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Left Identity & Metrics inside Blue Block */}
            <div className="lg:col-span-5 space-y-5">
              <div className="flex items-center gap-4">
                <div className="relative group/photo shrink-0">
                  <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden border-2 border-[#E8B735] shadow-md bg-white">
                    <img
                      src={currentPhoto}
                      alt="Sanjib Sarkar - Construction P&M Specialist Photo"
                      className="w-full h-full object-cover object-top"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title="Change or upload personal photo"
                    className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[#1267D3] hover:bg-[#0e52aa] border-2 border-slate-900 text-white flex items-center justify-center shadow-md transition-transform active:scale-90 cursor-pointer"
                    aria-label="Upload custom photo"
                  >
                    <Camera className="w-3 h-3" />
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleImageChange}
                    className="hidden"
                  />
                </div>

                <div className="min-w-0">
                  <h3 className="text-xl sm:text-2xl font-extrabold text-white leading-tight font-english">
                    SANJIB SARKAR
                  </h3>
                  <div className="flex items-center gap-1.5 mt-1">
                    <EngineeringLogo size="sm" />
                    <p className="text-xs text-blue-200 font-bold">
                      Engineering Digital Technique
                    </p>
                  </div>
                  <p className="text-[11px] text-slate-300 font-mono mt-1">
                    26+ Yrs Execution &bull; {CONTACT_INFO.city}
                  </p>
                </div>
              </div>

              {/* Quick Metrics */}
              <div className="grid grid-cols-2 gap-3 text-center">
                <div className="bg-black/25 rounded-xl p-3.5 border border-white/10">
                  <span className="block text-2xl font-extrabold text-[#E8B735] tabular-nums">26+</span>
                  <span className="text-[11px] text-slate-300 uppercase tracking-wide">Years Field Exp</span>
                </div>
                <div className="bg-black/25 rounded-xl p-3.5 border border-white/10">
                  <span className="block text-2xl font-extrabold text-white tabular-nums">4+</span>
                  <span className="text-[11px] text-slate-300 uppercase tracking-wide">Key Sectors</span>
                </div>
              </div>
            </div>

            {/* Right Short Executive Summary, Highlights & Actions inside Blue Block */}
            <div className="lg:col-span-7 lg:pl-8 lg:border-l lg:border-white/15 space-y-5">
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 text-amber-300 font-bold uppercase tracking-wider text-[11px]">
                  <Briefcase className="w-3.5 h-3.5" />
                  <span>26+ Years Construction P&amp;M &amp; Digital Leadership</span>
                </div>
                <p className="text-sm sm:text-base text-white/95 leading-relaxed font-medium">
                  Senior Construction Plant &amp; Machinery (P&amp;M) specialist across National Highways, Metro Rail Viaducts, Major River Bridges &amp; Production Plants — uniting preventive maintenance (PMS/RCA) with SAP S/4HANA (RISE), Nway ERP, Power BI &amp; AI automation.
                </p>
              </div>

              {/* Short Key Strengths Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 pt-1 text-xs sm:text-sm text-slate-100">
                <div className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Fleet Planning, Erection &amp; Commissioning</span>
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>PMS, RCA, MTBF/MTTR &amp; Cost Control</span>
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>SAP S/4HANA (RISE), SAP PM &amp; Nway ERP</span>
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Power BI Dashboards &amp; AI Diagnostics</span>
                </div>
              </div>

              {/* Action & Contact Row */}
              <div className="pt-3 border-t border-white/15 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <a
                    href="#projects"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-slate-900 bg-[#E8B735] hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>View Experience</span>
                    <ArrowRight className="w-4 h-4" />
                  </a>
                  {onOpenCvModal && (
                    <button
                      type="button"
                      onClick={onOpenCvModal}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white bg-white/10 hover:bg-white/20 border border-white/20 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Award className="w-4 h-4 text-amber-300" />
                      <span>Executive Profile</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-3 text-xs">
                  <span className="text-blue-200 hidden sm:inline">{CONTACT_INFO.primaryEmail}</span>
                  <a
                    href={CONTACT_INFO.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white font-semibold border border-white/20 transition-colors whitespace-nowrap shrink-0"
                  >
                    WhatsApp Me
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>

      </div>
    </section>
  );
}

