#!/bin/bash
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is not installed. Download the LTS version from https://nodejs.org, then double-click this file again."
  read -p "Press Enter to close…"; exit 1
fi
(sleep 4; open "http://localhost:3000") &
node server/server.js
