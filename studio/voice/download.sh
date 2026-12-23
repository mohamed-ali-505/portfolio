#!/bin/zsh
# Needed once before `npm run voice`: Python, its packages and the speech models (about 7 GB). They were removed on 2026-12-23 to free the disk.
# Qwen3-TTS (Apache 2.0) speaks; Whisper (MIT) only checks the takes. Goes on where it stopped.
set -e
here=${0:A:h}; cd ~/.claude/tools/video-studio; export HF_HOME=$PWD/.hf UV_PYTHON_INSTALL_DIR=$PWD/.python HF_HUB_DISABLE_TELEMETRY=1 HF_XET_HIGH_PERFORMANCE=1
[ -d .venv-tts ] || .venv/bin/uv venv -q --python 3.12 .venv-tts
.venv/bin/uv pip install -q --no-cache --python .venv-tts/bin/python -r $here/requirements.txt
for m in whisper-large-v3-turbo-4bit Qwen3-TTS-12Hz-1.7B-Base-8bit; do
  until .venv-tts/bin/hf download mlx-community/$m > /dev/null 2>&1; do sleep 5; done; echo "$m $(date +%H:%M)"
done
mkdir -p whisper; ln -sf ../.hf/hub/models--mlx-community--whisper-large-v3-turbo-4bit/snapshots/*/* whisper/
