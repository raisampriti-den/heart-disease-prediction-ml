import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, Layers, Activity, RefreshCw } from 'lucide-react';
import { BackendStatusBanner } from '../components/BackendStatusBanner';
import { BeatingHeartIcon } from '../components/BeatingHeartIcon';
import {
  formatMetricDecimal,
  formatMetricPercent,
  type HealthResponse,
  type ModelsInfoResponse,
} from '../utils/apiParsers';

interface ModelPerformancePageProps {
  health: HealthResponse | null;
  checkingHealth: boolean;
  healthError: string | null;
  modelsInfo: ModelsInfoResponse | null;
  loadingModels: boolean;
  modelsError: string | null;
  onRefreshAll: () => void;
}

export function ModelPerformancePage({
  health,
  checkingHealth,
  healthError,
  modelsInfo,
  loadingModels,
  modelsError,
  onRefreshAll,
}: ModelPerformancePageProps) {
  const c = modelsInfo?.clinicalMetrics ?? {};
  const m = modelsInfo?.mriMetrics ?? {};

  const clinicalCards = [
    { label: 'Clinical Accuracy', value: formatMetricPercent(c.accuracy), raw: c.accuracy, color: '#0D1B2A' },
    { label: 'ROC-AUC', value: formatMetricDecimal(c.rocAuc), raw: c.rocAuc, color: '#EE6F68' },
    { label: 'Precision', value: formatMetricPercent(c.precision), raw: c.precision, color: '#D9524C' },
    { label: 'Recall', value: formatMetricPercent(c.recall), raw: c.recall, color: '#4D9E9B' },
    { label: 'F1 Score', value: formatMetricDecimal(c.f1), raw: c.f1, color: '#397D7A' },
  ];

  const clinicalChartData = [
    { metric: 'Accuracy', score: c.accuracy !== undefined ? (c.accuracy > 1 ? c.accuracy : c.accuracy * 100) : null, fill: '#0D1B2A' },
    { metric: 'ROC-AUC', score: c.rocAuc !== undefined ? (c.rocAuc > 1 ? c.rocAuc : c.rocAuc * 100) : null, fill: '#EE6F68' },
    { metric: 'Precision', score: c.precision !== undefined ? (c.precision > 1 ? c.precision : c.precision * 100) : null, fill: '#F4B6C2' },
    { metric: 'Recall', score: c.recall !== undefined ? (c.recall > 1 ? c.recall : c.recall * 100) : null, fill: '#4D9E9B' },
    { metric: 'F1', score: c.f1 !== undefined ? (c.f1 > 1 ? c.f1 : c.f1 * 100) : null, fill: '#397D7A' },
  ].filter((d) => d.score !== null) as Array<{ metric: string; score: number; fill: string }>;

  const mriPerClassData = [
    {
      structure: 'Mean',
      dice: m.dice !== undefined ? (m.dice > 1 ? m.dice / 100 : m.dice) : null,
      iou: m.iou !== undefined ? (m.iou > 1 ? m.iou / 100 : m.iou) : null,
    },
    {
      structure: 'Right Ventricle',
      dice: m.rvDice !== undefined ? (m.rvDice > 1 ? m.rvDice / 100 : m.rvDice) : null,
      iou: m.rvIou !== undefined ? (m.rvIou > 1 ? m.rvIou / 100 : m.rvIou) : null,
    },
    {
      structure: 'Myocardium',
      dice: m.myoDice !== undefined ? (m.myoDice > 1 ? m.myoDice / 100 : m.myoDice) : null,
      iou: m.myoIou !== undefined ? (m.myoIou > 1 ? m.myoIou / 100 : m.myoIou) : null,
    },
    {
      structure: 'Left Ventricle',
      dice: m.lvDice !== undefined ? (m.lvDice > 1 ? m.lvDice / 100 : m.lvDice) : null,
      iou: m.lvIou !== undefined ? (m.lvIou > 1 ? m.lvIou / 100 : m.lvIou) : null,
    },
  ].filter((row) => row.dice !== null || row.iou !== null);

  const hasClinicalMetrics = clinicalChartData.length > 0;
  const hasMriMetrics = mriPerClassData.length > 0;

  return (
    <div className="max-w-7xl mx-auto px-5 sm:px-8 py-10 space-y-10">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-2.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[#397D7A]">
            <BarChart3 className="w-4 h-4" aria-hidden="true" />
            <span>Live Evaluation Telemetry</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-medium text-[#0D1B2A] tracking-tight">
            Model Performance
          </h1>
          <p className="text-sm sm:text-base text-[#4C6278] leading-relaxed">
            Evaluation metrics for both models are retrieved directly from{' '}
            <span className="font-mono text-xs text-[#0D1B2A] whitespace-nowrap">GET /api/models/info</span>. No
            placeholder accuracy, ROC-AUC, Dice, or IoU figures are ever fabricated.
          </p>
        </div>

        <button
          type="button"
          onClick={onRefreshAll}
          disabled={loadingModels || checkingHealth}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold text-white bg-[#0D1B2A] hover:bg-[#16283D] disabled:opacity-60 transition-colors cursor-pointer shrink-0"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${loadingModels ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>Refresh Metrics</span>
        </button>
      </div>

      <BackendStatusBanner
        health={health}
        checking={checkingHealth}
        error={healthError || modelsError}
        onRefresh={onRefreshAll}
      />

      {/* Clinical Logistic Regression KPI row */}
      <section className="space-y-5">
        <div className="flex items-center gap-2.5">
          <Activity className="w-4 h-4 text-[#EE6F68]" aria-hidden="true" />
          <h2 className="text-2xl font-display font-medium text-[#0D1B2A]">
            {modelsInfo?.clinicalName ?? 'Clinical Logistic Regression Metrics'}
          </h2>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {clinicalCards.map((card) => (
            <div
              key={card.label}
              className="rounded-2xl bg-white border border-[#E8DFD6] p-5 space-y-2"
            >
              <p className="text-xs font-medium text-[#6B7A8A]">{card.label}</p>
              <p className="text-3xl font-mono font-semibold tabular-nums text-[#0D1B2A]">
                {card.value}
              </p>
              <div className="h-1.5 w-full rounded-full bg-[#F2EBE4] overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{
                    width:
                      card.raw !== undefined
                        ? `${Math.min(100, card.raw > 1 ? card.raw : card.raw * 100)}%`
                        : '0%',
                    backgroundColor: card.color,
                  }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-8 rounded-3xl bg-white border border-[#E8DFD6] p-6 sm:p-7 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-display font-medium text-[#0D1B2A]">
                Clinical Classification Profile
              </h3>
              <span className="text-xs font-mono text-[#7A6B63]">Scale 0–100%</span>
            </div>

            {hasClinicalMetrics ? (
              <div className="h-[280px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={clinicalChartData} margin={{ top: 12, right: 16, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EFE7DF" vertical={false} />
                    <XAxis
                      dataKey="metric"
                      tick={{ fill: '#3D5673', fontSize: 12 }}
                      axisLine={{ stroke: '#E5DBD1' }}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tick={{ fill: '#5E7388', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      unit="%"
                    />
                    <Tooltip
                      cursor={{ fill: '#FAF7F4' }}
                      contentStyle={{
                        backgroundColor: '#0D1B2A',
                        border: 'none',
                        borderRadius: '14px',
                        color: '#FDFBFA',
                        fontSize: '12px',
                      }}
                      formatter={(val: unknown) => [`${Number(val).toFixed(1)}%`, 'Score']}
                    />
                    <Bar dataKey="score" radius={[10, 10, 0, 0]} maxBarSize={56}>
                      {clinicalChartData.map((entry) => (
                        <Cell key={entry.metric} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-[260px] rounded-2xl bg-[#FAF7F4] border border-dashed border-[#DDD3C8] flex flex-col items-center justify-center text-center p-6 gap-3">
                <BeatingHeartIcon size={28} tone="coral" />
                <p className="text-sm font-medium text-[#0D1B2A]">
                  Awaiting metrics from GET /api/models/info
                </p>
                <p className="text-xs text-[#5E7388] max-w-sm">
                  Once your FastAPI backend responds with clinical evaluation metrics, this chart
                  populates automatically with real bars.
                </p>
              </div>
            )}
          </div>

          <div className="lg:col-span-4 rounded-3xl bg-white border border-[#E8DFD6] p-6 sm:p-7 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <h3 className="text-lg font-display font-medium text-[#0D1B2A]">
                Confusion Matrix
              </h3>
              <p className="text-xs text-[#5E7388]">
                Displays true vs. predicted counts if returned in{' '}
                <span className="font-mono text-[#0D1B2A]">confusion_matrix</span>.
              </p>
            </div>

            {c.confusionMatrix && c.confusionMatrix.length === 2 ? (
              <div className="grid grid-cols-2 gap-3 my-auto">
                <div className="rounded-2xl bg-[#F0F8F7] border border-[#C6E1DE] p-4 text-center">
                  <p className="text-[11px] text-[#397D7A]">True Negative</p>
                  <p className="text-2xl font-mono font-semibold tabular-nums text-[#0D1B2A] mt-1">
                    {c.confusionMatrix[0][0]}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#FFF6F6] border border-[#F4CED4] p-4 text-center">
                  <p className="text-[11px] text-[#C83E37]">False Positive</p>
                  <p className="text-2xl font-mono font-semibold tabular-nums text-[#0D1B2A] mt-1">
                    {c.confusionMatrix[0][1]}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#FFF6F6] border border-[#F4CED4] p-4 text-center">
                  <p className="text-[11px] text-[#C83E37]">False Negative</p>
                  <p className="text-2xl font-mono font-semibold tabular-nums text-[#0D1B2A] mt-1">
                    {c.confusionMatrix[1][0]}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#F0F8F7] border border-[#C6E1DE] p-4 text-center">
                  <p className="text-[11px] text-[#397D7A]">True Positive</p>
                  <p className="text-2xl font-mono font-semibold tabular-nums text-[#0D1B2A] mt-1">
                    {c.confusionMatrix[1][1]}
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-[#FAF7F4] border border-dashed border-[#DDD3C8] p-6 text-center text-xs text-[#6B7A8A] my-auto">
                No confusion matrix received from backend yet.
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ACDC Cardiac MRI Segmentation section */}
      <section className="space-y-5">
        <div className="flex items-center gap-2.5">
          <Layers className="w-4 h-4 text-[#397D7A]" aria-hidden="true" />
          <h2 className="text-2xl font-display font-medium text-[#0D1B2A]">
            ACDC Cardiac MRI Segmentation
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl bg-white border border-[#E8DFD6] p-5 space-y-1.5">
            <p className="text-xs font-medium text-[#6B7A8A]">Mean Dice Coefficient</p>
            <p className="text-3xl font-mono font-semibold tabular-nums text-[#0D1B2A]">
              {formatMetricDecimal(m.dice)}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-[#E8DFD6] p-5 space-y-1.5">
            <p className="text-xs font-medium text-[#6B7A8A]">Mean IoU (Jaccard)</p>
            <p className="text-3xl font-mono font-semibold tabular-nums text-[#0D1B2A]">
              {formatMetricDecimal(m.iou)}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-[#E8DFD6] p-5 space-y-1.5">
            <p className="text-xs font-medium text-[#6B7A8A]">Myocardium Dice</p>
            <p className="text-3xl font-mono font-semibold tabular-nums text-[#EE6F68]">
              {formatMetricDecimal(m.myoDice)}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-[#E8DFD6] p-5 space-y-1.5">
            <p className="text-xs font-medium text-[#6B7A8A]">Left Ventricle Dice</p>
            <p className="text-3xl font-mono font-semibold tabular-nums text-[#397D7A]">
              {formatMetricDecimal(m.lvDice)}
            </p>
          </div>
        </div>

        <div className="rounded-3xl bg-white border border-[#E8DFD6] p-6 sm:p-7 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-display font-medium text-[#0D1B2A]">
              Dice & IoU Comparison
            </h3>
            <span className="text-xs font-mono text-[#7A6B63]">Scale 0.0–1.0</span>
          </div>

          {hasMriMetrics ? (
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={mriPerClassData} margin={{ top: 12, right: 16, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EFE7DF" vertical={false} />
                  <XAxis
                    dataKey="structure"
                    tick={{ fill: '#3D5673', fontSize: 12 }}
                    axisLine={{ stroke: '#E5DBD1' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 1]}
                    tick={{ fill: '#5E7388', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: '#FAF7F4' }}
                    contentStyle={{
                      backgroundColor: '#0D1B2A',
                      border: 'none',
                      borderRadius: '14px',
                      color: '#FDFBFA',
                      fontSize: '12px',
                    }}
                    formatter={(val: unknown) => [Number(val).toFixed(3)]}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="dice" name="Dice Coefficient" fill="#EE6F68" radius={[8, 8, 0, 0]} maxBarSize={42} />
                  <Bar dataKey="iou" name="IoU Score" fill="#4D9E9B" radius={[8, 8, 0, 0]} maxBarSize={42} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-[240px] rounded-2xl bg-[#FAF7F4] border border-dashed border-[#DDD3C8] flex flex-col items-center justify-center text-center p-6 gap-3">
              <BeatingHeartIcon size={28} tone="teal" />
              <p className="text-sm font-medium text-[#0D1B2A]">
                Awaiting MRI segmentation metrics
              </p>
              <p className="text-xs text-[#5E7388] max-w-sm">
                Connect your FastAPI backend to visualize Dice and IoU scores across mean and
                per-structure (RV, MYO, LV) evaluations.
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
