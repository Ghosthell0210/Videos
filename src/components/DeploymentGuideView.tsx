import { useState } from 'react';
import { Check, Copy, FolderArchive } from 'lucide-react';
import { StackConfig } from '../types/stack';

interface DeploymentGuideViewProps {
  config: StackConfig;
  onDownloadZip: () => void;
}

export function DeploymentGuideView({ config, onDownloadZip }: DeploymentGuideViewProps) {
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);
  const isSingle = config.deploymentTarget === 'single_container';

  const copyCommand = async (id: string, cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(id);
      window.setTimeout(() => setCopiedCmd(null), 1800);
    } catch {
      // Ignorar si portapapeles no está disponible
    }
  };

  const pluggedBootCmd = `main.py`;

  const dockerBootCmd = `unzip turbogram-moneyprinter-stack.zip -d turbogram-stack
cd turbogram-stack
git clone https://github.com/harry0703/MoneyPrinterTurbo.git
cp .env.example .env
# Edita .env y config.toml con tus credenciales antes de arrancar
docker compose up -d --build`;

  const logsCmd = isSingle
    ? `python3 -c "import shutil; print('ffmpeg:', shutil.which('ffmpeg'), 'convert:', shutil.which('convert'))"`
    : `docker compose logs -f telegram-bot moneyprinter-api`;

  return (
    <div className="max-w-[1100px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {isSingle
              ? 'Guía de Despliegue en Plugged Host (Contenedor único)'
              : 'Guía de Despliegue con Docker Compose (VPS)'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {isSingle
              ? 'Pasos para subir tu paquete a panel.plugged.host y arrancar MoneyPrinterTurbo + Kurigram con main.py.'
              : 'Pasos verificados para levantar MoneyPrinterTurbo junto con el bot de Kurigram MTProto en Docker.'}
          </p>
        </div>

        <button
          type="button"
          onClick={onDownloadZip}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FolderArchive className="w-4 h-4" />
          <span>Descargar ZIP</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Recursos mínimos
          </div>
          <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            4+ vCPU · {config.memoryLimitGb} GB RAM
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
            FFmpeg e ImageMagick requieren suficiente memoria; el bloqueo 1/1 impide renders paralelos.
          </p>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Tope de subida MTProto
          </div>
          <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            2.000 MB (2 GB)
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
            Elimina el límite HTTP de 50 MB usando <span className="font-mono">api_id</span> y <span className="font-mono">api_hash</span> en Kurigram.
          </p>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Comunicación API
          </div>
          <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {isSingle ? `127.0.0.1:${config.apiInternalPort}` : `moneyprinter-api:${config.apiInternalPort}`}
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
            {isSingle
              ? 'Ambos procesos comparten localhost dentro del contenedor de Plugged Host.'
              : 'Red privada interna de Docker sin exponer el puerto al exterior.'}
          </p>
        </div>
      </div>

      <div className="space-y-4">
        <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            01. Obtener credenciales MTProto y Bot Token
          </h2>
          <ol className="list-decimal list-inside space-y-2 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            <li>
              Entra en <span className="font-mono text-xs">https://my.telegram.org</span> con tu cuenta, abre <strong>API development tools</strong> y crea una aplicación para obtener tu <span className="font-mono text-xs">api_id</span> y <span className="font-mono text-xs">api_hash</span>.
            </li>
            <li>
              Abre <span className="font-mono text-xs">@BotFather</span> en Telegram, ejecuta <span className="font-mono text-xs">/newbot</span> y guarda el token generado.
            </li>
            <li>
              {config.whitelistEnabled
                ? 'Consulta tu ID numérico en @userinfobot para rellenar ALLOWED_USER_IDS en el archivo .env.'
                : 'Se recomienda activar la lista blanca (ALLOWED_USER_IDS) antes de publicar el bot en producción.'}
            </li>
            <li>
              {config.scriptMode === 'manual' && config.videoSource === 'local'
                ? 'No necesitas claves de DeepSeek ni de Pexels: pega tu guion manual en Telegram y envía tus clips .mp4 o imágenes directamente al chat del bot (se guardan en ./materials).'
                : config.videoSource === 'pixabay'
                  ? 'Para clips automáticos gratis al instante, crea una cuenta en https://pixabay.com/, entra a https://pixabay.com/api/docs/ y copia tu API key que aparece en "Parameters -> key" (100 peticiones/minuto gratis).'
                  : config.videoSource === 'pexels'
                    ? 'Pexels tiene pausada la emisión de nuevas API keys: si no tienes una clave antigua, cambia el origen a Pixabay (gratis al instante) o Local / Telegram.'
                    : `Prepara tu clave de ${config.videoSource}${config.scriptMode === 'llm' ? ` y de ${config.llmProvider}` : ''}.`}
            </li>
          </ol>
        </div>

        <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {isSingle
                ? '02. Subir archivos a Plugged Host y configurar Startup Command'
                : '02. Preparar repositorio y levantar contenedores'}
            </h2>
            <button
              type="button"
              onClick={() => copyCommand('boot', isSingle ? pluggedBootCmd : dockerBootCmd)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
            >
              {copiedCmd === 'boot' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copiar {isSingle ? 'comando' : 'comandos'}</span>
                </>
              )}
            </button>
          </div>
          {isSingle ? (
            <div className="space-y-3 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              <ol className="list-decimal list-inside space-y-1.5">
                <li>
                  En la pestaña <strong>Startup</strong> de <span className="font-mono text-xs">panel.plugged.host</span>, selecciona <strong>Python 3.11 o 3.12</strong> (evita Python 3.14 para que todas las librerías de MoneyPrinterTurbo instalen sin errores).
                </li>
                <li>
                  Descomprime el archivo <span className="font-mono text-xs">.zip</span> y sube su contenido a la raíz <span className="font-mono text-xs">/home/container</span> mediante el gestor de archivos o SFTP.
                </li>
                <li>
                  {config.interactiveConsoleSetup
                    ? 'No hace falta editar archivos a mano: al iniciar el servidor, main.py usará ./.tmp en tu disco local para no llenar /tmp y te pedirá en consola solo las credenciales necesarias (Telegram y, si aplica, tu clave).'
                    : `Renombra .env.example a .env y completa tus credenciales${config.videoSource !== 'local' || config.scriptMode === 'llm' ? `; edita config.toml con tus claves necesarias.` : '.'}`}
                </li>
                <li>
                  Deja como archivo principal (<span className="font-mono text-xs">PY_FILE</span> / <span className="font-mono text-xs">Main File</span>):
                </li>
              </ol>
              <pre className="p-4 rounded-lg bg-slate-950 text-slate-100 font-mono text-xs leading-6 overflow-x-auto">
                {pluggedBootCmd}
              </pre>
            </div>
          ) : (
            <pre className="p-4 rounded-lg bg-slate-950 text-slate-100 font-mono text-xs leading-6 overflow-x-auto">
              {dockerBootCmd}
            </pre>
          )}
        </div>

        <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {isSingle
                ? '03. Verificar binarios (FFmpeg) y probar el bloqueo'
                : '03. Verificar registros y bloqueo estricto'}
            </h2>
            <button
              type="button"
              onClick={() => copyCommand('logs', logsCmd)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
            >
              {copiedCmd === 'logs' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copiar comando</span>
                </>
              )}
            </button>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {isSingle
              ? 'MoneyPrinterTurbo necesita ffmpeg e ImageMagick instalados en el contenedor de Plugged Host. Si falta alguno, pide al soporte o usa un Egg de Python con herramientas multimedia. Envía /estado en Telegram para confirmar LIBRE (0/1).'
              : 'Envía /estado en tu chat de Telegram para comprobar si el bloqueo está LIBRE (0/1) u OCUPADO (1/1), y revisa los logs en tiempo real con:'}
          </p>
          <pre className="p-4 rounded-lg bg-slate-950 text-slate-100 font-mono text-xs leading-6 overflow-x-auto">
            {logsCmd}
          </pre>
        </div>
      </div>
    </div>
  );
}
