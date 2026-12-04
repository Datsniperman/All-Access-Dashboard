#!/usr/bin/env bash
# Raspberry Pi Stage/Green Room Chromium Kiosk launcher
CORE_URL="${1:-http://localhost:4740}"
exec chromium-browser --kiosk --noerrdialogs --disable-infobars --autoplay-policy=no-user-gesture-required "$CORE_URL"
