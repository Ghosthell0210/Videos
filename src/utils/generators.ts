import JSZip from 'jszip';
import { GeneratedFile, StackConfig } from '../types/stack';

function escapePyString(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
}

export function generateDockerCompose(config: StackConfig): string {
  const portBlock = config.exposeApiPort
    ? `    ports:\n      - "127.0.0.1:${config.apiInternalPort}:${config.apiInternalPort}"\n`
    : `    # Puerto ${config.apiInternalPort} aislado dentro de la red privada de Docker por seguridad\n`;

  const botStorageVolume = config.shareStorageVolume
    ? `      - ./storage:/shared_storage\n`
    : '';
  const apiMaterialsVolume =
    config.videoSource === 'local' ? `      - ./materials:/materials\n` : '';
  const botMaterialsVolume =
    config.videoSource === 'local' ? `      - ./materials:/materials\n` : '';

  return `services:
  moneyprinter-api:
    build:
      context: ./MoneyPrinterTurbo
      dockerfile: Dockerfile
    container_name: moneyprinter-api
    restart: unless-stopped
    command: python main.py
${portBlock}    volumes:
      - ./config.toml:/MoneyPrinterTurbo/config.toml:ro
      - ./storage:/MoneyPrinterTurbo/storage
${apiMaterialsVolume}    mem_limit: ${config.memoryLimitGb}g
    environment:
      - TZ=UTC
    networks:
      - mpt_network

  telegram-bot:
    build:
      context: ./bot
      dockerfile: Dockerfile
    container_name: telegram-bot
    restart: unless-stopped
    depends_on:
      - moneyprinter-api
    env_file:
      - .env
    volumes:
${botStorageVolume}${botMaterialsVolume}      - ./bot_session:/app/session
    networks:
      - mpt_network

networks:
  mpt_network:
    driver: bridge
`;
}

export function generateRequirementsTxt(config: StackConfig): string {
  const kurigramPkg = config.useFastCrypto ? 'kurigram[fast]>=2.1.0' : 'kurigram>=2.1.0';
  return `${kurigramPkg}
httpx>=0.27.0
python-dotenv>=1.0.1
`;
}

export function generateBotDockerfile(): string {
  return `FROM python:3.12-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY bot.py .

RUN mkdir -p /app/session

CMD ["python", "-u", "bot.py"]
`;
}

export function generateBotPy(config: StackConfig): string {
  const whitelistCheck = config.whitelistEnabled
    ? `
def is_authorized(user_id: int) -> bool:
    if not ALLOWED_USER_IDS:
        return False
    return user_id in ALLOWED_USER_IDS
`
    : `
def is_authorized(user_id: int) -> bool:
    return True
`;

  const uploadProgressCode = config.showUploadProgress
    ? `            last_percent = -1

            async def upload_progress(current: int, total: int) -> None:
                nonlocal last_percent
                if total <= 0:
                    return
                percent = int((current / total) * 100)
                if percent >= last_percent + 12 or percent == 100:
                    last_percent = percent
                    mb_done = current / (1024 * 1024)
                    mb_total = total / (1024 * 1024)
                    try:
                        await status_msg.edit_text(
                            f"📤 Subiendo video por MTProto: {percent}% ({mb_done:.1f} / {mb_total:.1f} MB)"
                        )
                    except Exception:
                        pass
`
    : `            async def upload_progress(current: int, total: int) -> None:
                return None
`;

  const cleanupBlock = config.autoCleanupTasks
    ? `                if AUTO_CLEANUP_TASKS:
                    task_dir = SHARED_STORAGE_DIR / "tasks" / task_id
                    if task_dir.exists():
                        shutil.rmtree(task_dir, ignore_errors=True)
                    try:
                        async with httpx.AsyncClient(timeout=15.0) as http:
                            await http.delete(f"{API_BASE_URL}/api/v1/tasks/{task_id}", headers=api_headers())
                    except Exception:
                        pass`
    : `                pass  # Limpieza automática desactivada por configuración`;

  const localStorageResolve = config.shareStorageVolume
    ? `async def resolve_video_file(http: httpx.AsyncClient, task_id: str, remote_url: str | None) -> tuple[Path, bool]:
    task_dir = SHARED_STORAGE_DIR / "tasks" / task_id
    if task_dir.exists():
        candidates = sorted(task_dir.glob("final-*.mp4")) + sorted(task_dir.glob("*.mp4"))
        if candidates:
            return candidates[0], False

    if not remote_url:
        raise FileNotFoundError(f"No se encontró archivo MP4 para la tarea {task_id}")

    tmp_dir = Path(os.getenv("TMPDIR") or "/tmp")
    tmp_dir.mkdir(parents=True, exist_ok=True)
    tmp_path = tmp_dir / f"{task_id}.mp4"
    async with http.stream("GET", remote_url, headers=api_headers(), timeout=180.0) as resp:
        resp.raise_for_status()
        with open(tmp_path, "wb") as f:
            async for chunk in resp.aiter_bytes(chunk_size=1024 * 512):
                f.write(chunk)
    return tmp_path, True`
    : `async def resolve_video_file(http: httpx.AsyncClient, task_id: str, remote_url: str | None) -> tuple[Path, bool]:
    if not remote_url:
        raise FileNotFoundError(f"La API no devolvió URL de descarga para {task_id}")

    tmp_dir = Path(os.getenv("TMPDIR") or "/tmp")
    tmp_dir.mkdir(parents=True, exist_ok=True)
    tmp_path = tmp_dir / f"{task_id}.mp4"
    async with http.stream("GET", remote_url, headers=api_headers(), timeout=180.0) as resp:
        resp.raise_for_status()
        with open(tmp_path, "wb") as f:
            async for chunk in resp.aiter_bytes(chunk_size=1024 * 512):
                f.write(chunk)
    return tmp_path, True`;

  const isSingleContainer = config.deploymentTarget === 'single_container';
  const defaultApiUrl = isSingleContainer
    ? `http://127.0.0.1:${config.apiInternalPort}`
    : `http://moneyprinter-api:${config.apiInternalPort}`;
  const defaultStorageDir = isSingleContainer ? './MoneyPrinterTurbo/storage' : '/shared_storage';
  const defaultWorkdir = isSingleContainer ? './bot_session' : '/app/session';

  const interactiveEnvHelper = config.interactiveConsoleSetup
    ? `
def ensure_env_from_console() -> None:
    env_path = Path(".env")
    load_dotenv(env_path)
    required = ["TELEGRAM_API_ID", "TELEGRAM_API_HASH", "TELEGRAM_BOT_TOKEN"]
    missing = [k for k in required if not os.getenv(k) or "tu_api_hash" in os.getenv(k, "") or "ABCdef" in os.getenv(k, "")]
    if not missing:
        return

    print("\\n=== Configuración inicial en consola ===")
    try:
        api_id = input("TELEGRAM_API_ID (desde my.telegram.org): ").strip()
        while not api_id.isdigit():
            api_id = input("Debe ser numérico. TELEGRAM_API_ID: ").strip()
        api_hash = input("TELEGRAM_API_HASH: ").strip()
        bot_token = input("TELEGRAM_BOT_TOKEN (desde @BotFather): ").strip()
        allowed = input("ALLOWED_USER_IDS (tu ID numérico de @userinfobot): ").strip() if ${config.whitelistEnabled ? 'True' : 'False'} else ""
    except EOFError:
        raise RuntimeError("Faltan variables en .env y la consola no permite entrada interactiva.")

    lines = [
        f"TELEGRAM_API_ID={api_id}",
        f"TELEGRAM_API_HASH={api_hash}",
        f"TELEGRAM_BOT_TOKEN={bot_token}",
        f"ALLOWED_USER_IDS={allowed}",
        f"MPT_API_URL=${defaultApiUrl}",
        f"MPT_API_KEY=${config.requireApiKey ? 'CAMBIA_ESTA_API_KEY_INTERNA' : ''}",
        f"SHARED_STORAGE_DIR=${defaultStorageDir}",
    ]
    env_path.write_text("\\n".join(lines) + "\\n", encoding="utf-8")
    load_dotenv(env_path, override=True)


ensure_env_from_console()
`
    : `load_dotenv()\n`;

  const defaultMaterialsDir = isSingleContainer ? './materials' : '/materials';

  return `import asyncio
import logging
import os
import shutil
import time
from pathlib import Path

import httpx
from dotenv import load_dotenv
from pyrogram import Client, filters
from pyrogram.types import CallbackQuery, InlineKeyboardButton, InlineKeyboardMarkup, Message

${interactiveEnvHelper}
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
)
logger = logging.getLogger("turbogram")

API_ID = int(os.environ["TELEGRAM_API_ID"])
API_HASH = os.environ["TELEGRAM_API_HASH"]
BOT_TOKEN = os.environ["TELEGRAM_BOT_TOKEN"]

API_BASE_URL = os.getenv("MPT_API_URL", "${defaultApiUrl}").rstrip("/")
MPT_API_KEY = os.getenv("MPT_API_KEY", "")
SHARED_STORAGE_DIR = Path(os.getenv("SHARED_STORAGE_DIR", "${defaultStorageDir}"))
MATERIALS_DIR = Path(os.getenv("MATERIALS_DIR", "${defaultMaterialsDir}"))

SCRIPT_MODE = "${config.scriptMode}"
VIDEO_SOURCE = "${config.videoSource}"
RENDER_TIMEOUT_SECONDS = ${config.renderTimeoutSeconds}
POLL_INTERVAL_SECONDS = ${config.pollIntervalSeconds}
AUTO_CLEANUP_TASKS = ${config.autoCleanupTasks ? 'True' : 'False'}
BUSY_MESSAGE = "${escapePyString(config.busyRejectionMessage)}"

raw_allowed = os.getenv("ALLOWED_USER_IDS", "")
ALLOWED_USER_IDS = {
    int(uid.strip()) for uid in raw_allowed.split(",") if uid.strip().isdigit()
}

# Bloqueo estricto: garantiza un único proceso de render + subida activo a la vez
render_lock = asyncio.Lock()
active_task_meta: dict | None = None

# Borradores pendientes por usuario para el flujo en 2 pasos
pending_drafts: dict[int, dict] = {}
awaiting_script_edit: set[int] = set()

Path("${defaultWorkdir}").mkdir(parents=True, exist_ok=True)
if VIDEO_SOURCE == "local":
    MATERIALS_DIR.mkdir(parents=True, exist_ok=True)

app = Client(
    name="${escapePyString(config.sessionName)}",
    api_id=API_ID,
    api_hash=API_HASH,
    bot_token=BOT_TOKEN,
    workdir="${defaultWorkdir}",
)


def api_headers() -> dict[str, str]:
    headers = {"Content-Type": "application/json"}
    if MPT_API_KEY:
        headers["X-API-Key"] = MPT_API_KEY
    return headers
${whitelistCheck}

def list_local_materials() -> list[Path]:
    if not MATERIALS_DIR.exists():
        return []
    allowed_ext = {".mp4", ".mov", ".mkv", ".webm", ".jpg", ".jpeg", ".png"}
    return sorted(
        [p for p in MATERIALS_DIR.iterdir() if p.is_file() and p.suffix.lower() in allowed_ext]
    )


def parse_manual_script(raw_text: str) -> dict:
    lines = [ln.strip() for ln in raw_text.strip().splitlines() if ln.strip()]
    if len(lines) >= 2 and lines[0].startswith("#"):
        subject = lines[0].lstrip("#").strip()[:80] or "Video manual"
        script = "\\n".join(lines[1:]).strip()
    else:
        words = raw_text.strip().split()
        subject = " ".join(words[:7])[:70] or "Video manual"
        script = raw_text.strip()
    return {"subject": subject, "script": script, "terms": []}


def draft_keyboard() -> InlineKeyboardMarkup:
    row1 = [InlineKeyboardButton("✅ Generar Video", callback_data="draft:approve")]
    if SCRIPT_MODE == "llm":
        row1.append(InlineKeyboardButton("🔄 Regenerar Guion", callback_data="draft:regenerate"))
    row2 = []
${config.allowManualScriptEdit ? '    row2.append(InlineKeyboardButton("✏️ Editar Guion", callback_data="draft:edit"))\n' : ''}    row2.append(InlineKeyboardButton("❌ Cancelar", callback_data="draft:cancel"))
    return InlineKeyboardMarkup([row1, row2])


async def request_script_from_api(subject: str) -> dict:
    payload = {
        "video_subject": subject,
        "video_language": "${config.videoLanguage}",
        "paragraph_number": ${config.paragraphNumber},
    }
    async with httpx.AsyncClient(timeout=90.0) as http:
        resp = await http.post(f"{API_BASE_URL}/api/v1/scripts", json=payload, headers=api_headers())
        resp.raise_for_status()
        body = resp.json()
        data = body.get("data", {})
        return {
            "subject": subject,
            "script": data.get("video_script", "").strip(),
            "terms": data.get("video_terms", []) if ${config.includeVideoTerms ? 'True' : 'False'} else [],
        }


${localStorageResolve}


@app.on_message(filters.command(["start", "help"]) & filters.private)
async def cmd_start(_: Client, message: Message) -> None:
    if not message.from_user or not is_authorized(message.from_user.id):
        await message.reply_text("Acceso no autorizado.")
        return

    if SCRIPT_MODE == "manual":
        step1 = "1. Pega aquí el guion que hayas escrito con tu IA (opcional: pon # Título en la primera línea)."
    else:
        step1 = "1. Envíame un tema y genero primero el guion para que lo apruebes o edites."

    clips_note = (
        "\\n📎 Modo clips locales activo: envíame videos (.mp4) o imágenes al chat para guardarlos como fondos (/fondos)."
        if VIDEO_SOURCE == "local"
        else ""
    )

    await message.reply_text(
        f"Listo para crear videos.\\n\\n"
        f"{step1}\\n"
        f"2. Renderizo 1 solo video a la vez (bloqueo estricto).\\n"
        f"3. Subo el resultado por MTProto hasta 2 GB y limpio el disco.{clips_note}\\n\\n"
        f"Comandos: /estado · /cancelar" + (" · /fondos · /limpiar_fondos" if VIDEO_SOURCE == "local" else "")
    )


@app.on_message(filters.command("estado") & filters.private)
async def cmd_status(_: Client, message: Message) -> None:
    if not message.from_user or not is_authorized(message.from_user.id):
        return

    if render_lock.locked() and active_task_meta:
        elapsed = int(time.monotonic() - active_task_meta["started_at"])
        await message.reply_text(
            f"Estado: OCUPADO (1/1)\\n"
            f"Tema: {active_task_meta['subject']}\\n"
            f"Tarea: {active_task_meta.get('task_id', 'iniciando')}\\n"
            f"Tiempo transcurrido: {elapsed}s"
        )
    else:
        extra = f"\\nClips locales disponibles: {len(list_local_materials())}" if VIDEO_SOURCE == "local" else ""
        await message.reply_text(f"Estado: LIBRE (0/1 procesos activos).{extra}")


@app.on_message(filters.command("fondos") & filters.private)
async def cmd_materials(_: Client, message: Message) -> None:
    if not message.from_user or not is_authorized(message.from_user.id):
        return
    if VIDEO_SOURCE != "local":
        await message.reply_text(f"Actualmente usas stock en línea ({VIDEO_SOURCE}), no carpeta local.")
        return

    files = list_local_materials()
    if not files:
        await message.reply_text("No tienes clips locales guardados aún. Envíame uno o varios archivos .mp4 por este chat.")
        return

    lines = [f"• {f.name} ({f.stat().st_size / (1024 * 1024):.1f} MB)" for f in files[:20]]
    await message.reply_text(
        f"Clips locales listos ({len(files)}):\\n" + "\\n".join(lines) + "\\n\\nUsa /limpiar_fondos para borrarlos."
    )


@app.on_message(filters.command("limpiar_fondos") & filters.private)
async def cmd_clear_materials(_: Client, message: Message) -> None:
    if not message.from_user or not is_authorized(message.from_user.id):
        return
    removed = 0
    for f in list_local_materials():
        f.unlink(missing_ok=True)
        removed += 1
    await message.reply_text(f"Se eliminaron {removed} archivos de fondos locales.")


@app.on_message((filters.video | filters.document | filters.photo) & filters.private)
async def handle_media_upload(client: Client, message: Message) -> None:
    if not message.from_user or not is_authorized(message.from_user.id):
        return
    if VIDEO_SOURCE != "local":
        await message.reply_text(f"El origen de clips está configurado en '{VIDEO_SOURCE}'. Envíame texto para crear un video.")
        return

    allowed_ext = {".mp4", ".mov", ".mkv", ".webm", ".jpg", ".jpeg", ".png"}
    orig_name = None
    if message.video:
        orig_name = message.video.file_name or f"clip_{int(time.time())}.mp4"
    elif message.document:
        orig_name = message.document.file_name or f"doc_{int(time.time())}"
    elif message.photo:
        orig_name = f"img_{int(time.time())}.jpg"

    ext = Path(orig_name or "").suffix.lower() or ".mp4"
    if ext not in allowed_ext:
        await message.reply_text("Formato no compatible. Envía videos (.mp4, .mov, .mkv) o imágenes (.jpg, .png).")
        return

    safe_name = f"{int(time.time())}_{Path(orig_name).stem[:40]}{ext}".replace(" ", "_")
    target_path = MATERIALS_DIR / safe_name
    status = await message.reply_text("📥 Guardando clip en fondos locales por MTProto...")
    await client.download_media(message, file_name=str(target_path))
    total = len(list_local_materials())
    await status.edit_text(f"✅ Clip guardado: {safe_name}\\nTotal de fondos listos: {total}\\nAhora pega tu guion para generar el video.")


@app.on_message(filters.command("cancelar") & filters.private)
async def cmd_cancel(_: Client, message: Message) -> None:
    if not message.from_user or not is_authorized(message.from_user.id):
        return

    uid = message.from_user.id
    pending_drafts.pop(uid, None)
    awaiting_script_edit.discard(uid)
    await message.reply_text("Borrador descartado. Puedes enviar otro guion o tema cuando quieras.")


@app.on_message(filters.text & filters.private & ~filters.command(["start", "help", "estado", "cancelar", "fondos", "limpiar_fondos"]))
async def handle_text_message(_: Client, message: Message) -> None:
    if not message.from_user or not is_authorized(message.from_user.id):
        await message.reply_text("Acceso no autorizado.")
        return

    uid = message.from_user.id
    text = (message.text or "").strip()
    if not text:
        return

    # Modo edición manual del guion (Paso 1.5)
    if uid in awaiting_script_edit and uid in pending_drafts:
        awaiting_script_edit.discard(uid)
        pending_drafts[uid]["script"] = text
        draft = pending_drafts[uid]
        await message.reply_text(
            f"Guion actualizado para: {draft['subject']}\\n\\n{draft['script']}",
            reply_markup=draft_keyboard(),
        )
        return

    # Bloqueo estricto: rechazar inmediatamente cualquier pedido nuevo si hay un render activo
    if render_lock.locked():
        await message.reply_text(BUSY_MESSAGE)
        return

    if SCRIPT_MODE == "manual":
        draft = parse_manual_script(text)
        pending_drafts[uid] = draft
        clips_info = f"Fondos locales listos: {len(list_local_materials())}\\n" if VIDEO_SOURCE == "local" else ""
        await message.reply_text(
            f"Guion manual listo para: {draft['subject']}\\n{clips_info}\\n{draft['script']}",
            reply_markup=draft_keyboard(),
        )
        return

    wait_msg = await message.reply_text("✍️ Generando borrador de guion...")
    try:
        draft = await request_script_from_api(text)
        if not draft["script"]:
            await wait_msg.edit_text("No se recibió texto de guion desde la API. Intenta reformular el tema.")
            return

        pending_drafts[uid] = draft
        terms_preview = ", ".join(draft["terms"][:6]) if draft["terms"] else "automáticas"
        await wait_msg.edit_text(
            f"Tema: {draft['subject']}\\n"
            f"Palabras clave: {terms_preview}\\n\\n"
            f"{draft['script']}",
            reply_markup=draft_keyboard(),
        )
    except Exception as exc:
        logger.exception("Error generando guion")
        await wait_msg.edit_text(f"Error al solicitar el guion: {exc}")


@app.on_callback_query(filters.regex("^draft:"))
async def handle_draft_callback(client: Client, callback: CallbackQuery) -> None:
    if not callback.from_user or not is_authorized(callback.from_user.id):
        await callback.answer("No autorizado.", show_alert=True)
        return

    uid = callback.from_user.id
    action = callback.data.split(":", 1)[1]
    draft = pending_drafts.get(uid)

    if action == "cancel":
        pending_drafts.pop(uid, None)
        awaiting_script_edit.discard(uid)
        await callback.message.edit_text("❌ Borrador cancelado.")
        await callback.answer()
        return

    if not draft:
        await callback.answer("Este borrador ya expiró. Envía un guion o tema nuevo.", show_alert=True)
        return

    if action == "edit":
        awaiting_script_edit.add(uid)
        await callback.message.reply_text(
            "Envía ahora el texto completo del guion corregido como un mensaje normal."
        )
        await callback.answer()
        return

    if action == "regenerate":
        if SCRIPT_MODE != "llm":
            await callback.answer("En modo manual edita o pega el nuevo guion directamente.", show_alert=True)
            return
        if render_lock.locked():
            await callback.answer(BUSY_MESSAGE, show_alert=True)
            return
        await callback.answer("Regenerando guion...")
        await callback.message.edit_text("🔄 Regenerando guion...")
        try:
            new_draft = await request_script_from_api(draft["subject"])
            pending_drafts[uid] = new_draft
            await callback.message.edit_text(
                f"Tema: {new_draft['subject']}\\n\\n{new_draft['script']}",
                reply_markup=draft_keyboard(),
            )
        except Exception as exc:
            await callback.message.edit_text(f"Error al regenerar el guion: {exc}")
        return

    if action == "approve":
        if render_lock.locked():
            await callback.answer(BUSY_MESSAGE, show_alert=True)
            return
        if VIDEO_SOURCE == "local" and not list_local_materials():
            await callback.answer("Primero envía al menos 1 video .mp4 al chat para usarlo de fondo.", show_alert=True)
            return

        pending_drafts.pop(uid, None)
        awaiting_script_edit.discard(uid)
        await callback.answer("Iniciando renderizado único...")
        asyncio.create_task(run_locked_video_pipeline(client, callback.message, draft))


async def run_locked_video_pipeline(client: Client, status_msg: Message, draft: dict) -> None:
    global active_task_meta

    if render_lock.locked():
        await status_msg.edit_text(BUSY_MESSAGE)
        return

    async with render_lock:
        active_task_meta = {
            "subject": draft["subject"],
            "task_id": None,
            "started_at": time.monotonic(),
        }
        task_id: str | None = None
        downloaded_tmp: Path | None = None

        try:
            await status_msg.edit_text("🎬 Bloqueo adquirido (1/1). Enviando tarea a MoneyPrinterTurbo...")
            video_payload = {
                "video_subject": draft["subject"],
                "video_script": draft["script"],
                "video_terms": draft.get("terms", []),
                "video_aspect": "${config.videoAspect}",
                "video_concat_mode": "random",
                "video_clip_duration": ${config.clipDurationSeconds},
                "video_count": 1,
                "voice_name": "${config.voiceName}",
                "subtitle_enabled": ${config.subtitleEnabled ? 'True' : 'False'},
                "subtitle_provider": "${config.subtitleProvider}",
                "video_source": "${config.videoSource}",
            }

            async with httpx.AsyncClient(timeout=60.0) as http:
                start_resp = await http.post(
                    f"{API_BASE_URL}/api/v1/videos",
                    json=video_payload,
                    headers=api_headers(),
                )
                start_resp.raise_for_status()
                task_id = start_resp.json()["data"]["task_id"]
                active_task_meta["task_id"] = task_id

                deadline = time.monotonic() + RENDER_TIMEOUT_SECONDS
                last_progress = -1
                video_urls: list[str] = []

                while time.monotonic() < deadline:
                    poll_resp = await http.get(
                        f"{API_BASE_URL}/api/v1/tasks/{task_id}",
                        headers=api_headers(),
                    )
                    poll_resp.raise_for_status()
                    task_data = poll_resp.json().get("data", {})
                    state = task_data.get("state")
                    progress = int(task_data.get("progress", 0))

                    if progress != last_progress and state == 4:
                        last_progress = progress
                        await status_msg.edit_text(
                            f"⚙️ Renderizando video ({progress}%)\\nTarea: {task_id}"
                        )

                    if state == 1:
                        video_urls = task_data.get("videos") or task_data.get("combined_videos") or []
                        break

                    if state == -1:
                        raise RuntimeError("MoneyPrinterTurbo reportó fallo en la tarea (state = -1).")

                    await asyncio.sleep(POLL_INTERVAL_SECONDS)
                else:
                    raise TimeoutError(f"Se superó el límite de {RENDER_TIMEOUT_SECONDS}s de renderizado.")

                remote_url = video_urls[0] if video_urls else None
                video_path, is_temp_download = await resolve_video_file(http, task_id, remote_url)
                if is_temp_download:
                    downloaded_tmp = video_path

            size_mb = video_path.stat().st_size / (1024 * 1024)
            await status_msg.edit_text(
                f"📤 Render terminado ({size_mb:.1f} MB). Subiendo por MTProto (límite 2 GB)..."
            )

${uploadProgressCode}
            await client.send_video(
                chat_id=status_msg.chat.id,
                video=str(video_path),
                caption=f"🎬 {draft['subject']}\\nTamaño: {size_mb:.1f} MB · Formato: ${config.videoAspect}",
                supports_streaming=True,
                progress=upload_progress,
            )
            await status_msg.delete()

        except Exception as exc:
            logger.exception("Fallo en pipeline de video")
            try:
                await status_msg.edit_text(f"❌ Error durante la generación: {exc}")
            except Exception:
                pass
        finally:
            if downloaded_tmp and downloaded_tmp.exists():
                downloaded_tmp.unlink(missing_ok=True)
            if task_id:
${cleanupBlock}
            active_task_meta = None


if __name__ == "__main__":
    logger.info("Iniciando TurboGram Bot (Kurigram MTProto, bloqueo estricto 1/1)...")
    app.run()
`;
}

export function generateConfigToml(config: StackConfig): string {
  const apiKeyLine = config.requireApiKey
    ? `api_key = "CAMBIA_ESTA_API_KEY_INTERNA"`
    : `api_key = ""`;

  const llmKeyField: Record<StackConfig['llmProvider'], string> = {
    openai: `openai_api_key = "sk-REEMPLAZAR"\nopenai_base_url = ""\nopenai_model_name = "${config.llmModelName}"`,
    deepseek: `deepseek_api_key = "sk-REEMPLAZAR"\ndeepseek_base_url = "https://api.deepseek.com"\ndeepseek_model_name = "${config.llmModelName}"`,
    gemini: `gemini_api_key = "AIza-REEMPLAZAR"\ngemini_model_name = "${config.llmModelName}"`,
    moonshot: `moonshot_api_key = "sk-REEMPLAZAR"\nmoonshot_base_url = "https://api.moonshot.cn/v1"\nmoonshot_model_name = "${config.llmModelName}"`,
    ollama: `ollama_base_url = "http://host.docker.internal:11434/v1"\nollama_model_name = "${config.llmModelName}"`,
  };

  const materialDir =
    config.videoSource === 'local'
      ? config.deploymentTarget === 'single_container'
        ? './materials'
        : '/materials'
      : '';

  const llmBlock =
    config.scriptMode === 'manual'
      ? `# Modo guion manual activo: los guiones se envían directo por Telegram sin llamar a un LLM externo\nllm_provider = "${config.llmProvider}"`
      : `llm_provider = "${config.llmProvider}"\n${llmKeyField[config.llmProvider]}`;

  return `[app]
video_source = "${config.videoSource}"
pexels_api_keys = [${config.videoSource === 'pexels' ? '"REEMPLAZAR_CON_TU_PEXELS_API_KEY"' : ''}]
pixabay_api_keys = [${config.videoSource === 'pixabay' ? '"REEMPLAZAR_CON_TU_PIXABAY_API_KEY"' : ''}]

# Control estricto de concurrencia: exactamente 1 video activo, sin cola oculta
max_concurrent_tasks = ${config.maxConcurrentTasks}
max_queued_tasks = ${config.maxQueuedTasks}
enable_redis = false

# Seguridad de la API interna
${apiKeyLine}
hide_config = false

# Proveedor de guiones LLM
${llmBlock}

# Subtítulos, TTS y carpeta de clips locales
subtitle_provider = "${config.subtitleProvider}"
endpoint = ""
material_directory = "${materialDir}"

[whisper]
model_size = "base"
device = "CPU"
compute_type = "int8"

[proxy]
http = ""
https = ""
`;
}

export function generatePluggedMainPy(config: StackConfig): string {
  const defaultApiUrl = `http://127.0.0.1:${config.apiInternalPort}`;
  const llmPlaceholder = config.llmProvider === 'ollama' ? '' : 'sk-REEMPLAZAR';
  const geminiPlaceholder = config.llmProvider === 'gemini' ? 'AIza-REEMPLAZAR' : llmPlaceholder;
  const activeLlmPlaceholder = config.llmProvider === 'gemini' ? geminiPlaceholder : llmPlaceholder;
  const mediaPlaceholder =
    config.videoSource === 'pexels'
      ? 'REEMPLAZAR_CON_TU_PEXELS_API_KEY'
      : config.videoSource === 'pixabay'
      ? 'REEMPLAZAR_CON_TU_PIXABAY_API_KEY'
      : '';
  const needsMediaCheck = config.videoSource !== 'local';
  const needsLlmCheck = config.scriptMode === 'llm' && config.llmProvider !== 'ollama';

  const interactiveWizard = config.interactiveConsoleSetup
    ? `
def prompt_non_empty(label: str, numeric: bool = False) -> str:
    while True:
        val = input(label).strip()
        if not val:
            print("Este campo es obligatorio.")
            continue
        if numeric and not val.isdigit():
            print("Debe contener solo números.")
            continue
        return val


def parse_env_file(path: Path) -> dict[str, str]:
    data: dict[str, str] = {}
    if not path.exists():
        return data
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        data[k.strip()] = v.strip()
    return data


def is_placeholder_env(env_map: dict[str, str]) -> bool:
    api_id = env_map.get("TELEGRAM_API_ID", "")
    api_hash = env_map.get("TELEGRAM_API_HASH", "")
    bot_token = env_map.get("TELEGRAM_BOT_TOKEN", "")
    if not api_id.isdigit() or api_id == "12345678":
        return True
    if not api_hash or "tu_api_hash" in api_hash:
        return True
    if not bot_token or ":" not in bot_token or "ABCdefGhIJK" in bot_token:
        return True
    return False


def ensure_interactive_credentials() -> None:
    env_path = ROOT_DIR / ".env"
    config_path = ROOT_DIR / "config.toml"

    existing_env = parse_env_file(env_path)
    needs_env = is_placeholder_env(existing_env)

    config_text = config_path.read_text(encoding="utf-8")
    needs_media = ${needsMediaCheck ? `"${mediaPlaceholder}" in config_text` : 'False'}
    needs_llm = ${needsLlmCheck ? `"${activeLlmPlaceholder}" in config_text` : 'False'}
    needs_api_key = "CAMBIA_ESTA_API_KEY_INTERNA" in config_text

    if not (needs_env or needs_media or needs_llm or needs_api_key):
        return

    print("\\n====================================================")
    print("  Configuración inicial de TurboGram en consola")
    print("  (Solo se pedirá una vez y se guardará en disco)")
    print("====================================================\\n")

    try:
        mpt_api_key = existing_env.get("MPT_API_KEY", "")
        if not mpt_api_key or "CAMBIA_ESTA_API_KEY_INTERNA" in mpt_api_key:
            mpt_api_key = secrets.token_hex(24) if ${config.requireApiKey ? 'True' : 'False'} else ""

        if needs_env:
            api_id = prompt_non_empty("1) TELEGRAM_API_ID (solo números, desde my.telegram.org): ", numeric=True)
            api_hash = prompt_non_empty("2) TELEGRAM_API_HASH (32 caracteres, desde my.telegram.org): ")
            bot_token = prompt_non_empty("3) TELEGRAM_BOT_TOKEN (formato 123456:ABC..., desde @BotFather): ")
            allowed_ids = ""
            if ${config.whitelistEnabled ? 'True' : 'False'}:
                allowed_ids = prompt_non_empty("4) Tu ID numérico de Telegram (desde @userinfobot, o varios separados por coma): ")

            env_lines = [
                f"TELEGRAM_API_ID={api_id}",
                f"TELEGRAM_API_HASH={api_hash}",
                f"TELEGRAM_BOT_TOKEN={bot_token}",
                f"ALLOWED_USER_IDS={allowed_ids}",
                f"MPT_API_URL=${defaultApiUrl}",
                f"MPT_API_KEY={mpt_api_key}",
                "SHARED_STORAGE_DIR=./MoneyPrinterTurbo/storage",
                "MATERIALS_DIR=./materials",
            ]
            env_path.write_text("\\n".join(env_lines) + "\\n", encoding="utf-8")
            try:
                os.chmod(env_path, 0o600)
            except OSError:
                pass
            print("-> Archivo .env guardado correctamente.")
        elif needs_api_key and mpt_api_key:
            existing_env["MPT_API_KEY"] = mpt_api_key
            env_path.write_text("\\n".join(f"{k}={v}" for k, v in existing_env.items()) + "\\n", encoding="utf-8")

        if needs_media:
            media_key = prompt_non_empty("5) API Key de ${config.videoSource} (obtenida en ${config.videoSource === 'pixabay' ? 'pixabay.com/api/docs/' : 'pexels.com/api'}): ")
            config_text = config_text.replace("${mediaPlaceholder}", media_key)

        if needs_llm:
            llm_key = prompt_non_empty("6) API Key de ${config.llmProvider} (generación de guiones, no es de Telegram): ")
            config_text = config_text.replace("${activeLlmPlaceholder}", llm_key, 1)

        if mpt_api_key and "CAMBIA_ESTA_API_KEY_INTERNA" in config_text:
            config_text = config_text.replace("CAMBIA_ESTA_API_KEY_INTERNA", mpt_api_key)

        config_path.write_text(config_text, encoding="utf-8")
        print("-> Archivo config.toml actualizado correctamente.\\n")
    except EOFError:
        print("ERROR: La consola no permitió entrada interactiva y faltan credenciales en .env / config.toml.")
        sys.exit(1)
`
    : `
def ensure_interactive_credentials() -> None:
    if not (ROOT_DIR / ".env").exists():
        print("ERROR: Falta el archivo .env en /home/container. Renombra .env.example a .env y añade tus claves.")
        sys.exit(1)
`;

  const tmpSetupCode = config.useLocalTmpDir
    ? `
def configure_local_tmp() -> Path:
    tmp_dir = ROOT_DIR / ".tmp"
    tmp_dir.mkdir(parents=True, exist_ok=True)
    os.environ["TMPDIR"] = str(tmp_dir)
    os.environ["TEMP"] = str(tmp_dir)
    os.environ["TMP"] = str(tmp_dir)
    os.environ["PIP_NO_CACHE_DIR"] = "1"
    return tmp_dir


def clean_local_tmp(tmp_dir: Path) -> None:
    shutil.rmtree(tmp_dir, ignore_errors=True)
    tmp_dir.mkdir(parents=True, exist_ok=True)
`
    : `
def configure_local_tmp() -> Path | None:
    return None


def clean_local_tmp(_tmp_dir: Path | None) -> None:
    return None
`;

  return `import importlib.util
import os
import secrets
import shutil
import signal
import site
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent
MPT_DIR = ROOT_DIR / "MoneyPrinterTurbo"
API_PORT = ${config.apiInternalPort}


def run_step(cmd: list[str], cwd: Path | None = None) -> None:
    subprocess.run(cmd, cwd=str(cwd or ROOT_DIR), check=True)
${tmpSetupCode}${interactiveWizard}

def check_python_version() -> None:
    if sys.version_info >= (3, 13):
        print(
            f"AVISO: Estás usando Python {sys.version_info.major}.{sys.version_info.minor}. "
            "Se recomienda seleccionar Python 3.11 o 3.12 en panel.plugged.host para compatibilidad total con MoneyPrinterTurbo."
        )


def configure_local_site_packages() -> None:
    py_tag = f"{sys.version_info.major}.{sys.version_info.minor}"
    local_prefix = ROOT_DIR / ".local"
    local_site = local_prefix / "lib" / f"python{py_tag}" / "site-packages"
    local_bin = local_prefix / "bin"

    local_site.mkdir(parents=True, exist_ok=True)
    site.addsitedir(str(local_site))

    existing_pp = os.environ.get("PYTHONPATH", "")
    pp_parts = [p for p in existing_pp.split(os.pathsep) if p]
    if str(local_site) not in pp_parts:
        os.environ["PYTHONPATH"] = os.pathsep.join([str(local_site), *pp_parts])

    existing_path = os.environ.get("PATH", "")
    path_parts = [p for p in existing_path.split(os.pathsep) if p]
    if local_bin.exists() and str(local_bin) not in path_parts:
        os.environ["PATH"] = os.pathsep.join([str(local_bin), *path_parts])


def ensure_environment() -> None:
    check_python_version()
    local_tmp = configure_local_tmp()
    configure_local_site_packages()
    ensure_interactive_credentials()

    if not shutil.which("ffmpeg"):
        print("AVISO: No se detectó 'ffmpeg' en el PATH. MoneyPrinterTurbo lo necesita para renderizar.")

    if not MPT_DIR.exists():
        print("Clonando harry0703/MoneyPrinterTurbo...")
        run_step(["git", "clone", "--depth", "1", "https://github.com/harry0703/MoneyPrinterTurbo.git"])

    materials_dir = ROOT_DIR / "materials"
    materials_dir.mkdir(parents=True, exist_ok=True)
    cfg_raw = (ROOT_DIR / "config.toml").read_text(encoding="utf-8")
    if 'material_directory = "./materials"' in cfg_raw:
        cfg_raw = cfg_raw.replace('material_directory = "./materials"', f'material_directory = "{materials_dir.resolve()}"')
    (MPT_DIR / "config.toml").write_text(cfg_raw, encoding="utf-8")
    (ROOT_DIR / "bot_session").mkdir(parents=True, exist_ok=True)

    py_tag = f"{sys.version_info.major}.{sys.version_info.minor}"
    local_prefix = ROOT_DIR / ".local"
    marker = ROOT_DIR / ".deps_installed"
    required_modules = ("pyrogram", "httpx", "dotenv", "uvicorn", "fastapi", "loguru")
    marker_matches = marker.exists() and marker.read_text(encoding="utf-8").strip() == py_tag
    modules_ready = all(importlib.util.find_spec(mod) is not None for mod in required_modules)

    if not (marker_matches and modules_ready):
        print(f"Instalando dependencias para Python {py_tag} en ./.local (usando directorio temporal local)...")
        run_step([sys.executable, "-m", "pip", "install", "--no-cache-dir", "--prefix", str(local_prefix), "-r", str(ROOT_DIR / "requirements.txt")])
        run_step([sys.executable, "-m", "pip", "install", "--no-cache-dir", "--prefix", str(local_prefix), "-r", str(MPT_DIR / "requirements.txt")])
        configure_local_site_packages()
        clean_local_tmp(local_tmp)
        marker.write_text(f"{py_tag}\\n", encoding="utf-8")


def wait_for_api(api_proc: subprocess.Popen, timeout_seconds: int = 90) -> None:
    url = f"http://127.0.0.1:{API_PORT}/docs"
    deadline = time.monotonic() + timeout_seconds
    while time.monotonic() < deadline:
        if api_proc.poll() is not None:
            print(f"ERROR: MoneyPrinterTurbo API terminó inesperadamente (código {api_proc.returncode}).")
            sys.exit(api_proc.returncode or 1)
        try:
            with urllib.request.urlopen(url, timeout=2):
                return
        except Exception:
            time.sleep(2)
    print("AVISO: La API tardó en responder; continuando arranque del bot...")


def main() -> None:
    ensure_environment()
    env = os.environ.copy()
    env["PYTHONUNBUFFERED"] = "1"

    print(f"Iniciando MoneyPrinterTurbo API en 127.0.0.1:{API_PORT}...")
    api_proc = subprocess.Popen(
        [sys.executable, "-u", "main.py"],
        cwd=str(MPT_DIR),
        env=env,
    )

    def shutdown(*_args: object) -> None:
        if api_proc.poll() is None:
            api_proc.terminate()
            try:
                api_proc.wait(timeout=8)
            except subprocess.TimeoutExpired:
                api_proc.kill()
        sys.exit(0)

    signal.signal(signal.SIGINT, shutdown)
    signal.signal(signal.SIGTERM, shutdown)

    wait_for_api(api_proc)
    print("Iniciando TurboGram Bot (Kurigram MTProto)...")
    try:
        bot_proc = subprocess.Popen(
            [sys.executable, "-u", str(ROOT_DIR / "bot" / "bot.py")],
            cwd=str(ROOT_DIR),
            env=env,
        )
        sys.exit(bot_proc.wait())
    finally:
        shutdown()


if __name__ == "__main__":
    main()
`;
}

export function generateStartSh(config: StackConfig): string {
  const tmpLines = config.useLocalTmpDir
    ? `mkdir -p "$ROOT_DIR/.tmp"
export TMPDIR="$ROOT_DIR/.tmp"
export TEMP="$ROOT_DIR/.tmp"
export TMP="$ROOT_DIR/.tmp"
export PIP_NO_CACHE_DIR=1

`
    : '';

  return `#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT_DIR"

${tmpLines}exec python3 -u "$ROOT_DIR/main.py"
`;
}

export function generateEnvExample(config: StackConfig): string {
  const isSingleContainer = config.deploymentTarget === 'single_container';
  const apiUrl = isSingleContainer
    ? `http://127.0.0.1:${config.apiInternalPort}`
    : `http://moneyprinter-api:${config.apiInternalPort}`;
  const storageDir = isSingleContainer ? './MoneyPrinterTurbo/storage' : '/shared_storage';

  const materialsDir = isSingleContainer ? './materials' : '/materials';

  return `# Credenciales MTProto desde https://my.telegram.org (evaden el límite de 50 MB hasta 2 GB)
TELEGRAM_API_ID=12345678
TELEGRAM_API_HASH=tu_api_hash_de_32_caracteres

# Token generado con @BotFather en Telegram
TELEGRAM_BOT_TOKEN=123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ

# IDs numéricos de Telegram autorizados (separados por coma). Puedes obtener tu ID con @userinfobot
ALLOWED_USER_IDS=${config.whitelistEnabled ? config.allowedUserIds || '123456789' : ''}

# Conexión hacia la API de MoneyPrinterTurbo
MPT_API_URL=${apiUrl}
MPT_API_KEY=${config.requireApiKey ? 'CAMBIA_ESTA_API_KEY_INTERNA' : ''}
SHARED_STORAGE_DIR=${storageDir}
MATERIALS_DIR=${materialsDir}
`;
}

export function generateReadmeMd(config: StackConfig): string {
  const isSingleContainer = config.deploymentTarget === 'single_container';

  const setupSection = isSingleContainer
    ? `## 2. Subir archivos a Plugged Host (panel.plugged.host)
1. Sube todo el contenido de este paquete a la carpeta raíz \`/home/container\` mediante SFTP o el gestor de archivos de \`panel.plugged.host\`.
2. En el Egg de Python del panel, selecciona **Python 3.11 o 3.12** (evita Python 3.14), con al menos **${config.memoryLimitGb} GB de RAM** y soporte de **ffmpeg** e **ImageMagick**.
${config.useLocalTmpDir ? '3. El lanzador usa `./.tmp` dentro de `/home/container` como `TMPDIR` para evitar que se llene `/tmp` en memoria durante `pip install` y FFmpeg.\n' : ''}${
  config.interactiveConsoleSetup
    ? `${config.useLocalTmpDir ? '4' : '3'}. **No necesitas editar \`.env\` ni \`config.toml\` a mano**: al presionar Start, la consola de \`panel.plugged.host\` te pedirá las credenciales paso a paso y las guardará automáticamente.`
    : `${config.useLocalTmpDir ? '4' : '3'}. Renombra \`.env.example\` a \`.env\` y añade tus credenciales reales en \`.env\` y \`config.toml\`.`
}

## 3. Arranque en panel.plugged.host
En la pestaña **Startup** del panel, configura el archivo principal en:
- **App / Main file (\`PY_FILE\`)**: \`main.py\` (o \`bash start.sh\` si usas comando personalizado)

Al iniciar, \`main.py\` verificará tus credenciales en consola, clonará \`MoneyPrinterTurbo\`, instalará dependencias, arrancará FastAPI en \`127.0.0.1:${config.apiInternalPort}\` y ejecutará el bot de Kurigram en primer plano.
${config.videoSource === 'local' ? '\n> **Clips locales:** Envía uno o varios archivos `.mp4` directamente al chat del bot para usarlos como fondos (sin necesitar clave de Pexels).\n' : ''}${config.scriptMode === 'manual' ? '> **Guion manual:** Pega directamente el guion escrito con tu IA en el chat del bot (sin necesitar clave de DeepSeek ni OpenAI).\n' : ''}`
    : `## 2. Preparar el repositorio de MoneyPrinterTurbo
En la misma carpeta donde descomprimiste este paquete, clona el proyecto oficial:

\`\`\`bash
git clone https://github.com/harry0703/MoneyPrinterTurbo.git
\`\`\`

## 3. Configurar secretos y proveedores
1. Copia la plantilla de variables de entorno y rellena tus credenciales reales:
   \`\`\`bash
   cp .env.example .env
   nano .env
   \`\`\`
2. Revisa \`config.toml\` para confirmar ${config.videoSource === 'local' ? 'tu carpeta `./materials`' : `tu API key gratuita de **${config.videoSource}**`}${config.scriptMode === 'manual' ? ' (modo guion manual: no requiere clave LLM)' : ` y tu clave de **${config.llmProvider}**`}${config.requireApiKey ? ' (asegúrate de que `api_key` coincida con `MPT_API_KEY` en `.env`)' : ''}.

## 4. Levantar el stack con Docker Compose
\`\`\`bash
docker compose up -d --build
\`\`\`

Para revisar los registros del bot en tiempo real:
\`\`\`bash
docker compose logs -f telegram-bot
\`\`\``;

  return `# MoneyPrinterTurbo + Bot de Telegram Kurigram (MTProto)

Paquete generado (${isSingleContainer ? 'Contenedor único para Plugged Host / Pterodactyl' : 'Docker Compose para VPS'}) con bloqueo estricto de **1 proceso activo a la vez** y flujo en **2 pasos** con revisión previa de guion.

## 1. Requisitos previos
- Servidor con **4+ vCPU** y **${config.memoryLimitGb} GB+ de RAM** recomendada.
- Credenciales de Telegram:
  - \`TELEGRAM_API_ID\` y \`TELEGRAM_API_HASH\` desde https://my.telegram.org
  - \`TELEGRAM_BOT_TOKEN\` desde @BotFather

${setupSection}

## Decisiones activas en esta configuración
- **Límite de subida:** Hasta **2 GB** vía protocolo MTProto directo con Kurigram${config.useFastCrypto ? ' (`kurigram[fast]`)' : ''}.
- **Concurrencia:** \`max_concurrent_tasks = 1\`, \`max_queued_tasks = 0\` y \`asyncio.Lock()\` estricto en Python.
- **Limpieza de disco:** ${config.autoCleanupTasks ? 'Activada (`storage/tasks/{task_id}` se elimina al finalizar el envío).' : 'Desactivada (recuerda limpiar `storage/tasks/` periódicamente).'}
`;
}

export function generateAllFiles(config: StackConfig): GeneratedFile[] {
  const isSingleContainer = config.deploymentTarget === 'single_container';

  const coreFiles: GeneratedFile[] = isSingleContainer
    ? [
        {
          path: 'main.py',
          language: 'python',
          summary: 'Lanzador universal para panel.plugged.host (arranca MoneyPrinterTurbo en 127.0.0.1 + bot Kurigram).',
          content: generatePluggedMainPy(config),
        },
        {
          path: 'requirements.txt',
          language: 'plaintext',
          summary: 'Dependencias en raíz para auto-instalación en Eggs Python de Pterodactyl.',
          content: generateRequirementsTxt(config),
        },
        {
          path: 'start.sh',
          language: 'plaintext',
          summary: 'Script opcional de arranque por shell para contenedores con Startup Command editable.',
          content: generateStartSh(config),
        },
      ]
    : [
        {
          path: 'docker-compose.yml',
          language: 'yaml',
          summary: 'Orquestación de MoneyPrinterTurbo y el bot en red privada Docker con volumen compartido.',
          content: generateDockerCompose(config),
        },
        {
          path: 'bot/Dockerfile',
          language: 'dockerfile',
          summary: 'Imagen ligera Python 3.12 para ejecutar el bot de Kurigram.',
          content: generateBotDockerfile(),
        },
        {
          path: 'bot/requirements.txt',
          language: 'plaintext',
          summary: 'Dependencias Python del contenedor del bot.',
          content: generateRequirementsTxt(config),
        },
      ];

  return [
    ...coreFiles,
    {
      path: 'bot/bot.py',
      language: 'python',
      summary: 'Cliente Kurigram MTProto con asyncio.Lock estricto (1/1), flujo de guion en 2 pasos y limpieza.',
      content: generateBotPy(config),
    },
    {
      path: 'config.toml',
      language: 'toml',
      summary: 'Configuración de MoneyPrinterTurbo con max_concurrent_tasks = 1 y proveedor seleccionado.',
      content: generateConfigToml(config),
    },
    {
      path: '.env.example',
      language: 'plaintext',
      summary: 'Plantilla segura de variables de entorno para api_id, api_hash, bot_token y whitelist.',
      content: generateEnvExample(config),
    },
    {
      path: 'README.md',
      language: 'markdown',
      summary: 'Guía rápida de despliegue, configuración de secretos y comandos de arranque.',
      content: generateReadmeMd(config),
    },
  ];
}

export async function downloadBundleZip(files: GeneratedFile[]): Promise<void> {
  const zip = new JSZip();
  for (const file of files) {
    zip.file(file.path, file.content);
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'turbogram-moneyprinter-stack.zip';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function downloadSingleFile(file: GeneratedFile): void {
  const blob = new Blob([file.content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = file.path.split('/').pop() || 'archivo.txt';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
