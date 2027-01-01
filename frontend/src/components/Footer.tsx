import { Github } from 'lucide-react';
import { BeatingHeartIcon } from './BeatingHeartIcon';
import { EcgWaveform } from './EcgWaveform';
import type { PageId } from './Navbar';

interface FooterProps {
  onNavigate: (page: PageId) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  const go = (page: PageId) => {
    onNavigate(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer className="mt-20 border-t border-[#E5DBD1] bg-[#F5EFE9] no-print">
      <EcgWaveform mode="divider" strokeColor="#EE6F68" className="opacity-65 -mt-4" />
      <div className="max-w-7xl mx-auto px-5 sm:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          <div className="md:col-span-5 space-y-3">
            <button
              type="button"
              onClick={() => go('home')}
              className="inline-flex items-center gap-2.5 text-xl font-display font-semibold text-[#0D1B2A] cursor-pointer"
            >
              <BeatingHeartIcon size={24} tone="coral" />
              <span>CardioVision</span>
            </button>
            <p className="text-sm text-[#4C6278] max-w-sm leading-relaxed">
              A serene digital cardiac research interface pairing clinical Logistic Regression and
              ACDC Cardiac MRI Segmentation while keeping every model output transparent and
              independent.
            </p>
          </div>

          <div className="md:col-span-3 space-y-2.5">
            <h3 className="text-xs font-semibold text-[#0D1B2A]">Analysis Tools</h3>
            <ul className="space-y-2 text-sm text-[#4C6278]">
              <li>
                <button type="button" onClick={() => go('clinical')} className="hover:text-[#0D1B2A] cursor-pointer">
                  Clinical Analysis
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('mri')} className="hover:text-[#0D1B2A] cursor-pointer">
                  MRI Analysis
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('combined')} className="hover:text-[#0D1B2A] cursor-pointer">
                  Combined Report
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4 space-y-2.5">
            <h3 className="text-xs font-semibold text-[#0D1B2A]">Research & Documentation</h3>
            <ul className="space-y-2 text-sm text-[#4C6278]">
              <li>
                <button type="button" onClick={() => go('performance')} className="hover:text-[#0D1B2A] cursor-pointer">
                  Model Performance
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('methodology')} className="hover:text-[#0D1B2A] cursor-pointer">
                  Methodology
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('about')} className="hover:text-[#0D1B2A] cursor-pointer">
                  About CardioVision
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-[#E5DBD1] space-y-2 text-xs text-[#5E7388]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p>For research and educational demonstration only — not intended for medical diagnosis.</p>
            <p>CardioVision · Independent Dual-Model Cardiac Interface</p>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span>
              Created by <span className="font-medium text-[#0D1B2A]">Sampriti Halder</span>
            </span>
            <a
              href="https://github.com/raisampriti-den"
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-1.5 hover:text-[#0D1B2A] transition-colors"
            >
              <Github className="w-3.5 h-3.5" aria-hidden="true" />
              <span>GitHub Profile</span>
            </a>
            <a
              href="https://github.com/raisampriti-den/heart-disease-prediction-ml"
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-1.5 hover:text-[#0D1B2A] transition-colors"
            >
              <Github className="w-3.5 h-3.5" aria-hidden="true" />
              <span>GitHub Repository</span>
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
