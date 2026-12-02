import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Film,
  Lock,
  LockOpen,
  RotateCcw,
  Send,
  ShieldAlert,
  Zap,
} from 'lucide-react';
import {
  ApiLogEntry,
  SimPhase,
  StackConfig,
  TelegramSimMessage,
} from '../types/stack';

interface SimulatorViewProps {
  config: StackConfig;
}

const SAMPLE_TOPICS = [
  '3 curiosidades reales sobre el océano profundo',
  'Por qué los aviones comerciales vuelan a 11 km de altura',
  'Hábitos rápidos para concentrarse mejor al programar',
];

const SAMPLE_MANUAL_SCRIPTS = [
  '# Misterios del océano\n¿Sabías que conocemos mejor la superficie de Marte que el fondo de nuestros propios océanos? A más de cuatro mil metros de profundidad la presión aplastaría un coche en segundos, pero allí habitan criaturas capaces de fabricar su propia luz.',
  '# Truco de concentración\nSi te cuesta concentrarte al estudiar o trabajar, prueba la regla de los diez minutos: empieza una sola tarea con el móvil en otra habitación y verás cómo la resistencia inicial desaparece por completo.',
];

function nowTime(): string {
  const d = new Date();
  return d.toLocaleTimeString('es-ES', { hour12: false });
}

function buildSimulatedScript(topic: string, paragraphs: number, lang: 'es' | 'en'): string {
  if (lang === 'en') {
    const blocks = [
      `Did you know that ${topic.toLowerCase()} hides an unexpected engineering truth?`,
      `When you break down the core mechanism step by step, small design choices multiply efficiency dramatically.`,
      `Most people overlook the hidden constraint behind the scenes until real load hits the system.`,
      `By applying a disciplined workflow from day one, you eliminate bottlenecks before they scale.`,
      `Save this breakdown and share it with someone building automated pipelines today.`,
    ];
    return blocks.slice(0, paragraphs).join('\n\n');
  }

  const blocks = [
    `¿Sabías que detrás de «${topic}» existe un detalle que casi nadie tiene en cuenta?`,
    `Cuando analizas cómo funciona paso a paso, descubres que una decisión simple cambia por completo el resultado final.`,
    `El verdadero problema aparece cuando intentas escalar sin controlar los recursos ni validar cada etapa a tiempo.`,
    `Aplicar un flujo ordenado con límites claros evita fallos silenciosos y mantiene todo funcionando con estabilidad.`,
    `Guarda esta idea y ponla a prueba hoy mismo en tu próximo proyecto.`,
  ];
  return blocks.slice(0, paragraphs).join('\n\n');
}

function buildSimulatedTerms(topic: string): string[] {
  const lower = topic.toLowerCase();
  if (lower.includes('océano') || lower.includes('oceano')) {
    return ['deep ocean', 'underwater light', 'submarine exploration', 'marine life'];
  }
  if (lower.includes('avión') || lower.includes('avion')) {
    return ['commercial airplane', 'clouds sky', 'cockpit view', 'aviation'];
  }
  return ['modern workspace', 'server rack', 'coding screen', 'minimalist technology'];
}

export function SimulatorView({ config }: SimulatorViewProps) {
  const [phase, setPhase] = useState<SimPhase>('idle');
  const [lockOwnerTaskId, setLockOwnerTaskId] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [inputText, setInputText] = useState('');
  const [editingDraftMsgId, setEditingDraftMsgId] = useState<string | null>(null);
  const [draftSubject, setDraftSubject] = useState('');
  const [draftScript, setDraftScript] = useState('');
  const [draftTerms, setDraftTerms] = useState<string[]>([]);
  const [messages, setMessages] = useState<TelegramSimMessage[]>([
    {
      id: 'welcome',
      sender: 'bot',
      timestamp: nowTime(),
      text:
        config.scriptMode === 'manual'
          ? 'Listo para probar el flujo en modo guion manual (sin API LLM).\n\n' +
            '1. Pega tu guion directo (opcional: primera línea # Título).\n' +
            '2. Revisa, edita o aprueba el texto con los botones en línea.\n' +
            '3. Mientras el bloqueo 1/1 esté activo, prueba «Simular pedido concurrente» para verificar el rechazo inmediato.'
          : 'Listo para probar el flujo configurado.\n\n' +
            '1. Envíame un tema para generar primero el guion.\n' +
            '2. Revisa, edita o aprueba el texto con los botones en línea.\n' +
            '3. Mientras el bloqueo 1/1 esté activo, prueba «Simular pedido concurrente» para verificar el rechazo inmediato.',
    },
  ]);
  const [logs, setLogs] = useState<ApiLogEntry[]>([]);

  const timersRef = useRef<number[]>([]);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const clearTimers = () => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
  };

  useEffect(() => {
    return () => clearTimers();
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    if (!lockOwnerTaskId) {
      setElapsedSec(0);
      return;
    }
    const interval = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [lockOwnerTaskId]);

  const appendLog = (entry: Omit<ApiLogEntry, 'id' | 'timestamp'>) => {
    setLogs((prev) => [
      {
        ...entry,
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: nowTime(),
      },
      ...prev.slice(0, 29),
    ]);
  };

  const resetSimulation = () => {
    clearTimers();
    setPhase('idle');
    setLockOwnerTaskId(null);
    setElapsedSec(0);
    setEditingDraftMsgId(null);
    setDraftSubject('');
    setDraftScript('');
    setDraftTerms([]);
    setInputText('');
    setLogs([]);
    setMessages([
      {
        id: `welcome-${Date.now()}`,
        sender: 'bot',
        timestamp: nowTime(),
        text: 'Simulador reiniciado. Bloqueo libre (0/1). Envía un tema para iniciar el paso 1.',
      },
    ]);
  };

  const schedule = (fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
  };

  const startScriptRequest = (topic: string, existingBotMsgId?: string) => {
    setPhase('generating_script');
    const waitMsgId = existingBotMsgId || `bot-${Date.now()}`;

    if (!existingBotMsgId) {
      setMessages((prev) => [
        ...prev,
        {
          id: waitMsgId,
          sender: 'bot',
          timestamp: nowTime(),
          text: 'Generando borrador de guion...',
        },
      ]);
    } else {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === waitMsgId
            ? { ...m, text: 'Regenerando guion...', inlineButtons: undefined, edited: true }
            : m
        )
      );
    }

    appendLog({
      method: 'POST',
      endpoint: '/api/v1/scripts',
      status: '200 OK',
      detail: `llm=${config.llmProvider} · párrafos=${config.paragraphNumber}`,
      tone: 'neutral',
    });

    schedule(() => {
      const scriptText = buildSimulatedScript(topic, config.paragraphNumber, config.videoLanguage);
      const terms = config.includeVideoTerms ? buildSimulatedTerms(topic) : [];
      setDraftSubject(topic);
      setDraftScript(scriptText);
      setDraftTerms(terms);
      setPhase('awaiting_approval');

      const buttons: TelegramSimMessage['inlineButtons'] = [
        { id: 'approve', label: 'Generar Video' },
        { id: 'regenerate', label: 'Regenerar Guion' },
      ];
      if (config.allowManualScriptEdit) {
        buttons.push({ id: 'edit', label: 'Editar Guion' });
      }
      buttons.push({ id: 'cancel', label: 'Cancelar' });

      setMessages((prev) =>
        prev.map((m) =>
          m.id === waitMsgId
            ? {
                ...m,
                edited: true,
                timestamp: nowTime(),
                text:
                  `Tema: ${topic}\n` +
                  `Palabras clave: ${terms.length ? terms.join(', ') : 'automáticas'}\n\n` +
                  `${scriptText}`,
                inlineButtons: buttons,
              }
            : m
        )
      );
    }, 650);
  };

  const handleSendText = (rawText?: string) => {
    const text = (rawText ?? inputText).trim();
    if (!text) return;
    setInputText('');

    const userMsg: TelegramSimMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text,
      timestamp: nowTime(),
    };
    setMessages((prev) => [...prev, userMsg]);

    // If user is editing an existing draft script
    if (phase === 'editing_script' && editingDraftMsgId) {
      setDraftScript(text);
      setPhase('awaiting_approval');
      setEditingDraftMsgId(null);

      const buttons: TelegramSimMessage['inlineButtons'] = [
        { id: 'approve', label: 'Generar Video' },
        { id: 'regenerate', label: 'Regenerar Guion' },
      ];
      if (config.allowManualScriptEdit) {
        buttons.push({ id: 'edit', label: 'Editar Guion' });
      }
      buttons.push({ id: 'cancel', label: 'Cancelar' });

      setMessages((prev) => [
        ...prev,
        {
          id: `bot-${Date.now() + 1}`,
          sender: 'bot',
          timestamp: nowTime(),
          text: `Guion actualizado para: ${draftSubject}\n\n${text}`,
          inlineButtons: buttons,
        },
      ]);
      appendLog({
        method: 'LOCK',
        endpoint: 'draft:edit',
        status: 'ACTUALIZADO',
        detail: 'Guion editado manualmente antes del renderizado',
        tone: 'neutral',
      });
      return;
    }

    // Strict lock check
    if (lockOwnerTaskId !== null) {
      setMessages((prev) => [
        ...prev,
        {
          id: `reject-${Date.now() + 1}`,
          sender: 'bot',
          timestamp: nowTime(),
          text: config.busyRejectionMessage,
        },
      ]);
      appendLog({
        method: 'LOCK',
        endpoint: 'asyncio.Lock()',
        status: '423 RECHAZADO',
        detail: `Pedido rechazado; activo: ${lockOwnerTaskId}`,
        tone: 'danger',
      });
      return;
    }

    if (config.scriptMode === 'manual') {
      const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
      const hasHeader = lines.length >= 2 && lines[0].startsWith('#');
      const subject = hasHeader
        ? lines[0].replace(/^#+/, '').trim()
        : text.split(/\s+/).slice(0, 6).join(' ');
      const script = hasHeader ? lines.slice(1).join('\n') : text;

      setDraftSubject(subject);
      setDraftScript(script);
      setDraftTerms([]);
      setPhase('awaiting_approval');

      const buttons: TelegramSimMessage['inlineButtons'] = [
        { id: 'approve', label: 'Generar Video' },
      ];
      if (config.allowManualScriptEdit) {
        buttons.push({ id: 'edit', label: 'Editar Guion' });
      }
      buttons.push({ id: 'cancel', label: 'Cancelar' });

      setMessages((prev) => [
        ...prev,
        {
          id: `manual-${Date.now() + 1}`,
          sender: 'bot',
          timestamp: nowTime(),
          text: `Guion manual listo para: ${subject}\nOrigen clips: ${config.videoSource}\n\n${script}`,
          inlineButtons: buttons,
        },
      ]);
      appendLog({
        method: 'LOCK',
        endpoint: 'draft:manual',
        status: 'SIN LLM',
        detail: `Guion pegado manualmente · clips=${config.videoSource}`,
        tone: 'neutral',
      });
      return;
    }

    startScriptRequest(text);
  };

  const handleInlineAction = (
    msgId: string,
    action: 'approve' | 'regenerate' | 'edit' | 'cancel'
  ) => {
    if (action === 'cancel') {
      setPhase('idle');
      setEditingDraftMsgId(null);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? { ...m, edited: true, inlineButtons: undefined, text: 'Borrador cancelado.' }
            : m
        )
      );
      appendLog({
        method: 'LOCK',
        endpoint: 'draft:cancel',
        status: 'DESCARTADO',
        detail: 'Borrador cancelado por el usuario',
        tone: 'neutral',
      });
      return;
    }

    if (action === 'edit') {
      setPhase('editing_script');
      setEditingDraftMsgId(msgId);
      setInputText(draftScript);
      setMessages((prev) => [
        ...prev,
        {
          id: `edit-prompt-${Date.now()}`,
          sender: 'bot',
          timestamp: nowTime(),
          text: 'Edita el texto en la caja inferior y envíalo para actualizar el guion antes de renderizar.',
        },
      ]);
      return;
    }

    if (action === 'regenerate') {
      if (lockOwnerTaskId) {
        appendLog({
          method: 'LOCK',
          endpoint: 'asyncio.Lock()',
          status: '423 RECHAZADO',
          detail: 'Bloqueo ocupado',
          tone: 'danger',
        });
        return;
      }
      startScriptRequest(draftSubject, msgId);
      return;
    }

    if (action === 'approve') {
      if (lockOwnerTaskId) {
        setMessages((prev) => [
          ...prev,
          {
            id: `reject-${Date.now()}`,
            sender: 'bot',
            timestamp: nowTime(),
            text: config.busyRejectionMessage,
          },
        ]);
        return;
      }

      const taskId = `mpt-${Math.random().toString(36).slice(2, 10)}`;
      const simulatedSizeMb = 68.4; // Deliberately > 50 MB to show MTProto advantage
      setLockOwnerTaskId(taskId);
      setPhase('rendering_video');

      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? {
                ...m,
                edited: true,
                inlineButtons: undefined,
                text: `Bloqueo adquirido (1/1). Enviando tarea a MoneyPrinterTurbo...`,
              }
            : m
        )
      );

      appendLog({
        method: 'LOCK',
        endpoint: 'asyncio.Lock()',
        status: 'ADQUIRIDO',
        detail: `Propietario: ${taskId}`,
        tone: 'warning',
      });

      appendLog({
        method: 'POST',
        endpoint: '/api/v1/videos',
        status: '200 OK',
        detail: `task_id=${taskId} · ${config.videoAspect} · ${config.subtitleProvider}`,
        tone: 'neutral',
      });

      const renderSteps = [
        { delay: 800, pct: 25, label: 'Sintetizando voz Edge-TTS y alineación...' },
        { delay: 1650, pct: 58, label: `Descargando clips en ${config.videoSource}...` },
        { delay: 2500, pct: 88, label: 'Renderizando capas y subtítulos con FFmpeg...' },
      ];

      renderSteps.forEach((st) => {
        schedule(() => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === msgId
                ? {
                    ...m,
                    edited: true,
                    timestamp: nowTime(),
                    text: `Renderizando video (${st.pct}%)\n${st.label}\nTarea: ${taskId}`,
                  }
                : m
            )
          );
          appendLog({
            method: 'GET',
            endpoint: `/api/v1/tasks/${taskId}`,
            status: `state=4 (${st.pct}%)`,
            detail: st.label,
            tone: 'neutral',
          });
        }, st.delay);
      });

      schedule(() => {
        setPhase('uploading_mtproto');
        appendLog({
          method: 'GET',
          endpoint: `/api/v1/tasks/${taskId}`,
          status: 'state=1 (100%)',
          detail: `Archivo listo (${simulatedSizeMb} MB, supera el límite estándar de 50 MB)`,
          tone: 'success',
        });
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msgId
              ? {
                  ...m,
                  edited: true,
                  timestamp: nowTime(),
                  text: `Render completado (${simulatedSizeMb} MB). Subiendo por Kurigram MTProto (límite 2 GB)...`,
                }
              : m
          )
        );
      }, 3350);

      [38, 76, 100].forEach((pct, index) => {
        schedule(() => {
          const mbDone = ((simulatedSizeMb * pct) / 100).toFixed(1);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === msgId
                ? {
                    ...m,
                    edited: true,
                    timestamp: nowTime(),
                    text: `Subiendo video por MTProto: ${pct}% (${mbDone} / ${simulatedSizeMb} MB)`,
                  }
                : m
            )
          );
          if (pct === 100) {
            appendLog({
              method: 'MTPROTO',
              endpoint: 'client.send_video',
              status: '200 OK',
              detail: `${simulatedSizeMb} MB enviados sin límite de 50 MB`,
              tone: 'success',
            });
          }
        }, 3900 + index * 550);
      });

      schedule(() => {
        setPhase('cleaning_up');
        if (config.autoCleanupTasks) {
          appendLog({
            method: 'DELETE',
            endpoint: `/api/v1/tasks/${taskId}`,
            status: '200 LIMPIO',
            detail: `Eliminada carpeta storage/tasks/${taskId}`,
            tone: 'success',
          });
        }

        setMessages((prev) => [
          ...prev.filter((m) => m.id !== msgId),
          {
            id: `video-${Date.now()}`,
            sender: 'bot',
            timestamp: nowTime(),
            text: `${draftSubject}\nTamaño: ${simulatedSizeMb} MB · Formato: ${config.videoAspect} · Subtítulos: ${config.subtitleProvider}`,
            videoAttachment: {
              filename: `${taskId}.mp4`,
              sizeMb: simulatedSizeMb,
              durationSec: config.paragraphNumber * 14,
              aspect: config.videoAspect,
              title: draftSubject,
            },
          },
        ]);

        setLockOwnerTaskId(null);
        setPhase('completed');
        appendLog({
          method: 'LOCK',
          endpoint: 'asyncio.Lock()',
          status: 'LIBERADO',
          detail: 'Listo para aceptar el siguiente pedido (0/1)',
          tone: 'success',
        });
      }, 5550);
    }
  };

  const triggerConcurrentCollision = () => {
    handleSendText('Top 5 tendencias de automatización este año');
  };

  const stageItems = [
    {
      label: '1. Solicitud de guion',
      active: phase === 'generating_script',
      done: ['awaiting_approval', 'editing_script', 'rendering_video', 'uploading_mtproto', 'cleaning_up', 'completed'].includes(phase),
    },
    {
      label: '2. Revisión y aprobación',
      active: phase === 'awaiting_approval' || phase === 'editing_script',
      done: ['rendering_video', 'uploading_mtproto', 'cleaning_up', 'completed'].includes(phase),
    },
    {
      label: '3. Render único (Lock 1/1)',
      active: phase === 'rendering_video',
      done: ['uploading_mtproto', 'cleaning_up', 'completed'].includes(phase),
    },
    {
      label: '4. Subida MTProto (>50 MB)',
      active: phase === 'uploading_mtproto',
      done: ['cleaning_up', 'completed'].includes(phase),
    },
    {
      label: '5. Limpieza storage/tasks',
      active: phase === 'cleaning_up',
      done: phase === 'completed',
    },
  ];

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 mb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Simulador de Chat Telegram y Bloqueo Estricto
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Prueba el flujo en 2 pasos, edita un guion, verifica la subida MTProto de 68.4 MB y comprueba el rechazo instantáneo de pedidos concurrentes.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={triggerConcurrentCollision}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Simular pedido concurrente</span>
          </button>

          <button
            type="button"
            onClick={resetSimulation}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reiniciar</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Column: Telegram Chat Window */}
        <div className="lg:col-span-7 flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden min-h-[580px] max-h-[700px]">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 bg-slate-50/70 dark:bg-slate-950/50">
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                @{config.sessionName}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Kurigram MTProto · Límite 2 GB · Whitelist {config.whitelistEnabled ? 'activa' : 'abierta'}
              </div>
            </div>
            <div
              className={`inline-flex items-center gap-1.5 text-xs font-medium font-mono tabular-nums ${
                lockOwnerTaskId
                  ? 'text-red-700 dark:text-red-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {lockOwnerTaskId ? (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  <span>OCUPADO (1/1)</span>
                </>
              ) : (
                <>
                  <LockOpen className="w-3.5 h-3.5" />
                  <span>LIBRE (0/1)</span>
                </>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-slate-50/60 dark:bg-slate-950/40">
            {messages.map((msg) => {
              const isUser = msg.sender === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] sm:max-w-[80%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      isUser
                        ? 'bg-sky-600 text-white'
                        : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {msg.videoAttachment && (
                      <div className="mb-3 p-3 rounded-lg bg-slate-900 dark:bg-slate-950 text-slate-100 border border-slate-800 flex items-center gap-3">
                        <div
                          className={`shrink-0 rounded bg-slate-800 border border-slate-700 flex items-center justify-center ${
                            msg.videoAttachment.aspect === '9:16'
                              ? 'w-10 h-16'
                              : msg.videoAttachment.aspect === '16:9'
                              ? 'w-16 h-10'
                              : 'w-12 h-12'
                          }`}
                        >
                          <Film className="w-4 h-4 text-sky-400" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-mono font-medium truncate">
                            {msg.videoAttachment.filename}
                          </div>
                          <div className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
                            {msg.videoAttachment.sizeMb} MB · {msg.videoAttachment.durationSec}s · {msg.videoAttachment.aspect}
                          </div>
                        </div>
                      </div>
                    )}

                    <div>{msg.text}</div>

                    <div
                      className={`mt-1.5 text-[11px] font-mono tabular-nums flex items-center justify-end gap-1.5 ${
                        isUser ? 'text-sky-100' : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {msg.edited && <span>editado</span>}
                      <span>{msg.timestamp}</span>
                    </div>
                  </div>

                  {msg.inlineButtons && msg.inlineButtons.length > 0 && (
                    <div className="mt-1.5 grid grid-cols-2 gap-1.5 w-full max-w-[88%] sm:max-w-[80%]">
                      {msg.inlineButtons.map((btn) => (
                        <button
                          key={btn.id}
                          type="button"
                          onClick={() => handleInlineAction(msg.id, btn.id)}
                          className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                            btn.id === 'approve'
                              ? 'bg-sky-600 hover:bg-sky-700 text-white border-sky-600'
                              : btn.id === 'cancel'
                              ? 'bg-white dark:bg-slate-900 hover:bg-red-50 dark:hover:bg-red-950/30 text-red-700 dark:text-red-400 border-slate-200 dark:border-slate-700'
                              : 'bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {btn.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            <div ref={chatEndRef} />
          </div>

          <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5">
            {phase !== 'editing_script' && (
              <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                {(config.scriptMode === 'manual' ? SAMPLE_MANUAL_SCRIPTS : SAMPLE_TOPICS).map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => handleSendText(prompt)}
                    className="px-2.5 py-1 text-xs text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer max-w-[260px] truncate"
                  >
                    {prompt.split('\n')[0]}
                  </button>
                ))}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendText();
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={
                  phase === 'editing_script'
                    ? 'Escribe aquí el guion corregido y presiona enviar...'
                    : config.scriptMode === 'manual'
                    ? 'Pega aquí el guion escrito con tu IA...'
                    : 'Escribe una idea o tema para el bot...'
                }
                className="flex-1 px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600"
              />
              <button
                type="submit"
                aria-label="Enviar mensaje al bot"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>Enviar</span>
              </button>
            </form>
          </div>
        </div>

        {/* Right Column: Lock & Pipeline Inspector */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Estado del bloqueo estricto (Python + FastAPI)
              </h2>
              <span
                className={`text-xs font-mono font-medium tabular-nums ${
                  lockOwnerTaskId
                    ? 'text-red-700 dark:text-red-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {lockOwnerTaskId ? 'LOCKED' : 'UNLOCKED'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Procesos activos</div>
                <div className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                  {lockOwnerTaskId ? '1 / 1' : '0 / 1'}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Cola API</div>
                <div className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                  0 máx.
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Duración</div>
                <div className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                  {elapsedSec}s
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              {stageItems.map((st) => (
                <div key={st.label} className="flex items-center justify-between text-xs">
                  <span
                    className={
                      st.active
                        ? 'font-semibold text-sky-700 dark:text-sky-400'
                        : st.done
                        ? 'text-slate-700 dark:text-slate-300'
                        : 'text-slate-400 dark:text-slate-500'
                    }
                  >
                    {st.label}
                  </span>
                  <span className="font-mono tabular-nums">
                    {st.done ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Listo</span>
                      </span>
                    ) : st.active ? (
                      <span className="text-sky-700 dark:text-sky-400 font-medium">En curso</span>
                    ) : (
                      <span className="text-slate-400 dark:text-slate-600">—</span>
                    )}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex-1 flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden min-h-[260px]">
            <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Registro HTTP y eventos MTProto
              </h2>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {logs.length} eventos
              </span>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
              {logs.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  Envía un tema en el chat de Telegram para observar las llamadas reales a <span className="font-mono">/api/v1/scripts</span>, <span className="font-mono">/api/v1/videos</span> y <span className="font-mono">asyncio.Lock</span>.
                </div>
              ) : (
                logs.map((entry) => (
                  <div key={entry.id} className="px-4 py-2.5 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2 font-mono tabular-nums">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          {entry.method}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 truncate">
                          {entry.endpoint}
                        </span>
                      </div>
                      <span
                        className={`shrink-0 font-medium ${
                          entry.tone === 'danger'
                            ? 'text-red-700 dark:text-red-400'
                            : entry.tone === 'warning'
                            ? 'text-amber-700 dark:text-amber-400'
                            : entry.tone === 'success'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {entry.status}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="truncate">{entry.detail}</span>
                      <span className="font-mono tabular-nums shrink-0">{entry.timestamp}</span>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0 text-slate-500" />
              <span>
                En el código exportado, <span className="font-mono">render_lock</span> protege toda la fase de render + subida hasta liberar disco.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
