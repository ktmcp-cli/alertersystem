# Alerter System CLI - AI Agent Guide

This CLI provides programmatic access to the Alerter System Monitoring API.

## Quick Start for AI Agents

```bash
alertersystem config set --token YOUR_TOKEN
alertersystem alerts list
alertersystem monitors list
```

## Available Commands

### config
- `alertersystem config set --token <token>` - Set bearer token
- `alertersystem config get <key>` - Get config value
- `alertersystem config list` - Show all config

### alerts
- `alertersystem alerts list [--status open|acknowledged|resolved]` - List alerts
- `alertersystem alerts get <alert-id>` - Get alert details
- `alertersystem alerts acknowledge <alert-id>` - Acknowledge alert
- `alertersystem alerts resolve <alert-id>` - Resolve alert

### monitors
- `alertersystem monitors list` - List all monitors
- `alertersystem monitors get <monitor-id>` - Get monitor details
- `alertersystem monitors create --name <name> --url <url> [--interval <seconds>] [--type http|https|tcp|ping]` - Create monitor
- `alertersystem monitors delete <monitor-id>` - Delete monitor

### notifications
- `alertersystem notifications list` - List all notifications
- `alertersystem notifications get <notification-id>` - Get notification details

## Tips for Agents

- All commands support `--json` for machine-readable output
- Filter critical alerts: `alertersystem alerts list --json | jq '.[] | select(.severity == "critical")'`
- Acknowledge all open alerts: `alertersystem alerts list --status open --json | jq -r '.[].id' | xargs -I{} alertersystem alerts acknowledge {}`
