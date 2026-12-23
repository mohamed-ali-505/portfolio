#!/bin/zsh
# npm run voice: makes the audio of new and changed sentences of Dot. Works offline, on this Mac.
cd ${0:A:h}; T=~/.claude/tools/video-studio; export HF_HOME=$T/.hf HF_HUB_DISABLE_TELEMETRY=1 HF_HUB_OFFLINE=1 PYTHONWARNINGS=ignore TRANSFORMERS_VERBOSITY=error
[ -d $T/.hf ] || { echo "The speech models are not on this Mac. Once: studio/voice/download.sh (about 7 GB)"; exit 1; }
exec $T/.venv-tts/bin/python speak.py "$@"
