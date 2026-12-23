#!/bin/zsh
# Renders the film in 16 parts, three at a time, and joins them. render.sh wide | tall. Needs the film page on port 8123, the upright one (OUT=film/dist-tall node film/build.mjs) on 8124.
cd ${0:A:h:h}; export PATH=~/.claude/tools/video-studio/.venv/bin:$PATH
if [ "$1" = tall ]; then export PORT=8124; name=film-tall; o=(film-tall '{}' 'tall&z=1&n=64' --size 1080x2160 --dpr 1); else name=film-4k; o=(film '{}' 'z=2&n=64' --size 1920x1080 --dpr 2); fi
mkdir -p out/$o[1]; seq 0 15 | xargs -P3 -I'{}' film/part.sh $o
for i in $(seq -w 0 14); do echo "file '$PWD/out/$o[1]/$i.mp4'"; done > out/$o[1]/list.txt
ffmpeg -v error -y -f concat -safe 0 -i out/$o[1]/list.txt -c copy -movflags +faststart out/$name.mp4 && ffmpeg -i out/$name.mp4 2>&1 | grep -E "Duration|Video:"
