#!/usr/bin/env bash
# Starts the routing engine, which also serves the app, and opens the browser.
# Made by "npm run package" from pipeline/package/linux/. Needs nothing but Bash and coreutils.

# The port stays the same: browsers keep profiles and homes by address.
port={{port}}
id='{{id}}'
address="http://127.0.0.1:$port"
self=$(readlink -f -- "${BASH_SOURCE[0]}")
log_folder="${XDG_CACHE_HOME:-$HOME/.cache}"
log="$log_folder/tampere-housing-map.log"

# Started from a file manager, there may be no window to show messages in or to close.
if [[ ! -t 1 && -z ${HOUSING_MAP_IN_TERMINAL-} ]]; then
  export HOUSING_MAP_IN_TERMINAL=1
  for terminal in 'xdg-terminal-exec' 'konsole -e' 'gnome-terminal --' 'kgx --' 'ptyxis --' \
    'xfce4-terminal -x' 'x-terminal-emulator -e' 'alacritty -e' 'kitty' 'xterm -e'; do
    read -ra command <<<"$terminal"
    command -v "${command[0]}" >/dev/null && exec "${command[@]}" "$self"
  done
  # None found: go on without a window.
fi

fail() {
  printf '\n%s\n\n' "$1"
  [[ -t 0 ]] && read -rp 'Enter: sulje / close '
  exit 1
}

# Asks the address for a page. Fails when nothing answers there. Not with curl: some systems lack it.
ask() {
  timeout 10 bash -c '
    exec 3<>"/dev/tcp/127.0.0.1/$1" || exit 1
    printf "GET %s HTTP/1.1\r\nHost: 127.0.0.1:%s\r\nConnection: close\r\n\r\n" "$2" "$1" >&3
    cat <&3' ask "$port" "$1" 2>/dev/null
}

is_port_free() {
  ! timeout 10 bash -c 'exec 3<>"/dev/tcp/127.0.0.1/$1"' ask "$port" 2>/dev/null
}

open_browser() {
  if ! command -v xdg-open >/dev/null || ! xdg-open "$address/" >/dev/null 2>&1; then
    printf '  Avaa selaimessa / Open in your browser: %s\n\n' "$address/"
  fi
}

cd -- "$(dirname -- "$self")" || exit 1

[[ $(uname -m) == x86_64 ]] || fail '  Tarvitaan 64-bittinen Intel- tai AMD-suoritin (x86-64).
  A 64-bit Intel or AMD processor (x86-64) is needed.'

[[ -x engine/motis && -f engine/data/tt.bin ]] || fail '  Pura ensin koko paketti ja käynnistä start.sh puretusta kansiosta.
  Extract the whole package first, and run start.sh in the extracted folder.'

if ! is_port_free; then
  if ask /build.txt | grep -qF -- "$id"; then
    open_browser
    exit 0
  fi
  fail "  Toinen ohjelma tai kartan toinen versio on jo käynnissä osoitteessa $address.
  Sulje se ja yritä uudelleen.

  Another program, or another version of the map, is already running at $address.
  Close it and try again."
fi

cat <<'TEXT'

  Asuntokartta käynnistyy ja avautuu selaimeen.
  Pidä tämä ikkuna auki. Kun suljet sen tai painat Ctrl+C, kartta sammuu.

  The housing map is starting and will open in your browser.
  Keep this window open. Closing it or pressing Ctrl+C stops the map.

TEXT

mkdir -p -- "$log_folder"
engine/motis server -d engine/data >"$log" 2>&1 &
engine=$!
trap 'kill "$engine" 2>/dev/null; wait "$engine" 2>/dev/null' EXIT
trap 'exit 0' HUP INT TERM

# Opens the browser once the engine answers. Gives up when it has stopped.
while kill -0 "$engine" 2>/dev/null; do
  if ask /api/v1/health | head -n 1 | grep -q ' 200'; then
    open_browser
    break
  fi
  sleep 1
done

wait "$engine"
fail "  Kartta sammui. Lisätietoja / The map stopped. Details:
  $log"
