#!/bin/sh
# bob.sh <what to run in apps/skate-tech-park> <folder under trailer/out to bring back>
S=/private/tmp/claude-501/s/876462128721/scratchpad
cd "$(dirname "$0")/../../../.." && bun run builder run apps/skate-tech-park sh -c "$1; echo @@TAR; tar czf - -C trailer/out $2 | base64; echo @@END" > "$S/bob.log" 2>&1
sed '/@@TAR/,/@@END/d' "$S/bob.log" | tail -25
mkdir -p apps/skate-tech-park/trailer/out && sed -n '/^@@TAR/,/^@@END/p' "$S/bob.log" | grep -v '^@@' | base64 -d | tar xzf - -C apps/skate-tech-park/trailer/out
