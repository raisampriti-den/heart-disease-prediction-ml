/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { Navbar, type PageId } from './components/Navbar';
import { Footer } from './components/Footer';
import { HomePage } from './pages/HomePage';
import { ClinicalAnalysisPage } from './pages/ClinicalAnalysisPage';
import { MriAnalysisPage } from './pages/MriAnalysisPage';
import { CombinedReportPage } from './pages/CombinedReportPage';
import { ModelPerformancePage } from './pages/ModelPerformancePage';
import { MethodologyPage } from './pages/MethodologyPage';
import { AboutPage } from './pages/AboutPage';
import { checkHealth, fetchModelsInfo, CardioApiError } from './services/cardioApi';
import type {
  ClinicalPredictionResult,
  HealthResponse,
  ModelsInfoResponse,
  MriSegmentationResult,
} from './utils/apiParsers';
import {
  EMPTY_CLINICAL_FORM,
  type ClinicalFormValues,
  type ClinicalNumericPayload,
} from './utils/clinicalSchema';

export default function App() {
  const [activePage, setActivePage] = useState<PageId>('home');

  // Shared live backend state
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [healthError, setHealthError] = useState<string | null>(null);

  const [modelsInfo, setModelsInfo] = useState<ModelsInfoResponse | null>(null);
  const [loadingModels, setLoadingModels] = useState(false);
  const [modelsError, setModelsError] = useState<string | null>(null);

  // Shared session state so results flow seamlessly into Combined Report
  const [clinicalValues, setClinicalValues] = useState<ClinicalFormValues>(EMPTY_CLINICAL_FORM);
  const [clinicalPayload, setClinicalPayload] = useState<ClinicalNumericPayload | null>(null);
  const [clinicalResult, setClinicalResult] = useState<ClinicalPredictionResult | null>(null);

  const [mriFile, setMriFile] = useState<File | null>(null);
  const [mriResult, setMriResult] = useState<MriSegmentationResult | null>(null);

  const refreshBackend = useCallback(async () => {
    setCheckingHealth(true);
    setLoadingModels(true);
    setHealthError(null);
    setModelsError(null);

    try {
      const h = await checkHealth();
      setHealth(h);
    } catch (err) {
      setHealth(null);
      setHealthError(
        err instanceof CardioApiError ? err.message : 'Unable to reach /health endpoint.',
      );
    } finally {
      setCheckingHealth(false);
    }

    try {
      const info = await fetchModelsInfo();
      setModelsInfo(info);
    } catch (err) {
      setModelsInfo(null);
      setModelsError(
        err instanceof CardioApiError ? err.message : 'Unable to reach /api/models/info endpoint.',
      );
    } finally {
      setLoadingModels(false);
    }
  }, []);

  useEffect(() => {
    refreshBackend();
  }, [refreshBackend]);

  const handleClinicalResultChange = (
    res: ClinicalPredictionResult | null,
    payload: ClinicalNumericPayload | null,
  ) => {
    setClinicalResult(res);
    setClinicalPayload(payload);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF7F4] text-[#0D1B2A]">
      <Navbar activePage={activePage} onNavigate={setActivePage} />

      <main className="flex-1">
        {activePage === 'home' && (
          <HomePage
            onNavigate={setActivePage}
            health={health}
            checkingHealth={checkingHealth}
            healthError={healthError}
            onRefreshHealth={refreshBackend}
          />
        )}

        {activePage === 'clinical' && (
          <ClinicalAnalysisPage
            health={health}
            checkingHealth={checkingHealth}
            healthError={healthError}
            onRefreshHealth={refreshBackend}
            clinicalValues={clinicalValues}
            onClinicalValuesChange={setClinicalValues}
            clinicalResult={clinicalResult}
            onClinicalResultChange={handleClinicalResultChange}
            onNavigate={setActivePage}
          />
        )}

        {activePage === 'mri' && (
          <MriAnalysisPage
            health={health}
            checkingHealth={checkingHealth}
            healthError={healthError}
            onRefreshHealth={refreshBackend}
            mriFile={mriFile}
            onMriFileChange={setMriFile}
            mriResult={mriResult}
            onMriResultChange={setMriResult}
            onNavigate={setActivePage}
          />
        )}

        {activePage === 'combined' && (
          <CombinedReportPage
            health={health}
            checkingHealth={checkingHealth}
            healthError={healthError}
            onRefreshHealth={refreshBackend}
            clinicalPayload={clinicalPayload}
            clinicalResult={clinicalResult}
            mriFile={mriFile}
            mriResult={mriResult}
            onCombinedUpdate={(c, m) => {
              setClinicalResult(c);
              setMriResult(m);
            }}
            onNavigate={setActivePage}
          />
        )}

        {activePage === 'performance' && (
          <ModelPerformancePage
            health={health}
            checkingHealth={checkingHealth}
            healthError={healthError}
            modelsInfo={modelsInfo}
            loadingModels={loadingModels}
            modelsError={modelsError}
            onRefreshAll={refreshBackend}
          />
        )}

        {activePage === 'methodology' && <MethodologyPage />}

        {activePage === 'about' && <AboutPage onNavigate={setActivePage} />}
      </main>

      <Footer onNavigate={setActivePage} />
    </div>
  );
}
