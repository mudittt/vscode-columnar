import * as vscode from 'vscode';
import { spawn } from 'child_process';

const SUPPORTED_LANGUAGES = [
  'java', 'javascript', 'typescript', 'python', 'rust', 'go',
  'c', 'cpp', 'csharp', 'kotlin', 'swift', 'ruby', 'php',
  'dart', 'lua', 'makefile', 'shellscript', 'properties', 'ini',
  'toml', 'yaml', 'plaintext',
];

function getBinaryPath(): string {
  return vscode.workspace.getConfiguration('columnar').get<string>('path') || 'columnar';
}

function runColumnar(binary: string, args: string[], input: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const proc = spawn(binary, args);
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    const timer = setTimeout(() => { proc.kill(); reject(new Error('columnar timed out')); }, 5000);
    proc.stdout.on('data', (d: Buffer) => stdout.push(d));
    proc.stderr.on('data', (d: Buffer) => stderr.push(d));
    proc.on('error', (err) => { clearTimeout(timer); reject(err); });
    proc.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) {
        resolve(Buffer.concat(stdout).toString('utf8'));
      } else {
        reject(new Error(Buffer.concat(stderr).toString('utf8')));
      }
    });
    proc.stdin.end(input, 'utf8');
  });
}

async function formatDocument(document: vscode.TextDocument): Promise<vscode.TextEdit[]> {
  const binary = getBinaryPath();
  const lang = document.languageId;
  const text = document.getText();

  try {
    const formatted = await runColumnar(binary, ['format', '-l', lang, '/dev/stdin'], text);

    if (formatted === text) {
      return [];
    }

    const fullRange = new vscode.Range(
      document.positionAt(0),
      document.positionAt(text.length),
    );
    return [vscode.TextEdit.replace(fullRange, formatted)];
  } catch (err: any) {
    if (err.code === 'ENOENT') {
      vscode.window.showErrorMessage(
        'columnar binary not found. Install it with: brew install columnar',
      );
    } else {
      vscode.window.showErrorMessage(`columnar: ${err.message}`);
    }
    return [];
  }
}

export function activate(context: vscode.ExtensionContext) {
  const provider: vscode.DocumentFormattingEditProvider = {
    provideDocumentFormattingEdits(document) {
      return formatDocument(document);
    },
  };

  for (const lang of SUPPORTED_LANGUAGES) {
    context.subscriptions.push(
      vscode.languages.registerDocumentFormattingEditProvider(lang, provider),
    );
  }
}

export function deactivate() {}
