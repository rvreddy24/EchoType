"""
EchoType — GitHub Push Script (pure Python, no git binary needed)
Uses dulwich for all git operations.

Run: d:\EchoType\py-env\python.exe d:\EchoType\push_to_github.py
You will be prompted for your GitHub username and Personal Access Token.
"""
import os
import sys
import getpass

REPO_PATH = r"d:\EchoType"
COMMIT_MSG = b"""feat: Spider-Man x Iron Man HUD theme v2.3 + README overhaul

UI Changes:
- Replace hex grid background with animated spider web canvas (16 spokes, 9 rings)
- Add web corner SVG anchors with pulsing gold dots in all 4 corners
- Replace rotating circle logo with 8-legged spider SVG (gold eyes, breathing anim)
- Spider-Man red/blue now DOMINANT colors; Iron Man gold as trim accent
- Idle visualizer redesigned as web-ring (red outer, blue inner, 6 gold spokes)
- Active visualizer bars shift gold->orange->red with volume
- Scanline now blue->red->gold->red->blue sweep
- Side panel web texture grid overlay (CSS repeating-gradient)
- Top bar: red top border, blue bottom, dual web-strand lines
- cache-bust bumped to v=2.3

Backend/Config:
- Updated .gitignore: exclude py-env, logs, binaries, memory.json, tiktoken_cache
- push_to_github.bat added for easy future pushes

README:
- Complete rewrite with badges, feature table, architecture diagram
- Quick start with venv + ollama setup
- Config.json reference table
- Troubleshooting guide (5 issues)
- ASCII layout diagram of HUD
- Roadmap with 6 planned features"""

try:
    from dulwich.repo import Repo
    from dulwich.porcelain import add, commit, push, status
    from dulwich.errors import NotGitRepository
except ImportError:
    print("ERROR: dulwich not installed. Run:")
    print(r"  d:\EchoType\py-env\python.exe -m pip install dulwich")
    sys.exit(1)


def main():
    print("=" * 60)
    print("  EchoType GitHub Push")
    print("=" * 60)

    # Open repo
    try:
        repo = Repo(REPO_PATH)
        print(f"\n✔ Repo found at: {REPO_PATH}")
    except NotGitRepository:
        print("ERROR: Not a git repository!")
        sys.exit(1)

    # Check status
    s = status(repo)
    untracked = s.untracked
    unstaged  = list(s.unstaged)
    staged_add   = list(s.staged.get('add', []))
    staged_mod   = list(s.staged.get('modify', []))
    staged_del   = list(s.staged.get('delete', []))
    print(f"\n  Untracked files : {len(untracked)}")
    print(f"  Unstaged changes: {len(unstaged)}")

    # Stage all
    print("\n[1/3] Staging all changes...")
    # Add all tracked+untracked files (respecting .gitignore)
    add(repo=REPO_PATH)

    # Commit
    print("[2/3] Committing...")
    # Get author from existing git config
    cfg = repo.get_config()
    try:
        author_name  = cfg.get((b"user",), b"name").decode()
        author_email = cfg.get((b"user",), b"email").decode()
    except KeyError:
        author_name  = "rvreddy24"
        author_email = "rajvarshithreddy@gmail.com"

    author = f"{author_name} <{author_email}>".encode()
    sha = commit(
        repo=REPO_PATH,
        message=COMMIT_MSG,
        author=author,
        committer=author,
    )
    print(f"  ✔ Committed: {sha.decode()[:8] if isinstance(sha, bytes) else str(sha)[:8]}")

    # Push
    print("\n[3/3] Pushing to GitHub...")
    print("  You need a GitHub Personal Access Token (PAT).")
    print("  Create one at: https://github.com/settings/tokens")
    print("  Required scope: 'repo' (or just 'Contents: Read & Write' for fine-grained)\n")

    username = input("  GitHub username [rvreddy24]: ").strip() or "rvreddy24"
    token    = getpass.getpass("  GitHub PAT (input hidden): ").strip()

    remote_url = f"https://{username}:{token}@github.com/rvreddy24/EchoType.git"

    try:
        push(
            repo=REPO_PATH,
            remote_location=remote_url.encode(),
            refspecs=b"refs/heads/main:refs/heads/main",
        )
        print("\n✅ Push successful!")
        print("   View your repo: https://github.com/rvreddy24/EchoType")
    except Exception as e:
        print(f"\n❌ Push failed: {e}")
        print("\nTips:")
        print("  - Make sure your PAT has 'repo' scope")
        print("  - If 2FA is on, you MUST use a PAT (not your password)")
        sys.exit(1)


if __name__ == "__main__":
    main()
