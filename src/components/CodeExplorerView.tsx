import { useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode2, FolderArchive, KeyRound } from 'lucide-react';
import { GeneratedFile, StackConfig } from '../types/stack';
import { downloadSingleFile } from '../utils/generators';

interface CodeExplorerViewProps {
  config: StackConfig;
  files: GeneratedFile[];
  onDownloadZip: () => void;
  isZipping: boolean;
}

export function CodeExplorerView({
  config,
  files,
  onDownloadZip,
  isZipping,
}: CodeExplorerViewProps) {
  const [selectedPath, setSelectedPath] = useState<string>(files[0]?.path || 'start.sh');
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const activeFile = useMemo(
    () => files.find((f) => f.path === selectedPath) || files[0],
    [files, selectedPath]
  );

  const handleCopy = async (file: GeneratedFile) => {
    try {
      await navigator.clipboard.writeText(file.content);
      setCopiedPath(file.path);
      window.setTimeout(() => setCopiedPath(null), 1800);
    } catch {
      // Fallback silencioso si el navegador bloquea el portapapeles
    }
  };

  const lines = activeFile.content.split('\n');

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Código Generado y Paquete Desplegable
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            <span>
              {files.length} archivos listos para{' '}
              {config.deploymentTarget === 'single_container'
                ? 'panel.plugged.host (main.py)'
                : 'Docker Compose'}
            </span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>Sin secretos incrustados</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span className="font-mono text-xs">kurigram{config.useFastCrypto ? '[fast]' : ''}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={onDownloadZip}
          disabled={isZipping}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FolderArchive className="w-4 h-4" />
          <span>{isZipping ? 'Empaquetando...' : 'Descargar paquete completo (.zip)'}</span>
        </button>
      </div>

      <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <KeyRound className="w-4 h-4 shrink-0 mt-0.5 text-sky-600 dark:text-sky-400" />
          <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-300">
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {config.interactiveConsoleSetup
                ? 'Credenciales que te pedirá la consola al arrancar:'
                : 'Variables que debes rellenar tras descargar:'}
            </span>{' '}
            <span className="font-mono text-xs">TELEGRAM_API_ID</span>,{' '}
            <span className="font-mono text-xs">TELEGRAM_API_HASH</span> y{' '}
            <span className="font-mono text-xs">TELEGRAM_BOT_TOKEN</span>
            {config.videoSource !== 'local' || (config.scriptMode === 'llm' && config.llmProvider !== 'ollama') ? (
              <>
                {' '}más tu clave de{' '}
                {config.videoSource !== 'local' && (
                  <span className="font-semibold">{config.videoSource} (gratuita)</span>
                )}
                {config.videoSource !== 'local' && config.scriptMode === 'llm' && config.llmProvider !== 'ollama' && ' y '}
                {config.scriptMode === 'llm' && config.llmProvider !== 'ollama' && (
                  <span className="font-semibold">{config.llmProvider}</span>
                )}
              </>
            ) : (
              ' (sin claves externas de Pexels ni de LLM)'
            )}
            .
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[290px_1fr] gap-6 items-start">
        <aside className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
            Estructura del paquete
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {files.map((file) => {
              const isSelected = file.path === activeFile.path;
              const byteSize = new Blob([file.content]).size;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedPath(file.path)}
                  className={`w-full px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileCode2 className="w-4 h-4 shrink-0 text-slate-400" />
                    <span className="text-xs font-mono font-medium truncate">{file.path}</span>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                    {(byteSize / 1024).toFixed(1)} KB
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-mono font-semibold text-slate-900 dark:text-slate-100 truncate">
                {activeFile.path}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {activeFile.summary}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleCopy(activeFile)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                {copiedPath === activeFile.path ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => downloadSingleFile(activeFile)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Guardar archivo</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[620px] bg-slate-950 text-slate-100 p-4 font-mono text-xs leading-6">
            <table className="w-full border-collapse">
              <tbody>
                {lines.map((line, index) => (
                  <tr key={index} className="hover:bg-slate-900/80">
                    <td className="select-none pr-4 text-right text-slate-500 tabular-nums w-10 align-top">
                      {index + 1}
                    </td>
                    <td className="whitespace-pre text-slate-100">{line || ' '}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
