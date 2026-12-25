#!/bin/sh
# bob.sh <what to run in apps/skate-tech-park> <folder under trailer/out to bring back>
L=/private/tmp/claude-501/s/876462128721/scratchpad/bob.log
cd "$(dirname "$0")/../../../.." && [ -n "$1" ] && bun run builder run apps/skate-tech-park sh -c "$1; echo @@TAR; tar czf - -C trailer/out $2 | base64; echo @@END" > "$L" 2>&1
sed 's/^\[apps[^]]*\] //' "$L" | sed '/^@@TAR/,/^@@END/d' | tail -25 | cut -c1-200
mkdir -p apps/skate-tech-park/trailer/out && sed 's/^\[apps[^]]*\] //' "$L" | sed -n '/^@@TAR/,/^@@END/p' | grep -v '^@@' | base64 -d | tar xzf - -C apps/skate-tech-park/trailer/out
