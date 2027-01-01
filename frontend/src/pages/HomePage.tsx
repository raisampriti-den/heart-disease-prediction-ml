import { useRef, useState } from 'react';
import { ArrowRight, Activity, Layers, FileText, BarChart3, ShieldCheck } from 'lucide-react';
import { HeartHero3D } from '../components/HeartHero3D';
import { EcgWaveform } from '../components/EcgWaveform';
import { BeatingHeartIcon } from '../components/BeatingHeartIcon';
import { BackendStatusBanner } from '../components/BackendStatusBanner';
import type { PageId } from '../components/Navbar';
import type { HealthResponse } from '../utils/apiParsers';

interface HomePageProps {
  onNavigate: (page: PageId) => void;
  health: HealthResponse | null;
  checkingHealth: boolean;
  healthError: string | null;
  onRefreshHealth: () => void;
}

export function HomePage({
  onNavigate,
  health,
  checkingHealth,
  healthError,
  onRefreshHealth,
}: HomePageProps) {
  const phaseRef = useRef(0);
  const [liveBpm, setLiveBpm] = useState(68);
  const [hoveredChamber, setHoveredChamber] = useState<string | null>(null);

  const go = (page: PageId) => {
    onNavigate(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="space-y-20 pb-8">
      {/* Signature Hero Section — Midnight Navy cardiac observatory stage */}
      <section className="max-w-7xl mx-auto px-5 sm:px-8 pt-6 sm:pt-8">
        <div
          className="relative overflow-hidden rounded-[2rem] text-[#FAF7F4]"
          style={{
            background:
              'radial-gradient(circle at 72% 44%, #1F344D 0%, #102033 48%, #09131E 100%)',
          }}
        >
          {/* Subtle atmospheric blush and teal soft glows (CSS radial gradients, not blur filters over WebGL) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 w-96 h-96 rounded-full opacity-25"
            style={{
              background: 'radial-gradient(circle, #F4B6C2 0%, transparent 70%)',
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-28 left-12 w-80 h-80 rounded-full opacity-20"
            style={{
              background: 'radial-gradient(circle, #4D9E9B 0%, transparent 72%)',
            }}
          />

          <div className="relative grid grid-cols-1 lg:grid-cols-12 items-stretch min-h-[540px] lg:min-h-[600px]">
            {/* Left copy column */}
            <div className="lg:col-span-6 p-8 sm:p-12 lg:p-14 flex flex-col justify-between gap-8">
              <div className="space-y-6">
                <div className="inline-flex items-center gap-2 text-xs font-medium text-[#F4B6C2]">
                  <BeatingHeartIcon size={16} tone="coral" />
                  <span>Digital Cardiac Research Laboratory</span>
                </div>

                <h1
                  className="text-4xl sm:text-5xl xl:text-[3.65rem] font-display font-medium leading-[1.08] tracking-[-0.02em] text-[#FDFBFA] max-w-xl"
                  style={{ textWrap: 'balance' }}
                >
                  Understanding the Heart, Through Intelligence.
                </h1>

                <p className="text-base sm:text-lg text-[#C9D5E3] leading-relaxed max-w-lg">
                  Explore two complementary cardiac research models in one calm, transparent space:
                  clinical risk prediction with Logistic Regression and ACDC Cardiac MRI Segmentation
                  powered by a U-Net.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => go('clinical')}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-semibold text-[#0D1B2A] bg-[#FCEBEF] hover:bg-white transition-colors cursor-pointer"
                  >
                    <span>Start Clinical Analysis</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => go('mri')}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-medium text-[#FAF7F4] border border-[#3D5673] hover:border-[#87C4C1] hover:bg-[#16283D]/70 transition-colors cursor-pointer"
                  >
                    <span>Upload Cardiac MRI</span>
                  </button>
                </div>
              </div>

              {/* Synchronized live ECG waveform ribbon */}
              <div className="pt-4 border-t border-white/10 space-y-2">
                <div className="flex items-center justify-between text-xs text-[#AFC0D2]">
                  <span>
                    {hoveredChamber
                      ? `Inspecting: ${hoveredChamber}`
                      : 'Interactive 3D Cardiac Cycle · Hover the heart to explore chambers'}
                  </span>
                  <span className="font-mono tabular-nums text-[#FCEBEF]">
                    {liveBpm} <span className="text-[#8FA5BC]">BPM</span>
                  </span>
                </div>
                <EcgWaveform
                  mode="live"
                  bpm={liveBpm}
                  height={68}
                  strokeColor="#F4B6C2"
                  secondaryColor="#4D9E9B"
                  background="dark"
                  externalPhaseRef={phaseRef}
                  className="rounded-xl"
                />
              </div>
            </div>

            {/* Right interactive 3D heart stage */}
            <div className="lg:col-span-6 relative min-h-[380px] sm:min-h-[440px] lg:min-h-full flex items-center justify-center p-4 sm:p-6">
              <HeartHero3D
                externalPhaseRef={phaseRef}
                onHoverRegionChange={setHoveredChamber}
                onBpmChange={setLiveBpm}
                className="h-[380px] sm:h-[440px] lg:h-[540px]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Honest FastAPI connection overview strip */}
      <section className="max-w-7xl mx-auto px-5 sm:px-8 -mt-10">
        <BackendStatusBanner
          health={health}
          checking={checkingHealth}
          error={healthError}
          onRefresh={onRefreshHealth}
          compact
        />
      </section>

      {/* Dual-model workspace pathways */}
      <section className="max-w-7xl mx-auto px-5 sm:px-8 space-y-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <h2
              className="text-3xl sm:text-4xl font-display font-medium tracking-tight text-[#0D1B2A]"
              style={{ textWrap: 'balance' }}
            >
              Two distinct models, kept purposefully separate
            </h2>
            <p className="text-sm sm:text-base text-[#4C6278] leading-relaxed">
              CardioVision connects directly to your existing FastAPI backend to evaluate clinical
              records and cardiac MRI slices side by side without collapsing them into an
              unsupported score.
            </p>
          </div>
          <button
            type="button"
            onClick={() => go('methodology')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#397D7A] hover:text-[#0D1B2A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Read methodology</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <button
            type="button"
            onClick={() => go('clinical')}
            className="group text-left rounded-3xl bg-white border border-[#E8DFD6] hover:border-[#EE6F68]/60 p-7 transition-all hover:-translate-y-0.5 flex flex-col justify-between gap-6 cursor-pointer"
          >
            <div className="space-y-4">
              <div className="w-11 h-11 rounded-2xl bg-[#FCEBEF] text-[#D9524C] flex items-center justify-center">
                <Activity className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#7A6B63]">Cleveland Logistic Regression</p>
                <h3 className="text-xl font-display font-medium text-[#0D1B2A]">
                  Clinical Analysis
                </h3>
                <p className="text-sm text-[#4C6278] leading-relaxed">
                  Complete a plain-language form across all 13 clinical features with descriptive
                  options and inspect class prediction and class-1 probability.
                </p>
              </div>
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D9524C] group-hover:translate-x-0.5 transition-transform">
              <span>Open clinical form</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => go('mri')}
            className="group text-left rounded-3xl bg-white border border-[#E8DFD6] hover:border-[#4D9E9B]/70 p-7 transition-all hover:-translate-y-0.5 flex flex-col justify-between gap-6 cursor-pointer"
          >
            <div className="space-y-4">
              <div className="w-11 h-11 rounded-2xl bg-[#E8F4F3] text-[#397D7A] flex items-center justify-center">
                <Layers className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#7A6B63]">ACDC Cardiac MRI Segmentation</p>
                <h3 className="text-xl font-display font-medium text-[#0D1B2A]">
                  MRI Analysis
                </h3>
                <p className="text-sm text-[#4C6278] leading-relaxed">
                  Upload <span className="font-mono text-xs text-[#0D1B2A]">.h5</span> or{' '}
                  <span className="font-mono text-xs text-[#0D1B2A]">.hdf5</span> cardiac MRI
                  volumes and navigate every slice overlay returned by the U-Net segmentation
                  backend.
                </p>
              </div>
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#397D7A] group-hover:translate-x-0.5 transition-transform">
              <span>Open MRI viewer</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => go('combined')}
            className="group text-left rounded-3xl bg-white border border-[#E8DFD6] hover:border-[#0D1B2A]/40 p-7 transition-all hover:-translate-y-0.5 flex flex-col justify-between gap-6 cursor-pointer"
          >
            <div className="space-y-4">
              <div className="w-11 h-11 rounded-2xl bg-[#EEF2F6] text-[#0D1B2A] flex items-center justify-center">
                <FileText className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#7A6B63]">Side-by-Side Workspace</p>
                <h3 className="text-xl font-display font-medium text-[#0D1B2A]">
                  Combined Report
                </h3>
                <p className="text-sm text-[#4C6278] leading-relaxed">
                  Review your clinical probability and MRI segmentation output in independent
                  panels, ready to export or print cleanly for research review.
                </p>
              </div>
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D1B2A] group-hover:translate-x-0.5 transition-transform">
              <span>View report workspace</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </div>
          </button>
        </div>
      </section>

      {/* Editorial Lab Showcase Split */}
      <section className="max-w-7xl mx-auto px-5 sm:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch rounded-[2rem] bg-[#F5EFE9] border border-[#E5DBD1] p-6 sm:p-10">
          <div className="lg:col-span-6 overflow-hidden rounded-3xl bg-[#0D1B2A] min-h-[280px]">
            <img
              src="/src/assets/images/cardiac_lab_studio_1798710249448.jpg"
              alt="Frosted coral glass anatomical heart model displayed beside a muted teal optical prism in a calm studio"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="lg:col-span-6 flex flex-col justify-center space-y-6 lg:pl-4">
            <div className="space-y-3">
              <p className="text-xs font-semibold text-[#397D7A]">Designed for Clarity & Calm</p>
              <h2
                className="text-3xl font-display font-medium text-[#0D1B2A] leading-tight"
                style={{ textWrap: 'balance' }}
              >
                Medical intelligence without cold clinical clutter
              </h2>
              <p className="text-sm sm:text-base text-[#4C6278] leading-relaxed">
                Every form field shows readable labels wherever verified mappings exist while
                preserving the exact numerical values expected by the model. Segmentation outputs
                pair distinct coral and muted-teal colors with verified class names. And when your
                Python FastAPI server is offline, CardioVision tells you honestly instead of
                inventing results.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#E5DBD1]">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0D1B2A]">
                  <BarChart3 className="w-4 h-4 text-[#EE6F68]" aria-hidden="true" />
                  <span>Live Backend Metrics</span>
                </div>
                <p className="text-xs text-[#5E7388] leading-relaxed">
                  Accuracy, ROC-AUC, precision, recall, F1, Dice, and IoU loaded directly from your
                  API.
                </p>
              </div>
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0D1B2A]">
                  <ShieldCheck className="w-4 h-4 text-[#397D7A]" aria-hidden="true" />
                  <span>No Unsupported Fusion</span>
                </div>
                <p className="text-xs text-[#5E7388] leading-relaxed">
                  Clinical risk and MRI segmentation remain explicitly separated in every view.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => go('performance')}
                className="px-5 py-2.5 rounded-full text-xs font-semibold text-white bg-[#0D1B2A] hover:bg-[#16283D] transition-colors cursor-pointer"
              >
                View Model Performance
              </button>
              <button
                type="button"
                onClick={() => go('about')}
                className="px-5 py-2.5 rounded-full text-xs font-semibold text-[#0D1B2A] bg-white border border-[#DED3C8] hover:border-[#0D1B2A]/40 transition-colors cursor-pointer"
              >
                About CardioVision
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
