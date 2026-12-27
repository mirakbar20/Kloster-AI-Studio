import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";

const folder = new URL("../../.github/workflows/", import.meta.url);
const workflows = readdirSync(folder)
  .filter((name) => /\.ya?ml$/.test(name))
  .map((name) => ({ name, text: readFileSync(new URL(name, folder), "utf8") }));

/** The text of each job, without the part of the file above `jobs:`. */
function jobsOf(text) {
  const jobs = text.split(/^jobs:\s*$/m)[1] ?? "";
  return jobs.split(/^(?= {2}[\w-]+:\s*$)/m).filter((job) => job.trim());
}

test("steps from others are fixed to one commit", () => {
  let checked = 0;
  for (const { name, text } of workflows) {
    for (const [, action] of text.matchAll(/^\s*(?:- )?uses:\s*(.+?)\s*$/gm)) {
      if (action.startsWith("./")) continue;
      assert.match(action, /^[\w./-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/, `${name}: ${action}`);
      checked += 1;
    }
  }
  assert.ok(checked > 0);
});

test("a job reads the signing keys only in the environment that the owner approves", () => {
  let checked = 0;
  for (const { name, text } of workflows) {
    assert.doesNotMatch(text, /secrets\s*\[|toJSON\(\s*secrets/, name);
    for (const job of jobsOf(text).filter((job) => job.includes("secrets."))) {
      assert.match(
        job,
        /^ {4}environment: \$\{\{ github\.ref_type == 'tag' && 'release' \|\| '' \}\}\s*$/m,
        name,
      );
      for (const line of job.split("\n").filter((line) => line.includes("secrets."))) {
        assert.match(line, /github\.ref_type == 'tag' && secrets\.\w+ \|\| ''/, name);
      }
      checked += 1;
    }
  }
  assert.ok(checked > 0);
});
