#!/bin/sh
# tile.sh <out.jpg> <columns> <pics...>: a labelled contact sheet at most 1024 px wide
out=$1; cols=$2; shift 2; n=$#; w=$((1016 / cols / 2 * 2)); set -- "$@"; args=""; f=""; i=0; T=$(mktemp -d)
for p in "$@"; do cp "$p" "$T/$(printf %03d $i).jpg"; i=$((i+1)); done
ffmpeg -loglevel error -y -i "$T/%03d.jpg" -vf "scale=$w:-2,tile=${cols}x$(( (n + cols - 1) / cols )):padding=2" -frames:v 1 -q:v 3 "$out"
