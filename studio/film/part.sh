#!/bin/zsh
# One part: part.sh <folder> <number> <page options> <recorder options…>. Dot moves in the end, so the last piece (14) is one long take and 15 is empty.
[ $2 = 15 ] && exit 0
f=$(printf %02d $2); d=out/$1; [ -f $d/$f.done ] && exit 0
s=2.75; [ $2 = 14 ] && s=5.5
python film/record.py "http://localhost:${PORT:-8123}/?$3&from=$(python -c "print($2*2.75)")" $d/$f.mp4 --seconds $s --fps 60 --crf 11 --preset medium --ready "window.__ready" "${@:4}" > $d/$f.log 2>&1 && touch $d/$f.done
