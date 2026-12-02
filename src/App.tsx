/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import { CodeExplorerView } from './components/CodeExplorerView';
import { ConfiguratorView } from './components/ConfiguratorView';
import { DeploymentGuideView } from './components/DeploymentGuideView';
import { Header } from './components/Header';
import { SimulatorView } from './components/SimulatorView';
import { AppTab, DEFAULT_CONFIG, StackConfig } from './types/stack';
import { downloadBundleZip, generateAllFiles } from './utils/generators';

const STORAGE_KEY = 'turbogram_studio_config_v1';
const THEME_KEY = 'turbogram_studio_dark_v1';

function loadInitialConfig(): StackConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CONFIG;
    return { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('configurator');
  const [config, setConfig] = useState<StackConfig>(loadInitialConfig);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [isZipping, setIsZipping] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_KEY, String(darkMode));
    } catch {
      // Ignorar errores de almacenamiento
    }
  }, [darkMode]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Ignorar errores de almacenamiento
    }
  }, [config]);

  const generatedFiles = useMemo(() => generateAllFiles(config), [config]);

  const handlePatchConfig = (patch: Partial<StackConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  };

  const handleResetConfig = () => {
    setConfig(DEFAULT_CONFIG);
  };

  const handleDownloadZip = async () => {
    setIsZipping(true);
    try {
      await downloadBundleZip(generatedFiles);
    } finally {
      setIsZipping(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onDownloadZip={handleDownloadZip}
        isZipping={isZipping}
      />

      <main className="flex-1">
        {activeTab === 'configurator' && (
          <ConfiguratorView
            config={config}
            onChange={handlePatchConfig}
            onReset={handleResetConfig}
            darkMode={darkMode}
            onToggleDark={() => setDarkMode((d) => !d)}
            onGoToSimulator={() => setActiveTab('simulator')}
            onGoToCode={() => setActiveTab('code')}
          />
        )}

        {activeTab === 'simulator' && <SimulatorView config={config} />}

        {activeTab === 'code' && (
          <CodeExplorerView
            config={config}
            files={generatedFiles}
            onDownloadZip={handleDownloadZip}
            isZipping={isZipping}
          />
        )}

        {activeTab === 'guide' && (
          <DeploymentGuideView config={config} onDownloadZip={handleDownloadZip} />
        )}
      </main>
    </div>
  );
}
