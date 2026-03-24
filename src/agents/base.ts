import { EventEmitter } from 'events';
import { v4 as uuidv4 } from 'uuid';

export interface AgentConfig {
  id?: string;
  name: string;
  personality: string;
  sessionId?: string;
}

export interface AgentAction {
  type: string;
  payload: Record<string, any>;
  timestamp: Date;
}

export interface AgentThought {
  thought: string;
  reason: string;
  confidence: number;
}

export abstract class BaseAgent extends EventEmitter {
  public readonly id: string;
  public readonly name: string;
  public readonly personality: string;
  public readonly sessionId: string;
  protected state: Map<string, any> = new Map();
  protected actionLog: AgentAction[] = [];

  constructor(config: AgentConfig) {
    super();
    this.id = config.id || uuidv4();
    this.name = config.name || `Agent-${this.id.slice(0, 8)}`;
    this.personality = config.personality;
    this.sessionId = config.sessionId || uuidv4();
  }

  // Core agent lifecycle
  abstract initialize(): Promise<void>;
  abstract think(context: Record<string, any>): Promise<AgentThought>;
  abstract act(action: string, params: Record<string, any>): Promise<any>;
  abstract shutdown(): Promise<void>;

  // Get personality traits that influence behavior
  abstract getTraits(): Record<string, number>;

  // Log an action for replay/debugging
  protected logAction(type: string, payload: Record<string, any>): void {
    const action: AgentAction = {
      type,
      payload,
      timestamp: new Date()
    };
    this.actionLog.push(action);
    this.emit('action', action);
  }

  // Get full action history
  getActionLog(): AgentAction[] {
    return [...this.actionLog];
  }

  // Set state value
  setState(key: string, value: any): void {
    this.state.set(key, value);
  }

  // Get state value
  getState(key: string): any {
    return this.state.get(key);
  }

  // Get agent snapshot for serialization
  getSnapshot(): Record<string, any> {
    return {
      id: this.id,
      name: this.name,
      personality: this.personality,
      sessionId: this.sessionId,
      state: Object.fromEntries(this.state),
      actionLog: this.actionLog
    };
  }

  // Simulate processing delay based on personality
  protected async simulateDelay(): Promise<void> {
    const traits = this.getTraits();
    const speed = traits.speed || 0.5;
    const delay = (1 - speed) * 2000 + Math.random() * 500;
    await new Promise(resolve => setTimeout(resolve, delay));
  }
}
