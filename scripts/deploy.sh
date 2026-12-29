#!/bin/sh
# Puts the current code on a Sprite. The home's key and record live in ~/data on the Sprite and are never replaced.
# usage: scripts/deploy.sh <sprite> [folder with key and home.json, first time only]
set -eu
sprite=${1:?name the Sprite}; first=${2:-}; cd "$(dirname "$0")/.."
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
COPYFILE_DISABLE=1 tar --no-xattrs -czf "$tmp/app.tgz" agent web package.json
set -- --file "$tmp/app.tgz:/tmp/up/app.tgz"
[ -z "$first" ] || set -- "$@" --file "$first/key:/tmp/up/key" --file "$first/home.json:/tmp/up/home.json"
fly sprites exec -s "$sprite" --no-stdin "$@" -- bash -lc '
  set -eu; umask 077; mkdir -p ~/data; touch ~/data/stay-awake; trap "rm -f ~/data/stay-awake" EXIT
  for f in key home.json; do [ -s ~/data/$f ] || [ ! -f /tmp/up/$f ] || sudo cat /tmp/up/$f > ~/data/$f; done; sudo rm -f /tmp/up/key /tmp/up/home.json
  rm -rf ~/app.new; mkdir ~/app.new; tar -xzf /tmp/up/app.tgz -C ~/app.new; rm -rf ~/app.old; [ ! -d ~/app ] || mv ~/app ~/app.old; mv ~/app.new ~/app
  node=$(command -v node)
  sprite-env services create http --restart always --port 8080 --protocol http --env DATA_DIR=$HOME/data -- "$node" "$HOME/app/agent/server.mjs" >/dev/null
  sprite-env services restart http >/dev/null
  # If an alarm is ever lost, this still looks in on the home four times an hour.
  sprite-env automation create look-in --cron "*/15 * * * *" --exec --after sleep_if_woken --timeout 30 -- /usr/bin/curl -fsS -o /dev/null http://localhost:8080/api/record >/dev/null 2>&1 || sprite-env automation update look-in --cron "*/15 * * * *" >/dev/null
  i=0; until curl -fsS -o /dev/null http://localhost:8080/api/record; do i=$((i+1)); [ $i -lt 20 ] || { sprite-env services logs http --lines 30; exit 1; }; sleep 0.5; done; echo "agent is up"'
