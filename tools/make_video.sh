#!/bin/bash
# usage: mk.sh out W H secs_per img1 img2 ...
out=$1; W=$2; H=$3; S=$4; shift 4
n=$#; fps=25; fr=$((S*fps)); xf=0.8
inputs=(); filt=""; i=0
for img in "$@"; do
  inputs+=(-i "$img")
  z="zoompan=z='min(zoom+0.0009,1.12)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=$fr:s=${W}x${H}:fps=$fps"
  filt+="[$i:v]scale=$((W*2)):$((H*2)):force_original_aspect_ratio=increase,crop=$((W*2)):$((H*2)),$z,format=yuv420p,setsar=1[v$i];"
  i=$((i+1))
done
prev="v0"; off=0
for ((k=1;k<n;k++)); do
  off=$(python3 -c "print(round($k*($S-$xf),3))")
  filt+="[$prev][v$k]xfade=transition=fade:duration=$xf:offset=$off[x$k];"; prev="x$k"
done
filt=${filt%;}
ffmpeg -y -loglevel error "${inputs[@]}" -filter_complex "$filt" -map "[$prev]" -an -c:v libx264 -profile:v high -crf 28 -preset slow -movflags +faststart -pix_fmt yuv420p "$out"
