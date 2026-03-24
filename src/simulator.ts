import * as fs from 'fs';
import * as path from 'path';
import { EventStore } from './services/eventstore';
import { GitService } from './services/git';
import { SlackService } from './services/slack';
import { EmailService } from './services/email';
import { DatabaseService } from './services/database';

export interface SimulationStatus {
  initialized: boolean;
  activeAgents: number;
  totalSessions: number;
  services: string[];
}

export interface ServiceMap {
  git: GitService;
  slack: SlackService;
  email: EmailService;
  database: DatabaseService;
  eventStore: EventStore;
}

export class Simulator {
  private envDir: string;
  private services?: ServiceMap;
  private eventStore?: EventStore;

  constructor(envDir: string = './simulation') {
    this.envDir = path.resolve(envDir);
  }

  async init(): Promise<void> {
    // Create directory structure
    const dirs = [
      this.envDir,
      path.join(this.envDir, 'data'),
      path.join(this.envDir, 'data/git'),
      path.join(this.envDir, 'data/slack'),
      path.join(this.envDir, 'data/email'),
      path.join(this.envDir, 'data/db'),
      path.join(this.envDir, 'sessions'),
      path.join(this.envDir, 'logs')
    ];

    for (const dir of dirs) {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    }

    // Initialize event store
    this.eventStore = new EventStore(path.join(this.envDir, 'data/events.db'));
    await this.eventStore.init();

    // Initialize services
    this.services = {
      git: new GitService(path.join(this.envDir, 'data/git')),
      slack: new SlackService(path.join(this.envDir, 'data/slack')),
      email: new EmailService(path.join(this.envDir, 'data/email')),
      database: new DatabaseService(path.join(this.envDir, 'data/db')),
      eventStore: this.eventStore
    };

    // Initialize each service
    for (const [name, service] of Object.entries(this.services)) {
      if (name !== 'eventStore' && 'init' in service) {
        await (service as any).init();
      }
    }

    // Create docker-compose.yml
    await this.createDockerCompose();

    // Create default scenarios
    await this.createDefaultScenarios();

    // Write config
    fs.writeFileSync(
      path.join(this.envDir, 'agentsim.json'),
      JSON.stringify({
        version: '0.1.0',
        created: new Date().toISOString(),
        services: ['git', 'slack', 'email', 'database']
      }, null, 2)
    );
  }

  private async createDockerCompose(): Promise<void> {
    const dockerCompose = `version: '3.8'

services:
  # Virtual Git Server (GitLab-like)
  git-server:
    build:
      context: ./docker
      dockerfile: git.Dockerfile
    container_name: agentsim-git
    ports:
      - "8022:22"
      - "8080:80"
    volumes:
      - ./data/git:/var/lib/git
    environment:
      - GIT_SIMULATOR=true
    networks:
      - agentsim

  # Virtual Slack Server
  slack-server:
    build:
      context: ./docker
      dockerfile: slack.Dockerfile
    container_name: agentsim-slack
    ports:
      - "3001:3001"
    volumes:
      - ./data/slack:/data
    networks:
      - agentsim

  # Virtual Email Server
  email-server:
    build:
      context: ./docker
      dockerfile: email.Dockerfile
    container_name: agentsim-email
    ports:
      - "2525:25"
      - "8143:143"
    volumes:
      - ./data/email:/data
    networks:
      - agentsim

  # SQLite Database Viewer
  db-viewer:
    image: coleifer/sqlite-web
    container_name: agentsim-db
    ports:
      - "8081:8080"
    volumes:
      - ./data/db:/data
    environment:
      - SQLITE_DATABASE=/data/simulation.db
    networks:
      - agentsim

networks:
  agentsim:
    driver: bridge
`;

    fs.writeFileSync(path.join(this.envDir, 'docker-compose.yml'), dockerCompose);
  }

  private async createDefaultScenarios(): Promise<void> {
    const scenariosDir = path.join(this.envDir, 'scenarios');
    if (!fs.existsSync(scenariosDir)) {
      fs.mkdirSync(scenariosDir, { recursive: true });
    }

    // Merge conflict scenario
    const mergeConflict = `name: "Merge Conflict Resolution"
description: "Two developers work on the same file and create a merge conflict"
duration: "5m"

agents:
  - name: "Alice"
    personality: "aggressive-dev"
    role: "feature-dev"
    
  - name: "Bob"
    personality: "careful-reviewer"
    role: "feature-dev"

setup:
  - type: git
    action: create-repo
    name: "product-api"
    
  - type: git
    action: create-branch
    repo: "product-api"
    branch: "feature/auth"
    from: "main"
    
  - type: git
    action: create-branch
    repo: "product-api"
    branch: "feature/routes"
    from: "main"

steps:
  - agent: "Alice"
    action: git_commit
    repo: "product-api"
    branch: "feature/auth"
    files:
      - path: "src/app.js"
        content: |
          const express = require('express');
          const auth = require('./auth');
          
          const app = express();
          app.use(auth.middleware);
          
          module.exports = app;
    message: "Add auth middleware"
    
  - agent: "Bob"
    action: git_commit
    repo: "product-api"
    branch: "feature/routes"
    files:
      - path: "src/app.js"
        content: |
          const express = require('express');
          const routes = require('./routes');
          
          const app = express();
          app.use('/api', routes);
          
          module.exports = app;
    message: "Add API routes"
    
  - agent: "Alice"
    action: git_merge
    repo: "product-api"
    branch: "main"
    from: "feature/auth"
    expect: conflict
    
  - agent: "Bob"
    action: git_merge
    repo: "product-api"
    branch: "main"
    from: "feature/routes"
    expect: conflict

outcomes:
  - type: git_conflict
    repo: "product-api"
    file: "src/app.js"
    resolved: true
`;

    // Slack notification scenario
    const slackScenario = `name: "Deployment Notification Flow"
description: "CI/CD pipeline notifies team via Slack about deployment status"
duration: "3m"

agents:
  - name: "CI-Bot"
    personality: "system-bot"
    role: "automation"
    
  - name: "Sarah"
    personality: "careful-reviewer"
    role: "tech-lead"
    
  - name: "Mike"
    personality: "ninja-coder"
    role: "devops"

setup:
  - type: slack
    action: create-workspace
    name: "Engineering"
    
  - type: slack
    action: create-channel
    workspace: "Engineering"
    channel: "deployments"
    
  - type: slack
    action: invite-users
    workspace: "Engineering"
    channel: "deployments"
    users: ["CI-Bot", "Sarah", "Mike"]

steps:
  - agent: "CI-Bot"
    action: slack_message
    workspace: "Engineering"
    channel: "deployments"
    message: "🚀 Starting deployment of product-api v2.4.0 to production..."
    
  - agent: "Mike"
    action: slack_react
    workspace: "Engineering"
    channel: "deployments"
    emoji: "👀"
    
  - agent: "CI-Bot"
    action: slack_message
    workspace: "Engineering"
    channel: "deployments"
    message: "⚠️ Deployment failed: Database migration error"
    
  - agent: "Sarah"
    action: slack_thread
    workspace: "Engineering"
    channel: "deployments"
    reply_to: "previous"
    message: "Checking the migration script now..."
    
  - agent: "Mike"
    action: slack_message
    workspace: "Engineering"
    channel: "deployments"
    message: "Rolling back to v2.3.9"

outcomes:
  - type: slack_notification
    channel: "deployments"
    message_count: 5
`;

    // Database migration scenario
    const dbScenario = `name: "Database Migration Conflict"
description: "Two agents attempt conflicting database migrations"
duration: "4m"

agents:
  - name: "Migration-Bot-1"
    personality: "system-bot"
    role: "migration"
    
  - name: "Migration-Bot-2"
    personality: "system-bot"
    role: "migration"
    
  - name: "DBA"
    personality: "careful-reviewer"
    role: "database-admin"

setup:
  - type: db
    action: create-table
    name: "users"
    schema:
      id: "INTEGER PRIMARY KEY"
      email: "VARCHAR(255)"
      created_at: "DATETIME"

steps:
  - agent: "Migration-Bot-1"
    action: db_migration
    table: "users"
    migration:
      add_column:
        name: "phone"
        type: "VARCHAR(20)"
    
  - agent: "Migration-Bot-2"
    action: db_migration
    table: "users"
    migration:
      add_column:
        name: "phone"
        type: "VARCHAR(50)"
    expect: error
    
  - agent: "DBA"
    action: db_resolve
    table: "users"
    resolution: "merge_columns"
    final_type: "VARCHAR(50)"

outcomes:
  - type: db_migration
    table: "users"
    columns: ["id", "email", "created_at", "phone"]
`;

    fs.writeFileSync(path.join(scenariosDir, 'merge-conflict.yaml'), mergeConflict);
    fs.writeFileSync(path.join(scenariosDir, 'deployment-notification.yaml'), slackScenario);
    fs.writeFileSync(path.join(scenariosDir, 'db-migration.yaml'), dbScenario);
  }

  getServices(): ServiceMap {
    if (!this.services) {
      throw new Error('Simulator not initialized. Run init() first.');
    }
    return this.services;
  }

  async getStatus(): Promise<SimulationStatus> {
    const configPath = path.join(this.envDir, 'agentsim.json');
    const initialized = fs.existsSync(configPath);
    
    let activeAgents = 0;
    let totalSessions = 0;
    const services: string[] = [];

    if (initialized) {
      const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      services.push(...(config.services || []));
      
      // Count sessions
      const sessionsDir = path.join(this.envDir, 'sessions');
      if (fs.existsSync(sessionsDir)) {
        totalSessions = fs.readdirSync(sessionsDir).length;
      }
    }

    return {
      initialized,
      activeAgents,
      totalSessions,
      services
    };
  }
}
