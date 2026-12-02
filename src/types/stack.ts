export type LlmProvider = 'openai' | 'deepseek' | 'gemini' | 'moonshot' | 'ollama';
export type VideoSource = 'local' | 'pexels' | 'pixabay';
export type ScriptMode = 'manual' | 'llm';
export type VideoAspect = '9:16' | '16:9' | '1:1';
export type SubtitleProvider = 'edge' | 'whisper';
export type DeploymentTarget = 'single_container' | 'docker_compose';
export type AppTab = 'configurator' | 'simulator' | 'code' | 'guide';

export interface StackConfig {
  // 1. Bot & Kurigram MTProto
  sessionName: string;
  useFastCrypto: boolean;
  whitelistEnabled: boolean;
  allowedUserIds: string;
  showUploadProgress: boolean;
  interactiveConsoleSetup: boolean;

  // 2. Strict Single-Process Concurrency
  maxConcurrentTasks: 1;
  maxQueuedTasks: 0;
  renderTimeoutSeconds: number;
  pollIntervalSeconds: number;
  busyRejectionMessage: string;

  // 3. Two-Step Flow
  scriptMode: ScriptMode;
  paragraphNumber: number;
  allowManualScriptEdit: boolean;
  includeVideoTerms: boolean;

  // 4. MoneyPrinterTurbo Engine
  llmProvider: LlmProvider;
  llmModelName: string;
  videoSource: VideoSource;
  videoLanguage: 'es' | 'en';
  videoAspect: VideoAspect;
  voiceName: string;
  subtitleEnabled: boolean;
  subtitleProvider: SubtitleProvider;
  clipDurationSeconds: number;

  // 5. Docker, Security & Cleanup
  deploymentTarget: DeploymentTarget;
  apiInternalPort: number;
  exposeApiPort: boolean;
  requireApiKey: boolean;
  memoryLimitGb: number;
  autoCleanupTasks: boolean;
  shareStorageVolume: boolean;
  useLocalTmpDir: boolean;
}

export const DEFAULT_CONFIG: StackConfig = {
  sessionName: 'turbogram_bot',
  useFastCrypto: true,
  whitelistEnabled: true,
  allowedUserIds: '123456789',
  showUploadProgress: true,
  interactiveConsoleSetup: true,

  maxConcurrentTasks: 1,
  maxQueuedTasks: 0,
  renderTimeoutSeconds: 900,
  pollIntervalSeconds: 4,
  busyRejectionMessage:
    'Ya hay un video generándose en este momento. Espera a que termine y se envíe antes de pedir el siguiente.',

  scriptMode: 'manual',
  paragraphNumber: 3,
  allowManualScriptEdit: true,
  includeVideoTerms: true,

  llmProvider: 'deepseek',
  llmModelName: 'deepseek-chat',
  videoSource: 'local',
  videoLanguage: 'es',
  videoAspect: '9:16',
  voiceName: 'es-ES-AlvaroNeural',
  subtitleEnabled: true,
  subtitleProvider: 'edge',
  clipDurationSeconds: 5,

  deploymentTarget: 'single_container',
  apiInternalPort: 8080,
  exposeApiPort: false,
  requireApiKey: true,
  memoryLimitGb: 4,
  autoCleanupTasks: true,
  shareStorageVolume: true,
  useLocalTmpDir: true,
};

export interface PresetProfile {
  id: string;
  label: string;
  description: string;
  patch: Partial<StackConfig>;
}

export const STACK_PRESETS: PresetProfile[] = [
  {
    id: 'plugged-host',
    label: 'Plugged Host (Sin APIs externas)',
    description: 'Guion manual pegado en Telegram + clips locales enviados al bot. Solo pide claves de Telegram.',
    patch: {
      deploymentTarget: 'single_container',
      scriptMode: 'manual',
      videoSource: 'local',
      subtitleProvider: 'edge',
      memoryLimitGb: 4,
      videoAspect: '9:16',
      autoCleanupTasks: true,
      useFastCrypto: true,
      useLocalTmpDir: true,
    },
  },
  {
    id: 'vps-4gb',
    label: 'VPS con Docker + Pexels (4 GB)',
    description: 'Docker Compose multi-contenedor con guiones LLM, Pexels y subtítulos Edge-TTS.',
    patch: {
      deploymentTarget: 'docker_compose',
      scriptMode: 'llm',
      videoSource: 'pexels',
      subtitleProvider: 'edge',
      memoryLimitGb: 4,
      videoAspect: '9:16',
      autoCleanupTasks: true,
      useFastCrypto: true,
    },
  },
  {
    id: 'hq-whisper',
    label: 'Alta Precisión 8 GB+',
    description: 'Alineación con Whisper local y límite de contenedor de 8 GB.',
    patch: {
      subtitleProvider: 'whisper',
      memoryLimitGb: 8,
      videoAspect: '9:16',
      autoCleanupTasks: true,
      useFastCrypto: true,
    },
  },
  {
    id: 'local-ollama',
    label: '100% Local con Ollama',
    description: 'Guiones generados en local sin depender de APIs externas de LLM.',
    patch: {
      llmProvider: 'ollama',
      llmModelName: 'qwen2.5:7b',
      subtitleProvider: 'edge',
      memoryLimitGb: 8,
      exposeApiPort: true,
    },
  },
];

export interface GeneratedFile {
  path: string;
  language: 'yaml' | 'python' | 'toml' | 'dockerfile' | 'plaintext' | 'markdown';
  summary: string;
  content: string;
}

export interface ApiLogEntry {
  id: string;
  timestamp: string;
  method: 'POST' | 'GET' | 'DELETE' | 'MTPROTO' | 'LOCK';
  endpoint: string;
  status: string;
  detail: string;
  tone: 'neutral' | 'success' | 'warning' | 'danger';
}

export type SimPhase =
  | 'idle'
  | 'generating_script'
  | 'awaiting_approval'
  | 'editing_script'
  | 'rendering_video'
  | 'uploading_mtproto'
  | 'cleaning_up'
  | 'completed';

export interface TelegramSimMessage {
  id: string;
  sender: 'user' | 'bot';
  text: string;
  timestamp: string;
  edited?: boolean;
  inlineButtons?: Array<{
    id: 'approve' | 'regenerate' | 'edit' | 'cancel';
    label: string;
  }>;
  videoAttachment?: {
    filename: string;
    sizeMb: number;
    durationSec: number;
    aspect: VideoAspect;
    title: string;
  };
}
