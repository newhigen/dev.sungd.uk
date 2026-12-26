#!/usr/bin/env bash
# 깨졌으면 알려 준다. PR 전에 돌린다(전역 훅 pr_check.py 가 `gh pr create` 앞에서 부른다).
#
#   ./check.sh
#
# 1) astro check — 타입과 템플릿. 지금 있는 기존 오류는 실패로 치지 않고 개수만 보여 준다
#    (오류가 0개가 되면 이 스크립트도 자동으로 필수로 바뀐다).
# 2) astro build — 임시 폴더로 빌드해 깨지지 않는지 본다. 기존 dist/ 는 안 건드린다.
#
# ⚠ repo 를 `.claude/worktrees/` 밑 worktree 에서 체크아웃하면, vite(rolldown)가 워크스페이스
#   루트를 메인 체크아웃으로 잘못 잡아 `astro/tsconfigs/strict` 를 못 찾고 깨진다(astro 7.3.5 +
#   vite 8.3.x, 2026-10-03 확인). node_modules 를 심링크로 두면 또 다른 버그(가상 모듈 경로가
#   겹쳐 build 가 깨짐)가 난다. 그래서 repo 밖에서 돌린다.
#   의존성은 `~/.cache/site-check/<사이트>/<잠금 파일 지문>/node_modules` 에 한 번만 복사해 두고, 소스만 그 아래
#   임시 폴더로 옮긴다. node 가 위 폴더에서 node_modules 를 찾으니 링크가 필요 없다. 매번 통째로 복사하면
#   윈도우에서 파일 수만 개를 백신이 다 검사해 몇 분씩 CPU 를 먹었다(2026-12-25).
set -uo pipefail
cd "$(dirname "$0")"

site=$(node -p 'require("./package.json").name')
key=$(git hash-object package-lock.json)
base="$HOME/.cache/site-check/$site"; deps="$base/$key"
if [ ! -d "$deps/node_modules" ]; then
  if [ ! -d node_modules ]; then
    echo "✗ node_modules 가 없다 — npm install 먼저"
    exit 1
  fi
  if ! node -e '
    const a = require("./package-lock.json").packages, b = require("./node_modules/.package-lock.json").packages;
    for (const k in a) if (k && (b[k] ? b[k].version !== a[k].version : !a[k].optional && !a[k].devOptional && !a[k].peer)) { console.log("  " + k); process.exit(1); }
  '; then echo "✗ node_modules 가 package-lock.json 과 다르다 — npm install 먼저"; exit 1; fi
  find "$base" -mindepth 1 -maxdepth 1 -mtime +14 -exec rm -rf {} + 2>/dev/null   # 2주 넘게 안 쓴 지난 의존성
  part="$deps.$$"; mkdir -p "$part"
  if [ "${OS:-}" = Windows_NT ]; then   # 끝 코드 8 부터가 실패다
    MSYS2_ARG_CONV_EXCL='*' robocopy "$(cygpath -w "$PWD/node_modules")" "$(cygpath -w "$part/node_modules")" /E /MT:16 /NFL /NDL /NJH /NJS /NP >/dev/null
    [ $? -lt 8 ]
  else
    cp -Rc node_modules "$part/" 2>/dev/null || { rm -rf "$part/node_modules"; cp -R node_modules "$part/"; }
  fi || { rm -rf "$part"; echo "✗ 의존성을 복사하지 못했다"; exit 1; }
  # 다 복사한 뒤 이름을 바꾼다. 나란히 돌던 다른 검사가 먼저 만들었으면 그것을 쓴다
  if [ -d "$deps" ] || ! mv "$part" "$deps" 2>/dev/null; then rm -rf "$part"; fi
fi

work=$(mktemp -d "$deps/run.XXXXXX")
trap 'rm -rf "$work"' EXIT
if ! git ls-files -z --cached --others --exclude-standard |
     while IFS= read -r -d '' f; do [ -e "$f" ] && printf '%s\0' "$f"; done |
     tar --null -T - -cf - | tar -xf - -C "$work"; then
  echo "✗ 임시 폴더로 복사하지 못했다"
  exit 1
fi
astro="$deps/node_modules/.bin/astro"

fail=0

check_out=$(cd "$work" && "$astro" check 2>&1)
n=$(printf '%s\n' "$check_out" | grep -Eo '^- [0-9]+ error' | grep -Eo '[0-9]+' | head -1)
n=${n:-0}
if [ "$n" = "0" ]; then
  if printf '%s\n' "$check_out" | grep -q "Result ("; then
    echo "✓ astro check"
  else
    echo "✗ astro check (실행 실패)"; printf '%s\n' "$check_out" | tail -10 | sed 's/^/   /'; fail=1
  fi
else
  echo "⚠ astro check (기존 오류 ${n}개 — 고치기 전까진 실패로 안 침)"
fi

if out=$(cd "$work" && "$astro" build --outDir "$work/dist" 2>&1); then
  echo "✓ astro build"
else
  echo "✗ astro build"; printf '%s\n' "$out" | tail -15 | sed 's/^/   /'; fail=1
fi

[ "$fail" = 0 ] && echo "— 멀쩡하다" || echo "— 깨진 게 있다"
exit "$fail"
