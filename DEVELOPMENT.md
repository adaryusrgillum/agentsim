# AGENTSIM Development Guide

## Project Structure

```
agentsim/
├── src/
│   ├── cli.ts              # CLI entry point
│   ├── simulator.ts        # Core simulator
│   ├── agents/
│   │   ├── base.ts         # Base agent class
│   │   ├── personalities.ts # Personality definitions
│   │   └── spawner.ts      # Agent spawner
│   ├── services/
│   │   ├── eventstore.ts   # SQLite event storage
│   │   ├── git.ts          # Virtual Git service
│   │   ├── slack.ts        # Virtual Slack service
│   │   ├── email.ts        # Virtual Email service
│   │   └── database.ts     # Virtual DB service
│   ├── scenarios/
│   │   └── runner.ts       # Scenario execution
│   └── web/
│       ├── replay-server.ts # Express/Socket.io server
│       └── replay-ui/       # React frontend
├── docker/                  # Dockerfiles for services
└── scenarios/               # YAML scenario files
```

## Adding New Personalities

Edit `src/agents/personalities.ts`:

```typescript
'my-personality': {
  name: 'My Personality',
  description: 'What this personality does',
  traits: {
    aggression: 0.5,
    carefulness: 0.5,
    creativity: 0.5,
    sociability: 0.5,
    speed: 0.5,
    riskTolerance: 0.5
  },
  promptStyle: 'How they think',
  communicationStyle: 'How they communicate'
}
```

## Creating Scenarios

Scenarios are YAML files in the `scenarios/` directory:

```yaml
name: "My Scenario"
description: "What this tests"
agents:
  - name: "Agent1"
    personality: "aggressive-dev"
    role: "developer"

setup:
  - type: git
    action: create-repo
    name: "my-repo"

steps:
  - agent: "Agent1"
    action: git_commit
    repo: "my-repo"
    files:
      - path: "test.js"
        content: "console.log('hello');"
    message: "Initial commit"

outcomes:
  - type: git_commit
    repo: "my-repo"
    success: true
```

## Adding Services

1. Create service class in `src/services/`
2. Add to `Simulator.services` map
3. Add setup step handling in `runner.ts`
4. Add action handling in `runner.ts`

## Testing

```bash
# Unit tests
npm test

# Run a scenario
npm run dev -- scenario merge-conflict.yaml

# Start replay server
npm run dev -- replay -p 3000
```
