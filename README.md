![AgentSim Banner](web/public/banner.png)

# AGENTSIM - AI Agent Sandbox Simulator

🎮 A Docker-based simulation environment for testing multi-agent interactions.

## Overview

AGENTSIM allows you to simulate AI agents with different personalities interacting in a virtual environment. Test merge conflicts, deployment workflows, database migrations, and more - all in a safe sandbox.

## Features

- **🤖 Multi-Agent Simulation**: Spawn agents with distinct personalities
- **🐙 Virtual Git Service**: Create repos, branches, commits, and merge conflicts
- **💬 Virtual Slack**: Simulate team communications
- **📧 Virtual Email**: Test notification workflows
- **🗄️ Virtual Database**: Mock schema migrations and conflicts
- **🎬 Scenario Runner**: Predefined scenarios for common situations
- **📊 Replay UI**: Visualize and debug agent interactions

## Quick Start

```bash
# Install dependencies
npm install

# Build the project
npm run build

# Initialize a simulation environment
./dist/cli.js init -d ./my-simulation

# Spawn an agent
./dist/cli.js spawn -p aggressive-dev -n "Alice" -e ./my-simulation

# Run a scenario
./dist/cli.js scenario merge-conflict.yaml -e ./my-simulation

# Launch replay UI
./dist/cli.js replay -e ./my-simulation -p 3000
```

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        AGENTSIM CLI                         │
│  ┌─────────────┐  ┌──────────────┐  ┌────────────────────┐ │
│  │   init      │  │    spawn     │  │     scenario       │ │
│  └─────────────┘  └──────────────┘  └────────────────────┘ │
└──────────────────────────┬──────────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────────┐
│                      Simulator Core                         │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────────────┐│
│  │ Agent Spawner│ │Scenario Runner│ │   Event Recorder    ││
│  └──────────────┘ └──────────────┘ └──────────────────────┘│
└──────────────────────────┬──────────────────────────────────┘
                           │
        ┌──────────────────┼──────────────────┐
        ▼                  ▼                  ▼
┌──────────────┐  ┌──────────────┐  ┌────────────────┐
│   Services   │  │   Services   │  │    Services    │
│  ┌────────┐  │  │  ┌────────┐  │  │  ┌──────────┐  │
│  │  Git   │  │  │  │ Slack  │  │  │  │ Database │  │
│  └────────┘  │  │  └────────┘  │  │  └──────────┘  │
│  ┌────────┐  │  │  ┌────────┐  │  │  ┌──────────┐  │
│  │ Email  │  │  │  │Events  │  │  │  │Personality│  │
│  └────────┘  │  │  └────────┘  │  │  └──────────┘  │
└──────────────┘  └──────────────┘  └────────────────┘
```

## Agent Personalities

| Personality | Traits | Best For |
|------------|--------|----------|
| `aggressive-dev` | Fast, risk-tolerant | Testing conflict scenarios |
| `careful-reviewer` | Methodical, thorough | Code review simulations |
| `ninja-coder` | Efficient, minimal | Quick iterations |
| `collaborative-lead` | Social, consensus-building | Team dynamics |
| `chaos-monkey` | Unpredictable | Resilience testing |
| `system-bot` | Predictable, procedural | CI/CD automation |

## Scenario Examples

### Merge Conflict
```yaml
name: "Merge Conflict Resolution"
agents:
  - name: "Alice"
    personality: "aggressive-dev"
  - name: "Bob"
    personality: "careful-reviewer"

steps:
  - agent: "Alice"
    action: git_commit
    repo: "product-api"
    files:
      - path: "src/app.js"
        content: "console.log('Hello');"
    
  - agent: "Bob"
    action: git_merge
    repo: "product-api"
    expect: conflict
```

### Deployment Notification
```yaml
name: "Deployment Flow"
agents:
  - name: "CI-Bot"
    personality: "system-bot"
  - name: "Team"
    personality: "collaborative-lead"

steps:
  - agent: "CI-Bot"
    action: slack_message
    channel: "deployments"
    message: "🚀 Deployment started..."
```

## CLI Commands

```bash
# Initialize environment
agentsim init [-d ./simulation]

# Spawn an agent
agentsim spawn -p <personality> [-n name] [-s session]

# Run scenario
agentsim scenario <file.yaml> [-e env] [-w]

# Replay session
agentsim replay [-s session] [-p port]

# Check status
agentsim status [-e env]

# List scenarios
agentsim list-scenarios
```

## Replay UI

The replay UI provides:
- **Timeline visualization**: See all events in chronological order
- **Agent tracking**: Follow individual agent actions
- **Real-time replay**: Watch scenarios unfold
- **Event inspection**: Click any event for details
- **Export**: Save session data as JSON

## Integration

### With CI/CD
```yaml
# .github/workflows/test-agents.yml
- name: Run AgentSim Scenario
  run: |
    npm install -g agentsim
    agentsim init
    agentsim scenario ci-test.yaml
```

### With deer-flow
```typescript
import { AgentSpawner } from 'agentsim';

const spawner = new AgentSpawner('./env');
const agent = await spawner.spawn({
  personality: 'careful-reviewer',
  name: 'CodeReviewer'
});
```

## Demo Video Concept

The ideal demo shows:
1. **0:00-0:30**: Initialize environment and spawn 2 agents
2. **0:30-1:00**: Run merge conflict scenario in real-time
3. **1:00-1:30**: Show replay UI with timeline
4. **1:30-2:00**: Export and analyze results

## Development

```bash
# Install deps
npm install

# Dev mode
npm run dev -- <command>

# Build
npm run build

# Run tests
npm test
```

## License

MIT

## Contributing

PRs welcome! See CONTRIBUTING.md for guidelines.
