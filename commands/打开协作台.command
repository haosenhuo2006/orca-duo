#!/bin/zsh
set -eu
app="$HOME/Applications/Orca Duo.app"
binary="$app/Contents/MacOS/OrcaDuo"
if [[ ! -x "$binary" ]]; then
  print -u2 "没有找到当前账户安装的 Orca Duo。"
  exit 1
fi
/usr/bin/codesign --verify --deep --strict "$app"
duo_launch_args=()
if /usr/bin/pgrep -x OrcaDuo >/dev/null 2>&1 && ! /usr/sbin/lsof -a -c OrcaDuo -t "$binary" >/dev/null 2>&1; then
  duo_launch_args=(-n)
fi
if [[ "${1:-}" == --check ]]; then
  /usr/bin/plutil -extract CFBundleShortVersionString raw "$app/Contents/Info.plist"
  [[ ${#duo_launch_args} -gt 0 ]] && print "检测到旧版进程，将保留旧窗口并启动已安装的新版。"
  exit 0
fi
exec /usr/bin/open "${duo_launch_args[@]}" "$app"
