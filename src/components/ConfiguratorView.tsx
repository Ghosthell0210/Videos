import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Cpu,
  HardDrive,
  Lock,
  MessageSquareText,
  Moon,
  RotateCcw,
  Sun,
} from 'lucide-react';
import {
  DeploymentTarget,
  LlmProvider,
  STACK_PRESETS,
  ScriptMode,
  StackConfig,
  SubtitleProvider,
  VideoAspect,
  VideoSource,
} from '../types/stack';

type ConfigSection = 'telegram' | 'concurrency' | 'workflow' | 'engine' | 'docker';

interface ConfiguratorViewProps {
  config: StackConfig;
  onChange: (patch: Partial<StackConfig>) => void;
  onReset: () => void;
  darkMode: boolean;
  onToggleDark: () => void;
  onGoToSimulator: () => void;
  onGoToCode: () => void;
}

const SECTIONS: Array<{ id: ConfigSection; label: string; icon: typeof Bot }> = [
  { id: 'telegram', label: 'Bot y MTProto', icon: Bot },
  { id: 'concurrency', label: 'Bloqueo 1/1', icon: Lock },
  { id: 'workflow', label: 'Flujo 2 Pasos', icon: MessageSquareText },
  { id: 'engine', label: 'Motor Video y LLM', icon: Cpu },
  { id: 'docker', label: 'Plugged Host y Disco', icon: HardDrive },
];

const LLM_DEFAULTS: Record<LlmProvider, string> = {
  deepseek: 'deepseek-chat',
  openai: 'gpt-4o-mini',
  gemini: 'gemini-2.5-flash',
  moonshot: 'moonshot-v1-8k',
  ollama: 'qwen2.5:7b',
};

const VOICE_OPTIONS: Record<'es' | 'en', Array<{ value: string; label: string }>> = {
  es: [
    { value: 'es-ES-AlvaroNeural', label: 'Álvaro (España · Masculina)' },
    { value: 'es-ES-ElviraNeural', label: 'Elvira (España · Femenina)' },
    { value: 'es-MX-DaliaNeural', label: 'Dalia (México · Femenina)' },
    { value: 'es-MX-JorgeNeural', label: 'Jorge (México · Masculina)' },
    { value: 'es-AR-TomasNeural', label: 'Tomás (Argentina · Masculina)' },
  ],
  en: [
    { value: 'en-US-AriaNeural', label: 'Aria (EE. UU. · Femenina)' },
    { value: 'en-US-GuyNeural', label: 'Guy (EE. UU. · Masculina)' },
    { value: 'en-GB-RyanNeural', label: 'Ryan (Reino Unido · Masculina)' },
  ],
};

export function ConfiguratorView({
  config,
  onChange,
  onReset,
  darkMode,
  onToggleDark,
  onGoToSimulator,
  onGoToCode,
}: ConfiguratorViewProps) {
  const [activeSection, setActiveSection] = useState<ConfigSection>('telegram');

  const currentSectionObj = SECTIONS.find((s) => s.id === activeSection)!;

  const warnings: string[] = [];
  if (config.subtitleProvider === 'whisper' && config.memoryLimitGb < 6) {
    warnings.push(
      `Whisper local junto a FFmpeg puede superar ${config.memoryLimitGb} GB de RAM. Se recomienda asignar al menos 6-8 GB o usar Edge-TTS.`
    );
  }
  if (config.whitelistEnabled && !config.allowedUserIds.trim()) {
    warnings.push(
      'La lista blanca está activa pero no hay ningún ID numérico configurado; el bot rechazará a todos los usuarios hasta que añadas al menos uno en .env.'
    );
  }
  if (config.exposeApiPort && !config.requireApiKey) {
    warnings.push(
      'Exponer el puerto 8080 sin api_key deja la API de MoneyPrinterTurbo sin autenticación.'
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 mb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1">
            <span>Configuración</span>
            <span aria-hidden="true">/</span>
            <span className="text-slate-700 dark:text-slate-200 font-medium">
              {currentSectionObj.label}
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Arquitectura MoneyPrinterTurbo + Kurigram MTProto
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            <span>
              {config.deploymentTarget === 'single_container'
                ? 'Plugged Host (Contenedor único)'
                : 'Docker Compose (VPS)'}
            </span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>MTProto hasta 2 GB</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span className="tabular-nums">Bloqueo estricto 1/1</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>{config.autoCleanupTasks ? 'Auto-limpieza activa' : 'Limpieza manual'}</span>
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onToggleDark}
            aria-label={darkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{darkMode ? 'Claro' : 'Oscuro'}</span>
          </button>

          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restablecer</span>
          </button>

          <button
            type="button"
            onClick={onGoToSimulator}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 hover:bg-sky-100 dark:hover:bg-sky-900/60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Probar en simulador</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-6 items-start">
        <aside className="space-y-6">
          <nav aria-label="Secciones de configuración" className="space-y-1">
            {SECTIONS.map((sec) => {
              const Icon = sec.icon;
              const active = activeSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setActiveSection(sec.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors text-left cursor-pointer ${
                    active
                      ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 border border-transparent'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{sec.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
            <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2.5">
              Perfiles rápidos de servidor
            </h2>
            <div className="space-y-2">
              {STACK_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onChange(preset.patch)}
                  className="w-full text-left p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-300 dark:hover:border-sky-700 transition-colors cursor-pointer"
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {preset.label}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                    {preset.description}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </aside>

        <section className="space-y-5">
          {warnings.length > 0 && (
            <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 space-y-1.5">
              {warnings.map((w, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-2.5 text-xs sm:text-sm text-amber-900 dark:text-amber-200"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            {activeSection === 'telegram' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    Cliente Kurigram MTProto (Límite de 2 GB)
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                    Conecta el bot directamente por protocolo MTProto usando <span className="font-mono text-xs">api_id</span> y <span className="font-mono text-xs">api_hash</span> para evitar la restricción de 50 MB sin levantar contenedores extra.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div>
                    <label
                      htmlFor="sessionName"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Nombre de sesión MTProto
                    </label>
                    <input
                      id="sessionName"
                      type="text"
                      value={config.sessionName}
                      onChange={(e) =>
                        onChange({ sessionName: e.target.value.replace(/[^a-zA-Z0-9_-]/g, '') || 'turbogram_bot' })
                      }
                      className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600"
                    />
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Se guarda en <span className="font-mono">./bot_session</span> para no perder la sesión al reiniciar Docker.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="allowedUserIds"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      IDs de Telegram autorizados (separados por coma)
                    </label>
                    <input
                      id="allowedUserIds"
                      type="text"
                      disabled={!config.whitelistEnabled}
                      value={config.allowedUserIds}
                      onChange={(e) => onChange({ allowedUserIds: e.target.value })}
                      placeholder="123456789, 987654321"
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-sky-600"
                    />
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Obtén tu ID numérico con <span className="font-mono">@userinfobot</span>.
                    </p>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.whitelistEnabled}
                      onChange={(e) => onChange({ whitelistEnabled: e.target.checked })}
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-600"
                    />
                    <div>
                      <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                        Restringir acceso mediante lista blanca (Recomendado)
                      </span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">
                        Evita que desconocidos consuman tu CPU o créditos de LLM si encuentran el alias del bot.
                      </span>
                    </div>
                  </label>

                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.useFastCrypto}
                      onChange={(e) => onChange({ useFastCrypto: e.target.checked })}
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-600"
                    />
                    <div>
                      <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                        Activar aceleración criptográfica <span className="font-mono text-xs">kurigram[fast]</span>
                      </span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">
                        Acelera notablemente la subida MTProto de archivos mayores a 50 MB usando kuricrypt y uvloop.
                      </span>
                    </div>
                  </label>

                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.showUploadProgress}
                      onChange={(e) => onChange({ showUploadProgress: e.target.checked })}
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-600"
                    />
                    <div>
                      <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                        Mostrar progreso porcentual durante la subida MTProto
                      </span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">
                        Edita el mensaje en tiempo real cada ~12% indicando MB subidos y porcentaje completado.
                      </span>
                    </div>
                  </label>

                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.interactiveConsoleSetup}
                      onChange={(e) => onChange({ interactiveConsoleSetup: e.target.checked })}
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-600"
                    />
                    <div>
                      <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                        Pedir credenciales en consola al primer arranque (Recomendado)
                      </span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">
                        Si falta <span className="font-mono text-xs">.env</span> o quedan claves sin rellenar, la consola de <span className="font-mono text-xs">panel.plugged.host</span> las solicitará y guardará automáticamente.
                      </span>
                    </div>
                  </label>
                </div>
              </div>
            )}

            {activeSection === 'concurrency' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    Bloqueo Estricto de 1 Proceso Activo
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                    Se combina <span className="font-mono text-xs">asyncio.Lock()</span> en el bot con <span className="font-mono text-xs">max_concurrent_tasks = 1</span> y <span className="font-mono text-xs">max_queued_tasks = 0</span> en FastAPI para rechazar pedidos simultáneos.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-3 px-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Tareas simultáneas en API
                    </div>
                    <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                      max_concurrent_tasks = 1
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Cola en espera permitida
                    </div>
                    <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                      max_queued_tasks = 0
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div>
                    <label
                      htmlFor="renderTimeout"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Timeout de seguridad del bloqueo (segundos)
                    </label>
                    <input
                      id="renderTimeout"
                      type="number"
                      min={180}
                      max={3600}
                      step={60}
                      value={config.renderTimeoutSeconds}
                      onChange={(e) =>
                        onChange({ renderTimeoutSeconds: Math.max(180, Number(e.target.value) || 900) })
                      }
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600"
                    />
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Evita bloqueos permanentes si FFmpeg o Whisper se quedan colgados.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="pollInterval"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Intervalo de consulta al estado (segundos)
                    </label>
                    <input
                      id="pollInterval"
                      type="number"
                      min={2}
                      max={15}
                      value={config.pollIntervalSeconds}
                      onChange={(e) =>
                        onChange({
                          pollIntervalSeconds: Math.min(15, Math.max(2, Number(e.target.value) || 4)),
                        })
                      }
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600"
                    />
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Frecuencia con la que el bot consulta <span className="font-mono">/api/v1/tasks/&#123;id&#125;</span>.
                    </p>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="busyMessage"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Mensaje de rechazo inmediato cuando el bot está ocupado
                  </label>
                  <textarea
                    id="busyMessage"
                    rows={3}
                    value={config.busyRejectionMessage}
                    onChange={(e) => onChange({ busyRejectionMessage: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600"
                  />
                </div>
              </div>
            )}

            {activeSection === 'workflow' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    Origen del Guion y Revisión Previa
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                    {config.scriptMode === 'manual'
                      ? 'Pega directamente en Telegram el guion que redactes con cualquier IA (sin API de DeepSeek/OpenAI) y confírmalo antes de renderizar.'
                      : 'Antes de adquirir el bloqueo de renderizado, el bot pide el texto a POST /api/v1/scripts y espera tu confirmación con botones en línea.'}
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Modo de creación del guion
                  </label>
                  <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                    {(
                      [
                        { id: 'manual', label: 'Guion manual en Telegram (Sin API LLM)' },
                        { id: 'llm', label: 'Automático con API LLM' },
                      ] as Array<{ id: ScriptMode; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChange({ scriptMode: opt.id })}
                        className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                          config.scriptMode === opt.id
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {config.scriptMode === 'llm' && (
                  <div>
                    <label
                      htmlFor="paragraphNumber"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Párrafos sugeridos por guion
                    </label>
                    <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                      {[2, 3, 4, 5].map((num) => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => onChange({ paragraphNumber: num })}
                          className={`px-3.5 py-1.5 text-xs font-medium font-mono tabular-nums rounded-md transition-colors cursor-pointer ${
                            config.paragraphNumber === num
                              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                          }`}
                        >
                          {num} párrafos
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.allowManualScriptEdit}
                      onChange={(e) => onChange({ allowManualScriptEdit: e.target.checked })}
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-600"
                    />
                    <div>
                      <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                        Incluir botón «Editar Guion» para reescribir el texto en el chat
                      </span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">
                        Permite corregir palabras clave o tono manualmente enviando un mensaje antes de aprobar el renderizado.
                      </span>
                    </div>
                  </label>

                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.includeVideoTerms}
                      onChange={(e) => onChange({ includeVideoTerms: e.target.checked })}
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-600"
                    />
                    <div>
                      <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                        Reutilizar palabras clave sugeridas (<span className="font-mono text-xs">video_terms</span>)
                      </span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">
                        Envía los términos de búsqueda en inglés generados en el paso 1 para mejorar la precisión de Pexels/Pixabay.
                      </span>
                    </div>
                  </label>
                </div>
              </div>
            )}

            {activeSection === 'engine' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    Motor de MoneyPrinterTurbo (LLM, Voz y Video)
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                    Define los parámetros que se escriben en <span className="font-mono text-xs">config.toml</span> y en la petición a <span className="font-mono text-xs">POST /api/v1/videos</span>.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div>
                    <label
                      htmlFor="llmProvider"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Proveedor LLM para guiones {config.scriptMode === 'manual' ? '(Opcional en modo manual)' : ''}
                    </label>
                    <select
                      id="llmProvider"
                      disabled={config.scriptMode === 'manual'}
                      value={config.llmProvider}
                      onChange={(e) => {
                        const next = e.target.value as LlmProvider;
                        onChange({ llmProvider: next, llmModelName: LLM_DEFAULTS[next] });
                      }}
                      className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-sky-600"
                    >
                      <option value="deepseek">DeepSeek (Económico y rápido)</option>
                      <option value="openai">OpenAI (GPT-4o / GPT-4o-mini)</option>
                      <option value="gemini">Google Gemini</option>
                      <option value="moonshot">Moonshot / Kimi</option>
                      <option value="ollama">Ollama (Local en servidor)</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="llmModelName"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Modelo LLM
                    </label>
                    <input
                      id="llmModelName"
                      type="text"
                      disabled={config.scriptMode === 'manual'}
                      value={config.llmModelName}
                      onChange={(e) => onChange({ llmModelName: e.target.value })}
                      className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-sky-600"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Idioma y voz Edge-TTS (Gratuita)
                    </label>
                    <div className="flex gap-2">
                      <select
                        aria-label="Idioma del guion"
                        value={config.videoLanguage}
                        onChange={(e) => {
                          const lang = e.target.value as 'es' | 'en';
                          onChange({
                            videoLanguage: lang,
                            voiceName: VOICE_OPTIONS[lang][0].value,
                          });
                        }}
                        className="w-24 px-2.5 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600"
                      >
                        <option value="es">ES</option>
                        <option value="en">EN</option>
                      </select>
                      <select
                        aria-label="Voz narrativa"
                        value={config.voiceName}
                        onChange={(e) => onChange({ voiceName: e.target.value })}
                        className="flex-1 px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600"
                      >
                        {VOICE_OPTIONS[config.videoLanguage].map((v) => (
                          <option key={v.value} value={v.value}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Origen de clips de fondo
                    </label>
                    <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                      {(
                        [
                          { id: 'local', label: 'Local / Telegram' },
                          { id: 'pixabay', label: 'Pixabay (Gratis)' },
                          { id: 'pexels', label: 'Pexels (Clave previa)' },
                        ] as Array<{ id: VideoSource; label: string }>
                      ).map((src) => (
                        <button
                          key={src.id}
                          type="button"
                          onClick={() => onChange({ videoSource: src.id })}
                          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                            config.videoSource === src.id
                              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                          }`}
                        >
                          {src.label}
                        </button>
                      ))}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                      {config.videoSource === 'local'
                        ? 'Sin API key: envía videos .mp4 directamente al chat del bot y se guardan en ./materials.'
                        : config.videoSource === 'pixabay'
                        ? 'API gratuita y al instante en pixabay.com/api/docs/ (crea cuenta y copia tu clave "key").'
                        : 'Pexels pausó la emisión de nuevas API keys; úsalo solo si ya tienes una clave previa, o cambia a Pixabay / Local.'}
                    </p>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Formato / Relación de aspecto
                    </label>
                    <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                      {(['9:16', '16:9', '1:1'] as VideoAspect[]).map((aspect) => (
                        <button
                          key={aspect}
                          type="button"
                          onClick={() => onChange({ videoAspect: aspect })}
                          className={`px-3.5 py-1.5 text-xs font-medium font-mono tabular-nums rounded-md transition-colors cursor-pointer ${
                            config.videoAspect === aspect
                              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                          }`}
                        >
                          {aspect}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Motor de subtítulos
                    </label>
                    <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                      {(['edge', 'whisper'] as SubtitleProvider[]).map((sub) => (
                        <button
                          key={sub}
                          type="button"
                          onClick={() => onChange({ subtitleProvider: sub })}
                          className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                            config.subtitleProvider === sub
                              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                          }`}
                        >
                          {sub === 'edge' ? 'Edge (Bajo consumo RAM)' : 'Whisper (Alta precisión)'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeSection === 'docker' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    Entorno de Despliegue (Plugged Host / Docker) y Disco
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                    Adapta los archivos exportados según despliegues en un contenedor único tipo panel Pterodactyl (Plugged Host) o en un VPS con Docker Compose.
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Modo de despliegue exportado
                  </label>
                  <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                    {(
                      [
                        { id: 'single_container', label: 'Plugged Host / Pterodactyl (start.sh)' },
                        { id: 'docker_compose', label: 'VPS con Docker Compose' },
                      ] as Array<{ id: DeploymentTarget; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChange({ deploymentTarget: opt.id })}
                        className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                          config.deploymentTarget === opt.id
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                    {config.deploymentTarget === 'single_container'
                      ? 'Genera main.py, requirements.txt y start.sh para arrancar FastAPI en 127.0.0.1 y bot.py juntos en /home/container.'
                      : 'Genera docker-compose.yml y bot/Dockerfile con red privada aislada y volúmenes compartidos.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div>
                    <label
                      htmlFor="memoryLimitGb"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Memoria RAM disponible / límite (GB)
                    </label>
                    <input
                      id="memoryLimitGb"
                      type="number"
                      min={2}
                      max={32}
                      value={config.memoryLimitGb}
                      onChange={(e) =>
                        onChange({ memoryLimitGb: Math.min(32, Math.max(2, Number(e.target.value) || 4)) })
                      }
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="apiPort"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Puerto interno de FastAPI
                    </label>
                    <input
                      id="apiPort"
                      type="number"
                      min={1024}
                      max={65535}
                      value={config.apiInternalPort}
                      onChange={(e) =>
                        onChange({ apiInternalPort: Number(e.target.value) || 8080 })
                      }
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
                  {config.deploymentTarget === 'docker_compose' && (
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={config.shareStorageVolume}
                        onChange={(e) => onChange({ shareStorageVolume: e.target.checked })}
                        className="mt-1 h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-600"
                      />
                      <div>
                        <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                          Montar volumen compartido <span className="font-mono text-xs">./storage</span> entre API y bot (Recomendado)
                        </span>
                        <span className="block text-xs text-slate-500 dark:text-slate-400">
                          Permite al bot leer el MP4 final directo del disco sin descargarlo por HTTP dentro de Docker.
                        </span>
                      </div>
                    </label>
                  )}

                  {config.deploymentTarget === 'single_container' && (
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={config.useLocalTmpDir}
                        onChange={(e) => onChange({ useLocalTmpDir: e.target.checked })}
                        className="mt-1 h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-600"
                      />
                      <div>
                        <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                          Usar carpeta local <span className="font-mono text-xs">./.tmp</span> como <span className="font-mono text-xs">TMPDIR</span> (Recomendado en Plugged Host)
                        </span>
                        <span className="block text-xs text-slate-500 dark:text-slate-400">
                          Evita el error <span className="font-mono text-xs">No space left on device</span> al descomprimir paquetes en el <span className="font-mono text-xs">/tmp</span> en RAM de Pterodactyl.
                        </span>
                      </div>
                    </label>
                  )}

                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.autoCleanupTasks}
                      onChange={(e) => onChange({ autoCleanupTasks: e.target.checked })}
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-600"
                    />
                    <div>
                      <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                        Eliminar carpeta temporal <span className="font-mono text-xs">storage/tasks/&#123;task_id&#125;</span> tras enviar
                      </span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">
                        Mantiene el disco limpio borrando clips intermedios y el MP4 una vez subido a Telegram.
                      </span>
                    </div>
                  </label>

                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.requireApiKey}
                      onChange={(e) => onChange({ requireApiKey: e.target.checked })}
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-600"
                    />
                    <div>
                      <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                        Exigir cabecera <span className="font-mono text-xs">X-API-Key</span> entre el bot y FastAPI
                      </span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">
                        Protege las rutas de MoneyPrinterTurbo incluso en localhost.
                      </span>
                    </div>
                  </label>

                  {config.deploymentTarget === 'docker_compose' && (
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={config.exposeApiPort}
                        onChange={(e) => onChange({ exposeApiPort: e.target.checked })}
                        className="mt-1 h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-600"
                      />
                      <div>
                        <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                          Publicar puerto en <span className="font-mono text-xs">127.0.0.1:{config.apiInternalPort}</span> para depuración local
                        </span>
                        <span className="block text-xs text-slate-500 dark:text-slate-400">
                          Déjalo desactivado en producción si solo usarás el bot de Telegram.
                        </span>
                      </div>
                    </label>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Plantillas sincronizadas en tiempo real
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Todos tus cambios ya están reflejados en <span className="font-mono">bot.py</span>, <span className="font-mono">docker-compose.yml</span> y <span className="font-mono">config.toml</span>.
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={onGoToCode}
                className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                Inspeccionar archivos
              </button>
              <button
                type="button"
                onClick={onGoToSimulator}
                className="px-4 py-2 text-xs font-medium text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                Simular flujo completo
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
