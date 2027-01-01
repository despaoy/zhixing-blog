set -eu
for item in absent-check reuse-deleted copy-old-id uncancellable normalize-body weak-row-cas; do
 group=$(node -p "require('./negative-manifest.json')['$item'].group")
 if GROUP="$group" OUTPUT="negative-$item" node candidate.cjs "../review-mutants/$item/dist" >"negative-$item.log" 2>&1; then
  echo "SURVIVED $item"; exit 1
 else echo "KILLED? $item: $(head -1 "negative-$item.log")"; fi
done
