#!/usr/bin/env bash
set -euo pipefail
if [[ $1 == --inside ]]; then
  shift
  unit=$1; shift
  group=$(awk -F: '$1 == 0 {print $3}' /proc/self/cgroup)
  [[ -n $group && ${group##*/} == "$unit" ]]
  [[ $(stat -fc %T /sys/fs/cgroup) == cgroup2fs ]]
  check() {
    local value
    value=$(<"/sys/fs/cgroup$group/$1")
    printf '%s %s=%s\n' "$group" "$1" "$value"
    [[ $value == "$2" ]]
  }
  check memory.max 402653184
  check memory.swap.max 0
  check pids.max 32
  check cpu.max '50000 100000'
  wall=$(systemctl show "$unit" -p RuntimeMaxUSec --value)
  printf 'RuntimeMaxUSec=%s\n' "$wall"
  [[ $wall == '2min' ]]
  exec "$@"
fi
label=$1; shift
unit="shim-${GITHUB_RUN_ID}-${GITHUB_RUN_ATTEMPT}-${label}.service"
sudo systemd-run --unit="$unit" --wait --pipe --collect --quiet --service-type=exec \
  --uid="$(id -u)" --gid="$(id -g)" --working-directory="$PWD" \
  --setenv="PATH=$PATH" --setenv="HOME=$HOME" --setenv="DSH_ECOSYSTEM_ROOT=$GITHUB_WORKSPACE" \
  --setenv=NODE_OPTIONS=--max-old-space-size=192 --setenv=UV_THREADPOOL_SIZE=1 \
  -p MemoryMax=384M -p MemorySwapMax=0 -p TasksMax=32 -p CPUQuota=50% \
  -p CPUQuotaPeriodSec=100ms -p RuntimeMaxSec=120s -p TimeoutStopSec=1s \
  /bin/bash "$0" --inside "$unit" "$@"
