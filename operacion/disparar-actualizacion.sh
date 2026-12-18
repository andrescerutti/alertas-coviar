#!/bin/zsh
# Pide a GitHub que corra ya la actualización de datos. Lo llama launchd cada hora: la tarea programada
# de GitHub se atrasa horas, pero un pedido directo corre enseguida. No maneja credenciales de COVIAR:
# las usa GitHub desde sus propios secretos.
set -eu
cd "$(dirname "$0")/.."
export PATH=/opt/homebrew/bin:/usr/bin:/bin
echo "$(date '+%F %T') pidiendo actualización"
gh workflow run publicar.yml --repo andrescerutti/alertas-coviar --ref main
