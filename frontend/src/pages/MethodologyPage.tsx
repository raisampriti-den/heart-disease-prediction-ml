import { Activity, Layers, Server, ShieldCheck } from 'lucide-react';
import { EcgWaveform } from '../components/EcgWaveform';

const ENDPOINTS = [
  { method: 'GET', path: '/health', purpose: 'Verifies FastAPI server reachability and model load readiness.' },
  { method: 'GET', path: '/api/models/info', purpose: 'Returns real evaluation metrics and metadata for both trained models.' },
  { method: 'POST', path: '/api/clinical/predict', purpose: 'Accepts 13 ordered Cleveland numeric features and returns class prediction and class-1 probability.' },
  { method: 'POST', path: '/api/mri/segment', purpose: 'Accepts .h5 or .hdf5 files containing a 3D MRI volume under dataset "image" and returns anatomical segmentation with original and overlay previews for every slice.' },
  { method: 'POST', path: '/api/combined/report', purpose: 'Returns both model outputs separately in a structured side-by-side response.' },
];

export function MethodologyPage() {
  return (
    <div className="max-w-7xl mx-auto px-5 sm:px-8 py-10 space-y-12">
      <div className="space-y-3 max-w-3xl">
        <p className="text-xs font-semibold text-[#397D7A]">Scientific Architecture</p>
        <h1 className="text-3xl sm:text-4xl font-display font-medium text-[#0D1B2A] tracking-tight">
          Methodology
        </h1>
        <p className="text-sm sm:text-base text-[#4C6278] leading-relaxed">
          CardioVision orchestrates two distinct, peer-established cardiac modeling pipelines
          behind a single welcoming interface. Neither pipeline feeds into the other, preserving
          interpretability and avoiding unsupported multi-modal fusion claims.
        </p>
      </div>

      {/* Custom SVG Dual-Pipeline Architecture Diagram */}
      <section className="rounded-[2rem] bg-[#0D1B2A] text-[#FDFBFA] p-6 sm:p-10 space-y-6">
        <div className="space-y-1">
          <h2 className="text-2xl font-display font-medium">Independent Dual-Pipeline Flow</h2>
          <p className="text-xs text-[#9FB2C6]">
            Separate inputs, separate models, separate reported outputs
          </p>
        </div>

        <div className="overflow-x-auto">
          <svg
            viewBox="0 0 920 260"
            className="w-full min-w-[680px] h-auto"
            role="img"
            aria-label="Architecture diagram showing two parallel independent pipelines: Cleveland Logistic Regression and ACDC Cardiac MRI Segmentation leading to a side-by-side report viewer."
          >
            {/* Track 1: Clinical */}
            <rect x="16" y="24" width="210" height="82" rx="18" fill="#16283D" stroke="#F4B6C2" strokeWidth="1.4" />
            <text x="121" y="57" textAnchor="middle" fill="#FCEBEF" fontSize="14" fontWeight="600">13 Clinical Features</text>
            <text x="121" y="79" textAnchor="middle" fill="#9FB2C6" fontSize="11">Descriptive web form</text>

            <line x1="226" y1="65" x2="294" y2="65" stroke="#F4B6C2" strokeWidth="2" />
            <polygon points="294,65 284,60 284,70" fill="#F4B6C2" />

            <rect x="296" y="24" width="230" height="82" rx="18" fill="#16283D" stroke="#EE6F68" strokeWidth="1.6" />
            <text x="411" y="57" textAnchor="middle" fill="#FFFFFF" fontSize="14" fontWeight="600">Logistic Regression</text>
            <text x="411" y="79" textAnchor="middle" fill="#F4B6C2" fontSize="11">POST /api/clinical/predict</text>

            <line x1="526" y1="65" x2="604" y2="65" stroke="#EE6F68" strokeWidth="2" />
            <polygon points="604,65 594,60 594,70" fill="#EE6F68" />

            {/* Track 2: MRI */}
            <rect x="16" y="150" width="210" height="82" rx="18" fill="#16283D" stroke="#87C4C1" strokeWidth="1.4" />
            <text x="121" y="183" textAnchor="middle" fill="#E0F2F1" fontSize="14" fontWeight="600">HDF5 (.h5 / .hdf5)</text>
            <text x="121" y="205" textAnchor="middle" fill="#9FB2C6" fontSize="11">3D dataset: &quot;image&quot;</text>

            <line x1="226" y1="191" x2="294" y2="191" stroke="#87C4C1" strokeWidth="2" />
            <polygon points="294,191 284,186 284,196" fill="#87C4C1" />

            <rect x="296" y="150" width="230" height="82" rx="18" fill="#16283D" stroke="#4D9E9B" strokeWidth="1.6" />
            <text x="411" y="183" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontWeight="600">ACDC Cardiac MRI Segmentation</text>
            <text x="411" y="205" textAnchor="middle" fill="#87C4C1" fontSize="11">POST /api/mri/segment</text>

            <line x1="526" y1="191" x2="604" y2="191" stroke="#4D9E9B" strokeWidth="2" />
            <polygon points="604,191 594,186 594,196" fill="#4D9E9B" />

            {/* Side-by-side non-fused viewer */}
            <rect x="606" y="20" width="298" height="216" rx="22" fill="#09131E" stroke="#3D5673" strokeWidth="1.5" strokeDasharray="6 4" />
            <text x="755" y="48" textAnchor="middle" fill="#AFC0D2" fontSize="12" fontWeight="600">Side-by-Side Report Viewer</text>

            <rect x="628" y="66" width="254" height="62" rx="12" fill="#231D24" stroke="#EE6F68" strokeWidth="1" />
            <text x="755" y="93" textAnchor="middle" fill="#FCEBEF" fontSize="12" fontWeight="600">Class Prediction & Probability</text>
            <text x="755" y="112" textAnchor="middle" fill="#C9D5E3" fontSize="10.5">Reported independently</text>

            <rect x="628" y="148" width="254" height="62" rx="12" fill="#13292B" stroke="#4D9E9B" strokeWidth="1" />
            <text x="755" y="175" textAnchor="middle" fill="#E0F2F1" fontSize="12" fontWeight="600">4-Class Segmentation Output</text>
            <text x="755" y="194" textAnchor="middle" fill="#C9D5E3" fontSize="10.5">0: BG · 1: RV · 2: MYO · 3: LV</text>
          </svg>
        </div>
      </section>

      <EcgWaveform mode="divider" strokeColor="#4D9E9B" className="opacity-50" />

      {/* Two Detailed Model Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <section className="rounded-3xl bg-white border border-[#E8DFD6] p-7 space-y-4">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#D9524C]">
            <Activity className="w-4 h-4" aria-hidden="true" />
            <span>Tabular Risk Modeling</span>
          </div>
          <h2 className="text-2xl font-display font-medium text-[#0D1B2A]">
            Cleveland Heart Disease Logistic Regression
          </h2>
          <p className="text-sm text-[#4C6278] leading-relaxed">
            Logistic Regression models the log-odds of class 1 using 13 standardized clinical
            measurements spanning demographics, resting vitals, electrocardiographic findings,
            exercise response, fluoroscopy vessel counts, and thalassemia perfusion status.
          </p>
          <ul className="space-y-2 text-sm text-[#3D5673] list-disc list-inside">
            <li>Preserves exact 13-feature order: <span className="font-mono text-xs">age, sex, cp, trestbps, chol, fbs, restecg, thalach, exang, oldpeak, slope, ca, thal</span>.</li>
            <li>Verified readable labels map directly to original numerical codes for <span className="font-mono text-xs">sex</span>, <span className="font-mono text-xs">cp</span>, <span className="font-mono text-xs">fbs</span>, <span className="font-mono text-xs">restecg</span>, <span className="font-mono text-xs">exang</span>, and <span className="font-mono text-xs">slope</span>.</li>
            <li>Uses numerical-only options for <span className="font-mono text-xs">ca</span> (0–3) and <span className="font-mono text-xs">thal</span> (0–2) with no invented encodings.</li>
          </ul>
        </section>

        <section className="rounded-3xl bg-white border border-[#E8DFD6] p-7 space-y-4">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#397D7A]">
            <Layers className="w-4 h-4" aria-hidden="true" />
            <span>Biomedical Image Segmentation</span>
          </div>
          <h2 className="text-2xl font-display font-medium text-[#0D1B2A]">
            ACDC Cardiac MRI Segmentation
          </h2>
          <p className="text-sm text-[#4C6278] leading-relaxed">
            U-Net uses a symmetric encoder–decoder backbone with skip connections for 4-class
            cardiac MRI segmentation. The U-Net identifies Background, Right ventricle cavity,
            Myocardium, and Left ventricle cavity. It performs anatomical segmentation only and does
            not diagnose cardiomyopathy, heart disease, or any other disorder. Uploads accept only{' '}
            <span className="font-mono text-xs">.h5</span> and{' '}
            <span className="font-mono text-xs">.hdf5</span> files containing a 3D volume under the
            HDF5 dataset named <span className="font-mono text-xs">image</span>.
          </p>
          <ul className="space-y-2 text-sm text-[#3D5673] list-disc list-inside">
            <li>0: Background · 1: Right ventricle cavity</li>
            <li>2: Myocardium · 3: Left ventricle cavity</li>
            <li>Visual previews, masks, and slice navigation appear only when returned by the backend; summary-only responses are displayed transparently.</li>
          </ul>
        </section>
      </div>

      {/* FastAPI Endpoint Contract Table */}
      <section className="rounded-3xl bg-white border border-[#E8DFD6] p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-2.5">
          <Server className="w-5 h-5 text-[#0D1B2A]" aria-hidden="true" />
          <h2 className="text-2xl font-display font-medium text-[#0D1B2A]">
            Existing FastAPI Integration Contract
          </h2>
        </div>
        <p className="text-sm text-[#4C6278] max-w-2xl">
          Configure <span className="font-mono text-xs text-[#0D1B2A]">VITE_API_BASE_URL</span> or
          adjust the base URL directly inside the connection banner. Default target:{' '}
          <span className="font-mono text-xs text-[#0D1B2A]">http://127.0.0.1:8000</span>.
        </p>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E5DBD1] text-xs font-semibold text-[#5E7388]">
                <th className="py-3 pr-4">Method</th>
                <th className="py-3 pr-4">Endpoint</th>
                <th className="py-3">Responsibility</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2EBE4]">
              {ENDPOINTS.map((ep) => (
                <tr key={ep.path}>
                  <td className="py-3.5 pr-4 font-mono text-xs font-semibold text-[#397D7A]">
                    {ep.method}
                  </td>
                  <td className="py-3.5 pr-4 font-mono text-xs text-[#0D1B2A] whitespace-nowrap">
                    {ep.path}
                  </td>
                  <td className="py-3.5 text-xs text-[#4C6278]">{ep.purpose}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="rounded-2xl bg-[#F5EFE9] border border-[#E5DBD1] p-5 flex items-start gap-3.5">
        <ShieldCheck className="w-5 h-5 text-[#397D7A] shrink-0 mt-0.5" aria-hidden="true" />
        <p className="text-xs text-[#4C6278] leading-relaxed">
          <strong className="text-[#0D1B2A]">Research integrity note:</strong> CardioVision does
          not retrain models, alter prediction thresholds, or fuse probabilities with MRI masks. All
          numerical outputs shown on analysis and performance pages come strictly from your live
          FastAPI backend.
        </p>
      </div>
    </div>
  );
}
