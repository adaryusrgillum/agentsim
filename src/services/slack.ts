import * as fs from 'fs';
import * as path from 'path';

export interface SlackWorkspace {
  name: string;
  channels: SlackChannel[];
  users: SlackUser[];
}

export interface SlackChannel {
  id: string;
  name: string;
  type: 'public' | 'private';
  members: string[];
  messages: SlackMessage[];
}

export interface SlackUser {
  id: string;
  name: string;
  displayName: string;
  status?: string;
}

export interface SlackMessage {
  id: string;
  userId: string;
  userName: string;
  text: string;
  timestamp: Date;
  reactions?: SlackReaction[];
  threadTs?: string;
}

export interface SlackReaction {
  emoji: string;
  users: string[];
}

export class SlackService {
  private basePath: string;
  private workspaces: Map<string, SlackWorkspace> = new Map();

  constructor(basePath: string) {
    this.basePath = basePath;
  }

  async init(): Promise<void> {
    if (!fs.existsSync(this.basePath)) {
      fs.mkdirSync(this.basePath, { recursive: true });
    }
    this.loadWorkspaces();
  }

  private loadWorkspaces(): void {
    if (!fs.existsSync(this.basePath)) return;
    
    const files = fs.readdirSync(this.basePath).filter(f => f.endsWith('.json'));
    for (const file of files) {
      const data = fs.readFileSync(path.join(this.basePath, file), 'utf8');
      const workspace = JSON.parse(data);
      this.workspaces.set(workspace.name, workspace);
    }
  }

  private saveWorkspace(name: string): void {
    const workspace = this.workspaces.get(name);
    if (workspace) {
      fs.writeFileSync(
        path.join(this.basePath, `${name}.json`),
        JSON.stringify(workspace, null, 2)
      );
    }
  }

  createWorkspace(name: string): SlackWorkspace {
    const workspace: SlackWorkspace = {
      name,
      channels: [],
      users: []
    };
    this.workspaces.set(name, workspace);
    this.saveWorkspace(name);
    return workspace;
  }

  addUser(workspaceName: string, user: Omit<SlackUser, 'id'>): SlackUser {
    const workspace = this.workspaces.get(workspaceName);
    if (!workspace) throw new Error(`Workspace ${workspaceName} not found`);
    
    const newUser: SlackUser = {
      ...user,
      id: `U${Date.now()}${Math.floor(Math.random() * 1000)}`
    };
    
    workspace.users.push(newUser);
    this.saveWorkspace(workspaceName);
    return newUser;
  }

  createChannel(workspaceName: string, name: string, type: 'public' | 'private' = 'public'): SlackChannel {
    const workspace = this.workspaces.get(workspaceName);
    if (!workspace) throw new Error(`Workspace ${workspaceName} not found`);
    
    const channel: SlackChannel = {
      id: `C${Date.now()}${Math.floor(Math.random() * 1000)}`,
      name,
      type,
      members: [],
      messages: []
    };
    
    workspace.channels.push(channel);
    this.saveWorkspace(workspaceName);
    return channel;
  }

  inviteToChannel(workspaceName: string, channelName: string, userIds: string[]): void {
    const workspace = this.workspaces.get(workspaceName);
    if (!workspace) throw new Error(`Workspace ${workspaceName} not found`);
    
    const channel = workspace.channels.find(c => c.name === channelName);
    if (!channel) throw new Error(`Channel ${channelName} not found`);
    
    for (const userId of userIds) {
      const user = workspace.users.find(u => u.id === userId || u.name === userId);
      if (user && !channel.members.includes(user.id)) {
        channel.members.push(user.id);
      }
    }
    
    this.saveWorkspace(workspaceName);
  }

  sendMessage(workspaceName: string, channelName: string, userName: string, text: string, threadTs?: string): SlackMessage {
    const workspace = this.workspaces.get(workspaceName);
    if (!workspace) throw new Error(`Workspace ${workspaceName} not found`);
    
    const channel = workspace.channels.find(c => c.name === channelName);
    if (!channel) throw new Error(`Channel ${channelName} not found`);
    
    const user = workspace.users.find(u => u.name === userName);
    if (!user) throw new Error(`User ${userName} not found`);
    
    const message: SlackMessage = {
      id: `M${Date.now()}${Math.floor(Math.random() * 1000)}`,
      userId: user.id,
      userName: user.name,
      text,
      timestamp: new Date(),
      threadTs
    };
    
    channel.messages.push(message);
    this.saveWorkspace(workspaceName);
    return message;
  }

  addReaction(workspaceName: string, channelName: string, messageId: string, userName: string, emoji: string): void {
    const workspace = this.workspaces.get(workspaceName);
    if (!workspace) throw new Error(`Workspace ${workspaceName} not found`);
    
    const channel = workspace.channels.find(c => c.name === channelName);
    if (!channel) throw new Error(`Channel ${channelName} not found`);
    
    const message = channel.messages.find(m => m.id === messageId);
    if (!message) throw new Error(`Message ${messageId} not found`);
    
    const user = workspace.users.find(u => u.name === userName);
    if (!user) throw new Error(`User ${userName} not found`);
    
    if (!message.reactions) {
      message.reactions = [];
    }
    
    let reaction = message.reactions.find(r => r.emoji === emoji);
    if (!reaction) {
      reaction = { emoji, users: [] };
      message.reactions.push(reaction);
    }
    
    if (!reaction.users.includes(user.id)) {
      reaction.users.push(user.id);
    }
    
    this.saveWorkspace(workspaceName);
  }

  getMessages(workspaceName: string, channelName: string, limit: number = 50): SlackMessage[] {
    const workspace = this.workspaces.get(workspaceName);
    if (!workspace) return [];
    
    const channel = workspace.channels.find(c => c.name === channelName);
    if (!channel) return [];
    
    return channel.messages.slice(-limit);
  }

  getWorkspaces(): string[] {
    return Array.from(this.workspaces.keys());
  }

  getChannels(workspaceName: string): SlackChannel[] {
    const workspace = this.workspaces.get(workspaceName);
    return workspace?.channels || [];
  }
}
