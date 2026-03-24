import * as fs from 'fs';
import * as path from 'path';

export interface EmailAccount {
  address: string;
  name: string;
  inbox: EmailMessage[];
  sent: EmailMessage[];
}

export interface EmailMessage {
  id: string;
  from: string;
  to: string[];
  cc?: string[];
  subject: string;
  body: string;
  timestamp: Date;
  read: boolean;
  attachments?: EmailAttachment[];
}

export interface EmailAttachment {
  filename: string;
  contentType: string;
  size: number;
}

export class EmailService {
  private basePath: string;
  private accounts: Map<string, EmailAccount> = new Map();

  constructor(basePath: string) {
    this.basePath = basePath;
  }

  async init(): Promise<void> {
    if (!fs.existsSync(this.basePath)) {
      fs.mkdirSync(this.basePath, { recursive: true });
    }
    this.loadAccounts();
  }

  private loadAccounts(): void {
    if (!fs.existsSync(this.basePath)) return;
    
    const files = fs.readdirSync(this.basePath).filter(f => f.endsWith('.json'));
    for (const file of files) {
      const data = fs.readFileSync(path.join(this.basePath, file), 'utf8');
      const account = JSON.parse(data);
      this.accounts.set(account.address, account);
    }
  }

  private saveAccount(address: string): void {
    const account = this.accounts.get(address);
    if (account) {
      fs.writeFileSync(
        path.join(this.basePath, `${address.replace('@', '_at_')}.json`),
        JSON.stringify(account, null, 2)
      );
    }
  }

  createAccount(address: string, name: string): EmailAccount {
    const account: EmailAccount = {
      address,
      name,
      inbox: [],
      sent: []
    };
    this.accounts.set(address, account);
    this.saveAccount(address);
    return account;
  }

  sendEmail(from: string, to: string[], subject: string, body: string, options?: {
    cc?: string[];
    attachments?: EmailAttachment[];
  }): EmailMessage {
    // Create accounts if they don't exist
    if (!this.accounts.has(from)) {
      this.createAccount(from, from.split('@')[0]);
    }
    
    for (const recipient of to) {
      if (!this.accounts.has(recipient)) {
        this.createAccount(recipient, recipient.split('@')[0]);
      }
    }
    
    const message: EmailMessage = {
      id: `E${Date.now()}${Math.floor(Math.random() * 1000)}`,
      from,
      to,
      cc: options?.cc,
      subject,
      body,
      timestamp: new Date(),
      read: false,
      attachments: options?.attachments
    };
    
    // Add to sender's sent
    const senderAccount = this.accounts.get(from);
    if (senderAccount) {
      senderAccount.sent.push(message);
      this.saveAccount(from);
    }
    
    // Add to recipients' inboxes
    for (const recipient of to) {
      const account = this.accounts.get(recipient);
      if (account) {
        account.inbox.push({ ...message });
        this.saveAccount(recipient);
      }
    }
    
    return message;
  }

  getInbox(address: string, unreadOnly?: boolean): EmailMessage[] {
    const account = this.accounts.get(address);
    if (!account) return [];
    
    if (unreadOnly) {
      return account.inbox.filter(m => !m.read);
    }
    return account.inbox;
  }

  getSent(address: string): EmailMessage[] {
    const account = this.accounts.get(address);
    return account?.sent || [];
  }

  markAsRead(address: string, messageId: string): void {
    const account = this.accounts.get(address);
    if (account) {
      const message = account.inbox.find(m => m.id === messageId);
      if (message) {
        message.read = true;
        this.saveAccount(address);
      }
    }
  }

  search(address: string, query: string): EmailMessage[] {
    const account = this.accounts.get(address);
    if (!account) return [];
    
    const allMessages = [...account.inbox, ...account.sent];
    const lowerQuery = query.toLowerCase();
    
    return allMessages.filter(m => 
      m.subject.toLowerCase().includes(lowerQuery) ||
      m.body.toLowerCase().includes(lowerQuery) ||
      m.from.toLowerCase().includes(lowerQuery)
    );
  }

  getAccounts(): string[] {
    return Array.from(this.accounts.keys());
  }
}
