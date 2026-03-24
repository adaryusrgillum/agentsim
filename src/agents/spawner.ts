import * as fs from 'fs';
import * as path from 'path';
import { BaseAgent, AgentConfig } from './base';
import { getPersonality } from './personalities';
import { v4 as uuidv4 } from 'uuid';

// Concrete agent implementation
class SimulatedAgent extends BaseAgent {
  private envDir: string;

  constructor(config: AgentConfig, envDir: string) {
    super(config);
    this.envDir = envDir;
  }

  async initialize(): Promise<void> {
    this.logAction('initialize', { 
      personality: this.personality,
      traits: this.getTraits()
    });
  }

  async think(context: Record<string, any>): Promise<{
    thought: string;
    reason: string;
    confidence: number;
  }> {
    await this.simulateDelay();
    
    const personality = getPersonality(this.personality);
    const traits = personality.traits;
    
    // Generate thoughts based on personality
    let thought: string;
    let confidence: number;
    
    if (traits.carefulness > 0.7) {
      thought = `I should carefully analyze ${context.task || 'this situation'} before proceeding.`;
      confidence = 0.7 + Math.random() * 0.2;
    } else if (traits.aggression > 0.7) {
      thought = `Let's just do ${context.task || 'it'} and ship it now!`;
      confidence = 0.8 + Math.random() * 0.2;
    } else if (traits.creativity > 0.7) {
      thought = `There's probably an elegant solution for ${context.task || 'this'}.`;
      confidence = 0.6 + Math.random() * 0.3;
    } else {
      thought = `Processing ${context.task || 'task'}...`;
      confidence = 0.5 + Math.random() * 0.3;
    }
    
    this.logAction('think', { context, thought, confidence });
    
    return {
      thought,
      reason: personality.promptStyle,
      confidence
    };
  }

  async act(action: string, params: Record<string, any>): Promise<any> {
    await this.simulateDelay();
    
    const result = {
      action,
      params,
      success: true,
      timestamp: new Date().toISOString()
    };
    
    this.logAction('act', result);
    
    return result;
  }

  async shutdown(): Promise<void> {
    this.logAction('shutdown', { 
      totalActions: this.actionLog.length 
    });
    
    // Save session log
    const sessionDir = path.join(this.envDir, 'sessions', this.sessionId);
    if (!fs.existsSync(sessionDir)) {
      fs.mkdirSync(sessionDir, { recursive: true });
    }
    
    fs.writeFileSync(
      path.join(sessionDir, `${this.id}.json`),
      JSON.stringify(this.getSnapshot(), null, 2)
    );
  }

  getTraits(): Record<string, number> {
    return getPersonality(this.personality).traits;
  }
}

export interface SpawnOptions {
  personality: string;
  name?: string;
  sessionId?: string;
}

export interface SpawnedAgent {
  id: string;
  name: string;
  personality: string;
  instance: SimulatedAgent;
}

export class AgentSpawner {
  private envDir: string;
  private activeAgents: Map<string, SimulatedAgent> = new Map();

  constructor(envDir: string) {
    this.envDir = envDir;
  }

  async spawn(options: SpawnOptions): Promise<SpawnedAgent> {
    // Validate personality
    getPersonality(options.personality);
    
    const sessionId = options.sessionId || uuidv4();
    const name = options.name || `${options.personality}-${Math.floor(Math.random() * 1000)}`;
    
    const config: AgentConfig = {
      name,
      personality: options.personality,
      sessionId
    };
    
    const agent = new SimulatedAgent(config, this.envDir);
    await agent.initialize();
    
    this.activeAgents.set(agent.id, agent);
    
    // Save agent metadata
    const sessionDir = path.join(this.envDir, 'sessions', sessionId);
    if (!fs.existsSync(sessionDir)) {
      fs.mkdirSync(sessionDir, { recursive: true });
    }
    
    const metaPath = path.join(sessionDir, 'agents.json');
    let agents: any[] = [];
    if (fs.existsSync(metaPath)) {
      agents = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    }
    agents.push({
      id: agent.id,
      name: agent.name,
      personality: agent.personality,
      spawnedAt: new Date().toISOString()
    });
    fs.writeFileSync(metaPath, JSON.stringify(agents, null, 2));
    
    return {
      id: agent.id,
      name: agent.name,
      personality: agent.personality,
      instance: agent
    };
  }

  async spawnMultiple(options: SpawnOptions[]): Promise<SpawnedAgent[]> {
    const results: SpawnedAgent[] = [];
    for (const opt of options) {
      results.push(await this.spawn(opt));
    }
    return results;
  }

  getAgent(id: string): SimulatedAgent | undefined {
    return this.activeAgents.get(id);
  }

  getAllAgents(): SimulatedAgent[] {
    return Array.from(this.activeAgents.values());
  }

  async shutdownAll(): Promise<void> {
    for (const agent of this.activeAgents.values()) {
      await agent.shutdown();
    }
    this.activeAgents.clear();
  }
}
