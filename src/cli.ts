#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import { Simulator } from './simulator';
import { AgentSpawner } from './agents/spawner';
import { ScenarioRunner } from './scenarios/runner';
import { ReplayServer } from './web/replay-server';
import * as fs from 'fs';
import * as path from 'path';

const program = new Command();
const packageJson = JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8'));

program
  .name('agentsim')
  .description('AI Agent Sandbox Simulator - Test multi-agent interactions')
  .version(packageJson.version);

// Init command - Creates simulation environment
program
  .command('init')
  .description('Initialize a new simulation environment')
  .option('-d, --dir <directory>', 'Simulation directory', './simulation')
  .action(async (options) => {
    console.log(chalk.blue.bold('🚀 Initializing AGENTSIM environment...'));
    
    const sim = new Simulator(options.dir);
    await sim.init();
    
    console.log(chalk.green.bold('✅ Environment initialized!'));
    console.log(chalk.gray(`   Directory: ${options.dir}`));
    console.log(chalk.gray(`   Run 'agentsim spawn' to create your first agent`));
  });

// Spawn command - Spawns AI agent with personality
program
  .command('spawn')
  .description('Spawn a new AI agent with a specific personality')
  .requiredOption('-p, --personality <type>', 'Agent personality (aggressive-dev, careful-reviewer, ninja-coder)')
  .option('-n, --name <name>', 'Agent name')
  .option('-s, --session <session>', 'Session ID')
  .option('-e, --env <directory>', 'Environment directory', './simulation')
  .action(async (options) => {
    console.log(chalk.blue.bold(`🤖 Spawning agent with personality: ${options.personality}...`));
    
    const spawner = new AgentSpawner(options.env);
    const agent = await spawner.spawn({
      personality: options.personality,
      name: options.name,
      sessionId: options.session
    });
    
    console.log(chalk.green.bold('✅ Agent spawned!'));
    console.log(chalk.gray(`   ID: ${agent.id}`));
    console.log(chalk.gray(`   Name: ${agent.name}`));
    console.log(chalk.gray(`   Personality: ${agent.personality}`));
  });

// Scenario command - Runs predefined scenarios
program
  .command('scenario')
  .description('Run a simulation scenario')
  .argument('<scenario>', 'Scenario file path (YAML)')
  .option('-e, --env <directory>', 'Environment directory', './simulation')
  .option('-w, --watch', 'Watch mode - show real-time updates')
  .action(async (scenarioFile, options) => {
    console.log(chalk.blue.bold(`🎬 Running scenario: ${scenarioFile}...`));
    
    const runner = new ScenarioRunner(options.env);
    const result = await runner.run(scenarioFile, { watch: options.watch });
    
    console.log(chalk.green.bold('✅ Scenario complete!'));
    console.log(chalk.gray(`   Session ID: ${result.sessionId}`));
    console.log(chalk.gray(`   Events recorded: ${result.eventCount}`));
    console.log(chalk.gray(`   Run 'agentsim replay --session ${result.sessionId}' to replay`));
  });

// Replay command - Web UI to replay sessions
program
  .command('replay')
  .description('Launch replay UI for a session')
  .option('-s, --session <session>', 'Session ID to replay')
  .option('-p, --port <port>', 'Web server port', '3000')
  .option('-e, --env <directory>', 'Environment directory', './simulation')
  .action(async (options) => {
    console.log(chalk.blue.bold('🎮 Starting replay server...'));
    
    const server = new ReplayServer({
      port: parseInt(options.port),
      envDir: options.env,
      sessionId: options.session
    });
    
    await server.start();
    
    console.log(chalk.green.bold('✅ Replay server running!'));
    console.log(chalk.cyan(`   http://localhost:${options.port}`));
    if (options.session) {
      console.log(chalk.gray(`   Session: ${options.session}`));
    }
  });

// Status command - Show simulation status
program
  .command('status')
  .description('Show simulation environment status')
  .option('-e, --env <directory>', 'Environment directory', './simulation')
  .action(async (options) => {
    const sim = new Simulator(options.env);
    const status = await sim.getStatus();
    
    console.log(chalk.blue.bold('📊 Simulation Status'));
    console.log(chalk.gray(`   Environment: ${options.env}`));
    console.log(chalk.gray(`   Initialized: ${status.initialized ? 'Yes' : 'No'}`));
    console.log(chalk.gray(`   Active Agents: ${status.activeAgents}`));
    console.log(chalk.gray(`   Total Sessions: ${status.totalSessions}`));
    console.log(chalk.gray(`   Services: ${status.services.join(', ')}`));
  });

// List scenarios command
program
  .command('list-scenarios')
  .description('List available scenarios')
  .action(() => {
    const scenariosDir = path.join(__dirname, '../scenarios');
    if (fs.existsSync(scenariosDir)) {
      const scenarios = fs.readdirSync(scenariosDir).filter(f => f.endsWith('.yaml'));
      console.log(chalk.blue.bold('📋 Available Scenarios'));
      scenarios.forEach(s => {
        console.log(chalk.gray(`   • ${s.replace('.yaml', '')}`));
      });
    } else {
      console.log(chalk.yellow('No scenarios directory found'));
    }
  });

program.parse();
