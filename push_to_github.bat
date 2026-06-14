@echo off
:: EchoType — GitHub Push Script
:: Run this from d:\EchoType after Git is installed

cd /d "d:\EchoType"

echo [1/4] Staging changes...
git add .

echo [2/4] Committing...
git commit -m "feat: Spider-Man x Iron Man HUD theme v2.3

- Replace hex grid background with animated spider web canvas (16 spokes, 9 rings)
- Add web corner SVG anchors with pulsing gold dots
- Replace gear logo with 8-legged spider SVG (gold eyes, breathing animation)
- Spider-Man red/blue now dominant colors; Iron Man gold as trim
- Idle visualizer redesigned as web-ring (red outer, blue inner, gold spokes)
- Scanline now blue->red->gold sweep
- Panel web texture grid overlay
- Top bar dual-stripe (red top, blue bottom) with web strand decoration
- cache-bust bumped to v=2.3
- Update .gitignore to exclude py-env, logs, binaries, memory.json
- Complete README rewrite with architecture diagram, config table, troubleshooting"

echo [3/4] Pulling latest from remote...
git pull origin main --rebase

echo [4/4] Pushing to GitHub...
git push origin main

echo Done! Check https://github.com/rvreddy24/EchoType
pause
