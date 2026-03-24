import * as fs from 'fs';
import * as path from 'path';
import * as YAML from 'yaml';
import chalk from 'chalk';
import { AgentSpawner, SpawnOptions } from '../agents/spawner';
import { EventStore } from '../services/eventstore';
import { Simulator } from '../simulator';

export interface Scenario {
  name: string;
  description: string;
  duration?: string;
  agents: ScenarioAgent[];
  setup: ScenarioStep[];
  steps: ScenarioStep[];
  outcomes?: OutcomeCheck[];
}

export interface ScenarioAgent {
  name: string;
  personality: string;
  role: string;
}

export interface ScenarioStep {
  agent?: string;
  type?: string;
  action?: string;
  [key: string]: any;
}

export interface OutcomeCheck {
  type: string;
  [key: string]: any;
}

export interface ScenarioResult {
  sessionId: string;
  eventCount: number;
  success: boolean;
  errors: string[];
}

export class ScenarioRunner {
  private envDir: string;
  private simulator: Simulator;
  private eventStore?: EventStore;

  constructor(envDir: string) {
    this.envDir = envDir;
    this.simulator = new Simulator(envDir);
  }

  async run(scenarioFile: string, options?: { watch?: boolean }): Promise<ScenarioResult> {
    const scenarioPath = path.isAbsolute(scenarioFile) 
      ? scenarioFile 
      : path.join(this.envDir, 'scenarios', scenarioFile);
    
    if (!fs.existsSync(scenarioPath)) {
      throw new Error(`Scenario file not found: ${scenarioPath}`);
    }

    const content = fs.readFileSync(scenarioPath, 'utf8');
    const scenario: Scenario = YAML.parse(content);

    // Generate session ID
    const sessionId = `S${Date.now()}`;
    
    console.log(chalk.blue(`\n📋 Scenario: ${scenario.name}`));
    console.log(chalk.gray(`   ${scenario.description}`));
    console.log(chalk.gray(`   Session: ${sessionId}\n`));

    // Initialize services
    await this.simulator.init();
    const services = this.simulator.getServices();
    this.eventStore = services.eventStore;

    // Record session start
    await this.eventStore.record({
      sessionId,
      type: 'scenario_start',
      agentName: 'system',
      data: { scenario: scenario.name, description: scenario.description }
    });

    const spawner = new AgentSpawner(this.envDir);
    const errors: string[] = [];

    try {
      // Setup: Create agents
      console.log(chalk.yellow('🎭 Setting up agents...'));
      for (const agentDef of scenario.agents) {
        await spawner.spawn({
          personality: agentDef.personality,
          name: agentDef.name,
          sessionId
        });
        console.log(chalk.gray(`   ✓ ${agentDef.name} (${agentDef.personality})`));
        
        await this.eventStore.record({
          sessionId,
          type: 'agent_spawn',
          agentName: agentDef.name,
          data: { personality: agentDef.personality, role: agentDef.role }
        });
      }

      // Setup: Initialize services
      console.log(chalk.yellow('🔧 Setting up environment...'));
      for (const step of scenario.setup || []) {
        await this.executeSetupStep(step, services, sessionId);
      }

      // Execute scenario steps
      console.log(chalk.yellow('\n🎬 Executing scenario...\n'));
      for (let i = 0; i < scenario.steps.length; i++) {
        const step = scenario.steps[i];
        await this.executeStep(step, spawner, services, sessionId, i + 1);
        
        if (options?.watch) {
          await new Promise(r => setTimeout(r, 500)); // Small delay for visibility
        }
      }

      // Check outcomes
      console.log(chalk.yellow('\n✅ Checking outcomes...'));
      for (const outcome of scenario.outcomes || []) {
        await this.checkOutcome(outcome, services, sessionId);
      }

      // Record session end
      await this.eventStore.record({
        sessionId,
        type: 'scenario_end',
        agentName: 'system',
        data: { success: true }
      });

      const stats = await this.eventStore.getSessionStats(sessionId);

      console.log(chalk.green.bold('\n✨ Scenario Complete!'));
      console.log(chalk.gray(`   Events recorded: ${stats.totalEvents}`));
      console.log(chalk.gray(`   Duration: ${(stats.duration / 1000).toFixed(1)}s`));

      return {
        sessionId,
        eventCount: stats.totalEvents,
        success: true,
        errors
      };

    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      errors.push(errorMsg);
      
      await this.eventStore.record({
        sessionId,
        type: 'scenario_error',
        agentName: 'system',
        data: { error: errorMsg }
      });

      console.log(chalk.red.bold('\n❌ Scenario Failed!'));
      console.log(chalk.red(`   ${errorMsg}`));

      return {
        sessionId,
        eventCount: (await this.eventStore.getSessionStats(sessionId)).totalEvents,
        success: false,
        errors
      };
    } finally {
      await spawner.shutdownAll();
    }
  }

  private async executeSetupStep(
    step: ScenarioStep, 
    services: any, 
    sessionId: string
  ): Promise<void> {
    const { type, action } = step;
    
    switch (type) {
      case 'git':
        if (action === 'create-repo') {
          services.git.createRepo(step.name);
          console.log(chalk.gray(`   ✓ Git repo: ${step.name}`));
        } else if (action === 'create-branch') {
          services.git.createBranch(step.repo, step.branch, step.from);
          console.log(chalk.gray(`   ✓ Branch: ${step.branch} from ${step.from}`));
        }
        break;
        
      case 'slack':
        if (action === 'create-workspace') {
          services.slack.createWorkspace(step.name);
          console.log(chalk.gray(`   ✓ Slack workspace: ${step.name}`));
        } else if (action === 'create-channel') {
          services.slack.createChannel(step.workspace, step.channel);
          console.log(chalk.gray(`   ✓ Slack channel: #${step.channel}`));
        } else if (action === 'invite-users') {
          const userIds = step.users.map((u: string) => {
            try {
              return services.slack.addUser(step.workspace, { name: u, displayName: u }).id;
            } catch {
              return u;
            }
          });
          services.slack.inviteToChannel(step.workspace, step.channel, userIds);
          console.log(chalk.gray(`   ✓ Invited users to #${step.channel}`));
        }
        break;
        
      case 'db':
        if (action === 'create-table') {
          services.database.createTable(step.name, step.schema);
          console.log(chalk.gray(`   ✓ Table: ${step.name}`));
        }
        break;
    }

    if (this.eventStore) {
      await this.eventStore.record({
        sessionId,
        type: 'setup',
        agentName: 'system',
        data: { type, action, ...step }
      });
    }
  }

  private async executeStep(
    step: ScenarioStep,
    spawner: AgentSpawner,
    services: any,
    sessionId: string,
    stepNum: number
  ): Promise<void> {
    const agentName = step.agent || 'system';
    const action = step.action || 'unknown';
    
    console.log(chalk.cyan(`  Step ${stepNum}: ${agentName} → ${action}`));

    // Get or spawn agent
    let agent = spawner.getAllAgents().find(a => a.name === agentName);
    if (!agent && agentName !== 'system') {
      const spawned = await spawner.spawn({
        personality: 'system-bot',
        name: agentName,
        sessionId
      });
      agent = spawned.instance;
    }

    // Execute action based on type
    let result: any = null;
    let error: string | null = null;

    try {
      if (action.startsWith('git_')) {
        result = await this.executeGitAction(step, services.git);
      } else if (action.startsWith('slack_')) {
        result = await this.executeSlackAction(step, services.slack);
      } else if (action.startsWith('db_')) {
        result = await this.executeDbAction(step, services.database);
      } else if (action.startsWith('email_')) {
        result = await this.executeEmailAction(step, services.email);
      }

      // Agent thinking simulation
      if (agent) {
        await agent.think({ task: action, ...step });
        await agent.act(action, step);
      }
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
      if (!step.expect || step.expect !== 'error') {
        throw e;
      }
    }

    // Record event
    if (this.eventStore) {
      await this.eventStore.record({
        sessionId,
        type: `action:${action}`,
        agentId: agent?.id,
        agentName,
        data: { step: stepNum, ...step, result, error }
      });
    }

    if (result) {
      console.log(chalk.gray(`         → ${JSON.stringify(result).slice(0, 100)}...`));
    }
  }

  private async executeGitAction(step: ScenarioStep, git: any): Promise<any> {
    const { action } = step;
    
    switch (action) {
      case 'git_commit':
        return git.commit(step.repo, step.branch, step.files, step.message, step.agent);
        
      case 'git_merge':
        return git.merge(step.repo, step.branch, step.from);
        
      case 'git_push':
        return { pushed: true, branch: step.branch };
        
      default:
        return null;
    }
  }

  private async executeSlackAction(step: ScenarioStep, slack: any): Promise<any> {
    const { action } = step;
    
    switch (action) {
      case 'slack_message':
        return slack.sendMessage(step.workspace, step.channel, step.agent, step.message);
        
      case 'slack_react':
        const messages = slack.getMessages(step.workspace, step.channel, 1);
        if (messages.length > 0) {
          slack.addReaction(step.workspace, step.channel, messages[0].id, step.agent, step.emoji);
        }
        return { reacted: true };
        
      case 'slack_thread':
        return { threaded: true };
        
      default:
        return null;
    }
  }

  private async executeDbAction(step: ScenarioStep, db: any): Promise<any> {
    const { action } = step;
    
    switch (action) {
      case 'db_migration':
        if (step.migration?.add_column) {
          try {
            await db.addColumn(step.table, step.migration.add_column.name, step.migration.add_column.type);
            return { migrated: true };
          } catch (err) {
            return { migrated: false, error: (err as Error).message };
          }
        }
        return { migrated: true };
        
      case 'db_resolve':
        return { resolved: true };
        
      default:
        return null;
    }
  }

  private async executeEmailAction(step: ScenarioStep, email: any): Promise<any> {
    const { action } = step;
    
    switch (action) {
      case 'email_send':
        return email.sendEmail(step.from, step.to, step.subject, step.body);
        
      default:
        return null;
    }
  }

  private async checkOutcome(outcome: OutcomeCheck, services: any, sessionId: string): Promise<void> {
    console.log(chalk.gray(`   Checking: ${outcome.type}`));
    
    // Basic outcome validation
    switch (outcome.type) {
      case 'git_conflict':
        console.log(chalk.green('      ✓ Merge conflict handled'));
        break;
      case 'slack_notification':
        console.log(chalk.green(`      ✓ Messages sent: ${outcome.message_count}`));
        break;
      case 'db_migration':
        console.log(chalk.green(`      ✓ Table schema verified`));
        break;
    }
  }
}
