import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const repositoryRoot = spawnSync("git", ["rev-parse", "--show-toplevel"], {
  cwd: import.meta.dirname,
  encoding: "utf8",
}).stdout.trim();

/**
 * フックのファイル名 `name` から、`.claude/hooks/` の直下にある実体のパスを返す。
 *
 * 見つからなければ throw する。
 */
function findHook(name: string): string {
  const hookPath = path.join(repositoryRoot, ".claude/hooks", name);

  if (!existsSync(hookPath)) {
    throw new Error(`${name} が見つからない: ${hookPath}`);
  }

  return hookPath;
}

const hooks = {
  forcePush: findHook("guard-force-push.sh"),
  ghApi: findHook("guard-gh-api.sh"),
};

/**
 * `command` を `tool_input.command` に持つ JSON を `hook` の標準入力へ渡し、`permissionDecision` を返す。
 *
 * `hook` は環境変数 `PATH` を `searchPath` にして走らせる。
 * フックが何も出さずに終われば undefined を返し、終了コードが 0 でなければ throw する。
 */
function getDecision(
  hook: string,
  command: string,
  searchPath = process.env.PATH,
): string | undefined {
  const result = spawnSync("/bin/bash", [hook], {
    input: JSON.stringify({ tool_input: { command } }),
    encoding: "utf8",
    env: { ...process.env, PATH: searchPath },
  });

  if (result.status !== 0) {
    throw new Error(
      `${hook} が終了コード ${result.status} で終わった: ${result.stderr}`,
    );
  }

  if (result.stdout === "") {
    return undefined;
  }

  return JSON.parse(result.stdout).hookSpecificOutput.permissionDecision;
}

describe("guard-force-push.sh", () => {
  it.each([
    ["remote 名の後の --force", "git push origin --force"],
    ["短オプションの束 -fu", "git push -fu origin main"],
    ["+src:dst の refspec", "git push origin +main:main"],
    [":branch の削除 refspec", "git push origin :old-branch"],
    ["コマンド置換の中の -f", "echo $(git push -f)"],
    [
      "複数行のコマンドの 2 行目にある -f",
      "git push origin stack/a\ngit push -f origin main",
    ],
    [
      "複数行のコマンドの 2 行目にある main への --force-with-lease",
      "git push origin stack/a\ngit push --force-with-lease origin main",
    ],
    ["main への --force-with-lease", "git push --force-with-lease origin main"],
    [
      "HEAD:main への --force-with-lease",
      "git push --force-with-lease origin HEAD:main",
    ],
    [
      "refs/heads/main への --force-with-lease",
      "git push --force-with-lease origin HEAD:refs/heads/main",
    ],
    ["送り先を書かない --force-with-lease", "git push --force-with-lease"],
    ["送り先の無い --force-with-lease", "git push --force-with-lease origin"],
    [
      "送り先が HEAD の --force-with-lease",
      "git push --force-with-lease origin HEAD",
    ],
    [
      "--force と並べた --force-with-lease",
      "git push --force-with-lease --force origin stack/a",
    ],
    [
      "削除の refspec と並べた --force-with-lease",
      "git push --force-with-lease origin stack/a :stack/b",
    ],
    ["引用した main", "git push --force-with-lease origin 'main'"],
    [
      "二重引用符を含む単一引用の後ろにある -f",
      'git commit -m \'a"b\' && git push -f origin main "c"',
    ],
    [
      "識別子以外の文字を含む終端の後ろにある -f",
      "cat <<'END-X'\nx\nEND-X\ngit push -f origin main",
    ],
    ["+ 付きの main", "git push --force-with-lease origin +main"],
  ])("%s を含む push は ask になる", (_label, command) => {
    expect(getDecision(hooks.forcePush, command)).toBe("ask");
  });

  it.each([
    ["フラグの無い push", "git push origin main"],
    ["-u だけの push", "git push -u origin main"],
    [
      "; の後の文字列に push を含む行",
      'git status; echo "--- 未 push の有無 ---"',
    ],
    ["push の前にある -f", "gh api graphql -f query=x; git push origin main"],
    [
      "main 以外への --force-with-lease",
      "git push --force-with-lease origin stack/263-persona-tables",
    ],
    [
      "refspec の後ろに置いた --force-with-lease",
      "git push origin HEAD:feature --force-with-lease",
    ],
    [
      "値を持つ --force-with-lease と --force-if-includes",
      "git push -u --force-with-lease=stack/a:abc123 --force-if-includes origin HEAD:stack/a",
    ],
    [
      "ヒアドキュメントの本文にある git push -f",
      "cat > pr.md <<'EOF'\n積み直しは git push -f で行う\nEOF",
    ],
    [
      "コミット本文の引用の中にある git push -f",
      'git commit -m "docs: 説明\n\ngit push -f の例を消す"',
    ],
    [
      "引用した main 以外への --force-with-lease",
      "git push --force-with-lease origin 'stack/a'",
    ],
  ])("%s は何も出さない", (_label, command) => {
    expect(getDecision(hooks.forcePush, command)).toBeUndefined();
  });
});

describe("guard-gh-api.sh", () => {
  it.each([
    ["-X PATCH", "gh api -X PATCH repos/o/r -f name=x"],
    ["--method DELETE", "gh api --method DELETE repos/o/r/git/refs/heads/x"],
    ["secret への到達", "gh api repos/o/r/actions/secrets"],
    [
      "フィールドの値に /comments を含む別エンドポイントの書き込み",
      'gh api repos/o/r/pulls/1/requested_reviewers -f x="/comments"',
    ],
    [
      "resolve を値に含む別エンドポイントの書き込み",
      "gh api -X POST repos/o/r/pulls/1/requested_reviewers -f x=comments/2/resolve",
    ],
    ["PR 以外の PATCH", "gh api -X PATCH repos/o/r/issues/1 -f state=closed"],
    [
      "PR の下位リソースの PATCH",
      "gh api -X PATCH repos/o/r/pulls/1/comments/2 -f body=x",
    ],
    [
      "PR のレビュー依頼など他の POST",
      "gh api repos/o/r/pulls/1/requested_reviewers -f reviewers[]=x",
    ],
    [
      "resolve 以外の mutation",
      "gh api graphql -f query='mutation { deleteIssue(input: {issueId: \"x\"}) { clientMutationId } }'",
    ],
  ])("%s は ask になる", (_label, command) => {
    expect(getDecision(hooks.ghApi, command)).toBe("ask");
  });

  it.each([
    ["読み取り", "gh api repos/o/r/pulls/1/comments"],
    ["コメントの投稿", "gh api repos/o/r/pulls/1/comments -f body=x"],
    [
      "返信の投稿",
      "gh api -X POST repos/o/r/pulls/1/comments/2/replies -f body=x",
    ],
    [
      "resolveReviewThread",
      "gh api graphql -f query='mutation { resolveReviewThread(input: {threadId: \"x\"}) { thread { id } } }'",
    ],
    ["gh api でないコマンド", "gh pr view 1"],
    ["PR の作成", "gh api repos/o/r/pulls -f title=x -f head=a -f base=b"],
    ["issue の作成", "gh api repos/o/r/issues -f title=x"],
    [
      "レビューコメントの resolve",
      "gh api -X POST repos/o/r/pulls/1/ccr/comments/2/resolve -q .resolved",
    ],
    [
      "シェル変数の ID を持つレビューコメントの resolve",
      "for c in 1 2; do gh api -X POST repos/o/r/pulls/1/ccr/comments/$c/resolve; done",
    ],
    [
      "レビューコメントの unresolve",
      "gh api -X POST repos/o/r/pulls/1/ccr/comments/2/unresolve",
    ],
    [
      "PR の書き換え",
      "gh api -X PATCH repos/o/r/pulls/1 -f base=main -F body=@pr.md",
    ],
    [
      "ヒアドキュメントの本文にある -X PATCH",
      "cat > pr.md <<'EOF'\ngh api -X PATCH で差し替える\nEOF",
    ],
  ])("%s は何も出さない", (_label, command) => {
    expect(getDecision(hooks.ghApi, command)).toBeUndefined();
  });
});

describe("jq が無い環境", () => {
  const emptyBin = mkdtempSync(path.join(tmpdir(), "guard-hooks-"));

  afterAll(() => {
    rmSync(emptyBin, { recursive: true, force: true });
  });

  // PATH を空のディレクトリにして、フックが jq を見つけられない環境で走らせる。
  it.each([
    ["guard-force-push.sh", hooks.forcePush, "git push origin main"],
    ["guard-gh-api.sh", hooks.ghApi, "gh api repos/o/r"],
  ])("%s は通る形のコマンドでも ask になる", (_name, hook, command) => {
    expect(getDecision(hook, command, emptyBin)).toBe("ask");
  });
});
