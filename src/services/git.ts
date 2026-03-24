import * as fs from 'fs';
import * as path from 'path';
import { execSync } from 'child_process';

export interface GitRepo {
  name: string;
  path: string;
  branches: string[];
  currentBranch: string;
}

export interface GitCommit {
  hash: string;
  author: string;
  message: string;
  timestamp: Date;
  files: string[];
}

export interface GitConflict {
  file: string;
  ours: string;
  theirs: string;
  base?: string;
}

export class GitService {
  private basePath: string;

  constructor(basePath: string) {
    this.basePath = basePath;
  }

  async init(): Promise<void> {
    if (!fs.existsSync(this.basePath)) {
      fs.mkdirSync(this.basePath, { recursive: true });
    }
  }

  private getRepoPath(name: string): string {
    return path.join(this.basePath, name);
  }

  createRepo(name: string, options?: { bare?: boolean }): GitRepo {
    const repoPath = this.getRepoPath(name);
    
    if (fs.existsSync(repoPath)) {
      throw new Error(`Repository ${name} already exists`);
    }
    
    fs.mkdirSync(repoPath, { recursive: true });
    
    // Initialize git repo
    execSync('git init --initial-branch=main', { cwd: repoPath });
    execSync('git config user.email "agentsim@virtual.local"', { cwd: repoPath });
    execSync('git config user.name "AgentSim"', { cwd: repoPath });
    
    // Create initial commit
    fs.writeFileSync(path.join(repoPath, 'README.md'), `# ${name}\n\nVirtual repository for AGENTSIM.\n`);
    execSync('git add .', { cwd: repoPath });
    execSync('git commit -m "Initial commit"', { cwd: repoPath });
    
    return {
      name,
      path: repoPath,
      branches: ['main'],
      currentBranch: 'main'
    };
  }

  createBranch(repoName: string, branchName: string, from: string = 'main'): void {
    const repoPath = this.getRepoPath(repoName);
    
    // Checkout source branch
    execSync(`git checkout ${from}`, { cwd: repoPath });
    
    // Create and checkout new branch
    execSync(`git checkout -b ${branchName}`, { cwd: repoPath });
  }

  commit(repoName: string, branch: string, files: { path: string; content: string }[], message: string, author?: string): GitCommit {
    const repoPath = this.getRepoPath(repoName);
    
    // Checkout branch
    execSync(`git checkout ${branch}`, { cwd: repoPath });
    
    // Write files
    for (const file of files) {
      const filePath = path.join(repoPath, file.path);
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(filePath, file.content);
    }
    
    // Configure author if provided
    if (author) {
      execSync(`git config user.name "${author}"`, { cwd: repoPath });
    }
    
    // Commit
    execSync('git add .', { cwd: repoPath });
    execSync(`git commit -m "${message}"`, { cwd: repoPath });
    
    // Get commit hash
    const hash = execSync('git rev-parse HEAD', { cwd: repoPath, encoding: 'utf8' }).trim();
    
    return {
      hash,
      author: author || 'AgentSim',
      message,
      timestamp: new Date(),
      files: files.map(f => f.path)
    };
  }

  merge(repoName: string, targetBranch: string, sourceBranch: string): { success: boolean; conflicts?: GitConflict[] } {
    const repoPath = this.getRepoPath(repoName);
    
    try {
      // Checkout target branch
      execSync(`git checkout ${targetBranch}`, { cwd: repoPath });
      
      // Attempt merge
      execSync(`git merge ${sourceBranch}`, { cwd: repoPath });
      
      return { success: true };
    } catch (e) {
      // Check for conflicts
      const status = execSync('git status --porcelain', { cwd: repoPath, encoding: 'utf8' });
      const conflictedFiles = status
        .split('\n')
        .filter(line => line.startsWith('UU'))
        .map(line => line.slice(3));
      
      const conflicts: GitConflict[] = [];
      for (const file of conflictedFiles) {
        const content = fs.readFileSync(path.join(repoPath, file), 'utf8');
        
        // Parse conflict markers
        const oursMatch = content.match(/<<<<<<< HEAD\n([\s\S]*?)=======/);
        const theirsMatch = content.match(/=======\n([\s\S]*?)>>>>>>>/);
        
        conflicts.push({
          file,
          ours: oursMatch?.[1] || '',
          theirs: theirsMatch?.[1] || ''
        });
      }
      
      // Abort merge
      try {
        execSync('git merge --abort', { cwd: repoPath });
      } catch {}
      
      return { success: false, conflicts };
    }
  }

  getLog(repoName: string, branch?: string): GitCommit[] {
    const repoPath = this.getRepoPath(repoName);
    
    const format = '%H|%an|%s|%at';
    const cmd = branch 
      ? `git log ${branch} --format="${format}"`
      : `git log --format="${format}"`;
    
    const output = execSync(cmd, { cwd: repoPath, encoding: 'utf8' });
    
    return output
      .trim()
      .split('\n')
      .filter(line => line)
      .map(line => {
        const [hash, author, message, timestamp] = line.split('|');
        return {
          hash,
          author,
          message,
          timestamp: new Date(parseInt(timestamp) * 1000),
          files: []
        };
      });
  }

  getRepos(): string[] {
    if (!fs.existsSync(this.basePath)) return [];
    
    return fs.readdirSync(this.basePath).filter(dir => {
      const gitPath = path.join(this.basePath, dir, '.git');
      return fs.existsSync(gitPath);
    });
  }

  getDiff(repoName: string, branch1: string, branch2: string): string {
    const repoPath = this.getRepoPath(repoName);
    
    try {
      return execSync(`git diff ${branch1}...${branch2}`, { cwd: repoPath, encoding: 'utf8' });
    } catch {
      return '';
    }
  }
}
