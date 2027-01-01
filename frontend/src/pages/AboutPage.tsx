import { ArrowRight, HeartHandshake, Lock, Sparkles, Github } from 'lucide-react';
import { BeatingHeartIcon } from '../components/BeatingHeartIcon';
import type { PageId } from '../components/Navbar';

interface AboutPageProps {
  onNavigate: (page: PageId) => void;
}

export function AboutPage({ onNavigate }: AboutPageProps) {
  return (
    <div className="max-w-7xl mx-auto px-5 sm:px-8 py-10 space-y-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[#D9524C]">
            <BeatingHeartIcon size={16} tone="coral" />
            <span>About the Laboratory</span>
          </div>
          <h1
            className="text-3xl sm:text-5xl font-display font-medium text-[#0D1B2A] leading-tight tracking-tight"
            style={{ textWrap: 'balance' }}
          >
            Warm design meets rigorous cardiac research
          </h1>
          <p className="text-sm sm:text-base text-[#4C6278] leading-relaxed">
            Most medical machine-learning dashboards look intimidating, cluttered, or cold.
            CardioVision reimagines cardiac AI as a serene, welcoming digital laboratory — pairing
            a glowing animated heart with clear, honest scientific controls.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('clinical')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold text-white bg-[#0D1B2A] hover:bg-[#16283D] transition-colors cursor-pointer"
            >
              <span>Explore Clinical Analysis</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('methodology')}
              className="px-5 py-2.5 rounded-full text-xs font-semibold text-[#0D1B2A] bg-white border border-[#DED3C8] hover:border-[#0D1B2A]/40 transition-colors cursor-pointer"
            >
              Read Methodology
            </button>
          </div>
        </div>

        <div className="lg:col-span-6 overflow-hidden rounded-[2rem] bg-[#0D1B2A] min-h-[300px]">
          <img
            src="/src/assets/images/cardiac_lab_studio_1798710249448.jpg"
            alt="Frosted coral glass anatomical heart sculpture on an ivory pedestal inside a calm cardiac laboratory"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="rounded-3xl bg-white border border-[#E8DFD6] p-7 space-y-3">
          <div className="w-10 h-10 rounded-2xl bg-[#FCEBEF] text-[#D9524C] flex items-center justify-center">
            <HeartHandshake className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-display font-medium text-[#0D1B2A]">Human-Readable Inputs</h2>
          <p className="text-sm text-[#4C6278] leading-relaxed">
            Every Cleveland dataset variable is translated into plain clinical phrasing so
            researchers and learners never have to memorize raw numeric category codes.
          </p>
        </div>

        <div className="rounded-3xl bg-white border border-[#E8DFD6] p-7 space-y-3">
          <div className="w-10 h-10 rounded-2xl bg-[#E8F4F3] text-[#397D7A] flex items-center justify-center">
            <Lock className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-display font-medium text-[#0D1B2A]">Local-First Privacy</h2>
          <p className="text-sm text-[#4C6278] leading-relaxed">
            Inference runs directly against your own local Python FastAPI backend at{' '}
            <span className="font-mono text-xs text-[#0D1B2A]">VITE_API_BASE_URL</span>. No data
            is sent to external services or replaced with synthetic mock predictions.
          </p>
        </div>

        <div className="rounded-3xl bg-white border border-[#E8DFD6] p-7 space-y-3">
          <div className="w-10 h-10 rounded-2xl bg-[#EEF2F6] text-[#0D1B2A] flex items-center justify-center">
            <Sparkles className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-display font-medium text-[#0D1B2A]">Transparent Boundaries</h2>
          <p className="text-sm text-[#4C6278] leading-relaxed">
            CardioVision is strictly an educational and research interface. Clinical Logistic
            Regression and ACDC Cardiac MRI Segmentation outputs are always presented independently.
          </p>
        </div>
      </div>

      <section className="rounded-3xl bg-white border border-[#E8DFD6] p-7 sm:p-9 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[#397D7A]">Creator</p>
          <h2 className="text-2xl font-display font-medium text-[#0D1B2A]">
            Created by Sampriti Halder
          </h2>
          <p className="text-sm text-[#4C6278] leading-relaxed max-w-xl">
            CardioVision is an open, research-only interface for transparent cardiac machine
            learning.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="https://github.com/raisampriti-den"
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-semibold text-[#0D1B2A] bg-white border border-[#DED3C8] hover:border-[#0D1B2A]/40 transition-colors"
          >
            <Github className="w-4 h-4" aria-hidden="true" />
            <span>GitHub Profile</span>
          </a>
          <a
            href="https://github.com/raisampriti-den/heart-disease-prediction-ml"
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-semibold text-white bg-[#0D1B2A] hover:bg-[#16283D] transition-colors"
          >
            <Github className="w-4 h-4" aria-hidden="true" />
            <span>GitHub Repository</span>
          </a>
        </div>
      </section>

      <section className="rounded-3xl bg-[#F5EFE9] border border-[#E5DBD1] p-7 sm:p-9 space-y-4">
        <h2 className="text-2xl font-display font-medium text-[#0D1B2A]">Medical Disclaimer</h2>
        <p className="text-sm text-[#4C6278] leading-relaxed max-w-4xl">
          CardioVision is designed for research exploration, model demonstration, and academic
          communication. It is not a certified medical device and must not be used to diagnose,
          treat, cure, or prevent any medical condition. Always consult a qualified healthcare
          professional for clinical evaluation and decisions.
        </p>
      </section>
    </div>
  );
}
