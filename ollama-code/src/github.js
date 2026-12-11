import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';

const USER_AGENT = 'OllamaCode-Desktop/1.0';

/**
 * Parse a GitHub repo slug or URL into { owner, repo, fullName, cloneUrl }.
 * Accepts:
 *  - "owner/repo"
 *  - "https://github.com/owner/repo"
 *  - "https://github.com/owner/repo.git"
 *  - "git@github.com:owner/repo.git"
 */
export function parseGitHubRepoRef(input) {
  const raw = String(input || '').trim();
  if (!raw) return null;

  // SSH format: git@github.com:owner/repo(.git)
  let m = raw.match(/^git@github\.com:([A-Za-z0-9._-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?\/?$/i);
  if (m) {
    return {
      owner: m[1],
      repo: m[2],
      fullName: `${m[1]}/${m[2]}`,
      cloneUrl: `https://github.com/${m[1]}/${m[2]}.git`,
      htmlUrl: `https://github.com/${m[1]}/${m[2]}`,
    };
  }

  // HTTPS format: https://github.com/owner/repo(.git)(/...)
  m = raw.match(/^https?:\/\/(?:www\.)?github\.com\/([A-Za-z0-9._-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?(?:\/.*)?$/i);
  if (m) {
    return {
      owner: m[1],
      repo: m[2],
      fullName: `${m[1]}/${m[2]}`,
      cloneUrl: `https://github.com/${m[1]}/${m[2]}.git`,
      htmlUrl: `https://github.com/${m[1]}/${m[2]}`,
    };
  }

  // Short slug: owner/repo
  m = raw.match(/^([A-Za-z0-9._-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?$/);
  if (m) {
    return {
      owner: m[1],
      repo: m[2],
      fullName: `${m[1]}/${m[2]}`,
      cloneUrl: `https://github.com/${m[1]}/${m[2]}.git`,
      htmlUrl: `https://github.com/${m[1]}/${m[2]}`,
    };
  }

  return null;
}

function sanitizeSecrets(text, token) {
  let out = String(text || '');
  if (token && token.length >= 6) {
    out = out.split(token).join('***');
    const b64 = Buffer.from(`x-access-token:${token}`, 'utf8').toString('base64');
    out = out.split(b64).join('***');
  }
  return out;
}

function execFileAsync(bin, args, options = {}) {
  return new Promise((resolve) => {
    execFile(
      bin,
      args,
      {
        cwd: options.cwd || process.cwd(),
        timeout: options.timeoutMs || 120000,
        maxBuffer: 10 * 1024 * 1024,
        windowsHide: true,
        env: {
          ...process.env,
          GIT_TERMINAL_PROMPT: '0',
          LC_ALL: 'C.UTF-8',
          ...(options.env || {}),
        },
      },
      (err, stdout, stderr) => {
        resolve({
          ok: !err,
          code: err ? (typeof err.code === 'number' ? err.code : 1) : 0,
          stdout: String(stdout || ''),
          stderr: String(stderr || ''),
          error: err ? err.message : null,
        });
      }
    );
  });
}

/**
 * Parse `git status --porcelain=v1 -b` output into branch, ahead/behind, and changed files list.
 */
export function parseGitStatusPorcelain(raw) {
  const lines = String(raw || '').replace(/\r\n/g, '\n').split('\n').filter(Boolean);
  let branch = '';
  let upstream = '';
  let ahead = 0;
  let behind = 0;
  const files = [];

  for (const line of lines) {
    if (line.startsWith('## ')) {
      const rest = line.slice(3).trim();
      const noCommits = rest.match(/^No commits yet on (.+)$/i);
      if (noCommits) {
        branch = noCommits[1].trim();
        continue;
      }
      const brMatch = rest.match(/^([^.\s]+)(?:\.\.\.([^\s]+))?(?:\s+\[(.+)\])?/);
      if (brMatch) {
        branch = brMatch[1] || '';
        upstream = brMatch[2] || '';
        const tracking = brMatch[3] || '';
        const aM = tracking.match(/ahead (\d+)/);
        const bM = tracking.match(/behind (\d+)/);
        if (aM) ahead = Number(aM[1]);
        if (bM) behind = Number(bM[1]);
      }
      continue;
    }

    if (line.length >= 4) {
      const indexStatus = line[0];
      const workStatus = line[1];
      const filePath = line.slice(3).trim();
      const status = (indexStatus + workStatus).trim() || 'M';
      files.push({
        path: filePath,
        indexStatus,
        workStatus,
        status,
        staged: indexStatus !== ' ' && indexStatus !== '?',
        untracked: indexStatus === '?' && workStatus === '?',
      });
    }
  }

  return { branch, upstream, ahead, behind, files, clean: files.length === 0 };
}

export class GitHubManager {
  constructor(options = {}) {
    const baseDir = options.baseDir || path.join(os.homedir(), '.ollamacode');
    this.baseDir = baseDir;
    this.configPath = options.configPath || path.join(baseDir, 'github.json');
    this.projectsDir = options.projectsDir || path.join(baseDir, 'projects');
    this.apiBaseUrl = (options.apiBaseUrl || process.env.OLLAMACODE_GITHUB_API || 'https://api.github.com').replace(/\/+$/, '');
    this.gitBin = options.gitBin || 'git';
    this.ghBin = options.ghBin || 'gh';
    this.state = {
      token: null,
      user: null, // { login, name, avatarUrl, htmlUrl }
      connectedRepos: [], // [{ fullName, owner, repo, localPath, cloneUrl, htmlUrl, private, defaultBranch, connectedAt }]
    };
    this._loadSync();
  }

  _loadSync() {
    try {
      if (fs.existsSync(this.configPath)) {
        const parsed = JSON.parse(fs.readFileSync(this.configPath, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          this.state.token = typeof parsed.token === 'string' && parsed.token.trim() ? parsed.token.trim() : null;
          this.state.user = parsed.user || null;
          this.state.connectedRepos = Array.isArray(parsed.connectedRepos) ? parsed.connectedRepos : [];
        }
      }
    } catch {
      // ignore corrupted config
    }
    if (!this.state.token && process.env.GITHUB_TOKEN) {
      this.state.token = String(process.env.GITHUB_TOKEN).trim() || null;
    }
  }

  async _save() {
    await fsp.mkdir(path.dirname(this.configPath), { recursive: true });
    const payload = JSON.stringify(
      {
        token: this.state.token || null,
        user: this.state.user || null,
        connectedRepos: this.state.connectedRepos || [],
      },
      null,
      2
    );
    await fsp.writeFile(this.configPath, payload, { encoding: 'utf8', mode: 0o600 });
    if (process.platform !== 'win32') {
      await fsp.chmod(this.configPath, 0o600).catch(() => {});
    }
  }

  hasToken() {
    return Boolean(this.state.token);
  }

  async checkGitInstalled() {
    const res = await execFileAsync(this.gitBin, ['--version'], { timeoutMs: 8000 });
    return {
      installed: res.ok,
      version: res.ok ? res.stdout.trim() : null,
    };
  }

  async _apiFetch(endpoint, { method = 'GET', body = null, tokenOverride = null } = {}) {
    const tok = tokenOverride !== null ? tokenOverride : this.state.token;
    const url = endpoint.startsWith('http') ? endpoint : `${this.apiBaseUrl}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;
    const headers = {
      Accept: 'application/vnd.github+json',
      'User-Agent': USER_AGENT,
      'X-GitHub-Api-Version': '2022-11-28',
    };
    if (tok) headers.Authorization = `Bearer ${tok}`;
    if (body !== null) headers['Content-Type'] = 'application/json';

    const res = await fetch(url, {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined,
    });

    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }

    if (!res.ok) {
      const msg = json?.message || text.slice(0, 200) || `HTTP ${res.status}`;
      const err = new Error(`GitHub API (${res.status}): ${sanitizeSecrets(msg, tok)}`);
      err.status = res.status;
      throw err;
    }
    return json;
  }

  async _runGit(args, { cwd = process.cwd(), auth = false, timeoutMs = 120000 } = {}) {
    const finalArgs = [];
    const tok = this.state.token;
    if (auth && tok) {
      const b64 = Buffer.from(`x-access-token:${tok}`, 'utf8').toString('base64');
      finalArgs.push('-c', 'credential.helper=', '-c', `http.extraheader=AUTHORIZATION: basic ${b64}`);
    }
    finalArgs.push(...args);
    const res = await execFileAsync(this.gitBin, finalArgs, { cwd, timeoutMs });
    return {
      ...res,
      stdout: sanitizeSecrets(res.stdout, tok),
      stderr: sanitizeSecrets(res.stderr, tok),
      error: res.error ? sanitizeSecrets(res.error, tok) : null,
    };
  }

  /**
   * Connect GitHub account using a Personal Access Token (PAT) and verify via /user.
   */
  async connectWithToken(rawToken) {
    const token = String(rawToken || '').trim();
    if (!token) throw new Error('Введите GitHub Personal Access Token (ghp_... или github_pat_...).');
    const user = await this._apiFetch('/user', { tokenOverride: token });
    this.state.token = token;
    this.state.user = {
      login: user.login,
      name: user.name || user.login,
      avatarUrl: user.avatar_url || '',
      htmlUrl: user.html_url || `https://github.com/${user.login}`,
    };
    await this._save();
    return { ok: true, user: this.state.user };
  }

  /**
   * Auto-detect token from installed GitHub CLI (`gh auth token`).
   */
  async connectFromGhCli() {
    const res = await execFileAsync(this.ghBin, ['auth', 'token'], { timeoutMs: 8000 });
    if (!res.ok || !res.stdout.trim()) {
      throw new Error('GitHub CLI (gh) не авторизован или не установлен. Введите Personal Access Token вручную.');
    }
    return this.connectWithToken(res.stdout.trim());
  }

  async disconnectAccount() {
    this.state.token = null;
    this.state.user = null;
    await this._save();
    return { ok: true };
  }

  /**
   * List repositories accessible to the connected GitHub account.
   */
  async listRepos({ query = '', perPage = 60 } = {}) {
    if (!this.state.token) {
      throw new Error('Сначала подключите аккаунт GitHub (токен PAT или gh CLI).');
    }
    const raw = await this._apiFetch(
      `/user/repos?sort=updated&direction=desc&per_page=${Math.min(100, Math.max(1, Number(perPage) || 60))}&affiliation=owner,collaborator,organization_member`
    );
    const q = String(query || '').trim().toLowerCase();
    const connectedMap = new Map(
      this.state.connectedRepos.map((r) => [String(r.fullName || '').toLowerCase(), r])
    );

    const mapped = (Array.isArray(raw) ? raw : []).map((r) => {
      const conn = connectedMap.get(String(r.full_name || '').toLowerCase());
      return {
        fullName: r.full_name,
        owner: r.owner?.login || '',
        repo: r.name,
        description: r.description || '',
        private: Boolean(r.private),
        defaultBranch: r.default_branch || 'main',
        language: r.language || '',
        stars: r.stargazers_count || 0,
        openIssues: r.open_issues_count || 0,
        updatedAt: r.updated_at || '',
        cloneUrl: r.clone_url || `https://github.com/${r.full_name}.git`,
        htmlUrl: r.html_url || `https://github.com/${r.full_name}`,
        connected: Boolean(conn && fs.existsSync(conn.localPath)),
        localPath: conn?.localPath || null,
      };
    });

    if (!q) return mapped;
    return mapped.filter(
      (r) =>
        r.fullName.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.language.toLowerCase().includes(q)
    );
  }

  /**
   * Create a new repository on GitHub (and optionally clone/connect it immediately).
   */
  async createRepo({ name, description = '', isPrivate = true, autoInit = true, connect = true } = {}) {
    if (!this.state.token) {
      throw new Error('Для создания репозитория подключите аккаунт GitHub.');
    }
    const cleanName = String(name || '').trim();
    if (!cleanName || !/^[A-Za-z0-9._-]+$/.test(cleanName)) {
      throw new Error('Некорректное имя репозитория (допустимы латинские буквы, цифры, ".", "_", "-").');
    }
    const created = await this._apiFetch('/user/repos', {
      method: 'POST',
      body: {
        name: cleanName,
        description: String(description || ''),
        private: Boolean(isPrivate),
        auto_init: Boolean(autoInit),
      },
    });
    const repoInfo = {
      fullName: created.full_name,
      owner: created.owner?.login || this.state.user?.login || '',
      repo: created.name,
      cloneUrl: created.clone_url || `https://github.com/${created.full_name}.git`,
      htmlUrl: created.html_url || `https://github.com/${created.full_name}`,
      private: Boolean(created.private),
      defaultBranch: created.default_branch || 'main',
    };
    if (connect) {
      const conn = await this.connectRepo({
        repo: repoInfo.fullName,
        cloneUrl: repoInfo.cloneUrl,
      });
      return { ok: true, repo: repoInfo, connected: conn.project };
    }
    return { ok: true, repo: repoInfo };
  }

  /**
   * Clone (or attach existing local clone) of a GitHub repo and register it in connectedRepos.
   */
  async connectRepo({ repo, cloneUrl = null, targetDir = null, branch = null } = {}) {
    const gitCheck = await this.checkGitInstalled();
    if (!gitCheck.installed) {
      throw new Error('Git не найден на компьютере. Установите Git (https://git-scm.com) и повторите попытку.');
    }

    const parsed = parseGitHubRepoRef(repo || cloneUrl);
    const effectiveCloneUrl = cloneUrl || parsed?.cloneUrl;
    if (!effectiveCloneUrl) {
      throw new Error('Укажите репозиторий в формате owner/repo или ссылку https://github.com/owner/repo');
    }

    const repoName = parsed?.repo || path.basename(effectiveCloneUrl, '.git') || `repo-${Date.now()}`;
    const fullName = parsed?.fullName || repoName;
    const owner = parsed?.owner || '';

    const localPath = targetDir
      ? path.resolve(targetDir)
      : path.join(this.projectsDir, owner ? `${owner}-${repoName}` : repoName);

    const isAlreadyCloned = fs.existsSync(path.join(localPath, '.git'));
    if (!isAlreadyCloned) {
      await fsp.mkdir(path.dirname(localPath), { recursive: true });
      const cloneArgs = ['clone'];
      if (branch) cloneArgs.push('--branch', String(branch));
      cloneArgs.push(effectiveCloneUrl, localPath);

      const res = await this._runGit(cloneArgs, {
        cwd: path.dirname(localPath),
        auth: Boolean(this.state.token && /^https?:\/\//i.test(effectiveCloneUrl)),
        timeoutMs: 300000,
      });
      if (!res.ok) {
        throw new Error(`Не удалось клонировать ${fullName}: ${(res.stderr || res.error || '').trim()}`);
      }
    } else if (branch) {
      await this._runGit(['checkout', String(branch)], { cwd: localPath });
    }

    const project = {
      fullName,
      owner,
      repo: repoName,
      localPath,
      cloneUrl: effectiveCloneUrl,
      htmlUrl: parsed?.htmlUrl || (fullName.includes('/') ? `https://github.com/${fullName}` : ''),
      connectedAt: Date.now(),
    };

    const idx = this.state.connectedRepos.findIndex(
      (r) => r.fullName.toLowerCase() === fullName.toLowerCase() || path.resolve(r.localPath) === path.resolve(localPath)
    );
    if (idx >= 0) this.state.connectedRepos[idx] = project;
    else this.state.connectedRepos.unshift(project);
    await this._save();

    return { ok: true, project, alreadyExisted: isAlreadyCloned };
  }

  async disconnectProject(localPathOrFullName) {
    const target = String(localPathOrFullName || '').trim().toLowerCase();
    this.state.connectedRepos = this.state.connectedRepos.filter(
      (r) => r.fullName.toLowerCase() !== target && path.resolve(r.localPath).toLowerCase() !== path.resolve(target || '.').toLowerCase()
    );
    await this._save();
    return { ok: true, connectedRepos: this.state.connectedRepos };
  }

  /**
   * Inspect any local directory for git status, remote GitHub repo, branch, ahead/behind, and recent commits.
   */
  async inspectLocalRepo(dir) {
    const absDir = path.resolve(dir || process.cwd());
    if (!fs.existsSync(absDir)) {
      return { isGitRepo: false, dir: absDir };
    }
    const inside = await this._runGit(['rev-parse', '--show-toplevel'], { cwd: absDir, timeoutMs: 8000 });
    if (!inside.ok) {
      return { isGitRepo: false, dir: absDir };
    }
    const repoRoot = path.resolve(inside.stdout.trim());

    const [stRes, remRes, brRes, logRes] = await Promise.all([
      this._runGit(['status', '--porcelain=v1', '-b'], { cwd: repoRoot, timeoutMs: 10000 }),
      this._runGit(['remote', 'get-url', 'origin'], { cwd: repoRoot, timeoutMs: 8000 }),
      this._runGit(['branch', '--format=%(refname:short)\t%(HEAD)'], { cwd: repoRoot, timeoutMs: 8000 }),
      this._runGit(['log', '-n', '10', '--pretty=format:%h%x1f%s%x1f%an%x1f%ar'], { cwd: repoRoot, timeoutMs: 10000 }),
    ]);

    const status = parseGitStatusPorcelain(stRes.stdout);
    const remoteUrl = remRes.ok ? remRes.stdout.trim() : '';
    const ghRef = parseGitHubRepoRef(remoteUrl);

    const branches = brRes.ok
      ? brRes.stdout
          .replace(/\r\n/g, '\n')
          .split('\n')
          .filter(Boolean)
          .map((line) => {
            const [name, head] = line.split('\t');
            return { name: (name || '').trim(), current: (head || '').trim() === '*' };
          })
          .filter((b) => b.name)
      : [];

    const commits = logRes.ok
      ? logRes.stdout
          .replace(/\r\n/g, '\n')
          .split('\n')
          .filter(Boolean)
          .map((line) => {
            const [hash, subject, author, relDate] = line.split('\x1f');
            return { hash, subject, author, relDate };
          })
      : [];

    return {
      isGitRepo: true,
      repoRoot,
      remoteUrl,
      githubRepo: ghRef?.fullName || null,
      owner: ghRef?.owner || null,
      repo: ghRef?.repo || null,
      htmlUrl: ghRef?.htmlUrl || null,
      branch: status.branch,
      upstream: status.upstream,
      ahead: status.ahead,
      behind: status.behind,
      clean: status.clean,
      files: status.files,
      branches,
      commits,
    };
  }

  async getDiff(dir, { staged = false, maxChars = 24000 } = {}) {
    const args = staged ? ['diff', '--cached'] : ['diff'];
    const res = await this._runGit(args, { cwd: dir });
    if (!res.ok) throw new Error(res.stderr || 'Не удалось получить git diff');
    const txt = res.stdout.trim();
    if (!txt) return '(нет незафиксированных изменений)';
    return txt.length > maxChars ? `${txt.slice(0, maxChars)}\n... (diff обрезан)` : txt;
  }

  async checkoutBranch(dir, branch, { create = false } = {}) {
    const clean = String(branch || '').trim();
    if (!clean) throw new Error('Укажите имя ветки.');
    const args = create ? ['checkout', '-b', clean] : ['checkout', clean];
    const res = await this._runGit(args, { cwd: dir });
    if (!res.ok) throw new Error((res.stderr || res.stdout || 'Не удалось переключить ветку').trim());
    return { ok: true, branch: clean, output: (res.stdout || res.stderr).trim() };
  }

  async commitChanges(dir, { message, files = null, push = false } = {}) {
    const cleanMsg = String(message || '').trim();
    if (!cleanMsg) throw new Error('Введите сообщение коммита.');

    // Ensure local git user identity exists so commit never fails on fresh Windows installs
    const nameCheck = await this._runGit(['config', 'user.name'], { cwd: dir });
    const emailCheck = await this._runGit(['config', 'user.email'], { cwd: dir });
    const extraIdentity = [];
    if (!nameCheck.ok || !nameCheck.stdout.trim()) {
      extraIdentity.push('-c', `user.name=${this.state.user?.name || this.state.user?.login || 'OllamaCode User'}`);
    }
    if (!emailCheck.ok || !emailCheck.stdout.trim()) {
      const login = this.state.user?.login || 'ollamacode';
      extraIdentity.push('-c', `user.email=${login}@users.noreply.github.com`);
    }

    const addArgs = Array.isArray(files) && files.length > 0 ? ['add', '--', ...files] : ['add', '-A'];
    const addRes = await this._runGit(addArgs, { cwd: dir });
    if (!addRes.ok) throw new Error(`git add ошибка: ${(addRes.stderr || addRes.error).trim()}`);

    const commitRes = await this._runGit([...extraIdentity, 'commit', '-m', cleanMsg], { cwd: dir });
    if (!commitRes.ok) {
      const out = (commitRes.stderr || commitRes.stdout || '').trim();
      throw new Error(`git commit ошибка: ${out}`);
    }

    let pushResult = null;
    if (push) {
      pushResult = await this.pushRepo(dir);
    }

    return {
      ok: true,
      output: commitRes.stdout.trim(),
      pushed: Boolean(pushResult?.ok),
      pushOutput: pushResult?.output || null,
    };
  }

  async pushRepo(dir, { remote = 'origin', branch = null, setUpstream = true } = {}) {
    const info = await this.inspectLocalRepo(dir);
    const targetBranch = branch || info.branch;
    const args = ['push'];
    if (setUpstream && targetBranch) args.push('-u', remote, targetBranch);
    else if (targetBranch) args.push(remote, targetBranch);

    const res = await this._runGit(args, { cwd: dir, auth: true, timeoutMs: 180000 });
    if (!res.ok) throw new Error(`git push ошибка: ${(res.stderr || res.stdout || res.error).trim()}`);
    return { ok: true, branch: targetBranch, output: (res.stderr || res.stdout || 'Pushed successfully').trim() };
  }

  async pullRepo(dir, { remote = 'origin', branch = null } = {}) {
    const args = ['pull'];
    if (branch) args.push(remote, branch);
    const res = await this._runGit(args, { cwd: dir, auth: true, timeoutMs: 180000 });
    if (!res.ok) throw new Error(`git pull ошибка: ${(res.stderr || res.stdout || res.error).trim()}`);
    return { ok: true, output: (res.stdout || res.stderr || 'Already up to date.').trim() };
  }

  async _resolveRepoSlug(dir, explicitRepo = null) {
    if (explicitRepo) {
      const p = parseGitHubRepoRef(explicitRepo);
      if (p) return p.fullName;
    }
    if (dir) {
      const info = await this.inspectLocalRepo(dir);
      if (info.githubRepo) return info.githubRepo;
    }
    throw new Error('Не удалось определить GitHub-репозиторий (укажите owner/repo или подключите GitHub-проект).');
  }

  // ==================== GitHub Issues ====================
  async listIssues(dir, { repo = null, state = 'open', perPage = 25 } = {}) {
    const slug = await this._resolveRepoSlug(dir, repo);
    const raw = await this._apiFetch(`/repos/${slug}/issues?state=${encodeURIComponent(state)}&per_page=${perPage}`);
    return (Array.isArray(raw) ? raw : [])
      .filter((i) => !i.pull_request)
      .map((i) => ({
        number: i.number,
        title: i.title,
        state: i.state,
        author: i.user?.login || '',
        labels: (i.labels || []).map((l) => (typeof l === 'string' ? l : l.name)).filter(Boolean),
        comments: i.comments || 0,
        createdAt: i.created_at || '',
        htmlUrl: i.html_url || '',
        body: (i.body || '').slice(0, 600),
      }));
  }

  async createIssue(dir, { repo = null, title, body = '', labels = [] } = {}) {
    if (!this.state.token) throw new Error('Для создания Issue подключите токен GitHub.');
    const slug = await this._resolveRepoSlug(dir, repo);
    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) throw new Error('Укажите заголовок Issue.');
    const payload = { title: cleanTitle, body: String(body || '') };
    if (Array.isArray(labels) && labels.length) payload.labels = labels;
    const created = await this._apiFetch(`/repos/${slug}/issues`, { method: 'POST', body: payload });
    return { ok: true, number: created.number, title: created.title, htmlUrl: created.html_url };
  }

  async closeIssue(dir, { repo = null, number } = {}) {
    if (!this.state.token) throw new Error('Для закрытия Issue подключите токен GitHub.');
    const slug = await this._resolveRepoSlug(dir, repo);
    const num = Number(number);
    if (!num) throw new Error('Укажите номер Issue.');
    const updated = await this._apiFetch(`/repos/${slug}/issues/${num}`, {
      method: 'PATCH',
      body: { state: 'closed' },
    });
    return { ok: true, number: updated.number, state: updated.state };
  }

  // ==================== GitHub Pull Requests ====================
  async listPullRequests(dir, { repo = null, state = 'open', perPage = 25 } = {}) {
    const slug = await this._resolveRepoSlug(dir, repo);
    const raw = await this._apiFetch(`/repos/${slug}/pulls?state=${encodeURIComponent(state)}&per_page=${perPage}`);
    return (Array.isArray(raw) ? raw : []).map((p) => ({
      number: p.number,
      title: p.title,
      state: p.state,
      draft: Boolean(p.draft),
      author: p.user?.login || '',
      head: p.head?.ref || '',
      base: p.base?.ref || '',
      createdAt: p.created_at || '',
      htmlUrl: p.html_url || '',
    }));
  }

  async createPullRequest(dir, { repo = null, title, body = '', head = null, base = 'main' } = {}) {
    if (!this.state.token) throw new Error('Для создания Pull Request подключите токен GitHub.');
    const slug = await this._resolveRepoSlug(dir, repo);
    const info = dir ? await this.inspectLocalRepo(dir) : null;
    const headBranch = head || info?.branch;
    if (!headBranch) throw new Error('Укажите исходную ветку (head).');
    const cleanTitle = String(title || '').trim() || `Merge ${headBranch} into ${base}`;
    const created = await this._apiFetch(`/repos/${slug}/pulls`, {
      method: 'POST',
      body: {
        title: cleanTitle,
        body: String(body || ''),
        head: headBranch,
        base: String(base || 'main'),
      },
    });
    return {
      ok: true,
      number: created.number,
      title: created.title,
      htmlUrl: created.html_url,
      head: headBranch,
      base,
    };
  }

  async mergePullRequest(dir, { repo = null, number, method = 'merge' } = {}) {
    if (!this.state.token) throw new Error('Для слияния Pull Request подключите токен GitHub.');
    const slug = await this._resolveRepoSlug(dir, repo);
    const num = Number(number);
    if (!num) throw new Error('Укажите номер Pull Request.');
    const mergeMethod = ['merge', 'squash', 'rebase'].includes(method) ? method : 'merge';
    const res = await this._apiFetch(`/repos/${slug}/pulls/${num}/merge`, {
      method: 'PUT',
      body: { merge_method: mergeMethod },
    });
    return { ok: Boolean(res.merged), sha: res.sha || '', message: res.message || 'Merged' };
  }

  // ==================== GitHub Actions / CI ====================
  async listWorkflowRuns(dir, { repo = null, perPage = 12 } = {}) {
    const slug = await this._resolveRepoSlug(dir, repo);
    const raw = await this._apiFetch(`/repos/${slug}/actions/runs?per_page=${perPage}`);
    const runs = Array.isArray(raw?.workflow_runs) ? raw.workflow_runs : [];
    return runs.map((r) => ({
      id: r.id,
      name: r.name || r.display_title || 'Workflow',
      title: r.display_title || r.name || '',
      status: r.status,
      conclusion: r.conclusion || '',
      branch: r.head_branch || '',
      event: r.event || '',
      createdAt: r.created_at || '',
      htmlUrl: r.html_url || '',
    }));
  }

  /**
   * Combined status snapshot for Web UI and CLI.
   */
  async getStatus(workspaceDir) {
    const [gitInfo, localRepo] = await Promise.all([
      this.checkGitInstalled(),
      this.inspectLocalRepo(workspaceDir),
    ]);

    const connectedRepos = this.state.connectedRepos.map((r) => ({
      ...r,
      exists: fs.existsSync(r.localPath),
      isActive: Boolean(
        localRepo.repoRoot && path.resolve(r.localPath) === path.resolve(localRepo.repoRoot)
      ),
    }));

    return {
      gitInstalled: gitInfo.installed,
      gitVersion: gitInfo.version,
      authenticated: Boolean(this.state.token),
      user: this.state.user,
      projectsDir: this.projectsDir,
      connectedRepos,
      activeRepo: localRepo,
    };
  }
}
