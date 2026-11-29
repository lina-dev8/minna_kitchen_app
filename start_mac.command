#!/bin/bash
cd "$(dirname "$0")"
echo "Starting Minna Kitchen on http://localhost:3000"
echo "If 'node' is not found, install Node.js 22+ first."
node start-server.mjs
