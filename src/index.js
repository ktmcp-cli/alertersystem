import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import { getConfig, setConfig, isConfigured, getAllConfig } from './config.js';
import {
  listAlerts,
  getAlert,
  acknowledgeAlert,
  resolveAlert,
  listMonitors,
  getMonitor,
  createMonitor,
  deleteMonitor,
  listNotifications,
  getNotification
} from './api.js';

const program = new Command();

// ============================================================
// Helpers
// ============================================================

function printSuccess(message) {
  console.log(chalk.green('✓') + ' ' + message);
}

function printError(message) {
  console.error(chalk.red('✗') + ' ' + message);
}

function printTable(data, columns) {
  if (!data || data.length === 0) {
    console.log(chalk.yellow('No results found.'));
    return;
  }
  const widths = {};
  columns.forEach(col => {
    widths[col.key] = col.label.length;
    data.forEach(row => {
      const val = String(col.format ? col.format(row[col.key], row) : (row[col.key] ?? ''));
      if (val.length > widths[col.key]) widths[col.key] = val.length;
    });
    widths[col.key] = Math.min(widths[col.key], 40);
  });
  const header = columns.map(col => col.label.padEnd(widths[col.key])).join('  ');
  console.log(chalk.bold(chalk.cyan(header)));
  console.log(chalk.dim('─'.repeat(header.length)));
  data.forEach(row => {
    const line = columns.map(col => {
      const val = String(col.format ? col.format(row[col.key], row) : (row[col.key] ?? ''));
      return val.substring(0, widths[col.key]).padEnd(widths[col.key]);
    }).join('  ');
    console.log(line);
  });
  console.log(chalk.dim(`\n${data.length} result(s)`));
}

function printJson(data) {
  console.log(JSON.stringify(data, null, 2));
}

async function withSpinner(message, fn) {
  const spinner = ora(message).start();
  try {
    const result = await fn();
    spinner.stop();
    return result;
  } catch (error) {
    spinner.stop();
    throw error;
  }
}

function requireAuth() {
  if (!isConfigured()) {
    printError('Alerter System token not configured.');
    console.log('\nRun the following to configure:');
    console.log(chalk.cyan('  alertersystem config set token YOUR_BEARER_TOKEN'));
    process.exit(1);
  }
}

function alertStatusColor(status) {
  switch ((status || '').toLowerCase()) {
    case 'open': case 'firing': case 'critical': return chalk.red(status);
    case 'acknowledged': return chalk.yellow(status);
    case 'resolved': case 'closed': return chalk.green(status);
    default: return status;
  }
}

function monitorStatusColor(status) {
  switch ((status || '').toLowerCase()) {
    case 'up': case 'ok': case 'operational': return chalk.green(status);
    case 'down': case 'error': case 'critical': return chalk.red(status);
    case 'degraded': case 'warning': return chalk.yellow(status);
    default: return status;
  }
}

// ============================================================
// Program metadata
// ============================================================

program
  .name('alertersystem')
  .description(chalk.bold('Alerter System CLI') + ' - System monitoring from your terminal')
  .version('1.0.0');

// ============================================================
// CONFIG
// ============================================================

const configCmd = program.command('config').description('Manage CLI configuration');

configCmd
  .command('set')
  .description('Set configuration values')
  .option('--token <token>', 'Alerter System Bearer token')
  .action((options) => {
    if (options.token) {
      setConfig('token', options.token);
      printSuccess('Token set');
    } else {
      printError('No options provided. Use --token');
    }
  });

configCmd
  .command('get')
  .description('Get a configuration value')
  .argument('<key>', 'Config key to retrieve')
  .action((key) => {
    const value = getConfig(key);
    if (value === undefined || value === null || value === '') {
      console.log(chalk.yellow(`${key}: not set`));
    } else {
      const masked = key.toLowerCase().includes('token') ? '*'.repeat(8) : value;
      console.log(`${key}: ${chalk.green(masked)}`);
    }
  });

configCmd
  .command('list')
  .description('List all configuration values')
  .action(() => {
    const all = getAllConfig();
    console.log(chalk.bold('\nAlerter System CLI Configuration\n'));
    console.log('Token:', all.token ? chalk.green('*'.repeat(8)) : chalk.red('not set'));
    console.log('');
  });

// ============================================================
// ALERTS
// ============================================================

const alertsCmd = program.command('alerts').description('Manage system alerts');

alertsCmd
  .command('list')
  .description('List all alerts')
  .option('--status <status>', 'Filter by status (open|acknowledged|resolved)')
  .option('--json', 'Output as JSON')
  .action(async (options) => {
    requireAuth();
    try {
      const params = options.status ? { status: options.status } : {};
      const data = await withSpinner('Fetching alerts...', () => listAlerts(params));
      if (options.json) { printJson(data); return; }
      const list = Array.isArray(data) ? data : (data?.alerts || data?.data || []);
      printTable(list, [
        { key: 'id', label: 'ID' },
        { key: 'name', label: 'Name' },
        { key: 'severity', label: 'Severity', format: (v) => v ? chalk.bold(v) : 'N/A' },
        { key: 'status', label: 'Status', format: (v) => alertStatusColor(v) },
        { key: 'monitor', label: 'Monitor', format: (v, row) => v || row.monitor_name || 'N/A' },
        { key: 'created_at', label: 'Created' }
      ]);
    } catch (error) {
      printError(error.message);
      process.exit(1);
    }
  });

alertsCmd
  .command('get <alert-id>')
  .description('Get details of a specific alert')
  .option('--json', 'Output as JSON')
  .action(async (alertId, options) => {
    requireAuth();
    try {
      const alert = await withSpinner('Fetching alert...', () => getAlert(alertId));
      if (options.json) { printJson(alert); return; }
      console.log(chalk.bold('\nAlert Details\n'));
      console.log('ID:          ', chalk.cyan(alert.id || alertId));
      console.log('Name:        ', chalk.bold(alert.name || 'N/A'));
      console.log('Status:      ', alertStatusColor(alert.status));
      console.log('Severity:    ', alert.severity || 'N/A');
      console.log('Monitor:     ', alert.monitor || alert.monitor_name || 'N/A');
      console.log('Message:     ', alert.message || alert.description || 'N/A');
      console.log('Created:     ', alert.created_at || 'N/A');
      if (alert.resolved_at) console.log('Resolved:    ', alert.resolved_at);
      console.log('');
    } catch (error) {
      printError(error.message);
      process.exit(1);
    }
  });

alertsCmd
  .command('acknowledge <alert-id>')
  .description('Acknowledge an alert')
  .option('--json', 'Output as JSON')
  .action(async (alertId, options) => {
    requireAuth();
    try {
      const result = await withSpinner('Acknowledging alert...', () => acknowledgeAlert(alertId));
      if (options.json) { printJson(result); return; }
      printSuccess(`Alert ${chalk.cyan(alertId)} acknowledged`);
    } catch (error) {
      printError(error.message);
      process.exit(1);
    }
  });

alertsCmd
  .command('resolve <alert-id>')
  .description('Resolve an alert')
  .option('--json', 'Output as JSON')
  .action(async (alertId, options) => {
    requireAuth();
    try {
      const result = await withSpinner('Resolving alert...', () => resolveAlert(alertId));
      if (options.json) { printJson(result); return; }
      printSuccess(`Alert ${chalk.cyan(alertId)} resolved`);
    } catch (error) {
      printError(error.message);
      process.exit(1);
    }
  });

// ============================================================
// MONITORS
// ============================================================

const monitorsCmd = program.command('monitors').description('Manage uptime monitors');

monitorsCmd
  .command('list')
  .description('List all monitors')
  .option('--json', 'Output as JSON')
  .action(async (options) => {
    requireAuth();
    try {
      const data = await withSpinner('Fetching monitors...', () => listMonitors());
      if (options.json) { printJson(data); return; }
      const list = Array.isArray(data) ? data : (data?.monitors || data?.data || []);
      printTable(list, [
        { key: 'id', label: 'ID' },
        { key: 'name', label: 'Name' },
        { key: 'url', label: 'URL' },
        { key: 'type', label: 'Type' },
        { key: 'status', label: 'Status', format: (v) => monitorStatusColor(v) },
        { key: 'interval', label: 'Interval', format: (v) => v ? `${v}s` : 'N/A' }
      ]);
    } catch (error) {
      printError(error.message);
      process.exit(1);
    }
  });

monitorsCmd
  .command('get <monitor-id>')
  .description('Get details of a specific monitor')
  .option('--json', 'Output as JSON')
  .action(async (monitorId, options) => {
    requireAuth();
    try {
      const monitor = await withSpinner('Fetching monitor...', () => getMonitor(monitorId));
      if (options.json) { printJson(monitor); return; }
      console.log(chalk.bold('\nMonitor Details\n'));
      console.log('ID:          ', chalk.cyan(monitor.id || monitorId));
      console.log('Name:        ', chalk.bold(monitor.name || 'N/A'));
      console.log('URL:         ', monitor.url || 'N/A');
      console.log('Type:        ', monitor.type || 'N/A');
      console.log('Status:      ', monitorStatusColor(monitor.status));
      console.log('Interval:    ', monitor.interval ? `${monitor.interval}s` : 'N/A');
      console.log('Created:     ', monitor.created_at || 'N/A');
      if (monitor.last_checked) console.log('Last Check:  ', monitor.last_checked);
      if (monitor.uptime) console.log('Uptime:      ', `${monitor.uptime}%`);
      console.log('');
    } catch (error) {
      printError(error.message);
      process.exit(1);
    }
  });

monitorsCmd
  .command('create')
  .description('Create a new uptime monitor')
  .requiredOption('--name <name>', 'Monitor name')
  .requiredOption('--url <url>', 'URL to monitor')
  .option('--interval <seconds>', 'Check interval in seconds', '60')
  .option('--type <type>', 'Monitor type (http|https|tcp|ping)', 'https')
  .option('--json', 'Output as JSON')
  .action(async (options) => {
    requireAuth();
    try {
      const monitor = await withSpinner('Creating monitor...', () =>
        createMonitor({
          name: options.name,
          url: options.url,
          interval: parseInt(options.interval),
          type: options.type
        })
      );
      if (options.json) { printJson(monitor); return; }
      printSuccess(`Monitor created: ${chalk.bold(options.name)}`);
      console.log('Monitor ID:', chalk.cyan(monitor.id || 'N/A'));
      console.log('URL:       ', options.url);
      console.log('Interval:  ', `${options.interval}s`);
      console.log('');
    } catch (error) {
      printError(error.message);
      process.exit(1);
    }
  });

monitorsCmd
  .command('delete <monitor-id>')
  .description('Delete a monitor')
  .option('--json', 'Output as JSON')
  .action(async (monitorId, options) => {
    requireAuth();
    try {
      const result = await withSpinner('Deleting monitor...', () => deleteMonitor(monitorId));
      if (options.json) { printJson(result || { deleted: true }); return; }
      printSuccess(`Monitor ${chalk.cyan(monitorId)} deleted`);
    } catch (error) {
      printError(error.message);
      process.exit(1);
    }
  });

// ============================================================
// NOTIFICATIONS
// ============================================================

const notificationsCmd = program.command('notifications').description('View notifications');

notificationsCmd
  .command('list')
  .description('List all notifications')
  .option('--json', 'Output as JSON')
  .action(async (options) => {
    requireAuth();
    try {
      const data = await withSpinner('Fetching notifications...', () => listNotifications());
      if (options.json) { printJson(data); return; }
      const list = Array.isArray(data) ? data : (data?.notifications || data?.data || []);
      printTable(list, [
        { key: 'id', label: 'ID' },
        { key: 'type', label: 'Type' },
        { key: 'message', label: 'Message' },
        { key: 'read', label: 'Read', format: (v) => v ? chalk.dim('Yes') : chalk.bold('No') },
        { key: 'created_at', label: 'Created' }
      ]);
    } catch (error) {
      printError(error.message);
      process.exit(1);
    }
  });

notificationsCmd
  .command('get <notification-id>')
  .description('Get details of a specific notification')
  .option('--json', 'Output as JSON')
  .action(async (notificationId, options) => {
    requireAuth();
    try {
      const notification = await withSpinner('Fetching notification...', () => getNotification(notificationId));
      if (options.json) { printJson(notification); return; }
      console.log(chalk.bold('\nNotification Details\n'));
      console.log('ID:       ', chalk.cyan(notification.id || notificationId));
      console.log('Type:     ', notification.type || 'N/A');
      console.log('Message:  ', notification.message || 'N/A');
      console.log('Read:     ', notification.read ? chalk.dim('Yes') : chalk.bold('No'));
      console.log('Created:  ', notification.created_at || 'N/A');
      console.log('');
    } catch (error) {
      printError(error.message);
      process.exit(1);
    }
  });

// ============================================================
// Parse
// ============================================================

program.parse(process.argv);

if (process.argv.length <= 2) {
  program.help();
}
